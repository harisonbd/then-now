// 4-point alignment ("homography"): a 3x3 matrix H that maps points of one photo onto the same points of another.
// H is a flat array [h0..h8]; a point (x, y) maps to ((h0x+h1y+h2)/w, (h3x+h4y+h5)/w) with w = h6x+h7y+h8.

// H with H(src[i]) = dst[i] for 4 pairs of points [[x, y], ...]. Returns null when the points do not define one.
export function solve(src, dst) {
  const A = [], b = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = src[i], [u, v] = dst[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v);
  }
  const h = gauss(A, b);
  return h && h.every(Number.isFinite) ? [...h, 1] : null;
}

function gauss(A, b) {
  const n = b.length, M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) < 1e-12) return null;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = M[r][c] / M[c][c];
      if (f) for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  return M.map((r, i) => r[n] / r[i]);
}

export function apply(H, x, y) {
  const w = H[6] * x + H[7] * y + H[8];
  return [(H[0] * x + H[1] * y + H[2]) / w, (H[3] * x + H[4] * y + H[5]) / w];
}

export function multiply(A, B) {
  const C = new Array(9);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++)
    C[r * 3 + c] = A[r * 3] * B[c] + A[r * 3 + 1] * B[3 + c] + A[r * 3 + 2] * B[6 + c];
  return C;
}

// Scale + shift as a matrix: (x, y) -> (sx*x + tx, sy*y + ty).
export const scaleShift = (sx, sy, tx, ty) => [sx, 0, tx, 0, sy, ty, 0, 0, 1];

// True when 4 points form a proper (convex, not too thin) four-sided shape, in order around it.
export function goodQuad(p, minArea = 100) {
  let sign = 0, area = 0;
  for (let i = 0; i < 4; i++) {
    const a = p[i], b = p[(i + 1) % 4], c = p[(i + 2) % 4];
    const cr = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
    if (cr === 0) return false;
    if (sign && Math.sign(cr) !== sign) return false;
    sign = Math.sign(cr);
    area += a[0] * b[1] - b[0] * a[1];
  }
  return Math.abs(area / 2) >= minArea;
}

// Draw the source picture into an output frame. H maps OUTPUT pixel positions to SOURCE positions.
// src: {data, width, height} (RGBA). Returns {data, width, height}; pixels outside the source stay transparent.
export function warp(src, H, outW, outH) {
  const out = new Uint8ClampedArray(outW * outH * 4), s = src.data, sw = src.width, sh = src.height;
  for (let y = 0; y < outH; y++) {
    for (let x = 0; x < outW; x++) {
      const X = x + 0.5, Y = y + 0.5, w = H[6] * X + H[7] * Y + H[8];
      const u = (H[0] * X + H[1] * Y + H[2]) / w - 0.5, v = (H[3] * X + H[4] * Y + H[5]) / w - 0.5;
      if (!(u >= 0 && v >= 0 && u <= sw - 1 && v <= sh - 1)) continue;
      const x0 = Math.min(u | 0, sw - 2), y0 = Math.min(v | 0, sh - 2), fx = u - x0, fy = v - y0;
      const i = (y0 * sw + x0) * 4, j = i + sw * 4, o = (y * outW + x) * 4;
      for (let k = 0; k < 4; k++) {
        const top = s[i + k] + (s[i + 4 + k] - s[i + k]) * fx, bot = s[j + k] + (s[j + 4 + k] - s[j + k]) * fx;
        out[o + k] = top + (bot - top) * fy;
      }
    }
  }
  return { data: out, width: outW, height: outH };
}
