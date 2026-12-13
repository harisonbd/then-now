// One-time download of named street lines for the pack area from OpenStreetMap (Overpass API).
// Data © OpenStreetMap contributors, ODbL. Saves data/streets.json: [{n: name, p: [[lon, lat], ...]}, ...]
// Run: D:\dev\node-v24.21.0-win-x64\node.exe tools/get-streets.mjs
import { writeFile, mkdir } from 'node:fs/promises';

const bbox = '48.2080,16.3605,48.2165,16.3770'; // south, west, north, east: Freyung to Hoher Markt / Sterngasse
const q = `[out:json][timeout:60];way[highway][name](${bbox});out geom;`;
const res = await fetch('https://overpass-api.de/api/interpreter', {
  method: 'POST',
  headers: { 'User-Agent': 'then-now pack build (one-time, personal)', 'Content-Type': 'application/x-www-form-urlencoded' },
  body: 'data=' + encodeURIComponent(q)
});
if (!res.ok) throw new Error('Overpass ' + res.status);
const j = await res.json();
const r6 = x => Math.round(x * 1e6) / 1e6;
const out = j.elements.filter(e => e.geometry && e.tags?.name)
  .map(e => ({ n: e.tags.name, h: e.tags.highway, p: e.geometry.map(g => [r6(g.lon), r6(g.lat)]) }));
await mkdir('data', { recursive: true });
await writeFile('data/streets.json', JSON.stringify(out));
console.log(out.length, 'ways,', new Set(out.map(w => w.n)).size, 'street names');
