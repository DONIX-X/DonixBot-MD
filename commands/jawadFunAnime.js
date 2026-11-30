const axios = require('axios');

const DONIX_FOOTER = '> *_Donix Bot MD_*';

const funResponses = {
    '.newyear': ['Wishing you a bright and joyful New Year! 🎉'],
    '.christmas': ['Merry Christmas! May your day be full of warmth and good company. 🎄'],
    '.valentine': ['Sending you a little extra love today. Happy Valentine\'s Day! 💝'],
    '.gfsday': ['A little appreciation for the wonderful girlfriend in your life. 💐'],
    '.bfsday': ['A little appreciation for the wonderful boyfriend in your life. 💙'],
    '.pickup': [
        'Are you a camera? Because every time I see you, I smile. 😊',
        'You make ordinary moments feel special. ✨',
        'If kindness were a superpower, you would be unstoppable. 💫'
    ],
    '.fathersday': ['Happy Father\'s Day to all the dads who show up with love and care. 💙'],
    '.mothersday': ['Happy Mother\'s Day to all the amazing mothers. Thank you for everything. 🌷'],
    '.heartbreak': ['Take your time to heal. You deserve patience, kindness, and a fresh start. ❤️‍🩹'],
    '.jokes': [
        'Why did the developer go broke? Because they used up all their cache. 😄',
        'Why do programmers prefer dark mode? Because light attracts bugs. 🐛',
        'I told my computer I needed a break. It said: “No problem, I will go to sleep.” 😴'
    ],
    '.halloween': ['Wishing you a fun, spooky, and safe Halloween! 🎃'],
    '.motivation': [
        'Small steps still move you forward. Keep going. 🌱',
        'You do not need to be perfect to make progress. 💪',
        'Start where you are, use what you have, and take the next step. ✨'
    ],
    '.love': ['May your day be filled with kindness, connection, and a little extra love. ❤️'],
    '.gratitude': ['Take a moment to notice one good thing in your day. That matters. 🙏'],
    '.thankyou': ['Thank you for being thoughtful. A little appreciation goes a long way. 💚'],
    '.advice': [
        'When in doubt, pause, gather the facts, and choose the kindest practical next step.',
        'Protect your time and energy for the things that matter most.',
        'Ask for help early; teamwork makes difficult things easier.'
    ],
    '.quotes': [
        '“It always seems impossible until it is done.” — Nelson Mandela',
        '“No act of kindness, no matter how small, is ever wasted.” — Aesop',
        '“The secret of getting ahead is getting started.” — Mark Twain'
    ],
    '.fact': [
        'Honey never spoils when stored properly; archaeologists have found ancient honey that remained preserved.',
        'Octopuses have three hearts.',
        'A day on Venus is longer than its year.'
    ],
    '.hack': [
        'ACCESS GRANTED: fun mode enabled. No systems were accessed or changed. 🟢',
        'Scanning for good vibes... complete. Your vibes are secure. 🔒',
        'Loading harmless hacker aesthetic... [██████████] 100% 💻'
    ]
};

function choose(items) {
    return items[Math.floor(Math.random() * items.length)];
}

function getCommandText(message) {
    return message?.message?.conversation
        || message?.message?.extendedTextMessage?.text
        || message?.message?.imageMessage?.caption
        || message?.message?.videoMessage?.caption
        || '';
}

async function sendFunCommand(sock, chatId, message, command) {
    if (command === '.cat' || command === '.dog') {
        try {
            const response = command === '.cat'
                ? await axios.get('https://api.thecatapi.com/v1/images/search', { timeout: 15000 })
                : await axios.get('https://dog.ceo/api/breeds/image/random', { timeout: 15000 });
            const imageUrl = command === '.cat'
                ? response.data?.[0]?.url
                : response.data?.message;
            if (!imageUrl) throw new Error(`Image provider returned no ${command.slice(1)} image.`);

            await sock.sendMessage(chatId, {
                image: { url: imageUrl },
                caption: `${command === '.cat' ? '🐱' : '🐶'} ${DONIX_FOOTER}`
            }, { quoted: message });
            return;
        } catch (error) {
            console.error(`${command} command error:`, error);
            await sock.sendMessage(chatId, {
                text: `❌ Could not fetch a ${command.slice(1)} image right now.`
            }, { quoted: message });
            return;
        }
    }

    const response = funResponses[command];
    if (!response) {
        await sock.sendMessage(chatId, {
            text: '❌ This fun command is not available yet.'
        }, { quoted: message });
        return;
    }

    const reply = choose(response);
    await sock.sendMessage(chatId, {
        text: `${reply}\n\n${DONIX_FOOTER}`
    }, { quoted: message });
}

async function sendAnimeCommand(sock, chatId, message, command, options = {}) {
    const safeCategories = {
        '.waifu': 'waifu',
        '.neko': 'neko',
        '.megumin': 'megumin',
        '.awoo': 'awoo'
    };
    const imageCommand = command === '.maid' ? 'maid' : safeCategories[command];
    const category = command === '.ranime'
        ? choose(['waifu', 'neko', 'megumin', 'awoo'])
        : imageCommand;
    if (!category) {
        await sock.sendMessage(chatId, {
            text: '❌ This anime image command is not available.'
        }, { quoted: message });
        return;
    }

    try {
        const get = options.get || axios.get;
        let imageUrl;
        if (category === 'maid') {
            const response = await get('https://api.waifu.im/search/?included_tags=maid&is_nsfw=false', {
                timeout: 20000
            });
            imageUrl = response.data?.images?.find(image => image.is_nsfw !== true)?.url;
        } else {
            const response = await get(`https://api.waifu.pics/sfw/${category}`, { timeout: 20000 });
            imageUrl = response.data?.url;
        }

        if (!imageUrl) throw new Error('Anime image provider returned no image.');
        const parsedUrl = new URL(imageUrl);
        if (parsedUrl.protocol !== 'https:') throw new Error('Anime image provider returned an insecure URL.');

        await sock.sendMessage(chatId, {
            image: { url: parsedUrl.toString() },
            caption: `🎌 ${DONIX_FOOTER}`
        }, { quoted: message });
    } catch (error) {
        console.error(`${command} command error:`, error);
        await sock.sendMessage(chatId, {
            text: '❌ Could not fetch a safe anime image right now.'
        }, { quoted: message });
    }
}

async function jawadFunAnimeCommand(sock, chatId, message, command, options = {}) {
    const normalized = String(command || getCommandText(message).trim().split(/\s+/, 1)[0])
        .toLowerCase();
    if (normalized === '.ranime' || normalized === '.randomanime'
        || ['.waifu', '.imgwaifu', '.neko', '.imgneko', '.megumin', '.imgmegumin',
            '.maid', '.imgmaid', '.awoo', '.imgawoo'].includes(normalized)) {
        const canonical = {
            '.randomanime': '.ranime',
            '.imgwaifu': '.waifu',
            '.imgneko': '.neko',
            '.imgmegumin': '.megumin',
            '.imgmaid': '.maid',
            '.imgawoo': '.awoo'
        }[normalized] || normalized;
        await sendAnimeCommand(sock, chatId, message, canonical, options);
        return;
    }

    const canonical = {
        '.valentines': '.valentine',
        '.valentinesday': '.valentine',
        '.pickupline': '.pickup',
        '.pickuplines': '.pickup',
        '.lines': '.pickup',
        '.joke': '.jokes',
        '.quote': '.quotes'
    }[normalized] || normalized;
    await sendFunCommand(sock, chatId, message, canonical);
}

module.exports = jawadFunAnimeCommand;
