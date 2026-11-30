const fs = require('node:fs');
const path = require('node:path');
const dotenv = require('dotenv');
const { getAuthToken } = require('@heyputer/puter.js/src/init.cjs');

const envPath = path.join(__dirname, '..', '.env');

function savePuterAuthToken(token, filePath = envPath) {
    if (typeof token !== 'string' || !token.trim() || /[\r\n]/.test(token)) {
        throw new TypeError('Puter returned an empty authentication token.');
    }

    const existing = fs.existsSync(filePath) ? fs.readFileSync(filePath, 'utf8') : '';
    const escapedToken = token.trim().replace(/\\/g, '\\\\').replace(/"/g, '\\"');
    const entry = `PUTER_AUTH_TOKEN="${escapedToken}"`;
    const tokenLine = /^\s*(?:export\s+)?PUTER_AUTH_TOKEN\s*=.*$/m;
    const updated = tokenLine.test(existing)
        ? existing.replace(tokenLine, entry)
        : `${existing}${existing && !existing.endsWith('\n') ? '\n' : ''}${entry}\n`;

    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, updated, { mode: 0o600 });
    try {
        fs.chmodSync(filePath, 0o600);
    } catch (error) {
        if (process.platform !== 'win32') throw error;
    }
}

async function setupPuterAuth(options = {}) {
    const targetPath = options.filePath || envPath;
    const existing = fs.existsSync(targetPath)
        ? dotenv.parse(fs.readFileSync(targetPath, 'utf8'))
        : {};
    if (existing.PUTER_AUTH_TOKEN) {
        throw new Error('PUTER_AUTH_TOKEN is already set in .env. Remove it first if you need to sign in again.');
    }

    const authenticate = options.getAuthToken || getAuthToken;
    const token = await authenticate();
    savePuterAuthToken(token, targetPath);
}

if (require.main === module) {
    console.log('Opening Puter sign-in in your browser. Sign in to your Puter account to finish setup.');
    setupPuterAuth().then(() => {
        console.log('Puter authentication saved to .env. Restart the bot to use ChatGPT commands.');
    }).catch(error => {
        console.error('Puter authentication setup failed:', error.message);
        process.exitCode = 1;
    });
}

module.exports = { savePuterAuthToken, setupPuterAuth };
