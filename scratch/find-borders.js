import fs from 'fs';

const files = ['src/styles/layout.css', 'src/styles/pages.css', 'src/styles/components.css'];

files.forEach(f => {
    const content = fs.readFileSync(f, 'utf8');
    // Simple CSS rule parser
    const regex = /([^{]+)\{([^}]+)\}/g;
    let match;
    console.log(`=== Borders in ${f} ===`);
    while ((match = regex.exec(content)) !== null) {
        const selector = match[1].trim();
        const declarations = match[2].trim();
        if (declarations.includes('border')) {
            // Find the specific border declaration
            const borderDecs = declarations.split(';').filter(d => d.includes('border')).map(d => d.trim());
            console.log(`Selector: ${selector}`);
            borderDecs.forEach(d => console.log(`  -> ${d}`));
        }
    }
});
