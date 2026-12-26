// Karnor's Castle inside the castle of the Dreadlands. The Dreadlands hold the outside: a paved terrace with steps, an entrance hall and an empty
// ring of wall. Karnor's own zone holds what is inside: the moat, the gatehouse, the courts, the keep and the catacombs, all carved out of one
// block whose sides run on upwards until the fog hides them. Here the two are one castle: Karnor stands in the ring at its own scale (its entrance
// hall fits the one outside to within a few feet), the ring is moved back so that it goes round the keep, and the sides of the
// block end where the building ends: the great wall as high as it is from outside, gatehouse and keep just above their highest rooms.
// Coordinates are Karnor's own: x east, z south, y up.
import { K } from './classify.mjs';
export const KARNOR_AT = [2376, -584, 23]; // Karnor's place seen from the Dreadlands
export const GATE = 62, KEEP = 70, WALL = 156, OUT = [-285, -412, 840, 387], BACK = 798, DOOR = [-50.9, 14];
/** the terrace round the castle, after the move */
export const TERRACE = [-790, -537, 980, 506];
const east = (x) => x <= 300 ? x : x <= 513 ? 300 + (x - 300) * (OUT[2] - 300) / 213 : x <= 707 ? OUT[2] + (x - 513) * (TERRACE[2] - OUT[2]) / 194 : TERRACE[2] + (x - 707) * .72;
// the outlines, as they run in the zone: the inside of the great wall, the front of the keep, the gatehouse
const RING = [[587.75, -252], [543.75, -252], [543.75, -286.75], [252, -286.75], [252, -238], [182, -238], [182, -286.75], [-147, -286.75], [-147, -259], [-168, -259], [-168, 210], [-119, 210], [-119, 259], [154, 259], [165, 242.25], [182, 217], [419.75, 217], [BACK, 217], [BACK, -252]];
const FRONT = [[587.75, -252], [587.75, -210], [543.75, -210], [543.75, -198], [531.75, -198], [531.75, -196], [503.75, -196], [503.75, -182], [431.75, -182], [431.75, -138], [473.75, -138], [473.75, -112], [475.75, -110], [531.75, -110], [531.75, -14], [477.75, -14], [477.75, -28], [455.75, -28], [455.75, -26], [433.75, -26], [433.75, -28], [427.75, -28], [427.75, -70], [419.75, -70], [419.75, -68], [395.75, -68], [395.75, -70], [377.75, -70], [377.75, -168], [356.75, -168], [356.75, -90], [342, -90], [342, -56], [252, -56], [252, 14], [338, 14], [338, 2], [361.75, 2], [361.75, 40], [365.75, 40], [365.75, 32], [405.75, 32], [405.75, 138], [419.75, 138], [419.75, 217], [BACK, 217], [BACK, -252]];
const HOUSE = [[114, 7], [114, 50], [106, 50], [106, 72], [104, 72], [104, 90], [84, 90], [84, 114], [58, 114], [58, 136], [26, 136], [26, 128], [-6, 128], [-6, 126], [-35, 126], [-35, 98], [-41, 98], [-41, 91], [-42, 91], [-42, 77], [-41, 77], [-41, 14], [-42, 14], [-42, -56], [-41, -56], [-41, -119], [-42, -119], [-42, -133], [-41, -133], [-41, -140], [-35, -140], [-35, -168], [-21, -168], [-21, -154], [14, -154], [14, -168], [26, -168], [26, -178], [58, -178], [58, -156], [82, -156], [82, -136], [104, -136], [104, -114], [106, -114], [106, -92], [114, -92], [114, -49]];
const BOX = [[OUT[0], OUT[1]], [OUT[2], OUT[1]], [OUT[2], OUT[3]], [OUT[0], OUT[3]]];
/** what lies inside an odd number of the outlines, in strips: [[x, z] x 4] */
export function strips(polys) { const E = [], Z = new Set(); for (const p of polys) p.forEach(([x, z], i) => { const [u, w] = p[(i + 1) % p.length]; Z.add(z); if (z !== w) E.push(z < w ? [x, z, u, w] : [u, w, x, z]); }); const z = [...Z].sort((a, b) => a - b), out = []; for (let i = 0; i + 1 < z.length; i++) { const a = z[i], b = z[i + 1], at = (e, v) => e[0] + (e[2] - e[0]) * (v - e[1]) / (e[3] - e[1]), l = E.filter((e) => e[1] <= a && e[3] >= b).map((e) => [at(e, a), at(e, b)]).sort((p, q) => p[0] + p[1] - q[0] - q[1]); for (let k = 0; k + 1 < l.length; k += 2) if (l[k + 1][0] - l[k][0] + l[k + 1][1] - l[k][1] > .02) out.push([[l[k][0], a], [l[k + 1][0], a], [l[k + 1][1], b], [l[k][1], b]]); } return out; }
const mix = (a, b, t) => { const o = a.map((v, i) => i < 5 ? v + (b[i] - v) * t : v); if (a.length > 5) { let c = 0; for (const s of [0, 8, 16, 24]) c |= Math.round((a[5] >>> s & 255) * (1 - t) + (b[5] >>> s & 255) * t) << s; o[5] = c >>> 0; } return o; };
/** the part of a face on one side of a level: s = 1 keeps what lies above v along the axis, -1 what lies below */
const clip = (p, ax, v, s) => { const o = []; p.forEach((a, i) => { const b = p[(i + 1) % p.length], d = (a[ax] - v) * s, e = (b[ax] - v) * s; if (d >= 0) o.push(a); if (d > 0 && e < 0 || d < 0 && e > 0) o.push(mix(a, b, d / (d - e))); }); return o; };
const span = (v, i) => [Math.min(...v.map((p) => p[i])), Math.max(...v.map((p) => p[i]))];
const normal = ([a, b, c]) => { const u = [0, 1, 2].map((i) => b[i] - a[i]), w = [0, 1, 2].map((i) => c[i] - a[i]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n) || 1; return n.map((q) => -q / l); };
/** where the picture on a face goes on, for any point of its plane */
const picture = ([a, b, c]) => { const e = [0, 1, 2].map((i) => b[i] - a[i]), f = [0, 1, 2].map((i) => c[i] - a[i]), D = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2], ee = D(e, e), ef = D(e, f), ff = D(f, f), q = ee * ff - ef * ef; return (p) => { const d = [0, 1, 2].map((i) => p[i] - a[i]), x = D(d, e), y = D(d, f), s = (x * ff - y * ef) / q, t = (y * ee - x * ef) / q; return [3, 4].map((i) => a[i] + (b[i] - a[i]) * s + (c[i] - a[i]) * t); }; };
/** goes through every face: f(points [x y z u v light], picture name, normal) gives nothing (leave it), null (drop it) or new faces */
function edit(meshes, o, f) { const add = []; for (const m of meshes) { let n = null; for (let t = 0; t < m.pmat.length; t++) { const mt = m.mats[m.pmat[t]]; if (!mt?.tex || !mt.cls || mt.cls.k === K.SKIP) continue; const id = [0, 1, 2].map((q) => m.idx[t * 3 + q]); if (id[0] === id[1]) continue; const v = id.map((i) => [-m.pos[i * 3 + 1] - o[0], m.pos[i * 3 + 2] - o[1], -m.pos[i * 3] - o[2], m.uv[i * 2], m.uv[i * 2 + 1], m.col ? m.col[i] : 0]); const r = f(v, mt.tex.replace(/\.\w+$/, ''), normal(v), m, t); if (r === undefined) continue; m.idx[t * 3 + 1] = m.idx[t * 3 + 2] = id[0]; for (const p of r || []) { if (p.length < 3) continue; n ||= { ...m, pos: [], uv: [], col: m.col ? [] : m.col, idx: [], pmat: [] }; const b = n.pos.length / 3; for (const q of p) { n.pos.push(-(q[2] + o[2]), -(q[0] + o[0]), q[1] + o[1]); n.uv.push(q[3], q[4]); if (m.col) n.col.push(q[5]); } for (let i = 1; i + 1 < p.length; i++) { n.idx.push(b, b + i, b + i + 1); n.pmat.push(m.pmat[t]); } } } if (n) { n.pos = Float32Array.from(n.pos); add.push(n); } } meshes.push(...add); }
const SKY = 0xf0201e18; // open to the sky, no torch near
/** new faces that carry on the picture of an old one */
function lay(meshes, o, host, faces, up) { const [m, mat, v] = host, uv = picture(v), n = { ...m, pos: [], uv: [], col: m.col ? [] : m.col, idx: [], pmat: [] }; for (const p of faces) { const b = n.pos.length / 3, N = normal(p), ok = N[0] * up[0] + N[1] * up[1] + N[2] * up[2] > 0; for (const q of p) { n.pos.push(-(q[2] + o[2]), -(q[0] + o[0]), q[1] + o[1]); n.uv.push(...uv(q)); if (m.col) n.col.push(SKY); } for (let i = 1; i + 1 < p.length; i++) { n.idx.push(...(ok ? [b, b + i, b + i + 1] : [b, b + i + 1, b + i])); n.pmat.push(mat); } } n.pos = Float32Array.from(n.pos); meshes.push(n); }
/** a surface of another nature than its picture says: paved ground is both drawn and stood on */
const as = (m, t, over) => { const mt = m.mats[m.pmat[t]], key = JSON.stringify(over); let k = m.mats.findIndex((q) => q?.as === mt.tex + key); if (k < 0) k = m.mats.push({ ...mt, ...over, as: mt.tex + key }) - 1; m.pmat[t] = k; };
const roof = (polys, y) => strips(polys).map((s) => s.map(([x, z]) => [x, y, z]));

