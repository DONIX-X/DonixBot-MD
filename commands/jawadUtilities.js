const axios = require('axios');

const FOOTER = '> *_Donix Bot MD_*';

function commandArgs(message, command) {
    const text = message?.message?.conversation
        || message?.message?.extendedTextMessage?.text
        || '';
    return text.slice(command.length).trim();
}

function calculate(expression) {
    if (!expression || expression.length > 200) throw new Error('Provide a short arithmetic expression.');
    const tokens = expression.match(/\d+(?:\.\d+)?|[()+\-*/%^]/g) || [];
    if (tokens.join('') !== expression.replace(/\s+/g, '')) throw new Error('Only numbers and basic arithmetic operators are supported.');
    let position = 0;

    function primary() {
        const token = tokens[position++];
        if (token === '(') {
            const value = addSub();
            if (tokens[position++] !== ')') throw new Error('Missing closing parenthesis.');
            return value;
        }
        if (token === '+' || token === '-') {
            const value = primary();
            return token === '-' ? -value : value;
        }
        const value = Number(token);
        if (!Number.isFinite(value)) throw new Error('Invalid number.');
        return value;
    }

    function power() {
        const base = primary();
        if (tokens[position] === '^') {
            position++;
            return base ** power();
        }
        return base;
    }

    function multiplyDivide() {
        let value = power();
        while (['*', '/', '%'].includes(tokens[position])) {
            const operator = tokens[position++];
            const right = power();
            if ((operator === '/' || operator === '%') && right === 0) {
                throw new Error('Cannot divide by zero.');
            }
            if (operator === '*') value *= right;
            else if (operator === '/') value /= right;
            else value %= right;
        }
        return value;
    }

    function addSub() {
        let value = multiplyDivide();
        while (tokens[position] === '+' || tokens[position] === '-') {
            const operator = tokens[position++];
            const right = multiplyDivide();
            value = operator === '+' ? value + right : value - right;
        }
        return value;
    }

    const result = addSub();
    if (position !== tokens.length || !Number.isFinite(result)) {
        throw new Error('Invalid arithmetic expression.');
    }
    return result;
}

function toFancyText(text) {
    return [...text].map(character => {
        if (character >= 'A' && character <= 'Z') {
            return String.fromCodePoint(0x1D5D4 + character.charCodeAt(0) - 65);
        }
        if (character >= 'a' && character <= 'z') {
            return String.fromCodePoint(0x1D5EE + character.charCodeAt(0) - 97);
        }
        if (character >= '0' && character <= '9') {
            return String.fromCodePoint(0x1D7EC + character.charCodeAt(0) - 48);
        }
        return character;
    }).join('');
}

