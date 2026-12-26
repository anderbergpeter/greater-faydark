// Step 1: read every zone from the client and rasterise its ground (8 units/cell), in atlas coordinates:
//   x east, z south, y up  <=>  client mesh (my, mx, mz) with x = -my, z = -mx, y = mz
import fs from 'node:fs'; import path from 'node:path'; import v8 from 'node:v8'; import zlib from 'node:zlib';
import { isMainThread, Worker, parentPort, workerData } from 'node:worker_threads'; import os from 'node:os';
import { openS3D, parseWLD } from './s3d.mjs'; import { decode, resize } from './image.mjs'; import { classify, K, G } from './classify.mjs';
export const EQ = process.env.EQ_DIR || 'C:/Program Files (x86)/Sony/EverQuest/';
export const CELL = 8;
const ROOT = path.resolve(import.meta.dirname, '../..'); export const TMP = path.join(ROOT, 'world', '_tmp');

// Zones whose compass disagrees with their neighbour's: turned half a circle so that they lie beyond their entrance, not on top of the zone you came from.
export const TURN = new Set(['unrest', 'mistmoore', 'cazicthule']);
// Unrest is entered through a square, zigzagging brick tunnel. Each zone holds one half and a copy of the other's; the real halves meet
// at GATE (Unrest's own coordinates). Since Unrest is turned, its outer half is mirrored so that the way leads on to Cauldron instead of back.
import { karnor, dreadlands } from './castle.mjs'; import { bores, setRim, loopAt, LINK, tubes } from './bore.mjs'; import { river } from './river.mjs'; import { CRAG, crag, rise } from './crag.mjs';
export const TUNNEL_AT = [304, 2144, 90]; // Unrest's place seen from Cauldron
/** centre line of the tunnel from the yard of Unrest to the open ground in Cauldron, each half in its own zone's coordinates */
export const TUNNEL_WAY = { unrest: [[0, 70], [0, 30], [0, -40], [100, -40], [200, -10], [270, -10], [270, -77], [323, -77], [323, -107]], cauldron: [[627, 2005], [697, 2005], [697, 1935], [704, 1900], [690, 1860], [690, 1828], [684, 1800], [680, 1768], [680, 1715]] };
const inTunnel = (x0, x1, z0, z1) => z1 <= 33 || (x0 >= 240 && z1 <= 201);
function tunnel(z, meshes) {
  const out = []; for (const m of meshes) { const P = m.pos; let n = null; for (let t = 0; t < m.pmat.length; t++) { const mt = m.mats[m.pmat[t]]; if (!mt?.cls || mt.cls.k === K.SKIP) continue; const v = [0, 1, 2].map((q) => m.idx[t * 3 + q]), X = v.map((i) => -P[i * 3 + 1]), Z = v.map((i) => -P[i * 3]), x0 = Math.min(...X), x1 = Math.max(...X), z0 = Math.min(...Z), z1 = Math.max(...Z); const kill = () => { m.idx[t * 3 + 1] = m.idx[t * 3 + 2] = m.idx[t * 3]; };
      if (z === 'cauldron') { if (!/^(newbrick|xgrasdir|bricstran|dircstran)/.test(mt.tex) || x0 < 610 || x1 > 725 || z0 < 1760 || z1 > 2120) continue; if (z1 > 2038) { kill(); continue; } } else { if (!inTunnel(x0, x1, z0, z1) || !/^(newbrick|xgrasdir)/.test(mt.tex) || (x0 >= 259.5 ? z1 > 80.5 : x0 >= 240)) continue; }
      const far = z === 'unrest' && x0 >= 259.5; n ||= { ...m, pos: [], uv: [], col: m.col ? [] : m.col, idx: [], pmat: [], mats: m.mats.map((q) => q?.cls ? { ...q, cls: { k: K.STRUCT } } : q) }; const b = n.pos.length / 3; for (const i of v) { let x = -P[i * 3 + 1], w = -P[i * 3]; if (far) { w = -20 - w - (w > 30 ? 7 : 0); if (x > 300) x -= 7; } n.pos.push(-w, -x, P[i * 3 + 2]); n.uv.push(m.uv[i * 2], m.uv[i * 2 + 1]); if (m.col) n.col.push(m.col[i]); } n.idx.push(...(far ? [b, b + 2, b + 1] : [b, b + 1, b + 2])); n.pmat.push(m.pmat[t]); kill(); }
    if (n) { n.pos = Float32Array.from(n.pos); n.tunnel = true; out.push(n); } }
  meshes.push(...out);
}
// The walled way from Lesser Faydark into Castle Mistmoore: each zone holds a copy of it that ends blind just past its zone line, equally wide
// and with walls equally high. The blind ends are cut off and the two halves set end to end.
export const CASTLE_AT = [-3488, 1600, 182]; // Mistmoore's place seen from Lesser Faydark
const WAY = { lfaydark: { cut: (x0, x1, z0, z1) => (x0 >= -3420 && x1 <= -3324 && z0 >= 1030 && z1 <= 1154.5) || (z0 >= 1181 && x0 >= -3374 && x1 <= -3324), tex: 'mmwall.bmp', y: [0, 112], k: [.02, 1 / 112], walls: [[-3373, 1154, -3325, 1154, -3359, 1170], [-3345, 1182, -3325, 1182, -3335, 1170]] },
  mistmoore: { cut: (x0, x1, z0, z1) => z1 <= -391.5 && x0 >= 60 && (x0 < 111 || z1 <= -419), tex: 'rockwall.bmp', y: [-182, -70], k: [.012, 1 / 85], walls: [[112, -392, 115, -422, 126, -405], [140, -420, 143, -422, 126, -405]], floor: ['grass.bmp', 112, 140, -422, -392] } };