export function karnor(meshes) { const O = [0, 0, 0], host = {};
  edit(meshes, O, (v, tex, n, m, t) => { const [x0, x1] = span(v, 0), [y0, y1] = span(v, 1);
    if (tex === 'evilwater1') { as(m, t, { canal: 1 }); return; } // moat and canals are part of the building
    as(m, t, tex === 'bwground1' && y1 > -35 && y0 > -30 ? { cls: { k: K.GROUND, t: 3 }, paved: 1 } : { cls: { k: K.STRUCT } });
    if (tex === 'kurfloor3' && n[1] > .9 && y1 < 1) host.floor ||= [m, m.pmat[t], v]; if (tex === 'outsidewall2' && y1 > 100) { if (n[2] > .9) host.n ||= [m, m.pmat[t], v]; if (n[2] < -.9) host.s ||= [m, m.pmat[t], v]; if (n[0] > .9) host.w ||= [m, m.pmat[t], v]; }
    // the hall stands outside already; its passage goes on through the wall to it
    if (x1 <= -272) return null; if (x0 < -272) { let p = v; if (tex === 'kurwalliz2p' && Math.abs(n[2]) > .9 && x0 > -274) { const uv = picture(v); p = v.map((q) => q[0] > -272 ? q : [-284.5, q[1], q[2], ...uv([-284.5, q[1], q[2]]), q[5]]); } return [clip(p, 0, -284.5, 1)]; }
    const top = tex === 'outsidewall2' ? WALL : x0 > -60 && !/^kur/.test(tex) ? x1 < 116 ? GATE : KEEP : 1e9; if (y0 >= top - .01) return y1 > top + .01 || top < 1e9 ? null : undefined; if (y1 > top + .01) return [clip(v, 1, top, -1)]; });
  lay(meshes, O, host.floor, roof([HOUSE], GATE), [0, 1, 0]); lay(meshes, O, host.floor, roof([FRONT], KEEP), [0, 1, 0]);
  const side = (h, x0, z0, x1, z1, up) => lay(meshes, O, h, [[[x0, KEEP, z0], [x1, KEEP, z1], [x1, WALL, z1], [x0, WALL, z0]]], up); side(host.n, 587.75, -252, BACK, -252, [0, 0, 1]); side(host.s, 419.75, 217, BACK, 217, [0, 0, -1]); side(host.w, BACK, -252, BACK, 217, [-1, 0, 0]); }

