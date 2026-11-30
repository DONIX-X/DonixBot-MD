const { spawn } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { downloadContentFromMessage } = require('@whiskeysockets/baileys');
const ffmpegPath = require('ffmpeg-static') || 'ffmpeg';

const MAX_INPUT_BYTES = 20 * 1024 * 1024;
const MAX_OUTPUT_BYTES = 24 * 1024 * 1024;
const MAX_DURATION_SECONDS = 180;

function unwrap(content) {
    let current = content;
    const visited = new Set();
    while (current && !visited.has(current)) {
        visited.add(current);
        const wrapper = current.ephemeralMessage
            || current.viewOnceMessage
            || current.viewOnceMessageV2;
        if (!wrapper?.message) break;
        current = wrapper.message;
    }
    return current;
}

function getQuotedAudioVideo(message) {
    const quoted = unwrap(message?.message?.extendedTextMessage?.contextInfo?.quotedMessage);
    if (quoted?.audioMessage) return { media: quoted.audioMessage, type: 'audio' };
    if (quoted?.videoMessage) return { media: quoted.videoMessage, type: 'video' };
    return null;
}

async function downloadBuffer(media, type) {
    const stream = await downloadContentFromMessage(media, type);
    const chunks = [];
    let size = 0;
    for await (const chunk of stream) {
        const buffer = Buffer.from(chunk);
        size += buffer.length;
        if (size > MAX_INPUT_BYTES) throw new Error('Media is too large; the limit is 20 MB.');
        chunks.push(buffer);
    }
    if (!size) throw new Error('The quoted media is empty.');
    return Buffer.concat(chunks, size);
}

function runFfmpeg(args) {
    return new Promise((resolve, reject) => {
        const child = spawn(ffmpegPath, ['-hide_banner', '-loglevel', 'error', '-y', ...args], {
            stdio: ['ignore', 'ignore', 'pipe'],
            windowsHide: true
        });
        let stderr = '';
        child.stderr.on('data', chunk => {
            stderr = (stderr + chunk.toString()).slice(-3000);
        });
        child.once('error', reject);
        child.once('close', code => {
            if (code === 0) resolve();
            else reject(new Error(`Media conversion failed${stderr ? `: ${stderr.trim()}` : ''}`));
        });
    });
}

async function jawadMediaConversionCommand(sock, chatId, message, command) {
    const mediaInfo = getQuotedAudioVideo(message);
    if (!mediaInfo) {
        await sock.sendMessage(chatId, {
            text: `Reply to an audio or video with ${command} to convert it.`
        }, { quoted: message });
        return;
    }
    if (command === '.tovideo' && mediaInfo.type !== 'audio') {
        await sock.sendMessage(chatId, {
            text: 'Reply to an audio message with .tovideo to create a simple video with a black background.'
        }, { quoted: message });
        return;
    }

    const tempDir = path.join(process.cwd(), 'temp', `media-${crypto.randomBytes(8).toString('hex')}`);
    const inputPath = path.join(tempDir, `input.${mediaInfo.type === 'video' ? 'mp4' : 'audio'}`);
    const outputType = command === '.tovideo' ? 'mp4' : (command === '.toptt' || command === '.tovoice' ? 'ogg' : 'mp3');
    const outputPath = path.join(tempDir, `output.${outputType}`);

    try {
        fs.mkdirSync(tempDir, { recursive: true });
        await fs.promises.writeFile(inputPath, await downloadBuffer(mediaInfo.media, mediaInfo.type));

        if (outputType === 'mp4') {
            await runFfmpeg([
                '-i', inputPath,
                '-f', 'lavfi', '-i', 'color=c=black:s=640x480:r=24',
                '-map', '1:v:0', '-map', '0:a:0',
                '-t', String(MAX_DURATION_SECONDS), '-shortest',
                '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p',
                '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart',
                outputPath
            ]);
        } else if (outputType === 'ogg') {
            await runFfmpeg([
                '-i', inputPath, '-vn', '-t', String(MAX_DURATION_SECONDS),
                '-ac', '1', '-ar', '48000', '-c:a', 'libopus', '-b:a', '48k',
                '-application', 'voip', '-f', 'ogg', outputPath
            ]);
        } else {
            await runFfmpeg([
                '-i', inputPath, '-vn', '-t', String(MAX_DURATION_SECONDS),
                '-ac', '2', '-b:a', '128k', '-f', 'mp3', outputPath
            ]);
        }

        const outputSize = fs.statSync(outputPath).size;
        if (!outputSize || outputSize > MAX_OUTPUT_BYTES) {
            throw new Error('Converted media is empty or exceeds the 24 MB output limit.');
        }

        if (outputType === 'mp4') {
            await sock.sendMessage(chatId, {
                video: { url: outputPath },
                mimetype: 'video/mp4',
                caption: '> *_Converted by Donix Bot MD_*'
            }, { quoted: message });
        } else {
            await sock.sendMessage(chatId, {
                audio: { url: outputPath },
                mimetype: outputType === 'ogg' ? 'audio/ogg; codecs=opus' : 'audio/mpeg',
                ptt: outputType === 'ogg'
            }, { quoted: message });
        }
    } catch (error) {
        console.error(`${command} media conversion failed:`, error);
        await sock.sendMessage(chatId, {
            text: `❌ ${error.message || 'Media conversion failed.'}`
        }, { quoted: message });
    } finally {
        try {
            await fs.promises.rm(tempDir, { recursive: true, force: true });
        } catch (error) {
            console.error('Unable to clean up temporary conversion files:', error);
        }
    }
}

module.exports = jawadMediaConversionCommand;
module.exports.getQuotedAudioVideo = getQuotedAudioVideo;
