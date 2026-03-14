import fs from 'fs';

let content = fs.readFileSync('src/server/scraper.ts', 'utf8');
content = content.replace(/\\\\s/g, '\\s');
content = content.replace(/\\\\d/g, '\\d');
fs.writeFileSync('src/server/scraper.ts', content);
