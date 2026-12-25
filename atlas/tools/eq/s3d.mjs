// Readers for the EverQuest client's archive (.s3d / PFS) and world (.wld) formats. Read only.
import fs from 'node:fs';
import zlib from 'node:zlib';

/** Open a PFS archive -> Map(lowercase name -> Buffer), inflated on demand. */
export function openS3D(path) {
  const b = fs.readFileSync(path);
  if (b.toString('latin1', 4, 8) !== 'PFS ') throw new Error('not a PFS archive: ' + path);
  let p = b.readUInt32LE(0);
  const n = b.readUInt32LE(p); p += 4;
  const ents = [];
  let dir = null;
  for (let i = 0; i < n; i++, p += 12) {
    const e = { crc: b.readUInt32LE(p), off: b.readUInt32LE(p + 4), size: b.readUInt32LE(p + 8) };
    if (e.crc === 0x61580ac9) dir = e; else ents.push(e);
  }
  const inflate = (e) => {
    const out = Buffer.allocUnsafe(e.size); let o = 0, q = e.off;
    while (o < e.size) {
      const dl = b.readUInt32LE(q), il = b.readUInt32LE(q + 4); q += 8;
      zlib.inflateSync(b.subarray(q, q + dl)).copy(out, o); q += dl; o += il;
    }
    return out;
  };
  ents.sort((a, c) => a.off - c.off);
  const d = inflate(dir); let q = 4; const cnt = d.readUInt32LE(0);
  const files = new Map();
  for (let i = 0; i < cnt; i++) {
    const l = d.readUInt32LE(q); q += 4;
    const name = d.toString('latin1', q, q + l - 1).toLowerCase(); q += l;
    files.set(name, ents[i]);
  }
  return { names: [...files.keys()], has: (x) => files.has(x.toLowerCase()), get: (x) => { const e = files.get(x.toLowerCase()); return e ? inflate(e) : null; } };
}

const KEY = [0x95, 0x3a, 0xc5, 0x2a, 0x95, 0x7a, 0x95, 0x6a];

