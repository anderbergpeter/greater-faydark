// Minimal image helpers: decode the client's BMP/DDS textures, encode PNG.
import zlib from 'node:zlib';
export function decode(b) {
  if (!b || b.length < 32) return null;
  if (b.toString('latin1', 0, 4) === 'DDS ') return dds(b);
  if (b.toString('latin1', 0, 2) === 'BM') return bmp(b);
  return null;
}
function bmp(b) {
  const off = b.readUInt32LE(10), hs = b.readUInt32LE(14), w = b.readInt32LE(18); let h = b.readInt32LE(22); const bpp = b.readUInt16LE(28);
  const flip = h > 0; h = Math.abs(h); const stride = ((w * bpp + 31) >> 5) << 2; const out = new Uint8Array(w * h * 4);
  const pal = 14 + hs; let key = -1;
  if (bpp === 8) key = 0;
  for (let y = 0; y < h; y++) { const row = off + (flip ? h - 1 - y : y) * stride;
    for (let x = 0; x < w; x++) { const o = (y * w + x) * 4; let r, g, bl, a = 255;
      if (bpp === 8) { const i = b[row + x], p = pal + i * 4; bl = b[p]; g = b[p + 1]; r = b[p + 2]; if (i === key) a = 0; }
      else if (bpp === 4) { const v = b[row + (x >> 1)], i = x & 1 ? v & 15 : v >> 4, p = pal + i * 4; bl = b[p]; g = b[p + 1]; r = b[p + 2]; }
      else if (bpp === 24) { const p = row + x * 3; bl = b[p]; g = b[p + 1]; r = b[p + 2]; }
      else if (bpp === 32) { const p = row + x * 4; bl = b[p]; g = b[p + 1]; r = b[p + 2]; }
      else if (bpp === 16) { const v = b.readUInt16LE(row + x * 2); r = (v >> 10 & 31) * 8; g = (v >> 5 & 31) * 8; bl = (v & 31) * 8; }
      else return null;
      out[o] = r; out[o + 1] = g; out[o + 2] = bl; out[o + 3] = a; } }
  return { w, h, data: out, keyed: bpp === 8 };
}
function dds(b) {
  const h = b.readUInt32LE(12), w = b.readUInt32LE(16), pf = b.readUInt32LE(80), four = b.toString('latin1', 84, 88), bpp = b.readUInt32LE(88);
  const out = new Uint8Array(w * h * 4); let p = 128;
  if (pf & 4) {
    const dxt1 = four === 'DXT1';
    for (let by = 0; by < h; by += 4) for (let bx = 0; bx < w; bx += 4) {
      const al = new Uint8Array(16).fill(255);
      if (!dxt1) {
        if (four === 'DXT5') { const a0 = b[p], a1 = b[p + 1]; const t = [a0, a1]; if (a0 > a1) for (let i = 1; i < 7; i++) t.push(((7 - i) * a0 + i * a1) / 7); else { for (let i = 1; i < 5; i++) t.push(((5 - i) * a0 + i * a1) / 5); t.push(0, 255); }
          let bits = 0n; for (let i = 0; i < 6; i++) bits |= BigInt(b[p + 2 + i]) << BigInt(8 * i); for (let i = 0; i < 16; i++) al[i] = t[Number(bits >> BigInt(i * 3) & 7n)]; }
        else for (let i = 0; i < 16; i++) al[i] = (b[p + (i >> 1)] >> (i & 1 ? 4 : 0) & 15) * 17;
        p += 8;
      }
      const c0 = b.readUInt16LE(p), c1 = b.readUInt16LE(p + 2), bits = b.readUInt32LE(p + 4); p += 8;
      const ex = (c) => [(c >> 11) * 255 / 31, (c >> 5 & 63) * 255 / 63, (c & 31) * 255 / 31]; const A = ex(c0), B = ex(c1); const c = [A, B];
      if (c0 > c1 || !dxt1) c.push(A.map((v, i) => (2 * v + B[i]) / 3), A.map((v, i) => (v + 2 * B[i]) / 3)); else c.push(A.map((v, i) => (v + B[i]) / 2), null);
      for (let i = 0; i < 16; i++) { const x = bx + (i & 3), y = by + (i >> 2); if (x >= w || y >= h) continue; const k = bits >>> (i * 2) & 3, q = c[k], o = (y * w + x) * 4; if (q) { out[o] = q[0]; out[o + 1] = q[1]; out[o + 2] = q[2]; out[o + 3] = al[i]; } }
    }
  } else { const n = bpp >> 3, m = [92, 96, 100, 104].map((o) => b.readUInt32LE(o)); if (!n) return null;
    const sh = m.map((v) => v ? 31 - Math.clz32(v & -v) : 0), mx = m.map((v, i) => v ? v >>> sh[i] : 0);
    for (let i = 0; i < w * h; i++, p += n) { let v = 0; for (let k = n - 1; k >= 0; k--) v = v * 256 + b[p + k]; v >>>= 0; for (let k = 0; k < 4; k++) out[i * 4 + k] = mx[k] ? ((v & m[k]) >>> sh[k]) / mx[k] * 255 : k === 3 ? 255 : 0; } }
  return { w, h, data: out, keyed: false };
}
const T = new Uint32Array(256).map((_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n; });
const crc = (b) => { let c = ~0; for (const v of b) c = T[(c ^ v) & 255] ^ (c >>> 8); return ~c >>> 0; };
export function png(w, h, data, ch = 4) {
  const raw = Buffer.alloc((w * ch + 1) * h); for (let y = 0; y < h; y++) Buffer.from(data.buffer, data.byteOffset + y * w * ch, w * ch).copy(raw, y * (w * ch + 1) + 1);
  const chunk = (t, d) => { const o = Buffer.alloc(12 + d.length); o.writeUInt32BE(d.length, 0); o.write(t, 4, 'latin1'); d.copy(o, 8); o.writeUInt32BE(crc(o.subarray(4, 8 + d.length)), 8 + d.length); return o; };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = { 1: 0, 3: 2, 4: 6 }[ch];
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw, { level: 6 })), chunk('IEND', Buffer.alloc(0))]);
}
export function resize(im, W, H) { // box/nearest mix, good enough for sheets and atlases
  const o = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const x0 = Math.floor(x * im.w / W), x1 = Math.max(x0 + 1, Math.floor((x + 1) * im.w / W)), y0 = Math.floor(y * im.h / H), y1 = Math.max(y0 + 1, Math.floor((y + 1) * im.h / H)); const s = [0, 0, 0, 0]; let n = 0;
    for (let v = y0; v < y1; v++) for (let u = x0; u < x1; u++) { const p = (v * im.w + u) * 4; for (let k = 0; k < 4; k++) s[k] += im.data[p + k]; n++; } for (let k = 0; k < 4; k++) o[(y * W + x) * 4 + k] = s[k] / n; }
  return { w: W, h: H, data: o };
}