function way(z, meshes) { const W = WAY[z]; let host = null, land = null, n = 0; for (const m of meshes) for (let t = 0; t < m.pmat.length; t++) { const mt = m.mats[m.pmat[t]]; if (!mt?.tex) continue; const v = [0, 1, 2].map((q) => m.idx[t * 3 + q] * 3), X = v.map((i) => -m.pos[i + 1]), Z = v.map((i) => -m.pos[i]); if (!W.cut(Math.min(...X), Math.max(...X), Math.min(...Z), Math.max(...Z))) continue; if (mt.tex === W.tex) host = [m, m.pmat[t], v[0] / 3]; if (mt.tex === W.floor?.[0]) land = [m, m.pmat[t], v[0] / 3]; m.idx[t * 3 + 1] = m.idx[t * 3 + 2] = m.idx[t * 3]; n++; }
  const add = ([m, mat, c], pts, uv, inside) => { const o = { ...m, pos: [], uv: uv.flat(), col: m.col ? pts.map(() => m.col[c]) : m.col, idx: [], pmat: [mat, mat] }; for (const [x, y, w] of pts) o.pos.push(-w, -x, y); const [a, b, d] = pts, u = b.map((e, k) => e - a[k]), w = d.map((e, k) => e - a[k]), N = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], s = N.reduce((q, e, k) => q + e * (inside[k] - a[k]), 0); o.idx = s > 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]; o.pos = Float32Array.from(o.pos); meshes.push(o); };
  const [y0, y1] = W.y; for (const [xa, za, xb, zb, xi, zi] of W.walls) { const l = Math.hypot(xb - xa, zb - za) * W.k[0], h = (y1 - y0) * W.k[1]; add(host, [[xa, y0, za], [xb, y0, zb], [xb, y1, zb], [xa, y1, za]], [[0, 0], [l, 0], [l, h], [0, h]], [xi, (y0 + y1) / 2, zi]); }
  if (W.floor) { const [, a, b, c, d] = W.floor; add(land, [[a, y0, c], [b, y0, c], [b, y0, d], [a, y0, d]], [[0, 0], [.65, 0], [.65, .7], [0, .7]], [(a + b) / 2, y0 + 10, (c + d) / 2]); } return n; }
const JOIN = { 'ecommons>nro': [-850, 1060, 0], 'nro>ecommons': [-1270, -1690, 0], 'freportw>ecommons': [-785, 28, -28], 'ecommons>freportw': [1565, 23, -54], 'freporte>nro': [689, 1236, -56], 'nro>freporte': [-349, -4054, -28], 'lfaydark>mistmoore': [-3360, 1180, 0], 'mistmoore>lfaydark': [128, -420, -182], 'dreadlands>karnor': [1846, -600, 23], 'karnor>dreadlands': [-530, -16, 0] };
const GATE = { unrest: [323, -107, 0] }, TUNNEL = { unrest: (x0, x1, z0, z1, tex) => inTunnel(x0, x1, z0, z1) || /^(tile|palette)/.test(tex) || (/^topground2/.test(tex) && !(x1 < -262 && z0 > 590)) , // and the earth banks of its mounds, which the smooth terrain replaces
  // both neighbours of Freeport carry a copy of its outer wall; Freeport has the real one
  nro: (x0, x1, z0, z1, tex) => /^freewal/.test(tex), ecommons: (x0, x1, z0, z1, tex) => /^freewal/.test(tex),
  // one ceiling covers the whole city of the Plane of Hate
  hateplane: (x0, x1, z0, z1, tex) => /^fpcling/.test(tex) };
