// Utilities: seeded RNG, value noise, procedural canvas textures, text sprites.
import * as THREE from 'three';

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---- Deterministic 2D value noise -------------------------------------
function hash2(x, y) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + 1442695040;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

function smooth(t) { return t * t * (3 - 2 * t); }

export function valueNoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const a = hash2(xi, yi), b = hash2(xi + 1, yi);
  const c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
  const u = smooth(xf), v = smooth(yf);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export function fbm(x, y, octaves = 4, lac = 2.0, gain = 0.5) {
  let amp = 0.5, freq = 1, sum = 0, norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoise(x * freq, y * freq);
    norm += amp;
    amp *= gain; freq *= lac;
  }
  return sum / norm;
}

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

// Distance from point to polyline (array of [x,z] points)
export function distToPolyline(px, pz, pts) {
  let best = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const ax = pts[i][0], az = pts[i][1];
    const bx = pts[i + 1][0], bz = pts[i + 1][1];
    const dx = bx - ax, dz = bz - az;
    const len2 = dx * dx + dz * dz;
    let t = len2 > 0 ? ((px - ax) * dx + (pz - az) * dz) / len2 : 0;
    t = clamp(t, 0, 1);
    const ex = ax + dx * t - px, ez = az + dz * t - pz;
    const d = Math.sqrt(ex * ex + ez * ez);
    if (d < best) best = d;
  }
  return best;
}

// ---- Procedural textures -----------------------------------------------
function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

export function barkTexture() {
  const c = makeCanvas(256, 256);
  const g = c.getContext('2d');
  g.fillStyle = '#3d2f22';
  g.fillRect(0, 0, 256, 256);
  const rng = mulberry32(7011);
  // vertical streaks
  for (let i = 0; i < 260; i++) {
    const x = rng() * 256;
    const w = 2 + rng() * 7;
    const shade = 0.55 + rng() * 0.85;
    const r = Math.floor(58 * shade), gr = Math.floor(46 * shade), b = Math.floor(34 * shade);
    g.fillStyle = `rgba(${r},${gr},${b},${0.35 + rng() * 0.4})`;
    g.fillRect(x, 0, w, 256);
  }
  // knots and cracks
  g.strokeStyle = 'rgba(18,12,8,0.55)';
  for (let i = 0; i < 80; i++) {
    const x = rng() * 256;
    g.lineWidth = 1 + rng() * 2;
    g.beginPath();
    g.moveTo(x, rng() * 256);
    g.lineTo(x + (rng() - 0.5) * 14, rng() * 256);
    g.stroke();
  }
  // mossy patches
  for (let i = 0; i < 50; i++) {
    g.fillStyle = `rgba(${40 + rng() * 30},${70 + rng() * 40},${35 + rng() * 20},${0.10 + rng() * 0.15})`;
    g.beginPath();
    g.ellipse(rng() * 256, rng() * 256, 6 + rng() * 22, 4 + rng() * 14, rng() * 3, 0, Math.PI * 2);
    g.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export function plankTexture() {
  const c = makeCanvas(256, 256);
  const g = c.getContext('2d');
  const rng = mulberry32(4421);
  for (let p = 0; p < 8; p++) {
    const y = p * 32;
    const shade = 0.75 + rng() * 0.45;
    g.fillStyle = `rgb(${Math.floor(96 * shade)},${Math.floor(72 * shade)},${Math.floor(48 * shade)})`;
    g.fillRect(0, y, 256, 32);
    // grain
    g.strokeStyle = `rgba(40,28,16,${0.25 + rng() * 0.2})`;
    for (let i = 0; i < 9; i++) {
      g.lineWidth = 0.5 + rng();
      g.beginPath();
      const gy = y + 3 + rng() * 26;
      g.moveTo(0, gy);
      g.bezierCurveTo(64, gy + (rng() - 0.5) * 6, 192, gy + (rng() - 0.5) * 6, 256, gy);
      g.stroke();
    }
    g.fillStyle = 'rgba(20,14,8,0.8)';
    g.fillRect(0, y, 256, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export function fernTexture() {
  const c = makeCanvas(128, 128);
  const g = c.getContext('2d');
  g.clearRect(0, 0, 128, 128);
  const rng = mulberry32(909);
  // several fronds fanning from bottom center
  for (let f = 0; f < 9; f++) {
    const ang = -Math.PI / 2 + (f - 4) * 0.30 + (rng() - 0.5) * 0.1;
    const len = 52 + rng() * 38;
    const sx = 64, sy = 126;
    const ex = sx + Math.cos(ang) * len;
    const ey = sy + Math.sin(ang) * len;
    const shade = 0.6 + rng() * 0.5;
    g.strokeStyle = `rgb(${Math.floor(40 * shade)},${Math.floor(95 * shade)},${Math.floor(48 * shade)})`;
    g.lineWidth = 2;
    g.beginPath(); g.moveTo(sx, sy); g.lineTo(ex, ey); g.stroke();
    // leaflets
    const steps = 11;
    for (let s = 2; s < steps; s++) {
      const t = s / steps;
      const px = sx + Math.cos(ang) * len * t;
      const py = sy + Math.sin(ang) * len * t;
      const llen = (1 - t) * 13 + 2;
      for (const side of [-1, 1]) {
        const la = ang + side * 1.15;
        g.lineWidth = 2.4 * (1 - t) + 0.6;
        g.beginPath();
        g.moveTo(px, py);
        g.lineTo(px + Math.cos(la) * llen, py + Math.sin(la) * llen);
        g.stroke();
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function glowTexture(inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)') {
  const c = makeCanvas(64, 64);
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, inner);
  grad.addColorStop(0.25, inner);
  grad.addColorStop(1, outer);
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export function leafCanopyTexture() {
  const c = makeCanvas(256, 256);
  const g = c.getContext('2d');
  g.fillStyle = '#15240f';
  g.fillRect(0, 0, 256, 256);
  const rng = mulberry32(3131);
  for (let i = 0; i < 900; i++) {
    const shade = 0.5 + rng() * 0.9;
    g.fillStyle = `rgba(${Math.floor(30 * shade)},${Math.floor(58 * shade)},${Math.floor(26 * shade)},0.7)`;
    g.beginPath();
    g.ellipse(rng() * 256, rng() * 256, 3 + rng() * 7, 2 + rng() * 4, rng() * 3, 0, Math.PI * 2);
    g.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

// EQ-style floating name sprite
export function makeNameSprite(text, color = '#9fd2ff', scale = 1) {
  const pad = 8;
  const fontSize = 42;
  const c = makeCanvas(4, 4);
  const g = c.getContext('2d');
  g.font = `${fontSize}px Georgia, serif`;
  const w = Math.ceil(g.measureText(text).width) + pad * 2;
  c.width = w; c.height = fontSize + pad * 2;
  const g2 = c.getContext('2d');
  g2.font = `${fontSize}px Georgia, serif`;
  g2.textBaseline = 'top';
  g2.shadowColor = 'rgba(0,0,0,0.9)';
  g2.shadowBlur = 6;
  g2.shadowOffsetX = 2; g2.shadowOffsetY = 2;
  g2.fillStyle = color;
  g2.fillText(text, pad, pad);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  const sp = new THREE.Sprite(mat);
  const aspect = c.width / c.height;
  sp.scale.set(0.45 * aspect * scale, 0.45 * scale, 1);
  return sp;
}
