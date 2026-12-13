// One-time download of the Varna photos from Wikimedia Commons (at most 1600 px wide) to pack/originals/<o>.jpg.
// Polite: one file every 5 s, skips files already there. Run: D:\dev\node-v24.21.0-win-x64\node.exe tools/get-commons.mjs
import { readFile, writeFile, access, mkdir } from 'node:fs/promises';

const list = JSON.parse(await readFile('pack/varna.json', 'utf8'));
await mkdir('pack/originals', { recursive: true });
const wait = ms => new Promise(r => setTimeout(r, ms));
for (const p of list) {
  const out = `pack/originals/${p.o}.jpg`;
  try { await access(out); console.log('have', p.o); continue; } catch {}
  const u = 'https://commons.wikimedia.org/wiki/Special:FilePath/' + encodeURIComponent(p.file.replace(/ /g, '_')) + '?width=1600';
  const res = await fetch(u, { headers: { 'User-Agent': 'then-now photo pack (one-time, personal, non-commercial)' } });
  if (!res.ok) { console.log('FAIL', res.status, p.o); await wait(15000); continue; }
  const buf = Buffer.from(await res.arrayBuffer());
  await writeFile(out, buf);
  console.log('got', p.o, Math.round(buf.length / 1024), 'KB');
  await wait(5000);
}