// zones where a cave runs through a mound: the ground on top stays
export const LEVEL = new Set(['freportn', 'freportw', 'freporte']); // cities on level ground
const MOUND = new Set(['unrest']);
export function zoneData(file, joined = true) { const D = JSON.parse(fs.readFileSync(file)); for (const e of D.edges) { if (TURN.has(e.a) && e.ax != null) { e.ax = -e.ax; e.ay = -e.ay; } if (TURN.has(e.b) && e.bx != null) { e.bx = -e.bx; e.by = -e.by; }
  for (const [k, x, y, z] of [['a', 'ax', 'ay', 'az'], ['b', 'bx', 'by', 'bz']]) if (GATE[e[k]] && e.kind === 'line') [e[x], e[y], e[z]] = GATE[e[k]]; if (joined) for (const [k, o, x, y, z] of [['a', 'b', 'ax', 'ay', 'az'], ['b', 'a', 'bx', 'by', 'bz']]) { const g = JOIN[e[k] + '>' + e[o]]; if (g) [e[x], e[y], e[z]] = g; } } return D; }
// Cities name their walls after shops ("bnkxwl01"), so there the shape decides: a texture used only on upright faces is masonry.
const TOWN = new Set('grobb halas qrg oggok qeynos qeynos2 freporte freportn freportw rivervale cazicthule felwithea felwitheb erudnext paineel crushbone mistmoore unrest cabeast cabwest citymist karnor kael'.split(' '));
const NATURE = /rock|rk\d*$|mnt|mount|mtn|cliff|tree|palette|grass|grs|dirt|trunk|canal|agua|underwa|slime|snow/, WALLNAME = /[xn]w0?\d|[xn]wl|trm\d|trim|hedge|extwal|entryway|slabs$|cywleav/;
function masonry(meshes) { const q = {}; for (const m of meshes) for (let t = 0; t < m.pmat.length; t++) { const mt = m.mats[m.pmat[t]]; if (mt?.cls?.k !== K.GROUND) continue; const P = m.pos, [a, b, c] = [0, 1, 2].map((i) => m.idx[t * 3 + i] * 3); const u = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], w = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]]; const x = u[1] * w[2] - u[2] * w[1], y = u[2] * w[0] - u[0] * w[2], z = u[0] * w[1] - u[1] * w[0], A = Math.hypot(x, y, z); if (!A) continue; const e = q[mt.tex] ||= [0, 0]; e[0] += A; if (Math.abs(z) / A < 0.12) e[1] += A; } const set = new Set(); for (const n in q) { const s = n.replace(/\.\w+$/, ''); if (WALLNAME.test(s) || (q[n][1] / q[n][0] > 0.85 && !NATURE.test(s))) set.add(n); } for (const m of meshes) for (const mt of m.mats) if (mt?.cls?.k === K.GROUND && set.has(mt.tex)) mt.cls = { k: K.STRUCT }; }
// Freeport's cities each carry their own copy of the passages between them. Laid in their true places the copies meet face to
// face, so North and East leave out whatever West Freeport already has. East stands four units off the grid the zones are laid on.
const NUDGE = { freporte: 4 }, TWIN = { freportn: [616, -672, [[560, 740, -430, -110], [-20, 170, -380, -90]]], freporte: [560, 528, [[840, 1000, -10, 170], [560, 740, 330, 470]]] };
function twins(z, meshes) { const [ox, oz, boxes] = TWIN[z], at = (m, t, x, w) => [0, 1, 2].map((q) => { const i = m.idx[t * 3 + q] * 3; return [-m.pos[i + 1] + x, m.pos[i + 2], -m.pos[i] + w]; }), near = (v) => boxes.some((b) => v.every((p) => p[0] > b[0] && p[0] < b[1] && p[2] > b[2] && p[2] < b[3])), solid = (m, t) => m.mats[m.pmat[t]]?.cls?.k === K.STRUCT;
  const face = (v) => { const u = v[1].map((c, i) => c - v[0][i]), w = v[2].map((c, i) => c - v[0][i]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n); return l < .01 ? null : { v, n: n.map((c) => c / l), d: (n[0] * v[0][0] + n[1] * v[0][1] + n[2] * v[0][2]) / l }; };
  const has = (f, p) => { for (let i = 0; i < 3; i++) { const a = f.v[i], b = f.v[(i + 1) % 3], e = b.map((c, k) => c - a[k]), q = p.map((c, k) => c - a[k]); if ((e[1] * q[2] - e[2] * q[1]) * f.n[0] + (e[2] * q[0] - e[0] * q[2]) * f.n[1] + (e[0] * q[1] - e[1] * q[0]) * f.n[2] < -.8 * Math.hypot(...e)) return false; } return true; };
  const F = []; for (const m of loadZone('freportw').meshes) for (let t = 0; t < m.pmat.length; t++) if (solid(m, t)) { const v = at(m, t, 0, 0); if (near(v)) { const f = face(v); if (f) F.push(f); } }
  let n = 0; for (const m of meshes) for (let t = 0; t < m.pmat.length; t++) { if (!solid(m, t)) continue; const v = at(m, t, ox, oz); if (!near(v)) continue; const f = face(v); if (!f) continue; const c = [0, 1, 2].map((k) => (v[0][k] + v[1][k] + v[2][k]) / 3), G = F.filter((g) => g.n[0] * f.n[0] + g.n[1] * f.n[1] + g.n[2] * f.n[2] > .99 && Math.abs(g.n[0] * c[0] + g.n[1] * c[1] + g.n[2] * c[2] - g.d) < .8);
    if ([c, ...v.map((p) => p.map((q, k) => q * .8 + c[k] * .2))].every((p) => G.some((g) => has(g, p)))) { n++; for (let q = 1; q < 3; q++) m.idx[t * 3 + q] = m.idx[t * 3]; } } return n; }
