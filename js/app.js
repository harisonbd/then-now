import { distance, bearing, turn, norm360, toXY, fromXY, compassHeading } from './geo.js';
import { solve, apply, scaleShift, goodQuad, warp } from './homography.js';
import { savePair, listPairs, getPair, keepStorage } from './store.js';

const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const DEMO = new URLSearchParams(location.search).has('demo');
const S = { photos: [], streets: [], me: null, acc: null, head: null, gpsErr: '', cur: null, curXY: [], screen: 'list', stream: null };
const ARROW = '<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M50 8 L80 70 L50 56 L20 70 Z"/></svg>';
const NEAR = 15, FACE = 20; // "green": within 15 m and facing within 20 degrees

let toastT;
function toast(t) { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('on'), 2400); }
const loadImg = src => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// Keep getting a finger's moves even when it leaves the element. If the browser says no, go on without it.
const capture = (el, e) => { try { el.setPointerCapture(e.pointerId); } catch { /* not needed to work */ } };

// Text from the museum title, e.g. "1., Heidenschuß 1 - Blick von Freyung gegen Am Hof"
const parts = p => p.title.replace(/^\d+\.,\s*/, '').split(/\s+-\s*/);
const addr = p => parts(p)[0];
const viewText = p => parts(p).slice(1).join(' – ');
const credit = p => p.credit; // photographer, date, source, licence (made by tools/place-photos.mjs)
const DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const compassWord = d => DIRS[Math.round(norm360(d) / 45) % 8];
const fmtDist = m => m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1)} km`;
const byId = id => S.photos.find(p => String(p.id) === String(id)); // ids: numbers (Wien) or text (Varna)

// ---------- screens and the phone's back button
const SCREENS = ['list', 'guide', 'cam', 'align', 'compare', 'saved', 'about'];
function show(id, push = true) {
  if ((id === 'guide' || id === 'cam' || id === 'align') && !S.cur) id = 'list';
  if (id === 'compare' && !C.p) id = 'list';
  if (S.screen === 'cam' && id !== 'cam') stopCam();
  for (const s of SCREENS) $('#' + s).hidden = s !== id;
  S.screen = id;
  if (push === 'replace') history.replaceState({ id }, ''); else if (push) history.pushState({ id }, '');
  scrollTo(0, 0);
  if (id === 'list') { updateList(true); refreshCount(); }
  if (id === 'guide') drawGuide();
  if (id === 'cam') startCam();
  if (id === 'align') drawAlign();
  if (id === 'compare') renderCompare();
  if (id === 'saved') renderSaved();
}
history.replaceState({ id: 'list' }, '');
addEventListener('popstate', e => show(e.state?.id || 'list', false));
document.addEventListener('click', e => {
  if (e.target.closest('.back')) { history.back(); return; }
  const g = e.target.closest('[data-go]');
  if (g) show(g.dataset.go);
});

// ---------- position and compass
let pending = false; // one screen update per frame
function onPos(lat, lon, acc) { S.me = { lat, lon }; S.acc = acc; S.gpsErr = ''; tick(); }
let hx = 0, hy = 0;
function onHead(h) { // smooth the jumpy compass a little
  const r = h * Math.PI / 180;
  hx = hx * 0.75 + Math.sin(r) * 0.25; hy = hy * 0.75 + Math.cos(r) * 0.25;
  S.head = norm360(Math.atan2(hx, hy) * 180 / Math.PI); tick();
}
const screenAngle = () => screen.orientation?.angle ?? window.orientation ?? 0;
const headingFrom = (a, b, g) => compassHeading(a, b, g, screenAngle());
if (DEMO) { // ?demo = near Am Hof, Vienna; ?demo=varna = Nezavisimost Square, Varna
  if (new URLSearchParams(location.search).get('demo') === 'varna') onPos(43.20330, 27.91310, 5); else onPos(48.21105, 16.36805, 5);
  S.head = 90;
}
else {
  if ('geolocation' in navigator) navigator.geolocation.watchPosition(
    p => onPos(p.coords.latitude, p.coords.longitude, p.coords.accuracy),
    err => { S.gpsErr = err.code === 1 ? 'Location is blocked: allow it for this page.' : 'No GPS fix yet.'; tick(); },
    { enableHighAccuracy: true, maximumAge: 2000, timeout: 30000 });
  if ('ondeviceorientationabsolute' in window) addEventListener('deviceorientationabsolute', e => { if (e.alpha != null) onHead(headingFrom(e.alpha, e.beta, e.gamma)); });
  else addEventListener('deviceorientation', e => {
    if (e.webkitCompassHeading != null) onHead(e.webkitCompassHeading + screenAngle());
    else if (e.absolute && e.alpha != null) onHead(headingFrom(e.alpha, e.beta, e.gamma));
  });
}
function tick() {
  if (pending) return; pending = true;
  requestAnimationFrame(() => { pending = false; if (S.screen === 'list') updateList(); else if (S.screen === 'guide') drawGuide(); });
}
function statusText() {
  const g = S.me ? `GPS ±${Math.round(S.acc)} m` : (S.gpsErr || 'Waiting for GPS…');
  return (DEMO ? 'Demo mode · ' : '') + g + ' · ' + (S.head == null ? 'no compass reading' : 'compass on');
}

// ---------- 1. list of photos near me
let lastOrder = '';
function updateList(force) {
  $('#status').textContent = statusText();
  const rows = S.photos.map(p => ({ p, d: S.me ? distance(S.me, p) : null }));
  if (S.me) rows.sort((a, b) => a.d - b.d);
  const order = rows.map(r => r.p.id).join();
  if (force || order !== lastOrder) {
    lastOrder = order;
    $('#cards').innerHTML = rows.map(({ p }) => `<button class="card" data-id="${p.id}"><img src="photos/thumbs/${p.id}.jpg" alt="" loading="lazy"><span class="ct"><b>${esc(addr(p))}</b><small>${esc(viewText(p))}</small><small>${esc(p.date)} · ${esc(p.by)}</small></span><span class="cd"><span class="dist"></span>${ARROW}</span></button>`).join('');
  }
  for (const { p, d } of rows) {
    const el = document.querySelector(`.card[data-id="${p.id}"]`);
    if (!el) continue;
    el.querySelector('.dist').textContent = d == null ? '' : fmtDist(d);
    const svg = el.querySelector('svg');
    svg.style.visibility = S.me ? '' : 'hidden';
    if (S.me) svg.style.transform = `rotate(${turn(S.head ?? 0, bearing(S.me, p))}deg)`;
  }
}
$('#cards').addEventListener('click', e => { const c = e.target.closest('.card'); if (c) openGuide(c.dataset.id); });
async function refreshCount() {
  try { const n = (await listPairs()).length; $('#nSaved').textContent = n ? `(${n})` : ''; } catch { /* storage blocked */ }
}

// ---------- 2. guide to the spot
function openGuide(id) {
  const p = S.cur = byId(id);
  S.curXY = (S.streets[p.city] || []).map(w =>({ h: w.h, p: w.p.map(([lon, lat]) => toXY(p, { lat, lon })) }));
  $('#gTitle').textContent = addr(p);
  $('#gImg').src = `photos/thumbs/${p.id}.jpg`;
  $('#gAddr').textContent = addr(p);
  $('#gView').textContent = viewText(p);
  $('#gDir').textContent = `The photographer looked ${compassWord(p.heading)} (${p.heading}°)`;
  $('#gCredit').textContent = credit(p);
  show('guide');
}
function drawGuide() {
  const p = S.cur; if (!p) return;
  let rot = 0, say, sub = '', ok = false;
  if (!S.me) say = S.gpsErr || 'Waiting for GPS…';
  else {
    const d = distance(S.me, p), b = bearing(S.me, p);
    if (d > NEAR) {
      rot = S.head == null ? b : turn(S.head, b);
      say = `Walk ${fmtDist(d)}`;
      sub = S.head == null ? `toward ${compassWord(b)} (no compass: the arrow shows north as up)`
        : Math.abs(rot) < 25 ? 'straight ahead' : `turn ${rot > 0 ? 'right' : 'left'} about ${Math.round(Math.abs(rot))}°`;
    } else if (S.head == null) {
      rot = p.heading; say = 'You are at the spot';
      sub = `Face ${compassWord(p.heading)} (${p.heading}°). No compass reading.`;
    } else {
      rot = turn(S.head, p.heading); ok = Math.abs(rot) <= FACE;
      say = ok ? 'Right spot. Line up!' : `Turn ${rot > 0 ? 'right' : 'left'} ${Math.round(Math.abs(rot))}°`;
      sub = `About ${Math.round(d)} m from the spot`;
    }
    if (S.acc > 25) sub += ` · GPS ±${Math.round(S.acc)} m, not exact here`;
  }
  $('#arrowbox').classList.toggle('ok', ok);
  const a = $('#bigArrow'); a.style.transform = `rotate(${rot}deg)`; a.style.visibility = S.me ? '' : 'hidden';
  $('#say').textContent = say; $('#saySub').textContent = sub;
  drawMap();
}
function drawMap() {
  const c = $('#map'), p = S.cur, dpr = devicePixelRatio || 1, W = c.clientWidth, H = c.clientHeight;
  if (!W || !p) return;
  if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
  const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
  const me = S.me ? toXY(p, S.me) : null;
  const r = Math.max(60, me ? Math.hypot(me.x, me.y) * 0.65 : 0);
  const cx = me ? me.x / 2 : 0, cy = me ? me.y / 2 : 0, sc = Math.min(W, H) / 2 / r;
  const X = q => W / 2 + (q.x - cx) * sc, Y = q => H / 2 - (q.y - cy) * sc;
  c._back = (px, py) => fromXY(p, { x: (px - W / 2) / sc + cx, y: -(py - H / 2) / sc + cy }); // screen -> map, for demo taps
  g.lineCap = 'round'; g.lineJoin = 'round';
  const thin = new Set(['footway', 'steps', 'service', 'path', 'corridor', 'cycleway']);
  for (const w of S.curXY) {
    const small = thin.has(w.h);
    g.strokeStyle = small ? '#2a2a2a' : '#3c3c3c';
    g.lineWidth = small ? 1.5 : clamp(9 * sc, 2, 16);
    g.beginPath(); w.p.forEach((q, i) => i ? g.lineTo(X(q), Y(q)) : g.moveTo(X(q), Y(q))); g.stroke();
  }
  // photographer's spot and view cone
  const sx = X({ x: 0, y: 0 }), sy = Y({ x: 0, y: 0 }), a = (p.heading - 90) * Math.PI / 180, half = Math.PI / 6;
  g.fillStyle = 'rgba(141,184,255,.30)';
  g.beginPath(); g.moveTo(sx, sy); g.arc(sx, sy, Math.min(W, H) * 0.32, a - half, a + half); g.closePath(); g.fill();
  g.fillStyle = '#8db8ff'; g.beginPath(); g.arc(sx, sy, 7, 0, 7); g.fill();
  g.font = '13px system-ui, sans-serif'; g.fillStyle = '#cfe0ff'; g.fillText('photo spot', sx + 10, sy + 4);
  if (me) {
    const mx = X(me), my = Y(me);
    if (S.head != null) {
      const h = (S.head - 90) * Math.PI / 180;
      g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.moveTo(mx, my); g.arc(mx, my, 26, h - 0.4, h + 0.4); g.closePath(); g.fill();
    }
    g.fillStyle = '#fff'; g.beginPath(); g.arc(mx, my, 6, 0, 7); g.fill();
    g.fillStyle = '#ddd'; g.fillText('you', mx + 9, my + 4);
  }
  g.fillStyle = '#9d9d9d'; g.fillText('N ↑', W - 34, 18);
  const bar = 20 * Math.round(r / 60 || 1), bl = bar * sc;
  g.fillRect(10, H - 14, bl, 2); g.fillText(`${bar} m`, 10, H - 20);
}
$('#toCam').addEventListener('click', () => show('cam'));
// Demo only: tap the street picture to "walk" there. Near the spot you also face the photographer's direction.
if (DEMO) $('#map').addEventListener('click', e => {
  const c = e.currentTarget, r = c.getBoundingClientRect(); if (!c._back) return;
  const q = c._back(e.clientX - r.left, e.clientY - r.top);
  S.head = distance(q, S.cur) <= NEAR ? S.cur.heading : bearing(S.me || q, q);
  onPos(q.lat, q.lon, 5);
});

// ---------- 3. line up: camera + ghost
const video = $('#video'), ghost = $('#ghost'), stage = $('#stage');
const G = { tx: 0, ty: 0, s: 1, base: null };
let busy = false; // true while a photo is being taken or aligned: extra taps wait
let camRun = 0; // counts camera starts, so an old, late start cannot leave a camera on
async function startCam() {
  const p = S.cur, run = ++camRun;
  ghost.src = `photos/${p.id}.jpg`;
  ghost.style.opacity = $('#opacity').value / 100;
  ptrs.clear(); g0 = null; busy = false;
  resetGhost();
  $('#sample').hidden = !DEMO;
  if (DEMO || !navigator.mediaDevices?.getUserMedia) { $('#camErr').hidden = false; return; }
  try {
    const st = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1440 } }, audio: false });
    if (S.screen !== 'cam' || run !== camRun) { st.getTracks().forEach(t => t.stop()); return; }
    stopCam();
    S.stream = st; video.srcObject = st; await video.play();
    $('#camErr').hidden = true;
  } catch { $('#camErr').hidden = false; }
}
function stopCam() { S.stream?.getTracks().forEach(t => t.stop()); S.stream = null; video.srcObject = null; }
function placeGhost() {
  const p = S.cur, W = stage.clientWidth, H = stage.clientHeight, s = Math.min(W / p.w, H / p.h);
  const b = G.base = { w: p.w * s, h: p.h * s }; b.x = (W - b.w) / 2; b.y = (H - b.h) / 2;
  Object.assign(ghost.style, { left: b.x + 'px', top: b.y + 'px', width: b.w + 'px', height: b.h + 'px', transform: `translate(${G.tx}px,${G.ty}px) scale(${G.s})` });
}
function resetGhost() { G.tx = 0; G.ty = 0; G.s = 1; placeGhost(); }
addEventListener('resize', () => { if (S.screen === 'cam') placeGhost(); if (S.screen === 'align') drawAlign(); });
$('#opacity').addEventListener('input', e => { ghost.style.opacity = e.target.value / 100; });
$('#fit').addEventListener('click', resetGhost);
const ptrs = new Map(); let g0 = null;
function gestureStart() {
  const pts = [...ptrs.values()];
  const m = pts.length ? { x: pts.reduce((a, q) => a + q.x, 0) / pts.length, y: pts.reduce((a, q) => a + q.y, 0) / pts.length } : null;
  g0 = { tx: G.tx, ty: G.ty, s: G.s, m, d: pts.length > 1 ? Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) : 0 };
}
stage.addEventListener('pointerdown', e => {
  if (e.target.closest('.camerr')) return;
  capture(stage, e); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); gestureStart();
});
stage.addEventListener('pointermove', e => {
  if (!ptrs.has(e.pointerId) || !g0?.m) return;
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  const pts = [...ptrs.values()];
  const m = { x: pts.reduce((a, q) => a + q.x, 0) / pts.length, y: pts.reduce((a, q) => a + q.y, 0) / pts.length };
  let s = g0.s;
  if (pts.length > 1 && g0.d > 10) s = clamp(g0.s * Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) / g0.d, 0.3, 6);
  const Cx = G.base.x + G.base.w / 2, Cy = G.base.y + G.base.h / 2; // keep the point under the fingers in place
  G.s = s; G.tx = m.x - Cx - (g0.m.x - Cx - g0.tx) * s / g0.s; G.ty = m.y - Cy - (g0.m.y - Cy - g0.ty) * s / g0.s;
  placeGhost();
});
const ptrEnd = e => { ptrs.delete(e.pointerId); gestureStart(); };
stage.addEventListener('pointerup', ptrEnd); stage.addEventListener('pointercancel', ptrEnd);

$('#shutter').addEventListener('click', () => {
  if (busy) return;
  if (!S.stream || !video.videoWidth) { toast('No camera picture yet'); return; }
  busy = true;
  const vw = video.videoWidth, vh = video.videoHeight, c = document.createElement('canvas');
  c.width = vw; c.height = vh; c.getContext('2d').drawImage(video, 0, 0);
  // Where the ghost sat on the camera picture (the video fills the screen like CSS object-fit: cover).
  const W = stage.clientWidth, H = stage.clientHeight, k = Math.max(W / vw, H / vh), ox = (W - vw * k) / 2, oy = (H - vh * k) / 2;
  const b = G.base, gw = b.w * G.s, gh = b.h * G.s, gx = b.x + b.w / 2 + G.tx - gw / 2, gy = b.y + b.h / 2 + G.ty - gh / 2;
  startAlign(c, scaleShift(gw / S.cur.w / k, gh / S.cur.h / k, (gx - ox) / k, (gy - oy) / k));
});
function canvasFrom(img, max) {
  const s = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas');
  c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); return c;
}
// Old photo placed in the middle of a new picture, as big as fits.
function fitMatrix(c) { const p = S.cur, s = Math.min(c.width / p.w, c.height / p.h); return scaleShift(s, s, (c.width - p.w * s) / 2, (c.height - p.h * s) / 2); }
$('#file').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  try { const c = canvasFrom(await createImageBitmap(f, { imageOrientation: 'from-image' }), 2400); startAlign(c, fitMatrix(c)); }
  catch { toast('Could not open that picture'); }
});
$('#sample').addEventListener('click', async () => { // demo only: a tilted, tinted copy of the old photo stands in for a new one
  const img = await loadImg(`photos/${S.cur.id}.jpg`), c = document.createElement('canvas');
  c.width = 1440; c.height = 1920; const g = c.getContext('2d');
  g.fillStyle = '#6b7f92'; g.fillRect(0, 0, c.width, c.height);
  const s = Math.min(c.width / img.width, c.height / img.height) * 0.92;
  g.translate(c.width / 2 + 30, c.height / 2 + 50); g.rotate(0.035);
  g.drawImage(img, -img.width * s / 2, -img.height * s / 2, img.width * s, img.height * s);
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'multiply'; g.fillStyle = 'rgba(150,190,240,.6)'; g.fillRect(0, 0, c.width, c.height);
  startAlign(c, fitMatrix(c));
});

// ---------- 4. align with 4 points
const AL = {};
const PCOL = ['#ff6b6b', '#ffd166', '#06d6a0', '#8db8ff'];
async function startAlign(newCanvas, Hg) {
  const p = S.cur;
  AL.newC = newCanvas; AL.Hg = Hg; AL.created = Date.now();
  AL.old = [[0.2, 0.2], [0.8, 0.2], [0.8, 0.8], [0.2, 0.8]].map(([a, b]) => [a * p.w, b * p.h]);
  // Start points from the ghost; keep them inside the new picture so they can always be grabbed.
  AL.nw = AL.old.map(([x, y]) => apply(Hg, x, y)).map(([x, y]) => [clamp(x, 0, newCanvas.width), clamp(y, 0, newCanvas.height)]);
  try { AL.oldImg = await loadImg(`photos/${p.id}.jpg`); } catch { toast('Old photo missing'); busy = false; return; }
  setBusy(false);
  show('align');
}
function fitView(c, img) {
  const dpr = devicePixelRatio || 1, W = c.clientWidth, H = c.clientHeight;
  c.width = Math.round(W * dpr); c.height = Math.round(H * dpr);
  const s = Math.min(W / img.width, H / img.height);
  return { dpr, W, H, s, ox: (W - img.width * s) / 2, oy: (H - img.height * s) / 2 };
}
function drawOne(c, img, pts, active) {
  if (!img) return;
  const v = c._v = fitView(c, img), g = c.getContext('2d');
  g.setTransform(v.dpr, 0, 0, v.dpr, 0, 0); g.fillStyle = '#000'; g.fillRect(0, 0, v.W, v.H);
  g.drawImage(img, v.ox, v.oy, img.width * v.s, img.height * v.s);
  const P = ([x, y]) => [v.ox + x * v.s, v.oy + y * v.s];
  g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 1; g.beginPath();
  pts.forEach((q, i) => { const [X, Y] = P(q); i ? g.lineTo(X, Y) : g.moveTo(X, Y); }); g.closePath(); g.stroke();
  pts.forEach((q, i) => {
    const [X, Y] = P(q);
    g.strokeStyle = PCOL[i]; g.lineWidth = 2;
    g.beginPath(); g.arc(X, Y, 10, 0, 7); g.moveTo(X - 16, Y); g.lineTo(X - 4, Y); g.moveTo(X + 4, Y); g.lineTo(X + 16, Y);
    g.moveTo(X, Y - 16); g.lineTo(X, Y - 4); g.moveTo(X, Y + 4); g.lineTo(X, Y + 16); g.stroke();
    g.fillStyle = PCOL[i]; g.font = 'bold 14px system-ui, sans-serif'; g.fillText(String(i + 1), X + 12, Y - 12);
  });
  if (active != null) { // magnifier, so the finger does not hide the corner
    const [px, py] = pts[active], [X] = P(pts[active]), R = Math.min(60, v.H / 3), z = v.s * 3;
    const cx = X < v.W / 2 ? v.W - R - 8 : R + 8, cy = R + 8;
    g.save(); g.beginPath(); g.arc(cx, cy, R, 0, 7); g.clip(); g.fillStyle = '#000'; g.fillRect(cx - R, cy - R, 2 * R, 2 * R);
    g.drawImage(img, cx - px * z, cy - py * z, img.width * z, img.height * z); g.restore();
    g.strokeStyle = PCOL[active]; g.lineWidth = 2; g.beginPath(); g.arc(cx, cy, R, 0, 7);
    g.moveTo(cx - 10, cy); g.lineTo(cx + 10, cy); g.moveTo(cx, cy - 10); g.lineTo(cx, cy + 10); g.stroke();
  }
}
function drawAlign() { drawOne($('#cOld'), AL.oldImg, AL.old || [], null); drawOne($('#cNew'), AL.newC, AL.nw || [], null); }
for (const [sel, key, imgKey] of [['#cOld', 'old', 'oldImg'], ['#cNew', 'nw', 'newC']]) {
  const c = $(sel); let act = null;
  const toImg = e => { const r = c.getBoundingClientRect(), v = c._v; return [(e.clientX - r.left - v.ox) / v.s, (e.clientY - r.top - v.oy) / v.s]; };
  c.addEventListener('pointerdown', e => {
    if (!c._v) return;
    const q = toImg(e); let best = -1, bd = 44 / c._v.s;
    AL[key].forEach((p, i) => { const d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d < bd) { bd = d; best = i; } });
    if (best < 0) return;
    act = { i: best, dx: AL[key][best][0] - q[0], dy: AL[key][best][1] - q[1] };
    capture(c, e); drawOne(c, AL[imgKey], AL[key], best);
  });
  c.addEventListener('pointermove', e => {
    if (!act) return;
    const q = toImg(e), img = AL[imgKey];
    AL[key][act.i] = [clamp(q[0] + act.dx, 0, img.width), clamp(q[1] + act.dy, 0, img.height)];
    drawOne(c, img, AL[key], act.i);
  });
  const end = () => { if (!act) return; act = null; drawOne(c, AL[imgKey], AL[key], null); };
  c.addEventListener('pointerup', end); c.addEventListener('pointercancel', end);
}
$('#doAlign').addEventListener('click', () => {
  if (busy) return;
  if (!goodQuad(AL.old) || !goodQuad(AL.nw)) { toast('Put the points 1–4 in order around a shape, not crossed'); return; }
  const H = solve(AL.old, AL.nw);
  if (!H) { toast('These points do not work: spread them out'); return; }
  finish(H);
});
$('#skipAlign').addEventListener('click', () => { if (!busy) finish(AL.Hg); });
function setBusy(on) {
  busy = on;
  for (const b of [$('#doAlign'), $('#skipAlign')]) b.disabled = on;
  $('#doAlign').textContent = on ? 'Aligning…' : 'Align';
}
function finish(H) { // H maps old-photo pixels to new-picture pixels; draw the new picture in the old photo's frame
  setBusy(true);
  setTimeout(() => { // let the screen show "Aligning…" before the slow part
    try {
      const p = S.cur, n = AL.newC, src = n.getContext('2d').getImageData(0, 0, n.width, n.height);
      const r = warp(src, H, p.w, p.h), c = document.createElement('canvas');
      c.width = p.w; c.height = p.h; c.getContext('2d').putImageData(new ImageData(r.data, p.w, p.h), 0, 0);
      c.toBlob(async blob => {
        if (!blob) { setBusy(false); toast('Could not make the photo'); return; }
        try { await savePair({ photoId: p.id, created: AL.created, blob }); keepStorage(); }
        catch { toast('Could not keep the pair on this phone'); }
        setBusy(false);
        openCompare(p, blob, AL.created, 'replace'); // Back from Compare goes to the camera, not to Fine-tune again
      }, 'image/jpeg', 0.88);
    } catch { setBusy(false); toast('Could not align: try again'); }
  }, 50);
}

// ---------- 5. compare: slider, side by side, above/below
const C = { p: null, url: '', x: 50, view: 'slide' };
try { C.view = localStorage.getItem('then-now-view') || 'slide'; } catch { /* storage blocked */ }
function openCompare(p, blob, created, how = true) {
  C.p = p; if (C.url) URL.revokeObjectURL(C.url);
  C.url = URL.createObjectURL(blob); C.x = 50; C.newYear = new Date(created).getFullYear();
  $('#cTitle').textContent = addr(p);
  $('#cCredit').textContent = 'Then: ' + credit(p);
  show('compare', how);
}
function renderCompare() {
  const m = C.view, area = $('#area'), p = C.p, oldUrl = `photos/${p.id}.jpg`;
  area.className = 'area ' + m;
  for (const b of $('#vw').children) b.setAttribute('aria-pressed', b.dataset.v === m);
  const yo = p.year || 'then', yn = C.newYear;
  area.innerHTML = m === 'slide'
    ? `<div class="pic" id="pic"><img src="${oldUrl}" alt="Old photo"><img class="nw" src="${C.url}" alt="New photo"><div class="ln"><span class="hd">‹ ›</span></div><span class="yr l">${yo}</span><span class="yr r">${yn}</span></div>`
    : `<div class="pic"><img src="${oldUrl}" alt="Old photo"><span class="yr l">${yo}</span></div><div class="pic"><img src="${C.url}" alt="New photo"><span class="yr l">${yn}</span></div>`;
  $('#cBtns').innerHTML = (m === 'slide' ? '<button data-a="old">Old</button><button data-a="blink">Blink</button><button data-a="new">New</button>' : '') + '<button class="main" data-a="save">Save image</button>';
  fitPics();
  if (m === 'slide') { bindSlider(); setX(C.x, false); }
}
function fitPics() {
  const area = $('#area'); if (!C.p || area.offsetParent === null) return;
  const W = area.clientWidth - 16, H = area.clientHeight - 16, ar = C.p.w / C.p.h, m = C.view;
  let aw = W, ah = H; if (m === 'row') aw = (W - 8) / 2; if (m === 'col') ah = (H - 8) / 2;
  const w = Math.max(10, Math.min(aw, ah * ar)), h = w / ar;
  for (const el of area.querySelectorAll('.pic')) { el.style.width = w + 'px'; el.style.height = h + 'px'; }
}
new ResizeObserver(fitPics).observe($('#area'));
function setX(x, anim) {
  C.x = x; const pic = $('#pic'); if (!pic) return;
  pic.classList.toggle('anim', anim);
  pic.querySelector('.nw').style.clipPath = `inset(0 0 0 ${x}%)`;
  pic.querySelector('.ln').style.left = x + '%';
  pic.querySelector('.hd').style.transform = `translateX(${x < 6 ? '0' : x > 94 ? '-100%' : '-50%'})`;
  pic.querySelector('.yr.l').style.opacity = x < 10 ? 0 : 1;
  pic.querySelector('.yr.r').style.opacity = x > 90 ? 0 : 1;
}
function bindSlider() {
  const pic = $('#pic'); let on = false;
  const mv = e => { const r = pic.getBoundingClientRect(); setX(clamp((e.clientX - r.left) / r.width * 100, 0, 100), false); };
  pic.addEventListener('pointerdown', e => { on = true; capture(pic, e); mv(e); });
  pic.addEventListener('pointermove', e => { if (on) mv(e); });
  const up = () => { if (!on) return; on = false; if (C.x < 8) setX(0, true); else if (C.x > 92) setX(100, true); };
  pic.addEventListener('pointerup', up); pic.addEventListener('pointercancel', up);
}
$('#vw').addEventListener('click', e => {
  const v = e.target.closest('button')?.dataset.v; if (!v) return;
  C.view = v; try { localStorage.setItem('then-now-view', v); } catch { /* storage blocked */ }
  renderCompare();
});
$('#cBtns').addEventListener('click', e => {
  const a = e.target.closest('button')?.dataset.a;
  if (a === 'old') setX(100, true); else if (a === 'new') setX(0, true);
  else if (a === 'blink') setX(C.x > 50 ? 0 : 100, true);
  else if (a === 'save') saveImage();
});
async function saveImage() {
  const p = C.p, m = C.view, foot = 56, gap = 16;
  try {
    const [o, n] = await Promise.all([loadImg(`photos/${p.id}.jpg`), loadImg(C.url)]);
    const w = p.w, h = p.h, cw = m === 'row' ? w * 2 + gap : w, ch = (m === 'col' ? h * 2 + gap : h) + foot;
    const c = document.createElement('canvas'); c.width = cw; c.height = ch;
    const g = c.getContext('2d'); g.fillStyle = '#111'; g.fillRect(0, 0, cw, ch);
    if (m === 'slide') {
      const sx = Math.round(w * C.x / 100);
      g.drawImage(o, 0, 0, w, h);
      if (sx < w) g.drawImage(n, sx, 0, w - sx, h, sx, 0, w - sx, h);
      if (sx > 0 && sx < w) { g.fillStyle = '#fff'; g.fillRect(sx - 1, 0, 3, h); }
    } else if (m === 'row') { g.drawImage(o, 0, 0, w, h); g.drawImage(n, w + gap, 0, w, h); }
    else { g.drawImage(o, 0, 0, w, h); g.drawImage(n, 0, h + gap, w, h); }
    g.fillStyle = '#bbb'; g.font = '22px system-ui, sans-serif'; g.textBaseline = 'middle';
    g.fillText(`Then: ${credit(p)}  ·  Now: ${C.newYear}`, 16, ch - foot / 2, cw - 32);
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.9));
    const a = document.createElement('a'), d = new Date();
    a.href = URL.createObjectURL(blob);
    a.download = `then-now-${p.id}-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}.jpg`;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    toast('Image saved to Downloads');
  } catch { toast('Could not make the image'); }
}

// ---------- saved pairs
async function renderSaved() {
  let list = [];
  try { list = await listPairs(); } catch { /* storage blocked */ }
  const rows = list.reverse().map(r => {
    const p = byId(r.photoId); if (!p) return '';
    const d = new Date(r.created); // the small old-photo picture keeps the list light; the pair opens on tap
    return `<button class="card" data-pair="${r.id}"><img src="photos/thumbs/${p.id}.jpg" alt="" loading="lazy"><span class="ct"><b>${esc(addr(p))}</b><small>${esc(p.date)} → ${d.toLocaleDateString()}</small></span></button>`;
  });
  $('#savedList').innerHTML = rows.join('') || '<p class="sub pad">No pairs yet.</p>';
}
$('#savedList').addEventListener('click', async e => {
  const b = e.target.closest('[data-pair]'); if (!b) return;
  const r = await getPair(+b.dataset.pair), p = r && byId(r.photoId);
  if (p) { S.cur = p; openCompare(p, r.blob, r.created); }
});

// ---------- start
try {
  const [ph, wien, varna] = await Promise.all(['data/photos.json', 'data/streets.json', 'data/streets-varna.json'].map(u => fetch(u).then(r => { if (!r.ok) throw new Error(u); return r.json(); })));
  S.photos = ph; S.streets = { Wien: wien, Varna: varna };
} catch { $('#status').textContent = 'Could not load the photo list.'; }
updateList(true); refreshCount();
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => {});
