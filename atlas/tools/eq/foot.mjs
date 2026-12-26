// What the zones' buildings stand on. The client leaves nothing at all under and behind the outer walls of a city, since
// nobody ever sees it from there. Seen from outside the walls would hang in the air, so the ground of the city is carried
// on under its buildings and a little beyond them, and the hill outside starts from there.
import fs from 'node:fs'; import path from 'node:path'; import v8 from 'node:v8'; import { TMP, CELL, LEVEL, loadZone } from './zones.mjs'; import { K } from './classify.mjs';
// meant to hang (the tree city), or built up in their own way
const SKIP = new Set(['gfaydark', 'mistmoore', 'unrest', 'kedge', 'karnor']); const ROCKY = /rock|clif|mount|cave|boulder/;
export const PAD = 8; // cells of room round the zone for the hill to begin in
export function pad(r, P = PAD) { const { W, H } = r, w = W + 2 * P, h = H + 2 * P, o = { ...r, W: w, H: h, x0: r.x0 - P * CELL, z0: r.z0 - P * CELL }; const near = (v, n) => Math.min(n - 1, Math.max(0, v - P));
  for (const [k, e, n] of [['h', -1e6, 1], ['g', null, 1], ['rgb', 0, 3], ['cls', 255, 1], ['wat', -1e6, 1], ['top', -1e6, 1], ['face', 0, 1], ['sfl', 1e6, 1]]) { const a = r[k], b = new a.constructor(w * h * n); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const inside = x >= P && y >= P && x < W + P && y < H + P, i = near(y, H) * W + near(x, W); for (let q = 0; q < n; q++) b[(y * w + x) * n + q] = inside || e === null ? a[i * n + q] : e; } o[k] = b; } return o; }
/** list of [cell, height, weight]; `cov` 1 land, 2 water, 0 nothing */
export function footing(s, r, cov, city) {
  if (SKIP.has(s)) return []; const file = path.join(TMP, s + '.foot'), src = path.join(TMP, s + '.v8'); const age = Math.max(fs.statSync(import.meta.filename).mtimeMs, fs.statSync(src).mtimeMs); try { if (fs.statSync(file).mtimeMs > age) return v8.deserialize(fs.readFileSync(file)); } catch {}
  const { W, H } = r, n = W * H, at = new Map(); // cell -> surfaces: [height, kind] kind 1 floor, 2 ceiling, 0 wall
  const put = (x, y, z, k) => { const a = Math.round((x - r.x0) / CELL), b = Math.round((z - r.z0) / CELL); if (a < 0 || b < 0 || a >= W || b >= H) return; const i = b * W + a; if (cov[i]) return; let q = at.get(i); if (!q) at.set(i, q = new Map()); const h = Math.round(y); if (!q.has(h) || k) q.set(h, k); };
  for (const m of loadZone(s).meshes) { if (m.tunnel) continue; for (let t = 0; t < m.pmat.length; t++) { const mt = m.mats[m.pmat[t]]; if (mt?.cls?.k !== K.STRUCT || mt.method === 0 || (!city && ROCKY.test(mt.tex))) continue; const p = [0, 1, 2].map((q) => { const i = m.idx[t * 3 + q] * 3; return [-m.pos[i + 1], m.pos[i + 2], -m.pos[i]]; }); const u = p[1].map((v, k) => v - p[0][k]), v = p[2].map((v, k) => v - p[0][k]), N = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...N); if (l < .1) continue; const up = -N[1] / l, k = up > .7 ? 1 : up < -.7 ? 2 : 0; const len = Math.max(Math.hypot(...u), Math.hypot(...v), Math.hypot(...u.map((e, q) => e - v[q]))), c = Math.max(1, Math.min(260, Math.ceil(len / 3)));
    for (let i = 0; i <= c; i++) for (let j = 0; j <= c - i; j++) put(p[0][0] + u[0] * i / c + v[0] * j / c, p[0][1] + u[1] * i / c + v[1] * j / c, p[0][2] + u[2] * i / c + v[2] * j / c, k); } }
  // height of the nearest ground of the zone itself, and how far away it is
  const g0 = new Float32Array(n), far = new Int16Array(n).fill(-1), wet = new Uint8Array(n), q = []; for (let i = 0; i < n; i++) if (cov[i]) { far[i] = 0; wet[i] = cov[i] === 2; g0[i] = wet[i] ? r.wat[i] : r.g[i]; q.push(i); }
  for (let a = 0; a < q.length; a++) { const i = q[a], x = i % W; if (far[i] > 60) continue; for (const j of [x ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) if (j >= 0 && j < n && far[j] < 0) { far[j] = far[i] + 1; g0[j] = g0[i]; wet[j] = wet[i]; q.push(j); } }
  const Y = new Float32Array(n).fill(-1e6);
  for (const [i, m] of at) { if (far[i] < 0 || wet[i]) continue; const e = [...m].sort((a, b) => a[0] - b[0]); let y = g0[i];
    // standing in a room: the ground goes under its floor
    for (let k = e.length - 1; k >= 0; k--) { if (e[k][0] > y + 1.5) continue; if (e[k][1] === 1) { if (y - e[k][0] < 100) y = e[k][0] - (LEVEL.has(s) && Math.abs(y - e[k][0]) < 4 ? 0.6 : 1.5); break; } if (e[k][1] === 2) break; }
    // nothing down here: up to where the building begins, but no bank against the streets inside
    const low = e.find((v) => v[0] > y - 3); const passes = e.some((v) => Math.abs(v[0] - y) <= 3); if (!passes && low && low[1] !== 2 && !e.some((v) => v[0] <= y)) y = Math.min(low[0] + (low[1] ? -1.5 : 2), y + Math.max(0, far[i] - 2) * CELL * 1.2);
    Y[i] = y; }
  // drop what stands out from its neighbours, then carry the edge a little outwards
  const out = [], S = Float32Array.from(Y); for (const i of at.keys()) { if (Y[i] < -1e5) continue; const a = []; for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) { const w = Y[i + v * W + u]; if (w > -1e5) a.push(w); } a.sort((p, q) => p - q); S[i] = Math.min(Y[i], a[a.length >> 1] + 4); }
  const R = 6, heavy = city ? 60 : 3; const D = new Int16Array(n).fill(99), o = []; for (let i = 0; i < n; i++) if (S[i] > -1e5) { D[i] = 0; o.push(i); out.push([i, S[i], heavy]); }
  for (let a = 0; a < o.length; a++) { const i = o[a], x = i % W; if (D[i] >= R) continue; for (const j of [x ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) if (j >= 0 && j < n && D[j] === 99 && !cov[j]) { D[j] = D[i] + 1; S[j] = S[i]; o.push(j); out.push([j, S[j], D[j] <= 3 ? heavy : heavy * .05]); } }
  fs.writeFileSync(file, v8.serialize(out)); return out; }
