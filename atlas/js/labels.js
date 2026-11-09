import * as THREE from 'three';

const registry = [];
let viewportH = Math.max(window.innerHeight, 400);

/** Text sprite with constant on-screen size. px = text height in CSS pixels. */
export function makeLabel(text, { px = 16, color = '#e8d59a', outline = '#000', bg = null, font = 'Georgia, serif', bold = false, maxWidth = 420 } = {}) {
  const dpr = 2;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const fontSpec = `${bold ? 'bold ' : ''}${px * dpr}px ${font}`;
  ctx.font = fontSpec;
  let w = Math.ceil(ctx.measureText(text).width) + 8 * dpr;
  if (w > maxWidth * dpr) { // shorten
    while (text.length > 4 && ctx.measureText(text + '…').width + 8 * dpr > maxWidth * dpr) text = text.slice(0, -1);
    text += '…'; w = Math.ceil(ctx.measureText(text).width) + 8 * dpr;
  }
  const h = Math.ceil(px * dpr * 1.5);
  canvas.width = w; canvas.height = h;
  ctx.font = fontSpec; ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
  if (bg) { ctx.fillStyle = bg; roundRect(ctx, 0, 0, w, h, 6 * dpr); ctx.fill(); }
  ctx.lineWidth = 4 * dpr; ctx.strokeStyle = outline; ctx.lineJoin = 'round';
  ctx.strokeText(text, w / 2, h / 2);
  ctx.fillStyle = color; ctx.fillText(text, w / 2, h / 2);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace; tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false;
  const mat = new THREE.SpriteMaterial({ map: tex, sizeAttenuation: false, depthTest: false, depthWrite: false, transparent: true });
  const spr = new THREE.Sprite(mat);
  spr.userData.labelPx = { w: w / dpr, h: h / dpr };
  spr.renderOrder = 10;
  registry.push(spr);
  applyScale(spr);
  return spr;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

function applyScale(spr) {
  // with sizeAttenuation=false, a scale of 1 spans roughly the visible height at distance 1 (fov 50 => 0.93)
  const k = 0.93 / viewportH;
  const { w, h } = spr.userData.labelPx;
  const s = spr.userData.labelScale || 1;
  spr.scale.set(w * k * s, h * k * s, 1);
}

export function setLabelScale(spr, s) { spr.userData.labelScale = s; applyScale(spr); }

export function onResizeLabels() {
  viewportH = Math.max(window.innerHeight, 400);
  for (const s of registry) applyScale(s);
}

export function disposeLabel(spr) {
  const i = registry.indexOf(spr); if (i >= 0) registry.splice(i, 1);
  spr.material.map.dispose(); spr.material.dispose();
}
