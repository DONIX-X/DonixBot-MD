const axios = require('axios');

const processedMessages = new Set();

function extractInstagramUrl(text) {
    if (!text || typeof text !== 'string') return null;

    const match = text.match(/https?:\/\/(?:www\.)?(?:instagram\.com|instagr\.am)\S+/i);
    return match ? match[0].replace(/[),.;!?]+$/, '') : null;
}

async function instagramCommand(sock, chatId, message) {
    const messageId = message?.key?.id;

    if (messageId && processedMessages.has(messageId)) {
        return;
    }

    if (messageId) {
        processedMessages.add(messageId);
        setTimeout(() => processedMessages.delete(messageId), 5 * 60 * 1000);
    }

    try {
        const text =
            message?.message?.conversation ||
            message?.message?.extendedTextMessage?.text ||
            message?.message?.imageMessage?.caption ||
            message?.message?.videoMessage?.caption ||
            '';
        const url = extractInstagramUrl(text);

        if (!url) {
            await sock.sendMessage(chatId, {
                text: '❌ Please provide/reply to an Instagram link'
            }, { quoted: message });
            return;
        }

        await sock.sendMessage(chatId, {
            react: { text: '⏳', key: message.key }
        });

        const apiUrl = 'https://api-aswin-sparky.koyeb.app/api/downloader/igdl?url=' +
            encodeURIComponent(url);
        const response = await axios.get(apiUrl, {
            timeout: 30000,
            headers: {
                'Accept': 'application/json',
                'User-Agent': 'Mozilla/5.0'
            }
        });

        if (!response?.data?.status || !Array.isArray(response?.data?.data) ||
            response.data.data.length === 0) {
            await sock.sendMessage(chatId, {
                react: { text: '❌', key: message.key }
            });
            await sock.sendMessage(chatId, {
                text: 'Failed to fetch media. Invalid link or private content.'
            }, { quoted: message });
            return;
        }

        const caption = '> *_Downloaded by Donix Bot MD_*';

        for (const media of response.data.data) {
            if (!media?.url) continue;

            const isVideo =
                media.type === 'video' ||
                /\.(mp4|mov|avi|mkv|webm)(?:$|\?)/i.test(media.url);

            await sock.sendMessage(chatId, {
                [isVideo ? 'video' : 'image']: { url: media.url },
                caption
            }, { quoted: message });
        }

        await sock.sendMessage(chatId, {
            react: { text: '✅', key: message.key }
        });
    } catch (error) {
        console.error('IGDL Error:', error);

        await sock.sendMessage(chatId, {
            react: { text: '❌', key: message.key }
        }).catch(() => {});

        await sock.sendMessage(chatId, {
            text: 'An error occurred: '
        }, { quoted: message }).catch(() => {});
    }
}

module.exports = instagramCommand;
