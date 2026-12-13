// Builds data/photos.json for the app: where each photographer stood (lat, lon) and which way they looked (heading).
// Inputs: pack/photos.json (museum data), pack/places.json (hand table), data/streets.json (OSM lines), photos/<id>.jpg sizes.
// Addresses: Stadt Wien address service (Datenquelle: Stadt Wien – data.wien.gv.at), cached in pack/geocode-cache.json,
// at most one request per 1.2 s. Run: D:\dev\node-v24.21.0-win-x64\node.exe tools/place-photos.mjs
import { readFile, writeFile } from 'node:fs/promises';
import { bearing, destination, distance, nearestOnLine } from '../js/geo.js';

const photos = JSON.parse(await readFile('pack/photos.json', 'utf8'));
const places = JSON.parse(await readFile('pack/places.json', 'utf8'));
const streets = JSON.parse(await readFile('data/streets.json', 'utf8'));
let cache = {};
try { cache = JSON.parse(await readFile('pack/geocode-cache.json', 'utf8')); } catch {}
const wait = ms => new Promise(r => setTimeout(r, ms));

async function geocode(q) {
  if (cache[q]) return cache[q];
  await wait(1200);
  const u = 'https://data.wien.gv.at/daten/OGDAddressService.svc/GetAddressInfo?crs=EPSG:4326&Address=' + encodeURIComponent(q);
  const j = await (await fetch(u, { headers: { 'User-Agent': 'then-now pack build (one-time, personal)' } })).json();
  const f = j.features?.find(f => f.properties?.Bezirk === '1') || j.features?.[0];
  if (!f) throw new Error('No address found: ' + q);
  const r = { lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0], street: f.properties.StreetName, kind: f.properties.Kategorie };
  cache[q] = r;
  return r;
}
const hasNumber = s => /\d/.test(s);
function onStreet(name, near) {
  let best = null;
  for (const w of streets) if (w.n === name) { const q = nearestOnLine(near, w.p); if (!best || q.d < best.d) best = q; }
  return best;
}
async function point(s, near) {
  if (!hasNumber(s)) { const q = onStreet(s, near); if (q) return q; }
  return geocode(s);
}
// Size of a JPEG: read the SOF marker.
function jpegSize(buf) {
  let i = 2;
  while (i < buf.length) {
    if (buf[i] !== 0xFF) { i++; continue; }
    const m = buf[i + 1], len = buf.readUInt16BE(i + 2);
    if (m >= 0xC0 && m <= 0xC3) return { h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7) };
    i += 2 + len;
  }
  throw new Error('no JPEG size');
}

const out = [];
for (const p of photos) {
  const pl = places[p.o];
  if (!pl) { console.log('no place for', p.o); continue; }
  const at = await geocode(pl.at);
  let spot, target, heading;
  if (pl.toward) target = await point(pl.toward, at);
  if (pl.from) spot = await point(pl.from, at);
  if (!spot) {
    const away = pl.heading != null ? pl.heading + 180 : bearing(target, at);
    spot = destination(at, away, pl.back ?? 15);
    // Photographer stands in the street: snap onto the line of the house's own street when it is close.
    const s = at.street && onStreet(at.street, spot);
    if (s && s.d < 20) spot = s;
  }
  heading = pl.heading != null ? pl.heading : bearing(spot, target);
  const size = jpegSize(await readFile(`photos/${p.o}.jpg`));
  const yr = (p.date.match(/\d{4}/) || [''])[0];
  out.push({ id: p.o, city: 'Wien', title: p.title, by: p.by, date: p.date, year: +yr,
    credit: `${p.by}, ${p.date} · Wien Museum, Inv.-Nr. ${p.inv}, CC0`,
    lat: +spot.lat.toFixed(6), lon: +spot.lon.toFixed(6), heading: Math.round(heading), w: size.w, h: size.h });
  console.log(String(p.o).padEnd(8), `${Math.round(distance(spot, at))} m from house, heading ${Math.round(heading)}`, p.title.slice(0, 60));
}

// Varna: photos from Wikimedia Commons (pack/varna.json), spots set by hand from OSM points (pack/places-varna.json).
const varna = JSON.parse(await readFile('pack/varna.json', 'utf8'));
const vplaces = JSON.parse(await readFile('pack/places-varna.json', 'utf8'));
const pt = a => ({ lat: a[0], lon: a[1] });
for (const p of varna) {
  const pl = vplaces[p.o];
  if (!pl) { console.log('no place for', p.o); continue; }
  const spot = Array.isArray(pl.spot) ? pt(pl.spot) : destination(pt(pl.spot.at), pl.spot.dir, pl.spot.m);
  const heading = pl.heading != null ? pl.heading : bearing(spot, pt(pl.look));
  const size = jpegSize(await readFile(`photos/${p.o}.jpg`));
  const yr = (p.date.match(/\d{4}/) || [''])[0];
  out.push({ id: p.o, city: 'Varna', title: p.title, by: p.by, date: p.date, year: +yr,
    credit: `${p.by}, ${p.date} · via Wikimedia Commons, ${p.lic}`,
    lat: +spot.lat.toFixed(6), lon: +spot.lon.toFixed(6), heading: Math.round(heading), w: size.w, h: size.h });
  console.log(String(p.o).padEnd(9), `heading ${Math.round(heading)}`, p.title);
}
await writeFile('pack/geocode-cache.json', JSON.stringify(cache, null, 1));
await writeFile('data/photos.json', JSON.stringify(out, null, 1));
console.log(out.length, 'photos placed');
