const fs = require('fs');
const path = require('path');

const settingsPath = path.join(__dirname, '..', 'data', 'alternateCommandOverrides.json');

const commandGroups = [
    {
        title: '🧠 AI CHAT',
        category: 'ai-chat',
        commands: [
            ['.ai', '.aichat', '.chatai'],
            ['.geminiai', '.geminiaichat', '.geminichat'],
            ['.gpt', '.chatgpt', '.chatgpt4', '.gptai', '.chatgptai'],
            ['.gpt4-o'],
            ['.lumin', '.luminai'],
            ['.wwdgpt'],
            ['.letme', '.letmegpt'],
            ['.simsimi', '.aimaimiai'],
            ['.blackbox', '.blackboxai', '.blackboxaichat', '.blackboxchat'],
            ['.imgscan', '.scanimg', '.imagescan', '.analyzeimg'],
            ['.claude', '.claudeai']
        ]
    },
    {
        title: '🎨 AI IMAGE',
        category: 'ai-image',
        commands: [
            ['.sd', '.stablediffusion'],
            ['.imagineai'],
            ['.fluxai', '.flux2', '.imagine2']
        ]
    },
    {
        title: '🎭 FUN',
        category: 'fun',
        commands: [
            ['.newyear'],
            ['.christmas'],
            ['.valentine', '.valentines', '.valentinesday'],
            ['.gfsday'],
            ['.bfsday'],
            ['.pickup', '.pickupline', '.pickuplines', '.lines'],
            ['.fathersday'],
            ['.mothersday'],
            ['.heartbreak'],
            ['.jokes', '.joke'],
            ['.halloween'],
            ['.motivation'],
            ['.love'],
            ['.gratitude'],
            ['.thankyou'],
            ['.advice'],
            ['.quotes', '.quote'],
            ['.cat'],
            ['.dog'],
            ['.fact'],
            ['.hack']
        ]
    },
    {
        title: '🎌 ANIME',
        category: 'anime',
        commands: [
            ['.ranime', '.randomanime'],
            ['.waifu', '.imgwaifu'],
            ['.neko', '.imgneko'],
            ['.megumin', '.imgmegumin'],
            ['.maid', '.imgmaid'],
            ['.awoo', '.imgawoo']
        ]
    },
    {
        title: '🧰 UTILITIES',
        category: 'utility',
        commands: [
            ['.calc', '.calculator', '.calculate'],
            ['.reverse'],
            ['.ebinary', '.encodebin'],
            ['.dbinary', '.decodebin'],
            ['.ebase', '.encodebase'],
            ['.dbase', '.decodebase'],
            ['.tinyurl', '.tiny'],
            ['.shorturl'],
            ['.cleanuri'],
            ['.isgd'],
            ['.vgd'],
            ['.tnyim'],
            ['.kutt'],
            ['.rebrandly'],
            ['.vurl'],
            ['.adfoc'],
            ['.dxyz'],
            ['.ssur'],
            ['.currencyconvert', '.currency', '.convertmoney'],
            ['.bible', '.bble', '.verse', '.bibble'],
            ['.fancy', ...Array.from({ length: 35 }, (_, index) => `.fancy${index + 1}`)]
        ]
    },
    {
        title: '🖼️ MEDIA TOOLS',
        category: 'media',
        commands: [
            ['.tts2', '.say', '.speak', '.say2', '.speak2'],
            ['.toimg', '.s2img', '.pic'],
            ['.vv2', '.antivv2', '.reveal2', '.rvo2', '.antiviewonce2', '.viewonce2'],
            ['.hd', '.hrd', '.hdr', '.tohd'],
            ['.hd2', '.hrd2', '.hdr2', '.tohd2', '.enhance2'],
            ['.fullss'],
            ['.ssphone', '.ssmobile'],
            ['.sspc', '.sscomp', '.sslaptop', '.sscomputer', '.fulllap'],
            ['.sstab', '.sstablet'],
            ['.url2', '.tourl2', '.geturl2'],
            ['.igs2'],
            ['.igsc2']
        ]
    },
    {
        title: '🔎 SEARCH',
        category: 'search',
        commands: [
            ['.wiki', '.wikipedia'],
            ['.define', '.dictionary'],
            ['.websearch', '.google', '.googleit', '.web'],
            ['.ytsearch', '.youtube']
        ]
    },
    {
        title: '👥 GROUP INFO',
        category: 'group-info',
        commands: [
            ['.groupinfo2', '.infogp2'],
            ['.admins2', '.listadmin2']
        ]
    },
    {
        title: '📥 DOWNLOADER ALIASES',
        category: 'downloader',
        commands: [
            ['.instagram2', '.igdl2', '.insta2'],
            ['.facebook2', '.fb2'],
            ['.tiktok2', '.ttdl2'],
            ['.song2', '.play2', '.ytmp3dl'],
            ['.video2', '.ytmp4dl'],
            ['.spotify2']
        ]
    },
    {
        title: '👑 OWNER TOOLS',
        category: 'owner',
        commands: [
            ['.afk2'],
            ['.setname2'],
            ['.setbio2'],
            ['.mypp2'],
            ['.settings2']
        ]
    },
    {
        title: '🔄 MEDIA CONVERSION',
        category: 'media-conversion',
        commands: [
            ['.toaudio', '.tomp3'],
            ['.toptt', '.tovoice'],
            ['.tovideo']
        ]
    }
];

