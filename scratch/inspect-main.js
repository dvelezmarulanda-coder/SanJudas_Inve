import fs from 'fs';
const html = fs.readFileSync('index.html', 'utf8');

const startTag = '<main class="container">';
const endTag = '</main>';
const startIdx = html.indexOf(startTag);
const endIdx = html.indexOf(endTag, startIdx);

if (startIdx !== -1 && endIdx !== -1) {
    const mainInner = html.substring(startIdx + startTag.length, endIdx);
    
    // Find all direct children tags (tags that are not nested inside other direct children)
    // We can do a simple parse of tags at level 0 depth
    let depth = 0;
    let pos = 0;
    while (pos < mainInner.length) {
        const nextTagIdx = mainInner.indexOf('<', pos);
        if (nextTagIdx === -1) break;
        
        const endTagIdx = mainInner.indexOf('>', nextTagIdx);
        if (endTagIdx === -1) break;
        
        const tag = mainInner.substring(nextTagIdx, endTagIdx + 1);
        const isComment = tag.startsWith('<!--');
        const isClosing = tag.startsWith('</');
        const isSelfClosing = tag.endsWith('/>');
        const tagNameMatch = tag.match(/<([a-zA-Z0-9:-]+)/);
        const tagName = tagNameMatch ? tagNameMatch[1] : '';
        
        if (depth === 0 && !isClosing && !isComment) {
            console.log("Direct child tag:", tag.substring(0, 100));
        }
        
        if (!isComment) {
            if (isClosing) {
                depth--;
            } else if (!isSelfClosing) {
                // Check if it's a self-closing tag in HTML (like input, img, br, hr, etc.)
                const selfClosingTags = ['input', 'img', 'br', 'hr', 'meta', 'link'];
                if (!selfClosingTags.includes(tagName.toLowerCase())) {
                    depth++;
                }
            }
        }
        
        pos = endTagIdx + 1;
    }
}
