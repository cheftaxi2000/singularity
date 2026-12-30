// npm run stamp   after a change to the page's code or styles
// Browsers keep files from GitHub Pages for ten minutes. The stamp in index.html makes sure that old and new files never mix.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const at = n => fileURLToPath(new URL('../docs/' + n, import.meta.url)), files = ['style.css', 'text.js', 'globe.js', 'app.js'];
export const page = () => readFileSync(at('index.html'), 'utf8');
export const stamped = html => files.reduce((s, n) => s.replace(new RegExp(`"${n.replace('.', '\\.')}(\\?v=\\w+)?"`), `"${n}?v=${createHash('sha256').update(readFileSync(at(n))).digest('hex').slice(0, 8)}"`), html);
if (process.argv[1] === fileURLToPath(import.meta.url)) { writeFileSync(at('index.html'), stamped(page())); console.log(page().match(/[\w.]+\?v=\w+/g).join('\n')); }
