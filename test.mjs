// Checks the maths engine inside index.html against a brute-force search that shares no code with it.
// Run: node test.mjs
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
const src = html.slice(html.indexOf('// ---- engine ----'), html.indexOf('// ---- end engine ----'));
const { makeEngine, sliceBoundary, STRIDE } = new Function(src + ';return { makeEngine, sliceBoundary, STRIDE }')();
const cusps = sliceBoundary(40), cusp = (p, q) => { const c = cusps.find((c) => c[0] === p && c[1] === q); return [c[2], c[3]]; };
const inv = (x, y) => { const m = x * x + y * y; return [x / m, -y / m]; };
const W = 1300, H = 700, S = 320, E = makeEngine(700000);

// the page's ring (p = -i) and pair (p = mu / 2) views: w = 1 / (z - p), scaled to pixels
const matrix = (p, ty, s = S, tx = W / 2) => { const k = 1 / Math.sqrt(s); return [tx * k, ty * k, (s - tx * p[0] + ty * p[1]) * k, -(tx * p[1] + ty * p[0]) * k, k, 0, -p[0] * k, -p[1] * k]; };
const list = () => { const d = []; for (let i = 0; i < E.count; i++) d.push(E.out.slice(i * STRIDE, (i + 1) * STRIDE)); return d.filter((d) => d[2] > 0 && d[2] < 4000); };
const index = (d) => {
  const cells = new Map();
  for (const c of d) { const k = Math.floor(c[0] / 8) + ',' + Math.floor(c[1] / 8); cells.has(k) ? cells.get(k).push(c) : cells.set(k, [c]); }
  return (x, y, r) => { for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const c of cells.get((Math.floor(x / 8) + a) + ',' + (Math.floor(y / 8) + b)) || []) if (Math.abs(c[0] - x) + Math.abs(c[1] - y) + Math.abs(c[2] - r) < 0.1) return true; return false; };
};

// 1. the 1/15 cusp printed in Indra's Pearls: t_a = 1.958591030 - 0.011278560i, mu = i t_a
const [x15, y15] = cusp(1, 15);
assert(Math.abs(x15 - 0.01127856) < 1e-8 && Math.abs(y15 - 1.95859103) < 1e-8);
console.log('ok  1/15 cusp matches the published value');

// 2. pictures are complete and symmetric, exact cusps included
for (const [p, q] of [[0, 1], [1, 2], [1, 3], [2, 5], [1, 4], [1, 15], [5, 13], [-1, 3]]) for (const ring of [false, true]) {
  const mu = cusp(p, q), c = ring ? [0, -1] : [mu[0] / 2, mu[1] / 2], ty = H / 2 + (ring ? S / 2 : 0);
  E.start(mu, matrix(c, ty), W, H, 0.5); assert(E.run(5000) && !E.full, 'finishes');
  const has = index(list()), opposite = { a: 'A', A: 'a', b: 'B', B: 'b' }, seen = new Set(); let found = 0;
  const onScreen = (x, y, r) => Math.hypot(Math.max(0, Math.abs(x - W / 2) - W / 2), Math.max(0, Math.abs(y - H / 2) - H / 2)) < r - 1;
  const moves = { a: (z) => { const w = inv(...z); return [w[0] + mu[0], w[1] + mu[1]]; }, A: (z) => inv(z[0] - mu[0], z[1] - mu[1]), b: (z) => [z[0] + 2, z[1]], B: (z) => [z[0] - 2, z[1]] };
  for (const d of list()) if (d[2] > 1.5 && onScreen(W - d[0], H - d[1], d[2])) assert(has(W - d[0], H - d[1], d[2]), 'half-turn symmetry');
  (function walk(last, pts, depth) {          // carry three points of the real line through every word
    if (depth > 8) return;
    for (const g in moves) if (opposite[g] !== last) {
      const next = pts.map(moves[g]), [u, v, w] = next.map((z) => { const t = inv(z[0] - c[0], z[1] - c[1]); return [t[0] * S + W / 2, t[1] * S + ty]; });
      const bx = v[0] - u[0], by = v[1] - u[1], cx = w[0] - u[0], cy = w[1] - u[1], D = 2 * (bx * cy - by * cx), b2 = bx * bx + by * by, c2 = cx * cx + cy * cy;
      const X = (cy * b2 - by * c2) / D, Y = (bx * c2 - cx * b2) / D, r = Math.hypot(X, Y), x = X + u[0], y = Y + u[1], key = [x, y, r].map(Math.round).join();
      if (r > 2 && r < 3000 && onScreen(x, y, r) && !(ring && Math.abs(r - S / 2) < 0.01) && !seen.has(key)) { seen.add(key); found++; assert(has(x, y, r), `missing disc at ${p}/${q}`); }
      walk(g, next, depth + 1);
    }
  })('', [[-0.31, 0], [0.77, 0], [5.3, 0]], 0);
  assert(found > 30);
}
console.log('ok  no disc missing, all pictures symmetric');

// 3. above the ridge pearls never overlap, and touching pearls never share a colour
const pts = cusps.map((c) => [c[2], c[3]]).sort((a, b) => a[0] - b[0]);
const ridge = (x) => { const i = Math.max(1, pts.findIndex((p) => p[0] >= x)), [a, b] = [pts[i - 1], pts[i]]; return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]); };
let touching = 0;
for (let i = 0; i < 60; i++) {
  const x = (i * 0.618034) % 1 * 2 - 1, mu = [x, ridge(x) + 0.003];
  E.start(mu, matrix([0, -1], H / 2 + 300, 600), W, H, 3); assert(E.run(5000) && !E.full);
  const d = list().sort((a, b) => (a[0] - a[2]) - (b[0] - b[2]));
  for (let m = 0; m < d.length; m++) for (let n = m + 1; n < d.length && d[n][0] - d[n][2] < d[m][0] + d[m][2] + 0.01; n++) {
    const gap = Math.hypot(d[m][0] - d[n][0], d[m][1] - d[n][1]) - d[m][2] - d[n][2];
    assert(gap > -0.01, `overlap at mu = ${mu}`);
    if (gap < 2e-4 && Math.min(d[m][2], d[n][2]) > 3) { touching++; assert.notEqual(d[m][3] & 1, d[n][3] & 1); }
  }
}
console.log(`ok  no overlaps, ${touching} touching pairs all alternate`);

// 4. deep zoom stays quick: a limit point of the 5/13 group at a trillion times
{
  const mu = cusp(5, 13), p = [mu[0] / 2, mu[1] / 2], s = S * 1e12; let z = [0.3, 0.4];
  for (let i = 0; i < 40; i++) for (const g of 'Baaba') z = g === 'a' ? [inv(...z)[0] + mu[0], inv(...z)[1] + mu[1]] : [z[0] + (g === 'b' ? 2 : -2), z[1]];
  const w = inv(z[0] - p[0], z[1] - p[1]), t0 = performance.now();
  E.start(mu, matrix(p, H / 2 - w[1] * s, s, W / 2 - w[0] * s), W, H, 0.5); assert(E.run(5000) && !E.full);
  assert(E.count > 1000); console.log(`ok  zoom 1e12: ${E.count} discs in ${(performance.now() - t0).toFixed(0)} ms`);
}
