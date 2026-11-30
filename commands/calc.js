const unitAliases = {
    m: 1, meter: 1, meters: 1, metre: 1, metres: 1,
    km: 1000, kilometer: 1000, kilometers: 1000, kilometre: 1000, kilometres: 1000,
    cm: 0.01, centimeter: 0.01, centimeters: 0.01,
    mm: 0.001, millimeter: 0.001, millimeters: 0.001,
    mi: 1609.344, mile: 1609.344, miles: 1609.344,
    yd: 0.9144, yard: 0.9144, yards: 0.9144,
    ft: 0.3048, foot: 0.3048, feet: 0.3048,
    inch: 0.0254, inches: 0.0254, '"': 0.0254,
    nmile: 1852, nauticalmile: 1852,
    s: 1, sec: 1, second: 1, seconds: 1,
    ms: 0.001, millisecond: 0.001, milliseconds: 0.001,
    min: 60, minute: 60, minutes: 60,
    h: 3600, hr: 3600, hour: 3600, hours: 3600,
    day: 86400, days: 86400, week: 604800, weeks: 604800,
    g: 1, gram: 1, grams: 1, kg: 1000, kilogram: 1000, kilograms: 1000,
    mg: 0.001, milligram: 0.001, milligrams: 0.001,
    lb: 453.59237, lbs: 453.59237, pound: 453.59237, pounds: 453.59237,
    oz: 28.349523125, ounce: 28.349523125, ounces: 28.349523125,
    b: 1, bit: 1, bits: 1,
    byte: 8, bytes: 8, kb: 8192, mb: 8388608, gb: 8589934592, tb: 8796093022208,
    l: 1, liter: 1, liters: 1, litre: 1, litres: 1,
    ml: 0.001, milliliter: 0.001, milliliters: 0.001,
    gal: 3.785411784, gallon: 3.785411784, gallons: 3.785411784,
    celsius: 1, celcius: 1, centigrade: 1
};

function formatNumber(value) {
    if (!Number.isFinite(value)) throw new Error('Result is not finite');
    if (Object.is(value, -0)) value = 0;
    if (Number.isInteger(value) && Math.abs(value) < 1e21) return value.toString();
    return Number(value.toPrecision(12)).toString();
}

function factorial(n) {
    if (!Number.isInteger(n) || n < 0) throw new Error('Factorial requires a non-negative integer');
    if (n > 170) throw new Error('Factorial is too large (maximum 170)');
    let result = 1;
    for (let i = 2; i <= n; i++) result *= i;
    return result;
}

function gcd(a, b) {
    a = Math.abs(Math.trunc(a)); b = Math.abs(Math.trunc(b));
    while (b) [a, b] = [b, a % b];
    return a;
}

function lcm(a, b) {
    if (a === 0 || b === 0) return 0;
    return Math.abs(Math.trunc(a / gcd(a, b) * b));
}

function tokenize(input) {
    const tokens = [];
    let i = 0;
    const text = input.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/²/g, '^2').replace(/³/g, '^3');
    while (i < text.length) {
        if (/\s/.test(text[i])) { i++; continue; }
        if (text.startsWith('**', i) || text.startsWith('//', i)) {
            tokens.push({ type: 'operator', value: text.slice(i, i + 2) }); i += 2; continue;
        }
        if ('+-*/%^!(),'.includes(text[i])) {
            tokens.push({ type: text[i] === ',' ? 'comma' : text[i] === '(' || text[i] === ')' ? 'paren' : 'operator', value: text[i] }); i++; continue;
        }
        if (/^0[xX][0-9a-fA-F]+/.test(text.slice(i))) {
            const match = text.slice(i).match(/^0[xX][0-9a-fA-F]+/);
            tokens.push({ type: 'number', value: parseInt(match[0], 16) }); i += match[0].length; continue;
        }
        if (/^0[bB][01]+/.test(text.slice(i))) {
            const match = text.slice(i).match(/^0[bB][01]+/);
            tokens.push({ type: 'number', value: parseInt(match[0].slice(2), 2) }); i += match[0].length; continue;
        }
        if (/^0[oO][0-7]+/.test(text.slice(i))) {
            const match = text.slice(i).match(/^0[oO][0-7]+/);
            tokens.push({ type: 'number', value: parseInt(match[0].slice(2), 8) }); i += match[0].length; continue;
        }
        const number = text.slice(i).match(/^(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/);
        if (number) {
            tokens.push({ type: 'number', value: Number(number[0]) }); i += number[0].length; continue;
        }
        const identifier = text.slice(i).match(/^[A-Za-z_π]+/);
        if (identifier) {
            tokens.push({ type: 'identifier', value: identifier[0].toLowerCase() }); i += identifier[0].length; continue;
        }
        throw new Error(`Unexpected character: ${text[i]}`);
    }
    tokens.push({ type: 'eof', value: '' });
    return tokens;
}

