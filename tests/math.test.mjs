// Run: D:\dev\node-v24.21.0-win-x64\node.exe --test tests/math.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { distance, bearing, destination, turn, nearestOnLine, compassHeading } from '../js/geo.js';
import { solve, apply, multiply, scaleShift, goodQuad, warp } from '../js/homography.js';

const stephansdom = { lat: 48.208493, lon: 16.373118 }, judenplatz = { lat: 48.211430, lon: 16.370168 };
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b}`);

test('distance: Stephansdom to Judenplatz is about 390 m', () => {
  near(distance(stephansdom, judenplatz), 390, 10, 'metres');
  assert.equal(distance(judenplatz, judenplatz), 0);
});

test('bearing: north, east and Stephansdom to Judenplatz (north-west)', () => {
  near(bearing({ lat: 48, lon: 16 }, { lat: 48.01, lon: 16 }), 0, 0.01, 'north');
  near(bearing({ lat: 48, lon: 16 }, { lat: 48, lon: 16.01 }), 90, 0.01, 'east');
  const b = bearing(stephansdom, judenplatz);
  assert.ok(b > 300 && b < 340, 'north-west, got ' + b);
});

test('destination goes the asked distance and direction', () => {
  const p = destination(judenplatz, 123, 18);
  near(distance(judenplatz, p), 18, 0.01, 'metres');
  near(bearing(judenplatz, p), 123, 0.1, 'bearing');
});

test('turn: smallest signed turn', () => {
  assert.equal(turn(350, 10), 20);
  assert.equal(turn(10, 350), -20);
  assert.equal(turn(90, 270), 180);
});

test('compassHeading: flat and held up give the same direction; tilt to the side is handled', () => {
  // alpha 90 = phone top turned 90 degrees counter-clockwise from north = facing west (270)
  near(compassHeading(90, 0, 0), 270, 1e-9, 'flat');
  near(compassHeading(90, 90, 0), 270, 1e-9, 'held up');
  near(compassHeading(0, 80, 0), 0, 1e-9, 'held up, north');
  near(compassHeading(0, 0, 0, 90), 90, 1e-9, 'flat, screen turned');
  near(compassHeading(30, 85, 10), compassHeading(30, 85, 0), 15, 'small side tilt changes little');
});

test('nearestOnLine: point beside a straight east-west street', () => {
  const line = [[16.36, 48.21], [16.37, 48.21]];
  const q = nearestOnLine({ lat: 48.2101, lon: 16.365 }, line);
  near(q.lat, 48.21, 1e-6, 'lat'); near(q.lon, 16.365, 1e-6, 'lon'); near(q.d, 11.1, 0.2, 'metres');
});

test('homography: maps the 4 points exactly, and a known perspective matrix is found again', () => {
  const H0 = [1.1, 0.05, 30, -0.02, 0.95, 12, 0.0002, -0.0001, 1];
  const src = [[100, 80], [1400, 120], [1350, 1500], [90, 1450]];
  const dst = src.map(([x, y]) => apply(H0, x, y));
  const H = solve(src, dst);
  H0.forEach((v, i) => near(H[i], v, 1e-6, 'h' + i));
  const [u, v] = apply(H, 700, 700), [u0, v0] = apply(H0, 700, 700);
  near(u, u0, 1e-6, 'x'); near(v, v0, 1e-6, 'y');
});

test('homography: three points on one line give no answer', () => {
  assert.equal(solve([[0, 0], [1, 1], [2, 2], [0, 5]], [[0, 0], [1, 1], [2, 2], [0, 5]]), null);
});

test('goodQuad: square yes, crossed or tiny no', () => {
  assert.ok(goodQuad([[0, 0], [100, 0], [100, 100], [0, 100]]));
  assert.ok(!goodQuad([[0, 0], [100, 100], [100, 0], [0, 100]]));
  assert.ok(!goodQuad([[0, 0], [5, 0], [5, 5], [0, 5]]));
});

test('multiply: scale then shift', () => {
  const M = multiply(scaleShift(1, 1, 10, 20), scaleShift(2, 3, 0, 0));
  assert.deepEqual(apply(M, 5, 5), [20, 35]);
});

test('warp: shifting by one pixel moves the picture', () => {
  const w = 4, h = 3, data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) { data[i * 4] = i * 10; data[i * 4 + 3] = 255; }
  const out = warp({ data, width: w, height: h }, scaleShift(1, 1, 1, 0), w, h); // output x reads source x+1
  assert.equal(out.data[0], 10);                 // output (0,0) = source (1,0)
  assert.equal(out.data[(2 * w + 2) * 4], 110);  // output (2,2) = source (3,2)
  assert.equal(out.data[(0 * w + 3) * 4 + 3], 0); // past the edge: transparent
});