export function loadZone(z) {
  const a = openS3D(EQ + z + '.s3d'); const w = parseWLD(a.get(z + '.wld'));
  const meshes = w.meshes(); const tex = new Map();
  const texInfo = (name) => { if (!name) return null; if (tex.has(name)) return tex.get(name); const im = decode(a.get(name)); let r = null; if (im) { if (/^ice\d/.test(name)) for (let i = 0; i < im.data.length; i += 4) if (im.data[i] > 200 && im.data[i + 1] < 40 && im.data[i + 2] > 200) { im.data[i] = 120; im.data[i + 1] = 158; im.data[i + 2] = 180; } let s = [0, 0, 0]; for (let i = 0; i < im.data.length; i += 4) for (let k = 0; k < 3; k++) s[k] += im.data[i + k]; const n = im.data.length / 4; r = { c: s.map((v) => v / n), im, small: resize(im, 32, 32).data }; } tex.set(name, r); return r; };
  for (const m of meshes) for (const mt of m.mats) { const t = texInfo(mt.tex); mt.info = t; mt.cls = mt.method === 0 ? { k: K.SKIP } : classify(mt.tex, t?.c); }
  let inst = []; if (a.has('objects.wld')) inst = parseWLD(a.get('objects.wld')).instances().filter((i, k) => !(k === 0 && i.name === '') );
  // Freeport's floors, roofs and wall tops ("vltflor1", "brownrf1", "freetop1") carry shop names too: only its earth, grass and water beds are land
  if (/^freport/.test(z)) for (const m of meshes) for (const mt of m.mats) if (mt?.cls?.k === K.GROUND && !/^(dirt|grass|grs|aquaduc)/.test(mt.tex)) mt.cls = { k: K.STRUCT }; else if (/^aquad/.test(mt?.tex || '')) mt.cls = { k: K.GROUND, t: G.ROCK };
  if (TOWN.has(z)) masonry(meshes); if (CRAG[z]) crag(z, meshes, pushpull, inst);
  // the towers of the City of Mist float in the game, each on its own clod of earth: that earth belongs to the tower, not to the land
  if (z === 'citymist') for (const m of meshes) for (let t = 0; t < m.pmat.length; t++) { const mt = m.mats[m.pmat[t]]; if (mt?.cls?.k !== K.GROUND || Math.min(...[0, 1, 2].map((q) => m.pos[m.idx[t * 3 + q] * 3 + 2])) < 200) continue; let k = m.mats.findIndex((q) => q?.clod === mt.tex); if (k < 0) k = m.mats.push({ ...mt, cls: { k: K.STRUCT }, clod: mt.tex }) - 1; m.pmat[t] = k; }
  if (TURN.has(z)) { for (const p of new Set(meshes.map((m) => m.pos))) for (let i = 0; i < p.length; i += 3) { p[i] = -p[i]; p[i + 1] = -p[i + 1]; } for (const i of inst) { i.x = -i.x; i.y = -i.y; i.rot[2] += 180; } }
  if (NUDGE[z]) { for (const p of new Set(meshes.map((m) => m.pos))) for (let i = 0; i < p.length; i += 3) p[i] -= NUDGE[z]; for (const i of inst) i.x -= NUDGE[z]; }
  if (TWIN[z]) { const n = twins(z, meshes); if (process.env.SAY) console.log(z, 'doubled faces left out', n); }
  if (z === 'unrest' || z === 'cauldron') tunnel(z, meshes);
  if (WAY[z]) way(z, meshes);
  if (z === 'karnor') karnor(meshes); if (z === 'dreadlands') dreadlands(meshes, inst);
  if (TUNNEL[z]) for (const m of meshes) if (!m.tunnel) for (let t = 0; t < m.pmat.length; t++) { const v = [0, 1, 2].map((q) => m.idx[t * 3 + q] * 3), X = v.map((i) => -m.pos[i + 1]), Z = v.map((i) => -m.pos[i]); if (TUNNEL[z](Math.min(...X), Math.max(...X), Math.min(...Z), Math.max(...Z), m.mats[m.pmat[t]]?.tex || '')) for (let q = 1; q < 3; q++) m.idx[t * 3 + q] = m.idx[t * 3]; }
  if (z === 'butcher') for (let i = inst.length - 1; i >= 0; i--) if (/^btow/.test(inst[i].name)) inst.splice(i, 1); // the leaning rocks that look like giant stumps
  bores(z, meshes, inst); if (z === 'firiona' || z === 'lakeofillomen') river(z, meshes); return { a, meshes, inst, texInfo };
}
{ let rim = null; setRim(() => rim ||= loopAt(tubes(loadZone('dreadlands').meshes), LINK.to, 40)); }

