const axios = require('axios');

const FOOTER = '> *_Donix Bot MD_*';

function getArguments(message, command) {
    const text = message?.message?.conversation
        || message?.message?.extendedTextMessage?.text
        || '';
    return text.slice(command.length).trim();
}

function collectTopics(topics, results = []) {
    for (const topic of topics || []) {
        if (topic.Topics) collectTopics(topic.Topics, results);
        else if (topic.Text && topic.FirstURL) results.push({ text: topic.Text, url: topic.FirstURL });
    }
    return results;
}

async function jawadSearchCommand(sock, chatId, message, command, options = {}) {
    const query = getArguments(message, command);
    const get = options.get || axios.get;

    try {
        if (!query || query.length > 200) {
            throw new Error(`Usage: ${command} <search terms>`);
        }

        if (['.wiki', '.wikipedia'].includes(command)) {
            const title = query.replace(/\s+/g, '_');
            const response = await get(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`, {
                timeout: 15000,
                headers: { accept: 'application/json' }
            });
            const page = response.data;
            if (!page?.extract) throw new Error('No Wikipedia summary was found.');
            const link = page.content_urls?.desktop?.page;
            const text = `${page.title || query}\n\n${page.extract.slice(0, 3000)}${link ? `\n\n${link}` : ''}\n\n${FOOTER}`;
            await sock.sendMessage(chatId, { text }, { quoted: message });
            return;
        }

        if (['.define', '.dictionary'].includes(command)) {
            const word = query.split(/\s+/)[0];
            const response = await get(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`, {
                timeout: 15000
            });
            const entry = response.data?.[0];
            const definitions = (entry?.meanings || []).flatMap(meaning =>
                (meaning.definitions || []).slice(0, 2).map(item =>
                    `• ${meaning.partOfSpeech}: ${item.definition}`
                )
            ).slice(0, 6);
            if (!definitions.length) throw new Error(`No definition was found for "${word}".`);
            await sock.sendMessage(chatId, {
                text: `${entry.word || word}\n\n${definitions.join('\n')}\n\n${FOOTER}`
            }, { quoted: message });
            return;
        }

        if (['.websearch', '.google', '.googleit', '.web'].includes(command)) {
            const response = await get('https://api.duckduckgo.com/', {
                params: { q: query, format: 'json', no_html: 1, skip_disambig: 1 },
                timeout: 15000
            });
            const data = response.data || {};
            const results = collectTopics(data.RelatedTopics).slice(0, 5);
            const summary = data.AbstractText
                ? `${data.AbstractText}${data.AbstractURL ? `\n${data.AbstractURL}` : ''}`
                : results.map((item, index) => `${index + 1}. ${item.text}\n${item.url}`).join('\n\n');
            if (!summary) throw new Error('No instant-answer results were found. Try a more specific query.');
            await sock.sendMessage(chatId, {
                text: `${data.Heading || query}\n\n${summary.slice(0, 3000)}\n\n${FOOTER}`
            }, { quoted: message });
            return;
        }

        if (['.ytsearch', '.youtube'].includes(command)) {
            const search = options.youtubeSearch || require('yt-search');
            const response = await search(query);
            const videos = (response.videos || []).slice(0, 5);
            if (!videos.length) throw new Error('No YouTube results were found.');
            const results = videos.map((video, index) => {
                const author = video.author?.name ? ` — ${video.author.name}` : '';
                const duration = video.timestamp ? ` (${video.timestamp})` : '';
                return `${index + 1}. ${video.title}${duration}${author}\n${video.url}`;
            });
            await sock.sendMessage(chatId, {
                text: `YouTube results for: ${query}\n\n${results.join('\n\n')}\n\n${FOOTER}`
            }, { quoted: message });
            return;
        }

        throw new Error('This search command is not available.');
    } catch (error) {
        console.error(`${command} search failed:`, error);
        await sock.sendMessage(chatId, {
            text: `❌ ${error.message || 'Search failed. Please try again later.'}`
        }, { quoted: message });
    }
}

module.exports = jawadSearchCommand;
module.exports.collectTopics = collectTopics;