export function dreadlands(meshes, inst) { const O = [KARNOR_AT[0], KARNOR_AT[2], KARNOR_AT[1]]; let cap = null, jamb = null; const near = (a, b) => Math.abs(a - b) < 1.2;
  edit(meshes, O, (v, tex, n, m, t) => { if (!/^kur/.test(tex)) return; const [x0, x1] = span(v, 0), [y0, y1] = span(v, 1), [z0, z1] = span(v, 2); if (x0 < -920 || x1 > 970 || z0 < -790 || z1 > 770) return;
    if (/^kurfloor/.test(tex)) as(m, t, y1 > 20 ? { cls: { k: K.STRUCT } } : { paved: 1 }); else as(m, t, { cls: { k: K.STRUCT } });
    if (/^(kurplaster2a|kurwal4p)$/.test(tex) && x1 - x0 + z1 - z0 > 1 && (x0 > -300 && x1 <= 514) && z0 > -413 && z1 < 388) { // the ring: its inner side is Karnor's
      if (n[1] < -.9 || near(x0, -243.5) && near(x1, -243.5) || near(x0, 471.5) && near(x1, 471.5) || near(z0, 345.5) && near(z1, 345.5) || near(z0, -370) && near(z1, -370)) return null;
      if (n[0] < -.9 && near(x0, -285)) { const a = clip(v, 1, 99, 1), b = clip(v, 1, 99, -1); return b.length < 3 ? undefined : [a, clip(b, 2, 19, 1), clip(b, 2, -51, -1)]; } } // the way in, behind the arch of the hall
    // the inner end of the hall is only painted shut below its arch: there one walks into Karnor's
    if (tex === 'kurwal3a' && x0 > -289 && x1 < -283 && y1 < 48) { jamb ||= Math.abs(n[0]) > .9 && y0 < 1 ? [m, m.pmat[t], v] : null; return [clip(v, 2, DOOR[0], -1), clip(v, 2, DOOR[1], 1)]; }
    if (tex === 'kurwal2p' && y0 > 150) { cap ||= [m, m.pmat[t], v]; return null; }
    let p = v; if (x1 > 300) { const uv = picture(v); p = v.map((q) => { const e = [east(q[0]), q[1], q[2]]; return [...e, ...uv(e), q[5]]; }); }
    // the paving ends at the wall: inside it lie the moat and the courts
    if (tex === 'kurfloor3' && y1 < 1 && y0 > -1) { const [a0, b0, a1, b1] = OUT, m = clip(clip(p, 0, a0, 1), 0, a1, -1); return [clip(p, 0, a0, -1), clip(p, 0, a1, 1), clip(m, 2, b0, -1), clip(m, 2, b1, 1)]; }
    return x1 > 300 ? [p] : undefined; });
  lay(meshes, O, cap, roof([BOX, RING], WALL), [0, 1, 0]);
  { const [m, mat, v] = jamb, h = [m, mat, v.map((p) => [-287.7 + p[2] - v[0][2], p[1], 0, p[3], p[4], p[5]])]; for (const [z, d] of [[DOOR[0], 1], [DOOR[1], -1]]) lay(meshes, O, h, [[[-287.7, 0, z], [-284.1, 0, z], [-284.1, 46.8, z], [-287.7, 46.8, z]]], [0, 0, d]); }
  let n = 0; for (const i of inst) { const x = -i.y - O[0], z = -i.x - O[2]; if (x > 300 && x < 970 && z > -790 && z < 770) { i.y -= east(x) - x; n++; } } return n; }
