// Step 2: place all zones in one world. Zone lines pull matching points together, footprints push apart.
// Heights are solved the same way, with coastal zones pinned so that their sea lies at y = 0.
import fs from 'node:fs'; import path from 'node:path'; import v8 from 'node:v8';
import { TMP, CELL, TURN, TUNNEL_AT, CASTLE_AT, zoneData } from './zones.mjs'; import { KARNOR_AT } from './castle.mjs';
const ROOT = path.resolve(import.meta.dirname, '../..'); const D = zoneData(path.join(ROOT, 'data/zones.json'), false);
const OPEN = new Set('grobb halas qrg oggok qeynos qeynos2 freporte freportn freportw rivervale cazicthule felwithea felwitheb erudnext paineel crushbone mistmoore unrest cabeast cabwest citymist karnor kael highpass'.split(' '));
const Z = {}; const U = 128;
for (const d of Object.values(D.zones)) {
  const r = v8.deserialize(fs.readFileSync(path.join(TMP, d.short + '.v8'))); const kind = d.type === 'plane' ? 'plane' : d.type === 'ocean' ? 'ocean' : d.type === 'outdoor' || OPEN.has(d.short) ? 'surface' : 'under';
  const z = { s: d.short, kind, city: OPEN.has(d.short), off: [...d.off], y: 0, r, cont: d.cont };
  // land mask at 128 units: land above water; opened (erode+dilate) so thin canyon passages do not count
  const w = Math.ceil(r.W * CELL / U) + 2, h = Math.ceil(r.H * CELL / U) + 2; const cnt = new Uint16Array(w * h);
  let border = new Map();
  for (let y = 0; y < r.H; y++) for (let x = 0; x < r.W; x++) { const i = y * r.W + x; const wet = r.wat[i] > r.h[i]; if (r.h[i] > -1e5 && !wet) cnt[((y * CELL / U | 0) + 1) * w + (x * CELL / U | 0) + 1]++; if (wet && (x < 6 || y < 6 || x > r.W - 7 || y > r.H - 7)) { const k = Math.round(r.wat[i]); border.set(k, (border.get(k) || 0) + 1); } }
  let m = new Uint8Array(w * h); for (let i = 0; i < m.length; i++) m[i] = cnt[i] > (U / CELL) ** 2 * 0.4 ? 1 : 0;
  if (!z.city) { const er = new Uint8Array(w * h), R = 2; for (let y = R; y < h - R; y++) for (let x = R; x < w - R; x++) { let ok = 1; for (let a = -R; a <= R && ok; a++) for (let b = -R; b <= R; b++) if (!m[(y + a) * w + x + b]) { ok = 0; break; } er[y * w + x] = ok; } const di = new Uint8Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (er[y * w + x]) for (let a = -R; a <= R; a++) for (let b = -R; b <= R; b++) di[(y + a) * w + x + b] = 1; m = di; }
  z.m = m; z.w = w; z.h = h; z.mx = r.x0 - U; z.mz = r.z0 - U; z.area = m.reduce((s, v) => s + v, 0);
  const sea = [...border].sort((a, b) => b[1] - a[1])[0]; z.sea = sea && sea[1] > 260 ? sea[0] : null; Z[d.short] = z;
}
// lakes and rivers that touch the border but are not the sea
for (const s of ['cauldron', 'qey2hh1', 'northkarana', 'southkarana', 'eastkarana', 'lakerathe', 'lakeofillomen', 'nektulos', 'commons', 'ecommons', 'innothule', 'feerrott', 'swampofnohope', 'highpass', 'emeraldjungle', 'trakanon', 'frontiermtns', 'burningwood', 'dreadlands', 'everfrost', 'kithicor', 'misty', 'rivervale', 'beholder']) if (Z[s]) Z[s].sea = null;
console.log('sea', Object.values(Z).filter((z) => z.sea !== null && z.kind !== 'under').map((z) => z.s + ':' + z.sea).join(' '));
const near = (z, x, zz) => { const r = z.r; let best = 1e9; const gx = Math.round((x - r.x0) / CELL), gz = Math.round((zz - r.z0) / CELL); for (let a = -60; a <= 60; a += 3) for (let b = -60; b <= 60; b += 3) { const X = gx + b, Y = gz + a; if (X < 0 || Y < 0 || X >= r.W || Y >= r.H) continue; if (r.top[Y * r.W + X] > -1e5) best = Math.min(best, Math.hypot(a, b) * CELL); } return best; };
const E = []; const bad = [];
for (const e of D.edges) { if ((e.a === 'stonebrunt') !== (e.b === 'stonebrunt') || e.kind !== 'line' || e.bx == null || e.approx || !Z[e.a] || !Z[e.b]) continue; const da = near(Z[e.a], e.ax, e.ay), db = near(Z[e.b], e.bx, e.by); if (da > 400 || db > 400) { bad.push(`${e.a}>${e.b} ${da | 0}/${db | 0}`); continue; } E.push(e); }
console.log('edges', E.length, 'dropped', bad.join('; '));
const surf = Object.values(Z).filter((z) => z.kind === 'surface');
// initial nudges where the automatic start is a tangle
const nud = { stonebrunt: [-1500, 13000], cobaltscar: [-6500, 1500], wakening: [1500, 4500], sirens: [-4000, 1000], skyshrine: [-3000, 2000], warrens: [-500, 5000] };
for (const s in nud) { Z[s].off[0] += nud[s][0]; Z[s].off[1] += nud[s][1]; }
const body = Object.values(Z).filter((z) => z.kind === 'surface' || z.kind === 'under'); const Eb = E.filter((e) => Z[e.a].kind !== 'plane' && Z[e.b].kind !== 'plane' && Z[e.a].kind !== 'ocean' && Z[e.b].kind !== 'ocean');
const Es = E.filter((e) => Z[e.a].kind === 'surface' && Z[e.b].kind === 'surface');
const nb = new Set(Eb.map((e) => e.a + '|' + e.b)); const linked = (a, b) => nb.has(a.s + '|' + b.s) || nb.has(b.s + '|' + a.s);
const LINK = [['paineel', 'stonebrunt'], ['westwastes', 'cobaltscar'], ['wakening', 'cobaltscar'], ['gfaydark', 'crushbone'], ['qeytoqrg', 'everfrost']]; // joined through a dungeon
// Zones that fit together exactly in the client: the same streets, walls and corridors are drawn in both, so the
// places are given by their gates (checked against the client's own maps) and the whole group moves as one piece.
// Freeport: West at the origin, North and East at its gates, the plain of East Commonlands to the west and the corridor to
// the desert in the south. The Ro deserts share one straight coast, each zone due south of the last with their beaches in line.
// The numbers come from objects that both neighbours carry: 59 sand swells and signs shared by West Freeport and East
// Commonlands, 49 by East Freeport and North Ro, 329 trees and camps by the Commonlands, 40 by Oasis and South Ro.
const RIGID = [[['freportw', 0, 0], ['freportn', 616, -640], ['freporte', 560, 528], ['ecommons', -2392, 0], ['commons', -9096, 0], ['nro', 1608, 6000], ['oasis', 1608, 10432], ['sro', 1608, 13880]],
  [['cabeast', 0, 0], ['cabwest', 0, 0]], [['qeynos', 0, 0], ['qeynos2', 440, -616]], [['felwithea', 0, 0], ['felwitheb', -112, -104]]];