/** fill cells below `lim` from their surroundings, coarse to fine */
export function pushpull(src, W, H, lim) {
  const lv = [{ d: Float32Array.from(src), W, H, w: Float32Array.from(src, (v) => v > lim ? 1 : 0) }]; for (let i = 0; i < src.length; i++) if (src[i] <= lim) lv[0].d[i] = 0;
  while (lv.at(-1).W > 2 || lv.at(-1).H > 2) { const p = lv.at(-1), w = (p.W + 1) >> 1, h = (p.H + 1) >> 1, d = new Float32Array(w * h), q = new Float32Array(w * h); for (let y = 0; y < p.H; y++) for (let x = 0; x < p.W; x++) { const i = y * p.W + x, o = (y >> 1) * w + (x >> 1); d[o] += p.d[i] * p.w[i]; q[o] += p.w[i]; } for (let i = 0; i < d.length; i++) if (q[i]) { d[i] /= q[i]; q[i] = Math.min(1, q[i]); } lv.push({ d, W: w, H: h, w: q }); }
  for (let l = lv.length - 2; l >= 0; l--) { const a = lv[l], b = lv[l + 1]; for (let y = 0; y < a.H; y++) for (let x = 0; x < a.W; x++) { const i = y * a.W + x; if (a.w[i] >= 1) continue; const fx = Math.max(0, x / 2 - 0.25), fy = Math.max(0, y / 2 - 0.25), X = Math.min(b.W - 1, fx | 0), Y = Math.min(b.H - 1, fy | 0), X1 = Math.min(b.W - 1, X + 1), Y1 = Math.min(b.H - 1, Y + 1), u = fx - X, v = fy - Y; const s = (b.d[Y * b.W + X] * (1 - u) + b.d[Y * b.W + X1] * u) * (1 - v) + (b.d[Y1 * b.W + X] * (1 - u) + b.d[Y1 * b.W + X1] * u) * v; a.d[i] = a.d[i] * a.w[i] + s * (1 - a.w[i]); a.w[i] = 1; } }
  return lv[0].d;
}

/** the two garden pools of Unrest are basins with a rim, drawn as buildings: the grass and the path between them stay dry */
export const isPool = (z, x, y) => z === 'unrest' && Math.abs(x) <= 40 && y >= 228 && y <= 302;

