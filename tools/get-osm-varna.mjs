// One-time OpenStreetMap download for the Varna centre (one Overpass query). Data © OpenStreetMap contributors, ODbL.
// Saves data/streets-varna.json (named street lines, same shape as data/streets.json)
// and pack/varna-landmarks.json (named buildings and monuments, used by hand to place the photos).
// Run: D:\dev\node-v24.21.0-win-x64\node.exe tools/get-osm-varna.mjs
import { writeFile } from 'node:fs/promises';

const bbox = '43.1960,27.8990,43.2115,27.9300'; // south, west, north, east: station to Sea Garden, cathedral to port
const q = `[out:json][timeout:60];
(way[highway][name](${bbox});)->.s; .s out geom;
(nwr[amenity~"theatre|place_of_worship"][name](${bbox}); nwr[historic~"memorial|monument"][name](${bbox});
 nwr[tourism~"artwork|attraction"][name](${bbox}); nwr[railway=station](${bbox}); nwr[building=train_station](${bbox}); nwr[leisure=park][name](${bbox});
 nwr[place=square][name](${bbox}); way[highway=pedestrian][area=yes][name](${bbox}););
out center tags;`;
let res;
for (let i = 0; i < 3; i++) { // the server is sometimes busy: wait and try again, at most 3 times
  res = await fetch('https://overpass-api.de/api/interpreter', {
    method: 'POST',
    headers: { 'User-Agent': 'then-now pack build (one-time, personal)', 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'data=' + encodeURIComponent(q)
  });
  if (res.ok) break;
  console.log('Overpass', res.status, '- waiting 30 s');
  await new Promise(r => setTimeout(r, 30000));
}
if (!res.ok) throw new Error('Overpass ' + res.status);
const j = await res.json();
const r6 = x => Math.round(x * 1e6) / 1e6;
const streets = j.elements.filter(e => e.type === 'way' && e.geometry && e.tags?.highway && e.tags?.name)
  .map(e => ({ n: e.tags.name, h: e.tags.highway, p: e.geometry.map(g => [r6(g.lon), r6(g.lat)]) }));
const marks = j.elements.filter(e => !e.geometry && (e.center || e.lat))
  .map(e => ({ n: e.tags?.name || e.tags?.['name:en'] || '', en: e.tags?.['name:en'] || '', kind: e.tags?.amenity || e.tags?.historic || e.tags?.tourism || e.tags?.railway || e.tags?.building || e.tags?.leisure || e.tags?.place || '',
    lat: r6(e.center?.lat ?? e.lat), lon: r6(e.center?.lon ?? e.lon) }));
await writeFile('data/streets-varna.json', JSON.stringify(streets));
await writeFile('pack/varna-landmarks.json', JSON.stringify(marks, null, 1));
console.log(streets.length, 'street ways,', marks.length, 'landmarks');
