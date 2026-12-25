// The hidden room by the pond of the Estate of Unrest: from the deep corner of the pond a drowned passage leads in under the bank
// and up into a cave of bare earth inside the hill. Measured in the zone; the rock is roughened here.
import { hash } from './opengeo.mjs';
const mix = (a, b, t) => a + (b - a) * t;
const N3 = (x, y, z) => { const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), s = (t) => t * t * (3 - 2 * t), u = s(x - X), v = s(y - Y), w = s(z - Z), h = (a, b, c) => hash(a * 1.13 + c * 57.7, b * 3.71 + c * 11.9); let r = 0; for (let i = 0; i < 8; i++) r += h(X + (i & 1), Y + (i >> 1 & 1), Z + (i >> 2)) * (i & 1 ? u : 1 - u) * (i >> 1 & 1 ? v : 1 - v) * (i >> 2 ? w : 1 - w); return r - .5; };
const bump = ([x, y, z], k) => [x + N3(x / 3.1, y / 3.1, z / 3.1) * k + N3(x / 1.2 + 9, y / 1.2, z / 1.2) * k * .35, y + N3(x / 3.1 + 40, y / 3.1, z / 3.1) * k * .8, z + N3(x / 3.1, y / 3.1 + 70, z / 3.1) * k];
// the passage in cross sections: left x and z, right x and z, floor, roof
const RINGS = [[-300, 590, -280, 594, -26.5, -13], [-300, 616, -286, 616, -22, -10], [-288, 642, -276, 642, -20, -8], [-291, 659, -280, 659, -16, -6], [-292, 666, -282, 666, -14, -4]];
const cut = (t) => { const i = Math.min(RINGS.length - 2, Math.floor(t)), f = t - i; return RINGS[i].map((v, k) => mix(v, RINGS[i + 1][k], f)); };
const BASIN = [[-292, 666], [-282, 666], [-280, 674], [-282, 682], [-292, 684], [-298, 678], [-298, 672]], ROOM = [[-296, 666], [-282, 666], [-278, 674], [-278, 690], [-282, 696], [-286, 696], [-292, 694], [-300, 688], [-300, 672]];
const within = (P, x, z) => { let r = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < (P[j][0] - P[i][0]) * (z - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) r = !r; return r; };
/** does a triangle of the client belong to the cave? */
export const inCave = (tex, c) => /^topground2/.test(tex) && c[0] < -277.5 && c[0] > -301 && c[2] > 665 && c[2] < 697;
/** the stream that falls down the hill into the pond: from the top down, x and height */
export const FALL = { z: [719.7, 729.7], at: [[-299, 29.8], [-295.9, 29.6], [-290, 24.8], [-284.7, 20], [-275, 11.4], [-266.7, 4], [-262.2, 0], [-259.9, -2.1], [-250, -3.7]] };
/** triangles { tex: 'rock' | 'earth' | 'water', p, uv, l: light 0-255 }, in the zone's coordinates */
export function grotto(edge) { const out = [], keep = (p) => [Math.max(p[0], edge + .25 * Math.sin(p[1] * 1.3 + p[2] * .7)), p[1], p[2]]; // edge: how far west there is room for it, before the wall of the grounds
  const tri = (tex, a, b, c, l) => { const e = [0, 1, 2].map((i) => b[i] - a[i]), f = [0, 1, 2].map((i) => c[i] - a[i]), n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]].map(Math.abs); const q = n[1] > n[0] && n[1] > n[2] ? (p) => [p[0], p[2]] : n[0] > n[2] ? (p) => [p[2], -p[1]] : (p) => [p[0], -p[1]]; out.push({ tex, p: [a, b, c], uv: [a, b, c].map((p) => q(p).map((v) => v / 8)), l: typeof l === 'function' ? [a, b, c].map(l) : [l, l, l] }); };
  const quad = (tex, a, b, c, d, l) => { tri(tex, a, b, c, l); tri(tex, a, c, d, l); };
  // the passage, and the rock round it where it opens in the bank
  const U = 26, V = 20, side = (r, k, g) => { const [xl, zl, xr, zr, f, h] = r, C = [[xl - g, zl, f - g * 3], [xr + g, zr, f - g * 3], [xr + g, zr, h + g], [xl - g, zl, h + g]], s = k / V * 4, i = Math.floor(s) % 4, t = s - Math.floor(s), A = C[i], B = C[(i + 1) % 4]; return [mix(A[0], B[0], t), mix(A[2], B[2], t), mix(A[1], B[1], t)]; };
  const wet = (p) => 168 - Math.max(0, p[2] - 592) * .35, G = []; for (let j = 0; j <= U; j++) { const t = j / U * (RINGS.length - 1), r = cut(t); G.push(Array.from({ length: V }, (_, k) => { const p = side(r, k, 0), e = keep(bump(p, 1.3 * Math.min(1, (U - j) / 3))); return e; })); }
  for (let j = 0; j < U; j++) for (let k = 0; k < V; k++) quad('rock', G[j][k], G[j][(k + 1) % V], G[j + 1][(k + 1) % V], G[j + 1][k], wet);
  const O = []; for (let j = 0; j <= 8; j++) O.push(Array.from({ length: V }, (_, k) => { const p = side(cut(j / 8 * 1.1), k, 3.2); p[2] += j ? 0 : .6; return bump(p, 2.6); }));
  for (let j = 0; j < 8; j++) for (let k = 0; k < V; k++) quad('rock', O[j][k], O[j + 1][k], O[j + 1][(k + 1) % V], O[j][(k + 1) % V], 190); for (let k = 0; k < V; k++) quad('rock', G[0][k], O[0][k], O[0][(k + 1) % V], G[0][(k + 1) % V], 185);
  // the basin it comes up in, and the room
  const cx = -289, cz = 675, A = [...new Set([...Array.from({ length: 60 }, (_, i) => i / 60 * Math.PI * 2), ...BASIN.slice(0, 2).map(([x, z]) => (Math.atan2(z - cz, x - cx) + Math.PI * 2) % (Math.PI * 2))])].sort((a, b) => a - b), n = A.length;
  const reach = (P, a) => { const u = Math.cos(a), v = Math.sin(a); let r = 0; for (let i = 0; i < P.length; i++) { const [x, z] = P[i], [X, Z] = P[(i + 1) % P.length], e = X - x, f = Z - z, d = u * f - v * e; if (Math.abs(d) < 1e-9) continue; const t = ((x - cx) * f - (z - cz) * e) / d, s = ((x - cx) * v - (z - cz) * u) / d; if (t > 0 && s >= -1e-6 && s <= 1 + 1e-6) r = Math.max(r, t); } return r; };
  const B = A.map((a) => reach(BASIN, a)), R = A.map((a, i) => Math.max(B[i] + .15, reach(ROOM, a))), hole = (x, y, z) => x > -292.05 && x < -281.95 && y < -3.95 && z < 666.4;
  // the skin is roughened by where it is, so that pieces that meet stay together; round the passage it lies still
  const skin = (i, r, y) => { const x = cx + Math.cos(A[i]) * r, z = cz + Math.sin(A[i]) * r, d = Math.hypot(Math.max(0, -292 - x, x + 282), Math.max(0, y + 4), Math.max(0, z - 666)); return keep(bump([x, y, z], 1.25 * Math.min(1, d / 2.5))); };
  const wall = (tex, r, ys, l) => { for (let j = 0; j + 1 < ys.length; j++) for (let i = 0; i < n; i++) { const k = (i + 1) % n, m = (A[i] + (k ? A[k] : A[0] + Math.PI * 2)) / 2; if (hole(cx + Math.cos(m) * reach(BASIN, m), (ys[j] + ys[j + 1]) / 2, cz + Math.sin(m) * reach(BASIN, m)) && r === B) continue; quad(tex, skin(i, r[i], ys[j]), skin(k, r[k], ys[j]), skin(k, r[k], ys[j + 1]), skin(i, r[i], ys[j + 1]), l); } };
  const flat = (tex, a, b, q, y, l) => { for (let j = 0; j < q; j++) for (let i = 0; i < n; i++) { const k = (i + 1) % n, P = (i, j) => { const f = j / q; return skin(i, mix(a[i], b[i], f), typeof y === 'function' ? y(f) : y); }; quad(tex, P(i, j), P(k, j), P(k, j + 1), P(i, j + 1), l); } };
  const O0 = A.map(() => .01), damp = (p) => p[1] < -2 ? 150 : 172 - Math.max(0, p[1] - 4) * 3;
  flat('rock', O0, B, 5, -14, damp); wall('rock', B, [-14, -11.5, -9, -6.5, -4, -2, 0], damp); flat('earth', B, R, 5, 0, damp); wall('earth', R, [0, 2, 4, 6, 8, 10, 11.4], damp); flat('earth', O0, R, 7, (f) => 11.4 + 1.1 * (1 - f * f), damp);
  for (let i = 0; i < n; i++) { const k = (i + 1) % n, w = (i) => [cx + Math.cos(A[i]) * (B[i] + .7), -2, cz + Math.sin(A[i]) * (B[i] + .7)]; tri('water', [cx, -2, cz], w(i), w(k), 150); }
  return out; }
/** where one can swim and stand in there, for the camera; wet: water levels per box; gate: the way out into the pond */
export function grottoCells() { const S = 2, X0 = -302, Z0 = 588, W = 14, H = 56, cells = {}; for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const x = X0 + (i + .5) * S, z = Z0 + (j + .5) * S; let c = null; if (z > 590 && z < 666) { for (let t = 0; t < RINGS.length - 1 && !c; t += .02) { const r = cut(t), zz = mix(r[1], r[3], (x - r[0]) / (r[2] - r[0])); if (zz >= z) { if (x > r[0] && x < r[2]) c = [r[4], r[5]]; break; } } } else if (within(BASIN, x, z)) c = [-14, 12]; else if (within(ROOM, x, z)) c = [0, x > -281 ? 10 : 12]; if (c) cells[j * W + i] = c.map((v) => +v.toFixed(1)); } return { x: X0, z: Z0, s: S, w: W, h: H, cells, gate: [-304, 584, -276, 594], wet: [[-320, 500, -190, 666, -4], [-300, 666, -277, 700, -2]] }; }
