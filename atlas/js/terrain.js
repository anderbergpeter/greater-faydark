import * as THREE from 'three';

// ---------- noise ----------
function hash(ix, iy) {
  let h = (ix * 374761393 + iy * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
const sm = (t) => t * t * (3 - 2 * t);
export function noise2(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const a = hash(ix, iy), b = hash(ix + 1, iy), c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1);
  const u = sm(fx), v = sm(fy);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1;
}
export function fbm(x, y, oct = 5, lac = 2.0, gain = 0.5) {
  let s = 0, a = 1, f = 1, norm = 0;
  for (let i = 0; i < oct; i++) { s += a * noise2(x * f, y * f); norm += a; a *= gain; f *= lac; }
  return s / norm;
}
export function ridged(x, y, oct = 4) {
  let s = 0, a = 1, f = 1, norm = 0;
  for (let i = 0; i < oct; i++) { s += a * (1 - Math.abs(noise2(x * f, y * f))); norm += a; a *= 0.5; f *= 2.1; }
  return s / norm;
}

// ---------- biome palettes ----------
export const BIOME = {
  plains:     { low: '#5f7f3a', high: '#8a9a4a', rock: '#7a7560', rough: 0.35, relief: 0.9 },
  hills:      { low: '#5a7a3c', high: '#8c8a5a', rock: '#6f6a58', rough: 0.9, relief: 1.6 },
  mountain:   { low: '#5c6a48', high: '#8a8a80', rock: '#6a665c', rough: 1.4, relief: 2.6 },
  forest:     { low: '#2f5a2c', high: '#4f7a3a', rock: '#5c6450', rough: 0.6, relief: 1.1 },
  darkforest: { low: '#22361f', high: '#3c5230', rock: '#4a4a44', rough: 0.6, relief: 1.1 },
  deadforest: { low: '#5a4a32', high: '#7a6a48', rock: '#5a5048', rough: 0.7, relief: 1.2 },
  jungle:     { low: '#2a5e2a', high: '#3f8a3a', rock: '#5a6a48', rough: 0.7, relief: 1.2 },
  swamp:      { low: '#3a4a2a', high: '#5a6a3a', rock: '#4a4a3a', rough: 0.25, relief: 0.4 },
  desert:     { low: '#c8a862', high: '#e0c37a', rock: '#a08858', rough: 0.4, relief: 0.6 },
  snow:       { low: '#b8c4d0', high: '#f0f4f8', rock: '#7a8290', rough: 1.1, relief: 2.0 },
  tundra:     { low: '#7a8a6a', high: '#c8d0cc', rock: '#6a7068', rough: 0.7, relief: 1.2 },
  lava:       { low: '#3a2a26', high: '#6a4a3a', rock: '#2a1c1a', rough: 1.2, relief: 2.0, glow: '#ff5a1a' },
  lake:       { low: '#4a7a4a', high: '#7a9a5a', rock: '#6a6a5a', rough: 0.3, relief: 0.8, water: true },
  water:      { low: '#2a5a7a', high: '#4a8aa0', rock: '#2a4a5a', rough: 0.3, relief: 0.5, water: true },
  ocean:      { low: '#2a5a7a', high: '#4a8aa0', rock: '#2a4a5a', rough: 0.2, relief: 0.3, water: true },
  city:       { low: '#8a8070', high: '#b0a890', rock: '#6a6058', rough: 0.3, relief: 0.6 },
  dungeon:    { low: '#4a4440', high: '#6a6258', rock: '#2e2a28', rough: 0.8, relief: 1.2 },
  plane:      { low: '#6a5a8a', high: '#b0a0d0', rock: '#3a3050', rough: 0.9, relief: 1.4 },
};
export const CONT_TINT = { antonica: '#000000', odus: '#102010', faydwer: '#001008', kunark: '#140800', velious: '#001020', ocean: '#000000', planes: '#100020' };

export function hexToRgb(hex) { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; }

// ---------- heightfield from scattered samples ----------
/**
 * Build an N x N height grid over [minX,maxX] x [minZ,maxZ] from scattered (x, z, y) samples:
 * samples are binned, empty bins are filled by diffusion, then the grid is smoothed.
 */
export function gridFromSamples(samples, count, bounds, N = 128, binN = 40, smooth = 2, lowBias = 0.75) {
  const { minX, maxX, minZ, maxZ } = bounds;
  const w = maxX - minX || 1, h = maxZ - minZ || 1;
  const sum = new Float32Array(binN * binN), cnt = new Float32Array(binN * binN), mn = new Float32Array(binN * binN).fill(Infinity);
  for (let i = 0; i < count; i++) {
    const x = samples[i * 3], y = samples[i * 3 + 1], z = samples[i * 3 + 2];
    const bx = Math.min(binN - 1, Math.max(0, Math.floor((x - minX) / w * binN)));
    const bz = Math.min(binN - 1, Math.max(0, Math.floor((z - minZ) / h * binN)));
    const k = bz * binN + bx;
    sum[k] += y; cnt[k] += 1; if (y < mn[k]) mn[k] = y;
  }
  let val = new Float32Array(binN * binN), has = new Uint8Array(binN * binN);
  let filled = 0;
  // bias toward the lowest sample in each bin so the surface sits under the map lines (ground level), not through them
  for (let i = 0; i < binN * binN; i++) if (cnt[i] > 0) { val[i] = mn[i] * lowBias + (sum[i] / cnt[i]) * (1 - lowBias); has[i] = 1; filled++; }
  if (filled === 0) val.fill(0), has.fill(1);
  // diffusion fill
  for (let it = 0; it < binN * 2 && filled < binN * binN; it++) {
    const nv = val.slice(), nh = has.slice();
    for (let z = 0; z < binN; z++) for (let x = 0; x < binN; x++) {
      const i = z * binN + x; if (has[i]) continue;
      let s = 0, c = 0;
      if (x > 0 && has[i - 1]) { s += val[i - 1]; c++; }
      if (x < binN - 1 && has[i + 1]) { s += val[i + 1]; c++; }
      if (z > 0 && has[i - binN]) { s += val[i - binN]; c++; }
      if (z < binN - 1 && has[i + binN]) { s += val[i + binN]; c++; }
      if (c) { nv[i] = s / c; nh[i] = 1; filled++; }
    }
    val = nv; has = nh;
  }
  // smooth the bins
  for (let p = 0; p < smooth; p++) {
    const nv = val.slice();
    for (let z = 0; z < binN; z++) for (let x = 0; x < binN; x++) {
      let s = 0, c = 0;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, zz = z + dz; if (xx < 0 || zz < 0 || xx >= binN || zz >= binN) continue;
        const wgt = dx === 0 && dz === 0 ? 2 : 1; s += val[zz * binN + xx] * wgt; c += wgt;
      }
      nv[z * binN + x] = s / c;
    }
    val = nv;
  }
  // bilinear upsample to N x N
  const grid = new Float32Array(N * N);
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
    const fx = x / (N - 1) * (binN - 1), fz = z / (N - 1) * (binN - 1);
    const x0 = Math.floor(fx), z0 = Math.floor(fz), x1 = Math.min(binN - 1, x0 + 1), z1 = Math.min(binN - 1, z0 + 1);
    const tx = fx - x0, tz = fz - z0;
    const a = val[z0 * binN + x0], b = val[z0 * binN + x1], c = val[z1 * binN + x0], d = val[z1 * binN + x1];
    grid[z * N + x] = a + (b - a) * tx + (c - a) * tz + (a - b - c + d) * tx * tz;
  }
  return grid;
}

