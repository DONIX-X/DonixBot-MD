const fs = require('fs');
const path = require('path');

const domutilsIndex = path.join(
    __dirname,
    '..',
    'node_modules',
    'domutils',
    'dist',
    'index.js'
);

if (fs.existsSync(domutilsIndex)) {
    const source = fs.readFileSync(domutilsIndex, 'utf8');
    if (!source.includes('export { isTag')) {
        fs.appendFileSync(
            domutilsIndex,
            '\nexport { isTag, isText } from "domhandler";\n'
        );
    }
}
