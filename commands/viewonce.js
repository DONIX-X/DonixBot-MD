const { downloadContentFromMessage, downloadMediaMessage } = require('@whiskeysockets/baileys');
const store = require('../lib/lightweight_store');
const unwrapEphemeralMessage = require('../lib/unwrapEphemeralMessage');

const viewOnceLogger = {
    info: (details, message) => console.info(`[vv] ${message}`, details)
};

const viewOnceWrappers = [
    'viewOnceMessage',
    'viewOnceMessageV2',
    'viewOnceMessageV2Extension'
];
const messageWrappers = [
    ...viewOnceWrappers,
    'ephemeralMessage',
    'documentWithCaptionMessage',
    'editedMessage',
    'associatedChildMessage',
    'groupStatusMessage',
    'groupStatusMessageV2'
];
const viewOnceMediaCache = new Map();
const VIEW_ONCE_CACHE_TTL_MS = 15 * 60 * 1000;
const VIEW_ONCE_CACHE_MAX_BYTES = 32 * 1024 * 1024;
const VIEW_ONCE_CACHE_MAX_ITEMS = 50;

function findViewOnceMedia(quotedMessage) {
    let current = quotedMessage;
    let isViewOnce = false;
    const visited = new Set();

    while (current && typeof current === 'object' && !visited.has(current)) {
        visited.add(current);

        for (const mediaType of ['imageMessage', 'videoMessage']) {
            const media = current[mediaType];
            if (media && (isViewOnce || media.viewOnce === true)) {
                return {
                    media,
                    type: mediaType === 'imageMessage' ? 'image' : 'video'
                };
            }
        }

        const wrapper = messageWrappers.find(key => current[key]?.message);
        if (wrapper) {
            if (viewOnceWrappers.includes(wrapper)) isViewOnce = true;
            current = current[wrapper].message;
            continue;
        }

        return null;
    }

    return null;
}

function findImageOrVideo(message) {
    let current = message;
    const visited = new Set();

    while (current && typeof current === 'object' && !visited.has(current)) {
        visited.add(current);
        for (const mediaType of ['imageMessage', 'videoMessage']) {
            if (current[mediaType]) {
                return {
                    media: current[mediaType],
                    type: mediaType === 'imageMessage' ? 'image' : 'video'
                };
            }
        }

        const wrapper = messageWrappers.find(key => current[key]?.message);
        if (wrapper) {
            current = current[wrapper].message;
            continue;
        }

        return null;
    }

    return null;
}

function hasMediaKey(media) {
    const key = media?.mediaKey;
    return (Buffer.isBuffer(key) || key instanceof Uint8Array) && key.length > 0;
}

function getMediaLocatorState(media) {
    return {
        hasMediaKey: hasMediaKey(media),
        hasDirectPath: typeof media?.directPath === 'string' && media.directPath.length > 0,
        hasUrl: typeof media?.url === 'string' && media.url.length > 0
    };
}