/** Parse a WLD file into { meshes, materials, actors, instances } */
export function parseWLD(b) {
  const isNew = b.readUInt32LE(4) !== 0x00015500;
  const nFrag = b.readUInt32LE(8), hashLen = b.readUInt32LE(20);
  const hash = Buffer.from(b.subarray(28, 28 + hashLen));
  for (let i = 0; i < hashLen; i++) hash[i] ^= KEY[i & 7];
  const str = (ref) => { if (ref >= 0) return ''; let s = -ref, e = s; while (e < hashLen && hash[e]) e++; return hash.toString('latin1', s, e); };
  const frags = new Array(nFrag + 1);
  let p = 28 + hashLen;
  for (let i = 1; i <= nFrag; i++) {
    const size = b.readUInt32LE(p), type = b.readUInt32LE(p + 4), nref = b.readInt32LE(p + 8);
    frags[i] = { i, type, name: str(nref), o: p + 12, end: p + 8 + size };
    p += 8 + size;
  }
  const byName = new Map(); for (const f of frags) if (f?.name) byName.set(f.name, f);
  const ref = (r) => (r > 0 ? frags[r] : byName.get(str(r)));
  const i32 = (o) => b.readInt32LE(o), u32 = (o) => b.readUInt32LE(o), u16 = (o) => b.readUInt16LE(o), i16 = (o) => b.readInt16LE(o), f32 = (o) => b.readFloatLE(o);

  const memo = new Map();
  const bitmap = (f) => { // 0x03
    const cnt = u32(f.o) + 1; let o = f.o + 4; const names = [];
    for (let k = 0; k < cnt && o < f.end; k++) {
      const l = u16(o); o += 2; const t = Buffer.from(b.subarray(o, o + l)); for (let q = 0; q < l; q++) t[q] ^= KEY[q & 7];
      names.push(t.toString('latin1').replace(/\0.*$/s, '').toLowerCase()); o += l;
    }
    return names[0];
  };
  const material = (f) => { // 0x30
    if (memo.has(f.i)) return memo.get(f.i);
    const method = u32(f.o + 4);
    const r = i32(f.o + 20);
    let tex = null, frames = [];
    let t = r ? ref(r) : null;
    if (t?.type === 0x05) t = ref(i32(t.o));
    if (t?.type === 0x04) {
      const fl = u32(t.o); const cnt = u32(t.o + 4); let o = t.o + 8; if (fl & 4) o += 4; if (fl & 8) o += 4;
      for (let k = 0; k < cnt; k++) { const bf = ref(i32(o + k * 4)); if (bf?.type === 0x03) frames.push(bitmap(bf)); }
      tex = frames[0] ?? null;
    }
    const m = { name: f.name, method, tex, frames: frames.length, invisible: method === 0 || !tex };
    memo.set(f.i, m); return m;
  };
  const matList = (f) => { const c = u32(f.o + 4), out = []; for (let k = 0; k < c; k++) out.push(material(ref(i32(f.o + 8 + k * 4)))); return out; };

  const mesh = (f) => { // 0x36
    let o = f.o; const flags = u32(o); const mats = ref(i32(o + 4));
    o += 20; // flags, matlist, anim, unk, unk
    const cx = f32(o), cy = f32(o + 4), cz = f32(o + 8); o += 24;
    o += 4 + 12 + 12; // max distance, min, max
    const nv = u16(o), nuv = u16(o + 2), nn = u16(o + 4), nc = u16(o + 6), np = u16(o + 8), nvp = u16(o + 10), npt = u16(o + 12), nvt = u16(o + 14), n9 = u16(o + 16), sc = i16(o + 18); o += 20;
    const scale = 1 / (1 << sc);
    const pos = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), col = nc ? new Uint32Array(nv) : null;
    for (let k = 0; k < nv; k++, o += 6) { pos[k * 3] = cx + i16(o) * scale; pos[k * 3 + 1] = cy + i16(o + 2) * scale; pos[k * 3 + 2] = cz + i16(o + 4) * scale; }
    for (let k = 0; k < nuv; k++) { if (isNew) { if (k < nv) { uv[k * 2] = f32(o); uv[k * 2 + 1] = f32(o + 4); } o += 8; } else { if (k < nv) { uv[k * 2] = i16(o) / 256; uv[k * 2 + 1] = i16(o + 2) / 256; } o += 4; } }
    o += nn * 3;
    for (let k = 0; k < nc; k++, o += 4) if (k < nv) col[k] = u32(o);
    const idx = new Uint32Array(np * 3), solid = new Uint8Array(np);
    for (let k = 0; k < np; k++, o += 8) { solid[k] = u16(o) & 0x10 ? 0 : 1; idx[k * 3] = u16(o + 2); idx[k * 3 + 1] = u16(o + 4); idx[k * 3 + 2] = u16(o + 6); }
    const bone = nvp ? new Uint16Array(nv) : null; for (let k = 0, v = 0; k < nvp; k++, o += 4) for (let c = u16(o); c > 0 && v < nv; c--) bone[v++] = u16(o + 2);
    const pmat = new Uint16Array(np); let q = 0;
    for (let k = 0; k < npt; k++, o += 4) { const c = u16(o), m = u16(o + 2); for (let z = 0; z < c && q < np; z++) pmat[q++] = m; }
    return { bone, name: f.name, center: [cx, cy, cz], pos, uv, col, idx, solid, pmat, mats: mats ? matList(mats) : [] };
  };

  // actor definition 0x14 -> list of static meshes (skeletal ones are flattened with their rest pose)
  const actorMeshes = (f) => {
    const flags = u32(f.o); const n1 = u32(f.o + 8), n2 = u32(f.o + 12); let o = f.o + 20;
    if (flags & 1) o += 4; if (flags & 2) o += 4;
    for (let k = 0; k < n1; k++) { const c = u32(o); o += 4 + c * 8; }
    const out = [];
    for (let k = 0; k < n2; k++, o += 4) {
      const r = ref(i32(o)); if (!r) continue;
      if (r.type === 0x2d) { const m = ref(i32(r.o)); if (m?.type === 0x36) out.push({ mesh: m, off: [0, 0, 0] }); }
      else if (r.type === 0x11) { const s = ref(i32(r.o)); if (s?.type === 0x10) out.push(...skeleton(s)); }
    }
    return out;
  };
  const skeleton = (s) => {
    const flags = u32(s.o), n = u32(s.o + 4); let o = s.o + 12; if (flags & 1) o += 12; if (flags & 2) o += 4;
    const bones = [];
    for (let k = 0; k < n; k++) {
      const track = ref(i32(o + 8)), m = ref(i32(o + 12)), c = u32(o + 16); o += 20;
      const kids = []; for (let z = 0; z < c; z++, o += 4) kids.push(i32(o));
      bones.push({ track, m, kids });
    }
    const out = [];
    const walk = (k, off) => {
      const bn = bones[k]; if (!bn) return; let t = off;
      if (bn.track?.type === 0x13) { const d = ref(i32(bn.track.o)); if (d?.type === 0x12) { const fl = u32(d.o); const o2 = d.o + 8; if (fl & 8) { const sw = i16(o2 + 14) || 256; t = [off[0] + i16(o2 + 8) / sw, off[1] + i16(o2 + 10) / sw, off[2] + i16(o2 + 12) / sw]; } } }
      if (bn.m?.type === 0x2d) { const mm = ref(i32(bn.m.o)); if (mm?.type === 0x36) out.push({ mesh: mm, off: t }); }
      for (const c of bn.kids) walk(c, t);
    };
    walk(0, [0, 0, 0]);
    return out;
  };

  // a person or creature standing in its rest pose: body and head hung on the bones they belong to
  const figure = (name) => {
    const s = frags.find((f) => f?.type === 0x10 && f.name.startsWith(name)); if (!s) return []; const flags = u32(s.o), n = u32(s.o + 4); let o = s.o + 12; if (flags & 1) o += 12; if (flags & 2) o += 4; const bones = [];
    for (let k = 0; k < n; k++) { const track = ref(i32(o + 8)), c = u32(o + 16); o += 20; const kids = []; for (let z = 0; z < c; z++, o += 4) kids.push(i32(o)); bones.push({ track, kids }); }
    const turn = ([x, y, z, w], [a, b, c]) => { const tx = 2 * (y * c - z * b), ty = 2 * (z * a - x * c), tz = 2 * (x * b - y * a); return [a + w * tx + y * tz - z * ty, b + w * ty + z * tx - x * tz, c + w * tz + x * ty - y * tx]; };
    const mul = ([a, b, c, d], [e, f, g, h]) => [d * e + a * h + b * g - c * f, d * f - a * g + b * h + c * e, d * g + a * f - b * e + c * h, d * h - a * e - b * f - c * g], at = [];
    const walk = (k, q, t) => { const d = bones[k].track?.type === 0x13 ? ref(i32(bones[k].track.o)) : null; if (d?.type === 0x12) { const e = d.o + 8, r = [i16(e + 2), i16(e + 4), i16(e + 6), i16(e)], l = Math.hypot(...r), sw = i16(e + 14) || 256, m = turn(q, [i16(e + 8) / sw, i16(e + 10) / sw, i16(e + 12) / sw]); t = t.map((v, i) => v + m[i]); if (l) q = mul(q, r.map((v) => v / l)); } at[k] = [q, t]; for (const c of bones[k].kids) walk(c, q, t); }; walk(0, [0, 0, 0, 1], [0, 0, 0]);
    return frags.filter((f) => f?.type === 0x36 && (f.name === name + '_DMSPRITEDEF' || f.name === name + 'HE00_DMSPRITEDEF')).map((f) => { const m = mesh(f); for (let i = 0; i < m.pos.length / 3; i++) { const [q, t] = at[m.bone[i]], v = turn(q, [m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]]); for (let k = 0; k < 3; k++) m.pos[i * 3 + k] = v[k] + t[k]; } return m; });
  };

  const meshes = () => frags.filter((f) => f?.type === 0x36).map(mesh);
  const actors = () => {
    const out = new Map();
    for (const f of frags) if (f?.type === 0x14) out.set(f.name.replace(/_ACTORDEF$/i, '').toLowerCase(), actorMeshes(f).map((x) => ({ off: x.off, ...mesh(x.mesh) })));
    return out;
  };
  const instances = () => {
    const out = [];
    for (const f of frags) if (f?.type === 0x15) {
      const nm = str(i32(f.o)).replace(/_ACTORDEF$/i, '').toLowerCase(); const fl = u32(f.o + 4); let o = f.o + 12;
      if (!(fl & 0x2) && !(fl & 0x20) && !nm) continue;
      const x = f32(o), y = f32(o + 4), z = f32(o + 8), rz = f32(o + 12), ry = f32(o + 16), rx = f32(o + 20);
      const s1 = f32(o + 28), s2 = f32(o + 32);
      out.push({ name: nm, x, y, z, rot: [rx, ry, rz].map((v) => v / 512 * 360), scale: s2 || s1 || 1 });
    }
    return out;
  };
  const regions = () => { // 0x29 region types (water, lava, zone lines)
    const c = new Map(); for (const f of frags) if (f) c.set(f.type, (c.get(f.type) || 0) + 1); return c;
  };
  return { isNew, frags, meshes, figure, actors, instances, regions, str, ref };
}
