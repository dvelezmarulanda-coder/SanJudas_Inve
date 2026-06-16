import fs from 'fs';
const html = fs.readFileSync('index.html', 'utf8');

const lines = html.split('\n');
lines.forEach((line, index) => {
    const l = line.toLowerCase();
    if (l.includes('divider') || l.includes('separator') || l.includes('linea') || l.includes('line-') || l.includes('<hr')) {
        console.log(`Line ${index + 1}: ${line.trim()}`);
    }
});