function restoreSerializedMediaKey(media) {
    const mediaKey = media?.mediaKey;
    if (mediaKey?.type === 'Buffer' && Array.isArray(mediaKey.data)) {
        media.mediaKey = Buffer.from(mediaKey.data);
    } else if (Array.isArray(mediaKey) && mediaKey.every(byte =>
        Number.isInteger(byte) && byte >= 0 && byte <= 255
    )) {
        media.mediaKey = Buffer.from(mediaKey);
    } else if (typeof mediaKey === 'string' && /^[A-Za-z0-9+/_-]+={0,2}$/.test(mediaKey)) {
        const decoded = Buffer.from(mediaKey.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
        if (decoded.length === 32) media.mediaKey = decoded;
    }
}

function getStoredMediaCandidate(storedMessage, allowUnmarkedMedia = false) {
    const mediaInfo = findViewOnceMedia(storedMessage?.message)
        || (allowUnmarkedMedia ? findImageOrVideo(storedMessage?.message) : null);
    if (!mediaInfo) return null;
    restoreSerializedMediaKey(mediaInfo.media);
    return { ...mediaInfo, sourceMessage: storedMessage, source: 'store' };
}

async function downloadMediaBuffer(media, type) {
    const stream = await downloadContentFromMessage(media, type);
    const chunks = [];
    for await (const chunk of stream) chunks.push(Buffer.from(chunk));
    const buffer = Buffer.concat(chunks);
    if (!buffer.length) throw new Error('Downloaded view-once media is empty');
    return buffer;
}

function pruneViewOnceCache() {
    const now = Date.now();
    for (const [id, entry] of viewOnceMediaCache) {
        if (entry.expiresAt <= now) viewOnceMediaCache.delete(id);
    }

    const getCachedBytes = () => [...viewOnceMediaCache.values()]
        .reduce((total, entry) => total + entry.buffer.length, 0);
    while (
        viewOnceMediaCache.size > VIEW_ONCE_CACHE_MAX_ITEMS ||
        getCachedBytes() > VIEW_ONCE_CACHE_MAX_BYTES
    ) {
        viewOnceMediaCache.delete(viewOnceMediaCache.keys().next().value);
    }
}

async function cacheIncomingViewOnceMessage(sock, message) {
    const id = message?.key?.id;
    let mediaInfo = findViewOnceMedia(message?.message);
    if (!id || !mediaInfo || getCachedViewOnceMedia(id)) return;
    restoreSerializedMediaKey(mediaInfo.media);

    try {
        let buffer;
        try {
            buffer = await downloadMediaBuffer(mediaInfo.media, mediaInfo.type);
        } catch (downloadError) {
            if (!hasMediaKey(mediaInfo.media) || typeof sock.updateMediaMessage !== 'function') {
                throw downloadError;
            }

            const refreshedMessage = await sock.updateMediaMessage(message);
            const refreshedMedia = findViewOnceMedia(refreshedMessage?.message);
            if (!refreshedMedia) throw downloadError;
            mediaInfo = refreshedMedia;
            buffer = await downloadMediaBuffer(mediaInfo.media, mediaInfo.type);
        }

        if (buffer.length > VIEW_ONCE_CACHE_MAX_BYTES) {
            console.warn(`Skipping view-once cache for ${id}: media exceeds cache size limit`);
            return;
        }

        pruneViewOnceCache();
        viewOnceMediaCache.delete(id);
        viewOnceMediaCache.set(id, {
            buffer,
            type: mediaInfo.type,
            mimetype: mediaInfo.media.mimetype,
            caption: mediaInfo.media.caption || '',
            expiresAt: Date.now() + VIEW_ONCE_CACHE_TTL_MS
        });
        pruneViewOnceCache();
    } catch (error) {
        console.error(`Could not cache received view-once media (${id}):`, {
            ...getMediaLocatorState(mediaInfo.media),
            error: error.message,
            statusCode: error.output?.statusCode || error.status
        });
    }
}

function getCachedViewOnceMedia(id) {
    if (!id) return null;
    pruneViewOnceCache();
    return viewOnceMediaCache.get(id) || null;
}

function getStoredViewOnceCandidates(contextInfo, chatId, message, allowUnmarkedMedia) {
    if (!contextInfo?.stanzaId) return [];

    const chatIds = [
        contextInfo.remoteJid,
        contextInfo.remoteJidAlt,
        message.key?.remoteJidAlt,
        chatId
    ].filter((jid, index, list) => jid && list.indexOf(jid) === index);

    const storedCandidates = [];
    const seenMessages = new Set();
    const candidateChatIds = [...chatIds, ...Object.keys(store.messages || {})];

    return Promise.all(candidateChatIds.map(async jid => {
        if (seenMessages.has(jid)) return null;
        seenMessages.add(jid);
        const storedMessage = await store.loadMessage(jid, contextInfo.stanzaId);
        return getStoredMediaCandidate(storedMessage, allowUnmarkedMedia);
    })).then(results => {
        for (const candidate of results) {
            if (candidate) storedCandidates.push(candidate);
        }
        return storedCandidates;
    });
}

async function downloadViewOnceMedia(candidates, sock) {
    let lastError = null;
    for (const candidate of candidates) restoreSerializedMediaKey(candidate.media);
    const orderedCandidates = [...candidates].sort((a, b) => {
        const score = candidate =>
            (hasMediaKey(candidate.media) ? 2 : 0) +
            (candidate.media.directPath || candidate.media.url ? 1 : 0) +
            (candidate.source === 'store' ? 1 : 0);
        return score(b) - score(a);
    });

    for (const candidate of orderedCandidates) {
        let updateAttempted = false;
        if (candidate.sourceMessage) {
            try {
                if (
                    !candidate.media.url &&
                    !candidate.media.directPath &&
                    hasMediaKey(candidate.media) &&
                    typeof sock.updateMediaMessage === 'function'
                ) {
                    updateAttempted = true;
                    candidate.sourceMessage = await sock.updateMediaMessage(candidate.sourceMessage);
                    const refreshedMedia = findViewOnceMedia(candidate.sourceMessage?.message);
                    if (refreshedMedia) {
                        candidate.media = refreshedMedia.media;
                        candidate.type = refreshedMedia.type;
                    }
                    if (!candidate.media.url && !candidate.media.directPath) {
                        console.warn('WhatsApp media refresh returned no download locator:', {
                            source: candidate.source,
                            type: candidate.type,
                            ...getMediaLocatorState(candidate.media)
                        });
                    }
                }

                const context = hasMediaKey(candidate.media) && typeof sock.updateMediaMessage === 'function'
                    ? {
                        logger: viewOnceLogger,
                        reuploadRequest: sourceMessage => sock.updateMediaMessage(sourceMessage)
                    }
                    : undefined;
                const buffer = await downloadMediaMessage(candidate.sourceMessage, 'buffer', {}, context);
                if (!buffer?.length) throw new Error('Downloaded view-once media is empty');
                return { buffer, mediaInfo: candidate };
            } catch (error) {
                lastError = error;
                console.error('Could not download the stored view-once message:', {
                    source: candidate.source,
                    type: candidate.type,
                    updateAttempted,
                    ...getMediaLocatorState(candidate.media),
                    error: error.message,
                    statusCode: error.output?.statusCode || error.status
                });
            }
        }

        try {
            const buffer = await downloadMediaBuffer(candidate.media, candidate.type);
            return { buffer, mediaInfo: candidate };
        } catch (error) {
            lastError = error;
            console.error('Could not download a view-once media candidate:', {
                source: candidate.source,
                type: candidate.type,
                ...getMediaLocatorState(candidate.media),
                error: error.message,
                statusCode: error.output?.statusCode || error.status
            });
        }
    }

    throw lastError || new Error('No downloadable view-once media was found');
}

async function viewonceCommand(sock, chatId, message) {
    const messageContent = unwrapEphemeralMessage(message.message);
    const contextInfo = messageContent?.extendedTextMessage?.contextInfo
        || messageContent?.imageMessage?.contextInfo
        || messageContent?.videoMessage?.contextInfo;
    const cachedMedia = getCachedViewOnceMedia(contextInfo?.stanzaId);
    if (cachedMedia) {
        const payload = {
            [cachedMedia.type]: cachedMedia.buffer,
            mimetype: cachedMedia.mimetype || (cachedMedia.type === 'image' ? 'image/jpeg' : 'video/mp4'),
            caption: '> *_Downloaded by Donix Bot MD_*'
        };
        await sock.sendMessage(chatId, payload, { quoted: message });
        viewOnceMediaCache.delete(contextInfo.stanzaId);
        return;
    }

    const candidates = [];
    const quotedMedia = findViewOnceMedia(contextInfo?.quotedMessage);
    if (quotedMedia) {
        restoreSerializedMediaKey(quotedMedia.media);
        candidates.push({
            ...quotedMedia,
            source: 'quote',
            sourceMessage: contextInfo?.stanzaId ? {
                key: {
                    remoteJid: contextInfo.remoteJid || chatId,
                    id: contextInfo.stanzaId,
                    participant: contextInfo.participant
                },
                message: contextInfo.quotedMessage
            } : null
        });
    }
    candidates.push(...await getStoredViewOnceCandidates(
        contextInfo,
        chatId,
        message,
        Boolean(quotedMedia)
    ));

    if (!candidates.length) {
        await sock.sendMessage(chatId, { text: '❌ Please reply to a view-once image or video.' }, { quoted: message });
        return;
    }

    try {
        const { buffer, mediaInfo } = await downloadViewOnceMedia(candidates, sock);

        const mediaKey = mediaInfo.type;
        const payload = {
            [mediaKey]: buffer,
            mimetype: mediaInfo.media.mimetype || (mediaKey === 'image' ? 'image/jpeg' : 'video/mp4'),
            caption: '> *_Downloaded by Donix Bot MD_*'
        };
        await sock.sendMessage(chatId, payload, { quoted: message });
    } catch (error) {
        console.error('Error retrieving view-once media:', error);
        const missingMediaPath = /No valid media URL or directPath present in message/i.test(error.message);
        await sock.sendMessage(chatId, {
            text: missingMediaPath
                ? '❌ WhatsApp did not provide a usable download path for this view-once media. Ask the sender to send it again, then reply to the new message with .vv.'
                : '❌ Could not retrieve that view-once media.'
        }, { quoted: message });
    }
}

module.exports = viewonceCommand;
module.exports.cacheIncomingViewOnceMessage = cacheIncomingViewOnceMessage;
module.exports.hasMediaKey = hasMediaKey;
module.exports.restoreSerializedMediaKey = restoreSerializedMediaKey;