/** Sample a grid (N x N over bounds) with bilinear interpolation at scene x,z. */
export function sampleGrid(grid, N, bounds, x, z) {
  const fx = Math.min(N - 1.001, Math.max(0, (x - bounds.minX) / (bounds.maxX - bounds.minX) * (N - 1)));
  const fz = Math.min(N - 1.001, Math.max(0, (z - bounds.minZ) / (bounds.maxZ - bounds.minZ) * (N - 1)));
  const x0 = Math.floor(fx), z0 = Math.floor(fz), tx = fx - x0, tz = fz - z0;
  const a = grid[z0 * N + x0], b = grid[z0 * N + x0 + 1], c = grid[(z0 + 1) * N + x0], d = grid[(z0 + 1) * N + x0 + 1];
  return a + (b - a) * tx + (c - a) * tz + (a - b - c + d) * tx * tz;
}

/**
 * Mesh from a height grid. colorFn(x, z, y, slope) -> [r,g,b].
 */
export function meshFromGrid(grid, N, bounds, colorFn, { opacity = 1, flatShading = false } = {}) {
  const w = bounds.maxX - bounds.minX, h = bounds.maxZ - bounds.minZ;
  const geo = new THREE.PlaneGeometry(w, h, N - 1, N - 1);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const cols = new Float32Array(pos.count * 3);
  const cx = (bounds.minX + bounds.maxX) / 2, cz = (bounds.minZ + bounds.maxZ) / 2;
  for (let i = 0; i < pos.count; i++) {
    const gx = i % N, gz = Math.floor(i / N);
    const y = grid[gz * N + gx];
    pos.setY(i, y);
    pos.setX(i, cx + pos.getX(i)); pos.setZ(i, cz + pos.getZ(i));
  }
  geo.computeVertexNormals();
  const nrm = geo.attributes.normal;
  for (let i = 0; i < pos.count; i++) {
    const slope = 1 - nrm.getY(i);
    const c = colorFn(pos.getX(i), pos.getZ(i), pos.getY(i), slope);
    cols[i * 3] = c[0]; cols[i * 3 + 1] = c[1]; cols[i * 3 + 2] = c[2];
  }
  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0.0, flatShading, transparent: opacity < 1, opacity, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  return mesh;
}

export function lerp3(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
export const clamp01 = (v) => Math.min(1, Math.max(0, v));