function evaluateExpression(expression) {
    const tokens = tokenize(expression);
    let position = 0;
    const constants = { pi: Math.PI, π: Math.PI, e: Math.E, phi: (1 + Math.sqrt(5)) / 2, tau: Math.PI * 2 };

    function peek() { return tokens[position]; }
    function consume() { return tokens[position++]; }
    function match(value) { if (peek().value === value) { consume(); return true; } return false; }

    const functions = {
        abs: v => Math.abs(v),
        sqrt: v => { if (v < 0) throw new Error('Square root requires a non-negative number'); return Math.sqrt(v); },
        cbrt: v => Math.cbrt(v),
        exp: v => Math.exp(v),
        ln: v => Math.log(v),
        log: v => Math.log10(v),
        log10: v => Math.log10(v),
        log2: v => Math.log2(v),
        sin: v => Math.sin(v),
        cos: v => Math.cos(v),
        tan: v => Math.tan(v),
        sind: v => Math.sin(v * Math.PI / 180),
        cosd: v => Math.cos(v * Math.PI / 180),
        tand: v => Math.tan(v * Math.PI / 180),
        asin: v => Math.asin(v),
        acos: v => Math.acos(v),
        atan: v => Math.atan(v),
        asind: v => Math.asin(v) * 180 / Math.PI,
        acosd: v => Math.acos(v) * 180 / Math.PI,
        atand: v => Math.atan(v) * 180 / Math.PI,
        sinh: v => Math.sinh(v), cosh: v => Math.cosh(v), tanh: v => Math.tanh(v),
        floor: v => Math.floor(v), ceil: v => Math.ceil(v), round: v => Math.round(v), trunc: v => Math.trunc(v),
        sign: v => Math.sign(v), fact: factorial, factorial,
        deg: v => v * 180 / Math.PI, rad: v => v * Math.PI / 180,
        gcd: (a, b) => gcd(a, b), lcm: (a, b) => lcm(a, b),
        min: (...v) => Math.min(...v), max: (...v) => Math.max(...v),
        avg: (...v) => v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0,
        sum: (...v) => v.reduce((a, b) => a + b, 0),
        perm: (n, r) => factorial(n) / factorial(n - r),
        comb: (n, r) => factorial(n) / (factorial(r) * factorial(n - r)),
        npr: (n, r) => factorial(n) / factorial(n - r),
        ncr: (n, r) => factorial(n) / (factorial(r) * factorial(n - r)),
        random: () => Math.random(),
        randomint: (a, b) => Math.floor(Math.random() * (Math.floor(b) - Math.floor(a) + 1)) + Math.floor(a),
        isprime: v => isPrime(v),
        prime: v => isPrime(v) ? 1 : 0
    };

    function parsePrimary() {
        if (peek().type === 'number') return consume().value;
        if (peek().type === 'identifier') {
            const name = consume().value;
            if (match('(')) {
                const args = [];
                if (!match(')')) {
                    args.push(parseAdd());
                    while (match(',')) args.push(parseAdd());
                    if (!match(')')) throw new Error('Missing closing parenthesis');
                }
                if (!functions[name]) throw new Error(`Unknown function: ${name}`);
                return functions[name](...args);
            }
            if (Object.prototype.hasOwnProperty.call(constants, name)) return constants[name];
            throw new Error(`Unknown constant or function: ${name}`);
        }
        if (match('(')) {
            const value = parseAdd();
            if (!match(')')) throw new Error('Missing closing parenthesis');
            return value;
        }
        throw new Error(`Expected a number near "${peek().value}"`);
    }

    function parsePostfix() {
        let value = parsePrimary();
        while (match('!')) value = factorial(value);
        return value;
    }

    function parsePower() {
        const left = parsePostfix();
        if (match('^') || match('**')) {
            const right = parseUnary();
            return Math.pow(left, right);
        }
        return left;
    }

    function parseUnary() {
        if (match('+')) return parseUnary();
        if (match('-')) return -parseUnary();
        return parsePower();
    }

    function parseMul() {
        let value = parseUnary();
        while (true) {
            if (match('//')) value = Math.trunc(value / parseUnary());
            else if (match('*') || match('×') || match('**')) value *= parseUnary();
            else if (match('/')) value /= parseUnary();
            else if (match('%')) value %= parseUnary();
            else if (peek().type === 'number' || peek().type === 'identifier' || peek().value === '(') value *= parseUnary();
            else break;
        }
        return value;
    }

    function parseAdd() {
        let value = parseMul();
        while (true) {
            if (match('+')) value += parseMul();
            else if (match('-')) value -= parseMul();
            else break;
        }
        return value;
    }

    const result = parseAdd();
    if (peek().type !== 'eof') throw new Error(`Unexpected token: ${peek().value}`);
    return result;
}

