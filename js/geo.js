// Small geo helpers. Points are {lat, lon} in degrees. Distances in metres, bearings in degrees (0 = north, 90 = east).
const R = 6371008.8;
const rad = d => d * Math.PI / 180;
const deg = r => r * 180 / Math.PI;

export function distance(a, b) {
  const dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function bearing(a, b) {
  const y = Math.sin(rad(b.lon - a.lon)) * Math.cos(rad(b.lat));
  const x = Math.cos(rad(a.lat)) * Math.sin(rad(b.lat)) - Math.sin(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.cos(rad(b.lon - a.lon));
  return norm360(deg(Math.atan2(y, x)));
}

// Point reached from a, going m metres toward bearing b.
export function destination(a, b, m) {
  const d = m / R, t = rad(b), p1 = rad(a.lat), l1 = rad(a.lon);
  const p2 = Math.asin(Math.sin(p1) * Math.cos(d) + Math.cos(p1) * Math.sin(d) * Math.cos(t));
  const l2 = l1 + Math.atan2(Math.sin(t) * Math.sin(d) * Math.cos(p1), Math.cos(d) - Math.sin(p1) * Math.sin(p2));
  return { lat: deg(p2), lon: deg(l2) };
}

export const norm360 = x => ((x % 360) + 360) % 360;
// Signed smallest turn from heading h to target t, -180..180 (positive = turn right).
export const turn = (h, t) => { const d = norm360(t - h); return d > 180 ? d - 360 : d; };

// Compass direction from the phone's angles alpha, beta, gamma (W3C DeviceOrientation spec example).
// Phone held up: the direction the back camera faces. Phone flat: the direction its top edge points (plus screen rotation).
export function compassHeading(a, b, g, screenAngle = 0) {
  const r = Math.PI / 180, sa = Math.sin(a * r), ca = Math.cos(a * r), sb = Math.sin((b || 0) * r), sg = Math.sin((g || 0) * r), cg = Math.cos((g || 0) * r);
  const vx = -ca * sg - sa * sb * cg, vy = -sa * sg + ca * sb * cg;
  return Math.hypot(vx, vy) < 0.5 ? norm360(360 - a + screenAngle) : norm360(Math.atan2(vx, vy) / r);
}

// Local flat projection around a reference point (good for a few km): metres east (x) and north (y).
export function toXY(ref, p) {
  return { x: rad(p.lon - ref.lon) * R * Math.cos(rad(ref.lat)), y: rad(p.lat - ref.lat) * R };
}
export function fromXY(ref, q) {
  return { lat: ref.lat + deg(q.y / R), lon: ref.lon + deg(q.x / (R * Math.cos(rad(ref.lat)))) };
}

// Nearest point to p on a polyline given as [[lon, lat], ...]. Returns {lat, lon, d}.
export function nearestOnLine(p, line) {
  let best = null;
  for (let i = 0; i < line.length - 1; i++) {
    const a = toXY(p, { lon: line[i][0], lat: line[i][1] }), b = toXY(p, { lon: line[i + 1][0], lat: line[i + 1][1] });
    const dx = b.x - a.x, dy = b.y - a.y, L = dx * dx + dy * dy;
    const t = L ? Math.max(0, Math.min(1, -(a.x * dx + a.y * dy) / L)) : 0;
    const q = { x: a.x + t * dx, y: a.y + t * dy }, d = Math.hypot(q.x, q.y);
    if (!best || d < best.d) best = { ...fromXY(p, q), d };
  }
  return best;
}