const team = {}; RIGID.forEach((g, i) => g.forEach((q) => { team[q[0]] = i; })); const mates = (a, b) => team[a] !== undefined && team[a] === team[b];
// a small canyon town between two big zones has to hold its neighbours apart, or it ends up buried under them
const WEDGE = new Set(['highpass']);
const N = 1600, st = 256;
for (let it = 0; it < N; it++) {
  const F = new Map(body.map((z) => [z, [0, 0, 1]])); const add = (z, x, y, k) => { const f = F.get(z); f[0] += x * k; f[1] += y * k; f[2] += k; };
  for (const e of Eb) { if (mates(e.a, e.b)) continue; const a = Z[e.a], b = Z[e.b]; const dx = b.off[0] + e.bx - a.off[0] - e.ax, dz = b.off[1] + e.by - a.off[1] - e.ay; add(a, dx, dz, 0.5); add(b, -dx, -dz, 0.5); }
  let tot = 0; const w = Math.min(1, it / 300) * 2.2;
  for (let i = 0; i < surf.length; i++) for (let j = i + 1; j < surf.length; j++) { const a = surf[i], b = surf[j]; if (mates(a.s, b.s)) continue; const ax = a.off[0] + a.mx, az = a.off[1] + a.mz, bx = b.off[0] + b.mx, bz = b.off[1] + b.mz;
    const x0 = Math.max(ax, bx), x1 = Math.min(ax + a.w * U, bx + b.w * U), y0 = Math.max(az, bz), y1 = Math.min(az + a.h * U, bz + b.h * U); if (x1 <= x0 || y1 <= y0) continue;
    let n = 0, X0 = 1e9, X1 = -1e9, Y0 = 1e9, Y1 = -1e9; for (let y = y0; y < y1; y += st) for (let x = x0; x < x1; x += st) if (a.m[((y - az) / U | 0) * a.w + ((x - ax) / U | 0)] && b.m[((y - bz) / U | 0) * b.w + ((x - bx) / U | 0)]) { n++; X0 = Math.min(X0, x); X1 = Math.max(X1, x); Y0 = Math.min(Y0, y); Y1 = Math.max(Y1, y); }
    if (!n) continue; const lk = linked(a, b); const tol = a.city || b.city ? 150 : WEDGE.has(a.s) || WEDGE.has(b.s) ? 60 : lk ? 900 : 300; const ex = n * st * st / (Y1 - Y0 + st), ey = n * st * st / (X1 - X0 + st); const sm = Math.min(ex, ey) - tol; if (sm <= 0) continue; tot += n;
    const cx = (ax + a.w * U / 2) - (bx + b.w * U / 2), cz = (az + a.h * U / 2) - (bz + b.h * U / 2); const wg = WEDGE.has(a.s) || WEDGE.has(b.s); const wa = wg ? 0.5 : b.area / (a.area + b.area), wb = 1 - wa; const p = Math.min(sm, 2500) * w * (wg ? 3 : 1);
    if (ex < ey) { const s = Math.sign(cx) || 1; const f = F.get(a), g = F.get(b); f[0] += s * p * wa * 2; g[0] -= s * p * wb * 2; f[2] += w; g[2] += w; } else { const s = Math.sign(cz) || 1; const f = F.get(a), g = F.get(b); f[1] += s * p * wa * 2; g[1] -= s * p * wb * 2; f[2] += w; g[2] += w; } }
  for (const z of body) { const f = F.get(z); z.off[0] += f[0] / f[2] * 0.5; z.off[1] += f[1] / f[2] * 0.5; }
  for (const g of RIGID) for (const k of [0, 1]) { const m = g.reduce((s, q) => s + Z[q[0]].off[k] - q[k + 1], 0) / g.length; for (const q of g) Z[q[0]].off[k] = m + q[k + 1]; }
  if (it % 300 === 0 || it === N - 1) console.log('it', it, 'overlap cells', tot);
}
// the arena is joined to the lake by a pass of its own, it must not stand in the water
Z.arena.off[0] = Z.lakerathe.off[0] + Z.lakerathe.r.x0 - (Z.arena.r.x0 + Z.arena.r.W * CELL) - 260;
// ---- land masses -> positions in the world
const comp = {}; for (const z of surf) comp[z.s] = z.s; const find = (s) => comp[s] === s ? s : (comp[s] = find(comp[s])); for (const e of Es) comp[find(e.a)] = find(e.b); for (const [a, b] of LINK) comp[find(a)] = find(b);
const box = (zs) => { let b = [1e9, 1e9, -1e9, -1e9]; for (const z of zs) for (let y = 0; y < z.h; y++) for (let x = 0; x < z.w; x++) if (z.m[y * z.w + x]) { const X = z.off[0] + z.mx + x * U, Y = z.off[1] + z.mz + y * U; b = [Math.min(b[0], X), Math.min(b[1], Y), Math.max(b[2], X), Math.max(b[3], Y)]; } return b; };
const grp = {}; for (const z of surf) (grp[find(z.s)] ||= []).push(z); const G = (s) => grp[find(s)]; for (const k in grp) console.log('land', k, grp[k].length, box(grp[k]).map((v) => v | 0).join(','));
const shift = (zs, dx, dz) => zs.forEach((z) => { z.off[0] += dx; z.off[1] += dz; });
const place = (zs, x, y, ax, ay) => { const b = box(zs); shift(zs, x - (b[0] + (b[2] - b[0]) * ax), y - (b[1] + (b[3] - b[1]) * ay)); };
place(G('qeynos'), 0, 0, 0.5, 0.5); const A = box(G('qeynos')); const fp = Z.freporte, qy = Z.qeynos; const at = (s, k) => Z[s].off[k] + Z[s].r[k ? 'z0' : 'x0'] + Z[s].r[k ? 'H' : 'W'] * CELL / 2;
{ const o = G('tox').filter((z) => z.s !== 'stonebrunt'); let b = box(o); shift(o, A[0] - 10500 - b[2], at('qeynos', 1) - at('erudnext', 1)); b = box(o); const t = box([Z.tox]), pn = box([Z.paineel]); place([Z.stonebrunt], (t[0] + t[2]) / 2 + 1500, Math.max(t[3], pn[3]) + 2400, 0.5, 0); }
const setC = (s, x, y) => { Z[s].off[0] += x - at(s, 0); Z[s].off[1] += y - at(s, 1); };
setC('erudsxing', (at('erudnext', 0) + at('qeynos', 0)) / 2, at('qeynos', 1) + 600);
{ const w = Z.oot.r.W * CELL; setC('oot', A[2] + 1500 + w / 2, at('freporte', 1)); const o = G('butcher'); const b = box(o); shift(o, A[2] + w + 2500 - b[0], at('freporte', 1) - at('butcher', 1)); }
const FB = box(G('butcher')); { const w = Z.timorous.r.W * CELL; setC('timorous', FB[2] + 3000 + w / 2, FB[3] + 2000); const o = G('firiona'); const b = box(o); shift(o, FB[2] + w * 1.06 - b[0], A[1] - 1000 - b[1]); }
{ const o = G('eastwastes'); const b = box(o); shift(o, 16000 - (b[0] + b[2]) / 2, A[3] + 10500 - b[1]); const e = D.edges.find((q) => q.a === 'iceclad' && q.b === 'eastwastes'); Z.iceclad.off = [Z.eastwastes.off[0] + e.bx - e.ax, Z.eastwastes.off[1] + e.by - e.ay]; }
// ---- heights
const lv = Object.values(Z).filter((z) => z.kind === 'surface' || z.kind === 'ocean'); for (const z of lv) z.y = z.sea !== null ? -z.sea : 0;
for (const z of lv) { const r = z.r, v = []; for (let i = 0; i < r.h.length; i += 7) if (r.h[i] > -1e5 && r.face[i] === 1 && !(r.wat[i] > r.h[i])) v.push(r.h[i]); v.sort((a, b) => a - b); z.low = v[v.length * 0.04 | 0] ?? 0; }
Z.paineel.low = 0; // the shaft down to The Hole must not lift the whole city above the forest it opens on
Z.freportw.y = Z.freportn.y = Z.freporte.y; Z.ecommons.y = Z.commons.y = Z.freportw.y + 26.5; Z.sro.y = Z.oasis.y; Z.cabwest.y = Z.cabeast.y; // the shared streets lie at the same height
const pinned = new Set([...lv.filter((z) => z.sea !== null).map((z) => z.s), 'freportw', 'freportn', 'ecommons', 'commons', 'sro', 'cabwest']); for (let it = 0; it < 3000; it++) for (const z of lv) { if (pinned.has(z.s)) continue; let s = 0, n = 0; for (const e of Es) { if (e.a === z.s) { s += Z[e.b].y + e.bz - e.az; n++; } else if (e.b === z.s) { s += Z[e.a].y + e.az - e.bz; n++; } } if (n) z.y += (s / n - z.y) * 0.5; z.y = Math.max(z.y, 16 - z.low); }
// ---- dungeons hang under their entrance, planes float above theirs
const placed = new Set(lv.map((z) => z.s)); let more = true; while (more) { more = false; for (const e of E) { const a = Z[e.a], b = Z[e.b]; if (placed.has(a.s) && !placed.has(b.s) && b.kind === 'under') { b.off = [a.off[0] + e.ax - e.bx, a.off[1] + e.ay - e.by]; b.y = a.y + e.az - e.bz; b.parent = a.s; placed.add(b.s); more = true; } } }
if (!placed.has('erudnint')) { setC('erudnint', at('erudnext', 0), at('erudnext', 1)); Z.erudnint.y = Z.erudnext.y - 400; Z.erudnint.parent = 'erudnext'; placed.add('erudnint'); }
const over = { fearplane: 'feerrott', hateplane: 'lavastorm', airplane: 'freporte', growthplane: 'wakening', mischiefplane: 'cobaltscar' }; for (const p in over) { setC(p, at(over[p], 0), at(over[p], 1)); Z[p].y = p === 'airplane' ? 9000 : 6500; Z[p].parent = over[p]; placed.add(p); }
console.log('unplaced', Object.keys(Z).filter((s) => !placed.has(s)));
const gap = Es.map((e) => [Math.hypot(Z[e.a].off[0] + e.ax - Z[e.b].off[0] - e.bx, Z[e.a].off[1] + e.ay - Z[e.b].off[1] - e.by) | 0, e.a, e.b, Math.round(Z[e.a].y + e.az - Z[e.b].y - e.bz)]).sort((a, b) => b[0] - a[0]); console.log('kept together', RIGID.map((g) => g.map((q) => q[0]).join(' ')).join(' | ')); console.log('largest gaps', gap.filter((_, i) => i % 2 === 0).slice(0, 14).map((g) => g.join(' ')).join(' | '));
{ const all = lv; let b = [1e9, 1e9, -1e9, -1e9]; for (const z of all) { b = [Math.min(b[0], z.off[0] + z.r.x0), Math.min(b[1], z.off[1] + z.r.z0), Math.max(b[2], z.off[0] + z.r.x0 + z.r.W * CELL), Math.max(b[3], z.off[1] + z.r.z0 + z.r.H * CELL)]; } for (const z of Object.values(Z)) { z.off[0] -= (b[0] + b[2]) / 2; z.off[1] -= (b[1] + b[3]) / 2; } console.log('world extent', b.map((v) => v | 0)); }
const out = {}; for (const z of Object.values(Z)) out[z.s] = { off: z.off.map((v) => Math.round(v / 8) * 8), y: Math.round(z.y * 10) / 10, kind: z.kind, city: z.city, sea: z.sea, parent: z.parent || null, turn: TURN.has(z.s) || undefined };
// places.json holds where the zones ended up: a change in one zone must not push the rest of the world about. Take a zone's line away to have it placed anew.
{ const at = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'places.json'))); for (const s in at) if (out[s]) { out[s].off = at[s].slice(0, 2); out[s].y = at[s][2]; } }
{ const c = out.cauldron, u = out.unrest; u.off = [c.off[0] + TUNNEL_AT[0], c.off[1] + TUNNEL_AT[1]]; u.y = Math.round((c.y + TUNNEL_AT[2]) * 10) / 10; } // the two halves of the tunnel fit exactly
{ const c = out.lfaydark, u = out.mistmoore; u.off = [c.off[0] + CASTLE_AT[0], c.off[1] + CASTLE_AT[1]]; u.y = Math.round((c.y + CASTLE_AT[2]) * 10) / 10; }
{ const c = out.dreadlands, u = out.karnor; u.off = [c.off[0] + KARNOR_AT[0], c.off[1] + KARNOR_AT[1]]; u.y = Math.round((c.y + KARNOR_AT[2]) * 10) / 10; } // inside the castle wall
{ const c = out.freportw, u = out.freportn; u.off = [c.off[0] + 616, c.off[1] - 672]; } // the walls of both passages meet: see TWIN in zones.mjs
fs.writeFileSync(path.join(TMP, 'layout.json'), JSON.stringify(out)); const simple = {}; for (const s in out) simple[s] = out[s].off; fs.writeFileSync(path.join(TMP, 'off.json'), JSON.stringify(simple));