function isPrime(value) {
    if (!Number.isInteger(value) || value < 2) return false;
    if (value === 2) return true;
    if (value % 2 === 0) return false;
    for (let i = 3; i * i <= value; i += 2) if (value % i === 0) return false;
    return true;
}

function convertTemperature(value, from, to) {
    const normalize = { celsius: 'c', c: 'c', celcius: 'c', centigrade: 'c', f: 'f', fahrenheit: 'f', k: 'k', kelvin: 'k' };
    const a = normalize[from.toLowerCase()], b = normalize[to.toLowerCase()];
    if (!a || !b) return null;
    let c = a === 'f' ? (value - 32) * 5 / 9 : a === 'k' ? value - 273.15 : value;
    return b === 'f' ? c * 9 / 5 + 32 : b === 'k' ? c + 273.15 : c;
}

function convertUnits(value, from, to) {
    const temperature = convertTemperature(value, from, to);
    if (temperature !== null) return temperature;
    const a = unitAliases[from.toLowerCase()], b = unitAliases[to.toLowerCase()];
    if (a === undefined || b === undefined) throw new Error(`Unknown unit: ${a === undefined ? from : to}`);
    return value * a / b;
}

function parseBaseValue(text) {
    const normalized = text.trim();
    if (/^0x/i.test(normalized)) return parseInt(normalized, 16);
    if (/^0b/i.test(normalized)) return parseInt(normalized.slice(2), 2);
    if (/^0o/i.test(normalized)) return parseInt(normalized.slice(2), 8);
    return Number(normalized);
}

function baseOutput(value, base) {
    if (!Number.isInteger(value)) throw new Error('Base conversion requires an integer');
    if (base === 'bin' || base === 'binary') return value.toString(2);
    if (base === 'oct' || base === 'octal') return value.toString(8);
    if (base === 'dec' || base === 'decimal') return value.toString(10);
    if (base === 'hex' || base === 'hexadecimal') return value.toString(16).toUpperCase();
    throw new Error('Supported bases: bin, oct, dec, hex');
}

async function calcCommand(sock, chatId, message, input = '') {
    const text = String(input || '').trim();
    if (!text) {
        await sock.sendMessage(chatId, { text: [
            '🧮 *Calculator',
            '',
            'Usage: `.calc <expression>`',
            'Examples:',
            '• `.calc 25 * (4 + 6)`',
            '• `.calc sqrt(144) + 5^2`',
            '• `.calc sin(pi/2)`, `.calc sind(30)`',
            '• `.calc log10(1000) + ln(e)`',
            '• `.calc 20!`, `.calc comb(10,3)`',
            '• `.calc avg(10,20,30)`',
            '',
            'Conversions:',
            '• `.calc convert 10 km mi`',
            '• `.calc 100 celsius fahrenheit`',
            '• `.calc base 255 hex`',
            '',
            'Functions: abs, sqrt, cbrt, exp, ln, log, trig/hyperbolic, round, floor, ceil, factorial, perm, comb, gcd, lcm, sum, avg, min, max, random, isprime',
            'Constants: pi, e, phi, tau'
        ].join('\n') }, { quoted: message });
        return;
    }

    try {
        let output;
        const parts = text.split(/\s+/);
        if (parts[0].toLowerCase() === 'base') {
            if (parts.length < 3) throw new Error('Usage: .calc base <number> <bin|oct|dec|hex>');
            output = baseOutput(parseBaseValue(parts.slice(1, -1).join('')), parts.at(-1).toLowerCase());
        } else if (parts[0].toLowerCase() === 'convert') {
            if (parts.length !== 4) throw new Error('Usage: .calc convert <value> <from-unit> <to-unit>');
            output = formatNumber(convertUnits(Number(parts[1]), parts[2], parts[3]));
        } else {
            const unitMatch = text.match(/^(-?(?:\d+(?:\.\d*)?|\.\d+))\s+([a-zA-Z]+|")\s+(?:to\s+)?([a-zA-Z]+|")$/);
            if (unitMatch) {
                output = formatNumber(convertUnits(Number(unitMatch[1]), unitMatch[2], unitMatch[3]));
            } else {
                output = formatNumber(evaluateExpression(text));
            }
        }
        await sock.sendMessage(chatId, { text: `🧮 *Result:* ${output}` }, { quoted: message });
    } catch (error) {
        await sock.sendMessage(chatId, { text: `❌ Calculator error: ${error.message}\n\nUse .calc for help.` }, { quoted: message });
    }
}

module.exports = calcCommand;
module.exports.calcCommand = calcCommand;
module.exports.evaluateExpression = evaluateExpression;
module.exports.convertUnits = convertUnits;
module.exports.formatNumber = formatNumber;
