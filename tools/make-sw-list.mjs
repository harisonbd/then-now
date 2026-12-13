// Writes the service worker's file list (sw-files.js) and a version from the file contents,
// so a changed file gives a new cache. Run after any change: D:\dev\node-v24.21.0-win-x64\node.exe tools/make-sw-list.mjs
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const roots = ['index.html', 'manifest.webmanifest', 'css', 'js', 'data', 'photos', 'icons'];
const files = [];
async function walk(p) {
  try { for (const e of await readdir(p, { withFileTypes: true })) await walk(`${p}/${e.name}`); }
  catch (err) { if (err.code === 'ENOTDIR') files.push(p); else throw err; }
}
for (const r of roots) await walk(r);
// Only photos that are in the pack (a cropped photo that was dropped stays out of the offline copy).
const ids = new Set(JSON.parse(await readFile('data/photos.json', 'utf8')).map(p => String(p.id)));
const kept = files.filter(f => !f.startsWith('photos/') || ids.has(f.split('/').pop().replace(/\.jpg$/, '')));
files.length = 0; files.push(...kept);
files.sort();
const h = createHash('sha256');
for (const f of files) h.update(f).update(await readFile(f));
const list = ['./', ...files.map(f => './' + f)];
await writeFile('sw-files.js', `// Made by tools/make-sw-list.mjs. Do not edit by hand.\nself.VERSION = '${h.digest('hex').slice(0, 10)}';\nself.FILES = ${JSON.stringify(list, null, 0)};\n`);
console.log(list.length, 'files in the offline list');
