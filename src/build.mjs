import fs from 'node:fs';
import path from 'node:path';
const here = path.dirname(new URL(import.meta.url).pathname);
const root = path.resolve(here, '..');
const tpl = fs.readFileSync(path.join(here, 'template.html'), 'utf8');
const parts = ['app.js'];
const v2 = path.join(here, 'v2');
if (fs.existsSync(v2)) {
  for (const f of fs.readdirSync(v2).filter((f) => f.endsWith('.js')).sort()) parts.push('v2/' + f);
}
let app = '';
for (const p of parts) app += '\n/* ==== ' + p + ' ==== */\n' + fs.readFileSync(path.join(here, p), 'utf8');
// v2 modules must run inside the same closure, before the bundle closes
const close = app.lastIndexOf('})();');
if (close === -1) throw new Error('bundle tail not found');
app = app.slice(0, close) + '\n' + app.slice(close);
const out = tpl.replace('/*__APP__*/', () => app);
fs.writeFileSync(path.join(root, 'index.html'), out);
console.log('index.html', out.length, 'bytes; modules:', parts.join(', '));