const aliases = new Map();
for (const group of commandGroups) {
    for (const commandAliases of group.commands) {
        const canonical = commandAliases[0];
        for (const alias of commandAliases) aliases.set(alias, canonical);
    }
}

function readOverrides(filePath = settingsPath, strict = false) {
    try {
        const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
        if (!data || !data.overrides || typeof data.overrides !== 'object' || Array.isArray(data.overrides)) return {};
        return data.overrides;
    } catch (error) {
        if (error.code === 'ENOENT') return {};
        console.error(`Unable to read alternate command overrides from ${filePath}:`, error);
        if (strict) throw new Error(`Unable to read alternate command settings: ${error.message}`);
        return {};
    }
}

function normalize(command) {
    const value = String(command || '').trim().toLowerCase();
    return value.startsWith('.') ? value : `.${value}`;
}

function getAlternateCommand(command) {
    const normalized = normalize(command);
    const canonical = aliases.get(normalized);
    if (!canonical) return null;
    const group = commandGroups.find(item =>
        item.commands.some(commandAliases => commandAliases.includes(normalized))
    );
    return { alias: normalized, canonical, category: group?.category || null };
}

function isAlternateCommandEnabled(command, options = {}) {
    const entry = getAlternateCommand(command);
    if (!entry) return false;
    return readOverrides(options.filePath)[entry.canonical] === true;
}

function getDisabledAlternateCommands(options = {}) {
    const overrides = readOverrides(options.filePath);
    return [...new Set(aliases.values())]
        .filter(command => overrides[command] !== true)
        .sort();
}

function setAlternateCommandEnabled(command, enabled, options = {}) {
    const entry = getAlternateCommand(command);
    if (!entry) return { ok: false, reason: 'unknown' };
    if (typeof enabled !== 'boolean') throw new TypeError('Command enabled state must be a boolean.');

    const filePath = options.filePath || settingsPath;
    const overrides = readOverrides(filePath, true);
    const current = overrides[entry.canonical] === true;
    if (current === enabled) return { ok: true, changed: false, command: entry.canonical };

    if (enabled) overrides[entry.canonical] = true;
    else delete overrides[entry.canonical];

    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    const savedData = JSON.stringify({ overrides }, null, 2);
    const temporaryPath = `${filePath}.${process.pid}.tmp`;
    fs.writeFileSync(temporaryPath, savedData);
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    fs.renameSync(temporaryPath, filePath);
    return { ok: true, changed: true, command: entry.canonical };
}

module.exports = {
    commandGroups,
    getAlternateCommand,
    getDisabledAlternateCommands,
    isAlternateCommandEnabled,
    setAlternateCommandEnabled
};
