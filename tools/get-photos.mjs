// One-time download of the photo pack images from the Wien Museum (CC0 only).
// Reads pack/photos.json, saves pack/originals/<objectId>.jpg (not in git).
// Polite: one file at a time, 5 seconds apart, skips files that are already there.
// Run: D:\dev\node-v24.21.0-win-x64\node.exe tools/get-photos.mjs
import { readFile, writeFile, mkdir, access } from 'node:fs/promises';

const list = JSON.parse(await readFile('pack/photos.json', 'utf8'));
await mkdir('pack/originals', { recursive: true });
const wait = ms => new Promise(r => setTimeout(r, ms));

for (const p of list) {
  if (p.lic !== 'CC0') { console.log('skip (not CC0)', p.o); continue; }
  const file = `pack/originals/${p.o}.jpg`;
  try { await access(file); console.log('have', p.o); continue; } catch {}
  const url = `https://sammlung.wienmuseum.at/images/objects/${p.o}/${p.i}_full.jpg`;
  const res = await fetch(url, { headers: { 'User-Agent': 'then-now photo pack (one-time, personal, non-commercial)' } });
  if (!res.ok) { console.log('FAILED', res.status, p.o, url); break; }
  const buf = Buffer.from(await res.arrayBuffer());
  await writeFile(file, buf);
  console.log('saved', p.o, Math.round(buf.length / 1024) + ' KB');
  await wait(5000);
}