async function jawadUtilityCommand(sock, chatId, message, command, options = {}) {
    const args = commandArgs(message, command);
    const get = options.get || axios.get;

    try {
        if (command === '.calc' || ['.calculator', '.calculate'].includes(command)) {
            const result = calculate(args);
            await sock.sendMessage(chatId, { text: `🧮 ${result}\n${FOOTER}` }, { quoted: message });
            return;
        }

        if (command === '.reverse') {
            if (!args) throw new Error('Usage: .reverse <text>');
            await sock.sendMessage(chatId, {
                text: `${[...args].reverse().join('')}\n${FOOTER}`
            }, { quoted: message });
            return;
        }

        if (['.ebinary', '.encodebin'].includes(command)) {
            if (!args) throw new Error('Usage: .ebinary <text>');
            const encoded = [...Buffer.from(args, 'utf8')]
                .map(byte => byte.toString(2).padStart(8, '0'))
                .join(' ');
            await sock.sendMessage(chatId, { text: `${encoded}\n${FOOTER}` }, { quoted: message });
            return;
        }

        if (['.dbinary', '.decodebin'].includes(command)) {
            if (!args || !/^[01\s]+$/.test(args)) throw new Error('Provide binary digits separated into 8-bit bytes.');
            const bytes = args.trim().split(/\s+/);
            if (bytes.some(byte => byte.length !== 8)) throw new Error('Each binary byte must contain exactly 8 digits.');
            await sock.sendMessage(chatId, {
                text: `${Buffer.from(bytes.map(byte => parseInt(byte, 2))).toString('utf8')}\n${FOOTER}`
            }, { quoted: message });
            return;
        }

        if (['.ebase', '.encodebase'].includes(command)) {
            if (!args) throw new Error('Usage: .ebase <text>');
            await sock.sendMessage(chatId, {
                text: `${Buffer.from(args, 'utf8').toString('base64')}\n${FOOTER}`
            }, { quoted: message });
            return;
        }

        if (['.dbase', '.decodebase'].includes(command)) {
            if (!args || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(args)) {
                throw new Error('Provide valid Base64 text.');
            }
            await sock.sendMessage(chatId, {
                text: `${Buffer.from(args, 'base64').toString('utf8')}\n${FOOTER}`
            }, { quoted: message });
            return;
        }

        if (command.startsWith('.fancy')) {
            if (!args) throw new Error('Usage: .fancy <text>');
            await sock.sendMessage(chatId, {
                text: `${toFancyText(args)}\n${FOOTER}`
            }, { quoted: message });
            return;
        }

        if (['.tinyurl', '.tiny', '.shorturl', '.cleanuri', '.isgd', '.vgd', '.tnyim',
            '.kutt', '.rebrandly', '.vurl', '.adfoc', '.dxyz', '.ssur'].includes(command)) {
            let url;
            try {
                url = new URL(args);
            } catch {
                throw new Error(`Usage: ${command} https://example.com`);
            }
            if (!['http:', 'https:'].includes(url.protocol)) {
                throw new Error('Only HTTP and HTTPS links can be shortened.');
            }
            const response = await get('https://is.gd/create.php', {
                params: { format: 'json', url: url.toString() },
                timeout: 15000
            });
            const shortUrl = response.data?.shorturl;
            if (typeof shortUrl !== 'string' || !shortUrl.startsWith('https://')) {
                throw new Error(response.data?.errormessage || 'The URL shortener returned no link.');
            }
            await sock.sendMessage(chatId, { text: `${shortUrl}\n${FOOTER}` }, { quoted: message });
            return;
        }

        if (['.currencyconvert', '.currency', '.convertmoney'].includes(command)) {
            const match = args.match(/^(\d+(?:\.\d+)?)\s+([A-Za-z]{3})\s+([A-Za-z]{3})$/);
            if (!match) throw new Error('Usage: .currencyconvert <amount> <from> <to>, e.g. .currencyconvert 10 USD EUR');
            const [, amount, from, to] = match;
            const response = await get(`https://api.frankfurter.app/latest?amount=${amount}&from=${from.toUpperCase()}&to=${to.toUpperCase()}`, {
                timeout: 15000
            });
            const converted = response.data?.rates?.[to.toUpperCase()];
            if (!Number.isFinite(converted)) throw new Error('Currency conversion returned no result.');
            await sock.sendMessage(chatId, {
                text: `${amount} ${from.toUpperCase()} = ${converted} ${to.toUpperCase()}\n${FOOTER}`
            }, { quoted: message });
            return;
        }

        if (['.bible', '.bble', '.verse', '.bibble'].includes(command)) {
            if (!args) throw new Error('Usage: .bible <book chapter:verse>');
            const response = await get(`https://bible-api.com/${encodeURIComponent(args)}`, { timeout: 15000 });
            const verse = response.data?.text?.trim();
            if (!verse) throw new Error('No verse was returned for that reference.');
            await sock.sendMessage(chatId, {
                text: `${response.data.reference || args}\n\n${verse}\n\n${FOOTER}`
            }, { quoted: message });
            return;
        }

        throw new Error('This utility is not available.');
    } catch (error) {
        console.error(`${command} utility error:`, error);
        await sock.sendMessage(chatId, {
            text: `❌ ${error.message || 'The command failed.'}`
        }, { quoted: message });
    }
}

module.exports = jawadUtilityCommand;
module.exports.calculate = calculate;