export function raster(z) {
  const { meshes, inst } = loadZone(z);
  let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
  for (const m of meshes) if (m.tunnel !== 'bore') for (let t = 0; t < m.pmat.length; t++) { const c = m.mats[m.pmat[t]]?.cls?.k; if (!c || c === K.WATER) continue; for (let q = 0; q < 3; q++) { const i = m.idx[t * 3 + q] * 3, X = -m.pos[i + 1], Z = -m.pos[i]; if (X < x0) x0 = X; if (X > x1) x1 = X; if (Z < z0) z0 = Z; if (Z > z1) z1 = Z; } }
  x0 = Math.floor(x0 / CELL) * CELL; z0 = Math.floor(z0 / CELL) * CELL; const W = Math.ceil((x1 - x0) / CELL) + 1, H = Math.ceil((z1 - z0) / CELL) + 1;
  const h = new Float32Array(W * H).fill(-1e6), rgb = new Uint8Array(W * H * 3), cls = new Uint8Array(W * H).fill(255), wat = new Float32Array(W * H).fill(-1e6), top = new Float32Array(W * H).fill(-1e6), face = new Uint8Array(W * H), sfl = new Float32Array(W * H).fill(1e6);
  const water = [], fl = new Float32Array(W * H).fill(-1e6); // water triangles; height of sloping streams and falls, which keep the client's own surface
  for (const m of meshes) { const P = m.pos;
    for (let t = 0; t < m.pmat.length; t++) { const mt = m.mats[m.pmat[t]]; const c = mt?.cls; if (!c || c.k === K.SKIP || m.tunnel) continue;
      const i0 = m.idx[t * 3], i1 = m.idx[t * 3 + 1], i2 = m.idx[t * 3 + 2];
      const ax = -P[i0 * 3 + 1], az = -P[i0 * 3], ay = P[i0 * 3 + 2], bx = -P[i1 * 3 + 1], bz = -P[i1 * 3], by = P[i1 * 3 + 2], cx = -P[i2 * 3 + 1], cz = -P[i2 * 3], cy = P[i2 * 3 + 2];
      // orientation: client triangles are clockwise seen from their front
      const den = (bx - ax) * (cz - az) - (cx - ax) * (bz - az); if (Math.abs(den) < 1e-3) continue; const up = den > 0; if (c.k === K.WATER && (mt.canal || isPool(z, ax, az))) continue;
      const fall = c.k === K.WATER && (/fall|trfl|stwt|wf00/.test(mt.tex) || Math.abs(den) < 0.75 * Math.hypot((by - ay) * (cz - az) - (cy - ay) * (bz - az), den, (bx - ax) * (cy - ay) - (cx - ax) * (by - ay)));
      if (c.k === K.WATER && !fall) water.push(ax, ay, az, bx, by, bz, cx, cy, cz);
      const gx0 = Math.max(0, Math.ceil((Math.min(ax, bx, cx) - x0) / CELL)), gx1 = Math.min(W - 1, Math.floor((Math.max(ax, bx, cx) - x0) / CELL)), gz0 = Math.max(0, Math.ceil((Math.min(az, bz, cz) - z0) / CELL)), gz1 = Math.min(H - 1, Math.floor((Math.max(az, bz, cz) - z0) / CELL));
      const sm = mt.info?.small, U = m.uv, v3 = Math.abs(ay - by) + Math.abs(ay - cy);
      for (let gz = gz0; gz <= gz1; gz++) for (let gx = gx0; gx <= gx1; gx++) {
        const px = x0 + gx * CELL, pz = z0 + gz * CELL; const l1 = ((px - ax) * (cz - az) - (cx - ax) * (pz - az)) / den, l2 = ((bx - ax) * (pz - az) - (px - ax) * (bz - az)) / den, l0 = 1 - l1 - l2; if (l0 < -1e-4 || l1 < -1e-4 || l2 < -1e-4) continue;
        const y = ay * l0 + by * l1 + cy * l2 - (mt.paved ? 2.5 : 0), o = gz * W + gx;
        if (c.k === K.WATER) { if (fall) { if (y > fl[o]) fl[o] = y; } else if (y > wat[o]) wat[o] = y; continue; }
        if (y > top[o]) { top[o] = y; face[o] = up ? 1 : 2; }
        if (c.k === K.STRUCT) { if (up && y < sfl[o]) sfl[o] = y; continue; }
        if (c.k === K.GROUND || c.k === K.LAVA) { if (!up) continue; if (y > h[o]) { h[o] = y; cls[o] = c.k === K.LAVA ? 100 : c.t; if (sm) { let u = U[i0 * 2] * l0 + U[i1 * 2] * l1 + U[i2 * 2] * l2, v = U[i0 * 2 + 1] * l0 + U[i1 * 2 + 1] * l1 + U[i2 * 2 + 1] * l2; u -= Math.floor(u); v = Math.ceil(v) - v; const s = (Math.min(31, v * 32 | 0) * 32 + Math.min(31, u * 32 | 0)) * 4; rgb[o * 3] = sm[s]; rgb[o * 3 + 1] = sm[s + 1]; rgb[o * 3 + 2] = sm[s + 2]; if (/^sfrg/.test(mt.tex)) cls[o] = sm[s] > sm[s + 1] ? G.ROCK : G.GRASS; /* the ragged edge between turf and rock */ } } }
      } } }
  // fill cut-outs under buildings, then keep the ground just below any street or floor close to it
  // level cities: a floor at the height of the nearest street has the ground right under it, not the slope of whatever lies
  // below the city, or its houses look as if they float
  let street = null, floor = null; if (LEVEL.has(z)) { const n = W * H, q = [], d = new Int16Array(n).fill(-1); street = new Float32Array(n).fill(-1e6); floor = new Float32Array(n).fill(1e6); for (let i = 0; i < n; i++) if (h[i] > -1e5 && top[i] - h[i] < 1 && wat[i] < -1e5) { street[i] = h[i]; d[i] = 0; q.push(i); } for (let a = 0; a < q.length; a++) { const i = q[a], x = i % W; if (d[i] > 40) continue; for (const k of [x ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) if (k >= 0 && k < n && d[k] < 0) { d[k] = d[i] + 1; street[k] = street[i]; q.push(k); } } }
  const F = pushpull(h, W, H, -1e5); const cap = new Float32Array(W * H).fill(1e6), mound = MOUND.has(z);
  for (const m of meshes) { const P = m.pos; if (m.tunnel) continue; for (let t = 0; t < m.pmat.length; t++) { if (m.mats[m.pmat[t]]?.cls?.k !== K.STRUCT) continue; const i0 = m.idx[t * 3] * 3, i1 = m.idx[t * 3 + 1] * 3, i2 = m.idx[t * 3 + 2] * 3; const ax = -P[i0 + 1], az = -P[i0], ay = P[i0 + 2], bx = -P[i1 + 1], bz = -P[i1], by = P[i1 + 2], cx = -P[i2 + 1], cz = -P[i2], cy = P[i2 + 2]; const den = (bx - ax) * (cz - az) - (cx - ax) * (bz - az); if (den < 1e-3) continue;
    const nl = Math.hypot((by - ay) * (cz - az) - (cy - ay) * (bz - az), den, (bx - ax) * (cy - ay) - (cx - ax) * (by - ay)); if (den / nl < 0.7) continue;
    const gx0 = Math.max(0, Math.floor((Math.min(ax, bx, cx) - x0) / CELL)), gx1 = Math.min(W - 1, Math.ceil((Math.max(ax, bx, cx) - x0) / CELL)), gz0 = Math.max(0, Math.floor((Math.min(az, bz, cz) - z0) / CELL)), gz1 = Math.min(H - 1, Math.ceil((Math.max(az, bz, cz) - z0) / CELL));
    for (let gz = gz0; gz <= gz1; gz++) for (let gx = gx0; gx <= gx1; gx++) { const px = x0 + gx * CELL, pz = z0 + gz * CELL; const l1 = ((px - ax) * (cz - az) - (cx - ax) * (pz - az)) / den, l2 = ((bx - ax) * (pz - az) - (px - ax) * (bz - az)) / den, l0 = 1 - l1 - l2; if (l0 < -0.15 || l1 < -0.15 || l2 < -0.15) continue; const y = ay * l0 + by * l1 + cy * l2, o = gz * W + gx; if (mound && h[o] > -1e5 && h[o] >= top[o] - 1 && h[o] > y + 10) continue; if (z === 'unrest' && y < -3) continue; /* its cellar lies under the lawn */ if (floor && y > street[o] - 3.5 && y < street[o] + 4.5 && y < floor[o]) floor[o] = y; if (Math.abs(y - F[o]) < 45 && y < cap[o]) cap[o] = y; } } }
  const g2 = new Float32Array(W * H); for (let i = 0; i < W * H; i++) g2[i] = Math.min(F[i], cap[i] - 2.5); if (floor) for (let i = 0; i < W * H; i++) if (floor[i] < 1e5) g2[i] = h[i] > floor[i] - 4 ? Math.min(h[i], floor[i] - 0.4) : floor[i] - 0.4;
  // and the bare spots between such houses follow street and floors too
  if (floor) { const F2 = pushpull(Float32Array.from(h, (v, i) => floor[i] < 1e5 ? g2[i] : v > -1e5 && top[i] - v < 1 ? v : -1e6), W, H, -1e5); for (let i = 0; i < W * H; i++) if (h[i] < -1e5 && floor[i] > 1e5 && wat[i] < -1e5 && F2[i] > g2[i]) g2[i] = Math.min(F2[i], street[i] > -1e5 ? street[i] : F2[i]); }
  // open water whose bed is drawn as water too: the fill above must not bury it
  for (let i = 0; i < W * H; i++) if (h[i] < -1e5 && wat[i] > -1e5 && wat[i] > top[i] && g2[i] > wat[i] - 9) { const x = i % W, near = [x ? i - 1 : i, x < W - 1 ? i + 1 : i, Math.max(0, i - W), Math.min(W * H - 1, i + W)].some((j) => h[j] > -1e5); g2[i] = wat[i] - (near ? 5 : 11); }
  for (let i = 0; i < W * H; i++) if (h[i] < -1e5 && wat[i] < -1e5 && fl[i] > -1e5 && fl[i] > top[i]) { h[i] = g2[i] = Math.min(fl[i] - 3, Math.max(fl[i] - 10, g2[i])); face[i] = 1; cls[i] = G.ROCK; rgb[i * 3] = 104; rgb[i * 3 + 1] = 98; rgb[i * 3 + 2] = 84; }
  if (z === 'unrest') for (let i = 0; i < W * H; i++) if (isPool(z, x0 + (i % W) * CELL, z0 + (i / W | 0) * CELL)) { h[i] = 0; g2[i] = -0.6; face[i] = 1; }
  let nG = 0, nUp = 0, nDn = 0; for (let i = 0; i < W * H; i++) { if (h[i] > -1e5) nG++; if (face[i] === 1) nUp++; else if (face[i] === 2) nDn++; }
  const out = { z, x0, z0, W, H, h, g: g2, rgb, cls, wat, top, face, sfl, water: new Float32Array(water), inst: inst.map((i) => ({ n: i.name, x: -i.y, y: i.z, z: -i.x, r: i.rot[2], rot: i.rot, s: i.scale })), stat: { ground: nG / (W * H), open: nUp / Math.max(1, nUp + nDn) } };
  return CRAG[z] ? rise(z, out) : out;
}

export async function pool(file, jobs, data = {}, n = Math.min(10, os.cpus().length - 2)) { // simple worker pool: worker gets {job}, answers {job,res}
  const res = new Map(); let q = 0; await Promise.all(Array.from({ length: Math.min(n, jobs.length) }, () => new Promise((ok, bad) => { const w = new Worker(file, { workerData: data, resourceLimits: { maxOldGenerationSizeMb: 4096 } }); const next = () => { if (q >= jobs.length) { w.postMessage(null); ok(); return; } w.postMessage(jobs[q++]); }; w.on('message', (m) => { if (m.err) console.log('ERR', m.job, m.err); res.set(m.job, m.res); next(); }); w.on('error', bad); next(); }))); return res;
}
if (!isMainThread && workerData?.step === 'zones') parentPort.on('message', (z) => { if (z === null) return process.exit(0); try { const r = raster(z); fs.writeFileSync(path.join(TMP, z + '.v8'), v8.serialize(r)); parentPort.postMessage({ job: z, res: r.stat }); } catch (e) { parentPort.postMessage({ job: z, err: e.stack }); } });
if (isMainThread && process.argv[1] === import.meta.filename) {
  fs.mkdirSync(TMP, { recursive: true }); const Z = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/zones.json'))).zones; const list = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(Z);
  const t = Date.now(); const r = await pool(import.meta.filename, list, { step: 'zones' }); console.log('zones', r.size, ((Date.now() - t) / 1000).toFixed(1) + 's');
  console.log([...r].filter(([z]) => Z[z].type !== 'outdoor').map(([z, s]) => `${z}:${s?.open.toFixed(2)}/${s?.ground.toFixed(2)}`).join(' '));
}
