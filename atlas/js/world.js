// One continuous Norrath: every zone's real map geometry placed where its zone lines say it is.
import * as THREE from 'three';
import { zones, loadMap, CONTINENTS } from './data.js';
import { BIOME, fbm, hexToRgb, lerp3, clamp01, gridFromSamples, meshFromGrid, sampleGrid } from './terrain.js';
import { makeLabel, disposeLabel } from './labels.js';

export const S = 10;              // world unit = 10 EverQuest units
const DEPTH_STEP = 90;            // vertical spacing between underground layers (world units)
const SKY = 260;                  // height of the planes above the surface
const WALL_H = { outdoor: 2.2, city: 1.6, dungeon: 1.4, ocean: 2.2, plane: 1.8 };

// classify a map line colour (0..1) -> kind
function lineKind(r, g, b) {
  const lum = 0.3 * r + 0.59 * g + 0.11 * b;
  if (lum < 0.12) return 'wall';
  if (r > 0.3 && r > g * 1.5 && b < 0.2) return 'path';       // browns
  if (b > 0.5 && b > r * 1.4 && b > g * 1.1) return 'water';  // blues
  return 'detail';
}
const KIND_COLOR = {
  wall: [0.80, 0.72, 0.54], path: [0.72, 0.58, 0.36], water: [0.28, 0.55, 0.82],
};

// landmark prefab chosen from the label text
function landmarkKind(text) {
  const t = text.toLowerCase();
  if (/^to /.test(t)) return 'zoneline';
  if (/druid|ring of|stone ring|circle/.test(t)) return 'ring';
  if (/spire|wizard|portal|teleport|obelisk|pyramid/.test(t)) return 'spire';
  if (/camp|tent|gypsy|bandit|orc|gnoll|goblin|dervish/.test(t)) return 'camp';
  if (/tower|keep|castle|fort|citadel|lighthouse/.test(t)) return 'tower';
  if (/inn|shop|merchant|tavern|bank|guild|house|smith|store|vendor|bakery|pub|hall|temple|church|library|arena/.test(t)) return 'house';
  if (/dock|boat|pier|ferry|raft|ship/.test(t)) return 'dock';
  if (/lift|platform|bridge/.test(t)) return 'lift';
  if (/ruin|statue|altar|shrine|monument|pillar|well|grave|tomb|crypt/.test(t)) return 'ruin';
  if (/cave|tunnel|entrance|hole|pit|mine|lair|den|burrow/.test(t)) return 'cave';
  if (/lake|pond|river|water|fish|spring|falls|oasis/.test(t)) return 'water';
  if (/hill|rock|mountain|peak|cliff|boulder/.test(t)) return 'rock';
  if (/gm |spawn|named|ph\b|roam|wander|hunt|\(/.test(t)) return 'mob';
  return 'poi';
}

export class World {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.zoneGroups = new Map();
    this.terrainPick = [];      // terrain meshes (zone pick)
    this.landmarkPick = [];     // landmark pick meshes
    this.landmarks = [];        // { sprite, pos, zone, text, kind }
    this.zoneLabels = [];       // { sprite, pos, big }
    this.contLabels = [];
    this.waterUniforms = { time: { value: 0 } };
    this.t = 0;
    this.layer = 0;
    this.labelsOn = true;
    this.prefabs = this._makePrefabs();
    this.scene.add(this.group);
  }

  // ---------- building ----------
  async build(onProgress) {
    const Z = zones();
    this._depths(Z);
    this._buildOcean();
    const list = Object.values(Z);
    let done = 0;
    const queue = list.slice();
    const worker = async () => {
      while (queue.length) {
        const z = queue.shift();
        try { const m = await loadMap(z.short); this._buildZone(z, m); }
        catch (e) { console.warn('zone build failed', z.short, e); }
        done++; onProgress?.(done, list.length, z.long);
        await new Promise((r) => setTimeout(r, 0));
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
    this._resolveOverlaps();
    this._buildShelves(Z);
    this._buildContinentLabels(Z);
    this.setLayer(0);
  }

  /** land under and between the zones of a continent, so each continent reads as one island with coasts */
  _buildShelves(Z) {
    const groups = {};
    for (const z of Object.values(Z)) {
      if (z.level !== 0 || z.type === 'ocean') continue;
      const g = this.zoneGroups.get(z.short); if (!g) continue;
      (groups[z.cont] ||= []).push(g);
    }
    for (const [cont, gs] of Object.entries(groups)) {
      const rects = gs.map((g) => {
        const lb = g.userData.lb;
        return { x0: g.position.x + lb.minX, x1: g.position.x + lb.maxX, z0: g.position.z + lb.minZ, z1: g.position.z + lb.maxZ, col: hexToRgb((BIOME[g.userData.zone.biome] || BIOME.plains).low), type: g.userData.zone.type };
      });
      const margin = 260;
      const minX = Math.min(...rects.map((r) => r.x0)) - margin, maxX = Math.max(...rects.map((r) => r.x1)) + margin;
      const minZ = Math.min(...rects.map((r) => r.z0)) - margin, maxZ = Math.max(...rects.map((r) => r.z1)) + margin;
      const bounds = { minX, maxX, minZ, maxZ };
      const N = Math.min(200, Math.max(80, Math.round(Math.max(maxX - minX, maxZ - minZ) / 45)));
      const grid = new Float32Array(N * N); const cols = new Float32Array(N * N * 3);
      const seed = cont.length * 31.7;
      for (let gz = 0; gz < N; gz++) for (let gx = 0; gx < N; gx++) {
        const x = minX + gx / (N - 1) * (maxX - minX), zz = minZ + gz / (N - 1) * (maxZ - minZ);
        const wob = fbm(x * 0.004 + seed, zz * 0.004, 3) * 90;
        let inf = 0, cr = 0, cg = 0, cb = 0, cw = 0;
        for (const r of rects) {
          // signed distance to the rectangle, negative inside
          const dx = Math.max(r.x0 - x, 0, x - r.x1), dz = Math.max(r.z0 - zz, 0, zz - r.z1);
          const d = Math.hypot(dx, dz) + wob;
          const reach = r.type === 'outdoor' ? 210 : 90;
          const s = clamp01(1 - d / reach);
          inf = Math.max(inf, s);
          const w = s * s + 1e-4; cr += r.col[0] * w; cg += r.col[1] * w; cb += r.col[2] * w; cw += w;
        }
        const i = gz * N + gx;
        grid[i] = -6 + inf * inf * (3 - 2 * inf) * 7.2 + fbm(x * 0.02, zz * 0.02, 2) * 0.4 * inf;
        cols[i * 3] = cr / cw; cols[i * 3 + 1] = cg / cw; cols[i * 3 + 2] = cb / cw;
      }
      const sand = hexToRgb('#c9b587'), deep = hexToRgb('#1d4a66');
      const mesh = meshFromGrid(grid, N, bounds, (x, zz, y) => {
        const fx = Math.round((x - minX) / (maxX - minX) * (N - 1)), fz = Math.round((zz - minZ) / (maxZ - minZ) * (N - 1));
        const i = fz * N + fx; const c = [cols[i * 3], cols[i * 3 + 1], cols[i * 3 + 2]];
        if (y < -3.5) return lerp3(deep, sand, clamp01((y + 6) / 2.5));
        if (y < -0.5) return lerp3(sand, c, clamp01((y + 3.5) / 3));
        return c;
      });
      mesh.position.y = 0;
      mesh.userData.shelf = true;
      (this.shelves ||= []).push(mesh);
      this.group.add(mesh);
    }
  }

  /** underground depth of dungeons: how many dungeon zones you pass through from the surface */
  _depths(Z) {
    const depth = {};
    for (const z of Object.values(Z)) if (z.level !== -1) depth[z.short] = 0;
    let changed = true;
    while (changed) {
      changed = false;
      for (const z of Object.values(Z)) {
        if (z.level !== -1) continue;
        let best = Infinity;
        for (const e of z.edges) if (depth[e.b] != null) best = Math.min(best, depth[e.b] + 1);
        if (best !== Infinity && depth[z.short] !== best) { depth[z.short] = best; changed = true; }
      }
    }
    for (const z of Object.values(Z)) z.depth = z.level === -1 ? Math.min(depth[z.short] ?? 1, 2) : (z.level === 1 ? -1 : 0);
    this.maxDepth = Math.max(...Object.values(Z).map((z) => z.depth));
  }

  zoneY(z) { return z.level === 1 ? SKY : -DEPTH_STEP * z.depth; }

  _buildOcean() {
    const geo = new THREE.PlaneGeometry(400000, 400000, 1, 1);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.ShaderMaterial({
      uniforms: { time: this.waterUniforms.time, deep: { value: new THREE.Color('#0a2238') }, shallow: { value: new THREE.Color('#1b5878') }, foam: { value: new THREE.Color('#6fb8d8') } },
      vertexShader: `#include <common>
        #include <logdepthbuf_pars_vertex>
        varying vec3 vW; void main(){ vW=(modelMatrix*vec4(position,1.0)).xyz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
        #include <logdepthbuf_vertex>
        }`,
      fragmentShader: `#include <common>
        #include <logdepthbuf_pars_fragment>
        uniform float time; uniform vec3 deep, shallow, foam; varying vec3 vW;
        float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
        float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        void main(){
          #include <logdepthbuf_fragment>
          vec2 p=vW.xz*0.02;
          float w=n(p+vec2(time*0.08,time*0.05))*0.6+n(p*2.3-vec2(time*0.11,0.0))*0.4;
          float d=n(vW.xz*0.0015)*0.5+0.5;
          vec3 c=mix(deep, shallow, d*0.5+w*0.25);
          float sparkle=smoothstep(0.8,0.93,n(p*6.0+vec2(time*0.3,-time*0.2)));
          c+=foam*sparkle*0.2;
          gl_FragColor=vec4(c,1.0);
        }`,
    });
    const ocean = new THREE.Mesh(geo, mat);
    ocean.position.y = -4;
    this.ocean = ocean;
    this.group.add(ocean);
  }

  _buildZone(z, m) {
    const g = new THREE.Group();
    const y0 = this.zoneY(z);
    g.position.set(z.off[0] / S, y0, z.off[1] / S);
    g.userData.zone = z;
    const indoor = z.type === 'dungeon' || z.type === 'city' || z.type === 'plane';
    const b = m.bounds;
    const w = (b.maxX - b.minX) / S, d = (b.maxZ - b.minZ) / S;
    const ext = Math.max(w, d);
    // bounds in local world units (x east, z south)
    const pad = indoor ? 0.03 : 0.05;
    const lb = { minX: b.minX / S - w * pad, maxX: b.maxX / S + w * pad, minZ: b.minZ / S - d * pad, maxZ: b.maxZ / S + d * pad };
    const n = m.n;
    const samples = new Float32Array(n * 6);
    for (let i = 0; i < n * 6; i++) samples[i] = m.positions[i] / S;

    // --- terrain
    const N = indoor ? 36 : Math.min(72, Math.max(40, Math.round(ext / 12)));
    const binN = indoor ? 28 : 36;
    const grid = gridFromSamples(samples, n * 2, lb, N, binN, indoor ? 3 : 2, indoor ? 0.9 : 0.8);
    const biome = BIOME[z.biome] || BIOME.plains;
    const relief = indoor || z.type === 'ocean' ? 0 : Math.min(ext * 0.03, 10) * biome.rough;
    const seed = z.short.length * 17.3;
    const drop = indoor ? 1.0 : 0.6;
    // coverage: parts of the bounding rectangle far from any drawn line or label are outside the playable zone;
    // sink them so a neighbouring zone (or the sea) shows there instead of a flat slab
    const cover = indoor ? null : this._coverage(m, lb, N);
    for (let gz = 0; gz < N; gz++) for (let gx = 0; gx < N; gx++) {
      const i = gz * N + gx;
      const x = lb.minX + gx / (N - 1) * (lb.maxX - lb.minX), zz = lb.minZ + gz / (N - 1) * (lb.maxZ - lb.minZ);
      let y = grid[i] - drop;
      if (relief) y += fbm(x / ext * 7 + seed, zz / ext * 7, 3) * relief;
      if (!indoor) { // tuck the outermost rim and the uncovered parts under the continent shelf
        const ex = Math.min(x - lb.minX, lb.maxX - x) / (lb.maxX - lb.minX), ez = Math.min(zz - lb.minZ, lb.maxZ - zz) / (lb.maxZ - lb.minZ);
        const edge = Math.min(clamp01(Math.min(ex, ez) / 0.04), cover[i]);
        y = y * edge + (grid[i] - 7) * (1 - edge);
      }
      grid[i] = y;
    }
    // normalise height: every zone has its own absolute z range, so sit the zone's ground level at ~+1
    const sortedH = Float32Array.from(grid).sort();
    const isOcean = z.type === 'ocean';
    // oceans: most of the zone is water, only the islands (the highest part of the map) break the surface
    const base = sortedH[Math.floor(sortedH.length * (indoor ? 0.15 : isOcean ? 0.8 : 0.3))];
    g.position.y = y0 - base + (isOcean ? -6.5 : 1.0);
    const low = hexToRgb(biome.low), high = hexToRgb(biome.high), rock = hexToRgb(biome.rock), snow = hexToRgb('#eef2f6'), sand = hexToRgb('#c9b587');
    const minY = b.minY / S, span = Math.max((b.maxY - b.minY) / S, 1);
    const glow = biome.glow ? hexToRgb(biome.glow) : null;
    const rim = (x, zz) => {
      const ex = Math.min(x - lb.minX, lb.maxX - x) / (lb.maxX - lb.minX), ez = Math.min(zz - lb.minZ, lb.maxZ - zz) / (lb.maxZ - lb.minZ);
      return clamp01(Math.min(ex, ez) / 0.09);
    };
    const terrain = meshFromGrid(grid, N, lb, (x, zz, y, slope) => {
      const t = clamp01((y - minY) / span);
      let c = lerp3(low, high, t);
      c = lerp3(c, rock, clamp01(slope * 3.0 - 0.3));
      if (isOcean && y < 0.4) c = lerp3(sand, c, clamp01(y / 0.4));
      if (z.biome === 'snow' && t > 0.5) c = lerp3(c, snow, clamp01((t - 0.5) / 0.3));
      if (glow && fbm(x * 0.1 + 3, zz * 0.1, 3) > 0.35) c = lerp3(c, glow, 0.35);
      const v = (0.74 + fbm(x * 0.2, zz * 0.2, 2) * 0.1) * (indoor ? 1.25 : 1);
      return [c[0] * v, c[1] * v, c[2] * v];
    }, { opacity: 1 });
    terrain.userData.zone = z.short;
    terrain.receiveShadow = true;
    g.add(terrain);
    this.terrainPick.push(terrain);
    const hAt = (x, zz) => sampleGrid(grid, N, lb, Math.min(lb.maxX, Math.max(lb.minX, x)), Math.min(lb.maxZ, Math.max(lb.minZ, zz)));
    if (!indoor) { const veg = this._vegetation(z, m, ext, hAt, g.position.y - y0); if (veg) { g.add(veg); g.userData.veg = veg; } }

    // --- map lines as ribbons: walls stand up, paths / water / details lie flat
    const wallH = WALL_H[z.type] || 2;
    const flatW = indoor ? 0.35 : Math.min(0.9, 0.35 + ext / 600);
    const wallV = [], wallC = [], flatV = [], flatC = [];
    const P = m.positions, C = m.colors;
    for (let i = 0; i < n; i++) {
      const x1 = P[i * 6] / S, y1 = P[i * 6 + 1] / S, z1 = P[i * 6 + 2] / S, x2 = P[i * 6 + 3] / S, y2 = P[i * 6 + 4] / S, z2 = P[i * 6 + 5] / S;
      const dx = x2 - x1, dz = z2 - z1; const len = Math.hypot(dx, dz); if (len < 1e-4) continue;
      const kind = lineKind(C[i * 6], C[i * 6 + 1], C[i * 6 + 2]);
      const col = KIND_COLOR[kind] || [Math.min(1, C[i * 6] * 1.1), Math.min(1, C[i * 6 + 1] * 1.1), Math.min(1, C[i * 6 + 2] * 1.1)];
      if (kind === 'wall') {
        const b1 = y1 - 0.3, b2 = y2 - 0.3;
        // two triangles: (x1,b1) (x2,b2) (x2,t2) ; (x1,b1) (x2,t2) (x1,t1)
        wallV.push(x1, b1, z1, x2, b2, z2, x2, b2 + wallH, z2, x1, b1, z1, x2, b2 + wallH, z2, x1, b1 + wallH, z1);
        const shade = 0.85 + 0.15 * Math.abs(dx / len); // light walls facing one way a little differently
        for (let k = 0; k < 6; k++) wallC.push(col[0] * shade, col[1] * shade, col[2] * shade);
      } else {
        const wdt = (kind === 'path' ? flatW : flatW * 0.6) / 2;
        const nx = -dz / len * wdt, nz = dx / len * wdt;
        const l1 = y1 + 0.12, l2 = y2 + 0.12;
        flatV.push(x1 + nx, l1, z1 + nz, x2 + nx, l2, z2 + nz, x2 - nx, l2, z2 - nz, x1 + nx, l1, z1 + nz, x2 - nx, l2, z2 - nz, x1 - nx, l1, z1 - nz);
        for (let k = 0; k < 6; k++) flatC.push(col[0], col[1], col[2]);
      }
    }
    if (wallV.length) {
      const wg = new THREE.BufferGeometry();
      wg.setAttribute('position', new THREE.Float32BufferAttribute(wallV, 3));
      wg.setAttribute('color', new THREE.Float32BufferAttribute(wallC, 3));
      wg.computeVertexNormals();
      const walls = new THREE.Mesh(wg, new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.9, transparent: true, opacity: 1 }));
      walls.castShadow = false; g.add(walls); g.userData.walls = walls;
    }
    if (flatV.length) {
      const fg = new THREE.BufferGeometry();
      fg.setAttribute('position', new THREE.Float32BufferAttribute(flatV, 3));
      fg.setAttribute('color', new THREE.Float32BufferAttribute(flatC, 3));
      const flats = new THREE.Mesh(fg, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: true, opacity: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
      g.add(flats); g.userData.flats = flats;
    }

    // --- landmarks
    const lmGroup = new THREE.Group();
    const lb2 = m.bounds;
    const labels = m.labels.filter((l) => !/plane of knowledge|^legend$|^original maps|^revised maps|^http|^returns of/i.test(l.text)
      && l.x >= lb2.minX - 50 && l.x <= lb2.maxX + 50 && l.z >= lb2.minZ - 50 && l.z <= lb2.maxZ + 50);
    labels.sort((a, b) => (b.size - a.size) || (/^to /i.test(b.text) - /^to /i.test(a.text)));
    const seen = new Set();
    let count = 0;
    for (const l of labels) {
      const key = `${Math.round(l.x / 40)}|${Math.round(l.z / 40)}|${l.text}`; if (seen.has(key)) continue; seen.add(key);
      if (count++ > (indoor ? 110 : 160)) break;
      const kind = landmarkKind(l.text);
      const lx = l.x / S, lz = l.z / S;
      const ly = Math.max(l.y / S, hAt(lx, lz) + 0.2);
      const obj = this._landmarkMesh(kind, ext);
      obj.position.set(lx, ly, lz);
      const text = l.text.replace(/^to /i, '→ ');
      const col = kind === 'zoneline' ? '#ffffff' : `rgb(${Math.min(255, l.r + 100)},${Math.min(255, l.g + 100)},${Math.min(255, l.b + 100)})`;
      const spr = makeLabel(text, { px: kind === 'zoneline' ? 14 : 12, color: col, bold: kind === 'zoneline', bg: kind === 'zoneline' ? 'rgba(10,14,18,0.7)' : null, maxWidth: 240 });
      spr.position.set(lx, ly + (kind === 'zoneline' ? 6 : 3), lz);
      spr.visible = false;
      lmGroup.add(obj, spr);
      const pick = obj.userData.pick || obj;
      pick.userData.landmark = { text: l.text, zone: z.short, kind, x: l.x, z: l.z };
      this.landmarkPick.push(pick);
      this.landmarks.push({ sprite: spr, local: new THREE.Vector3(lx, ly, lz), group: g, zone: z, kind });
    }
    g.add(lmGroup); g.userData.landmarks = lmGroup;

    // --- zone name
    const cx = (lb.minX + lb.maxX) / 2, cz = (lb.minZ + lb.maxZ) / 2;
    const big = z.type === 'outdoor' || z.type === 'ocean' || z.type === 'plane';
    const name = makeLabel(z.long, { px: big ? 16 : 13, color: big ? '#f0e4b8' : '#b8d8ff', bold: big });
    name.position.set(cx, hAt(cx, cz) + (big ? 14 : 8), cz);
    g.add(name);
    this.zoneLabels.push({ sprite: name, group: g, local: name.position.clone(), zone: z, big, ext });

    g.userData.ext = ext; g.userData.center = new THREE.Vector3(cx, 0, cz);
    g.userData.hAt = hAt; g.userData.lb = lb; g.userData.grid = grid; g.userData.N = N; g.userData.cover = cover; g.userData.terrain = terrain;
    this.zoneGroups.set(z.short, g);
    this.group.add(g);
  }

  /** 0..1 per grid cell: 1 near drawn geometry/labels, fading to 0 far away from everything */
  _coverage(m, lb, N) {
    const G = 40;
    const has = new Uint8Array(G * G);
    const mark = (x, zz) => {
      const gx = Math.floor((x / S - lb.minX) / (lb.maxX - lb.minX) * G), gz = Math.floor((zz / S - lb.minZ) / (lb.maxZ - lb.minZ) * G);
      if (gx >= 0 && gz >= 0 && gx < G && gz < G) has[gz * G + gx] = 1;
    };
    for (let i = 0; i < m.n; i++) { mark(m.positions[i * 6], m.positions[i * 6 + 2]); mark(m.positions[i * 6 + 3], m.positions[i * 6 + 5]); }
    for (const l of m.labels) mark(l.x, l.z);
    // distance transform (in cells) by BFS
    const dist = new Int16Array(G * G).fill(-1); const q = [];
    for (let i = 0; i < G * G; i++) if (has[i]) { dist[i] = 0; q.push(i); }
    for (let qi = 0; qi < q.length; qi++) {
      const i = q[qi], x = i % G, zz = (i - x) / G, d = dist[i];
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, nz = zz + dz; if (nx < 0 || nz < 0 || nx >= G || nz >= G) continue;
        const j = nz * G + nx; if (dist[j] === -1) { dist[j] = d + 1; q.push(j); }
      }
    }
    const reach = Math.max(4, Math.round(G * 0.22));
    const out = new Float32Array(N * N);
    for (let gz = 0; gz < N; gz++) for (let gx = 0; gx < N; gx++) {
      const cx = Math.min(G - 1, Math.floor(gx / (N - 1) * G)), cz = Math.min(G - 1, Math.floor(gz / (N - 1) * G));
      const d = dist[cz * G + cx];
      out[gz * N + gx] = d < 0 ? 0 : clamp01(1 - (d - reach * 0.65) / (reach * 0.35));
    }
    return out;
  }

  /** where two surface zones overlap, the one whose own map geometry is nearer owns the ground; sink the other */
  _resolveOverlaps() {
    const zs = [...this.zoneGroups.values()].filter((g) => g.userData.zone.level === 0 && g.userData.cover && g.userData.zone.type !== 'ocean');
    const world = (g, lx, lz) => [g.position.x + lx, g.position.z + lz];
    for (const g of zs) {
      const { grid, N, lb, cover } = g.userData;
      const pos = g.userData.terrain.geometry.attributes.position;
      let changed = false;
      for (let gz = 0; gz < N; gz++) for (let gx = 0; gx < N; gx++) {
        const i = gz * N + gx;
        const lx = lb.minX + gx / (N - 1) * (lb.maxX - lb.minX), lz = lb.minZ + gz / (N - 1) * (lb.maxZ - lb.minZ);
        const [wx, wz] = world(g, lx, lz);
        const mine = cover[i];
        let best = mine;
        for (const o of zs) {
          if (o === g) continue;
          const ob = o.userData.lb;
          const ox = wx - o.position.x, oz = wz - o.position.z;
          if (ox < ob.minX || ox > ob.maxX || oz < ob.minZ || oz > ob.maxZ) continue;
          const oN = o.userData.N;
          const cx = Math.round((ox - ob.minX) / (ob.maxX - ob.minX) * (oN - 1)), cz = Math.round((oz - ob.minZ) / (ob.maxZ - ob.minZ) * (oN - 1));
          const oc = o.userData.cover[cz * oN + cx];
          if (oc > best) best = oc;
        }
        if (best > mine + 0.15) {
          const k = clamp01((best - mine - 0.15) / 0.5);
          const y = pos.getY(i);
          pos.setY(i, y * (1 - k) + (y - 7) * k); changed = true;
        }
      }
      if (changed) { pos.needsUpdate = true; g.userData.terrain.geometry.computeVertexNormals(); }
    }
  }

  /** scattered low-poly props per biome: trees, pines, dead trunks, cacti, rocks */
  _vegetation(z, m, ext, hAt, yShift) {
    const kind = ({ forest: 'tree', darkforest: 'tree', jungle: 'tree', deadforest: 'dead', swamp: 'dead', hills: 'tree', plains: 'tree',
      mountain: 'rock', snow: 'rock', tundra: 'pine', desert: 'cactus', lava: 'rock', lake: 'tree' })[z.biome];
    if (!kind) return null;
    const density = { forest: 1.0, darkforest: 1.0, jungle: 1.2, deadforest: 0.6, swamp: 0.5, hills: 0.35, plains: 0.2, mountain: 0.5, snow: 0.35, tundra: 0.45, desert: 0.15, lava: 0.5, lake: 0.35 }[z.biome] || 0.4;
    const count = Math.min(1500, Math.round(ext * ext / 180 * density));
    if (count < 10) return null;
    const s = Math.max(0.9, Math.min(2.4, ext / 260));
    let geo, color;
    if (kind === 'tree') { geo = new THREE.ConeGeometry(0.55 * s, 1.7 * s, 6); color = z.biome === 'darkforest' ? 0x1c3a22 : z.biome === 'jungle' ? 0x27642a : 0x2b5a2c; }
    else if (kind === 'pine') { geo = new THREE.ConeGeometry(0.38 * s, 1.9 * s, 5); color = 0x2a4a3a; }
    else if (kind === 'dead') { geo = new THREE.CylinderGeometry(0.08 * s, 0.17 * s, 1.3 * s, 5); color = 0x4a3a28; }
    else if (kind === 'cactus') { geo = new THREE.CylinderGeometry(0.12 * s, 0.15 * s, 1.0 * s, 6); color = 0x3e6a32; }
    else { geo = new THREE.DodecahedronGeometry(0.5 * s, 0); color = z.biome === 'snow' ? 0x8a94a0 : z.biome === 'lava' ? 0x3a2420 : 0x6a665c; }
    geo.translate(0, kind === 'rock' ? 0.3 * s : kind === 'dead' ? 0.65 * s : kind === 'cactus' ? 0.5 * s : 0.85 * s, 0);
    const inst = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 0.95, flatShading: true }), count);
    const dummy = new THREE.Object3D(); const b = m.bounds;
    let placed = 0, tries = 0; const seed = z.short.length * 3.1;
    // keep props off the map's drawn lines (paths, walls) using a coarse occupancy grid
    const G = 48, occ = new Uint8Array(G * G);
    for (let i = 0; i < m.n; i++) {
      const x = (m.positions[i * 6] + m.positions[i * 6 + 3]) / 2, zz = (m.positions[i * 6 + 2] + m.positions[i * 6 + 5]) / 2;
      const gx = Math.floor((x - b.minX) / (b.maxX - b.minX + 1) * G), gz = Math.floor((zz - b.minZ) / (b.maxZ - b.minZ + 1) * G);
      if (gx >= 0 && gz >= 0 && gx < G && gz < G) occ[gz * G + gx] = 1;
    }
    while (placed < count && tries < count * 8) {
      tries++;
      const x = b.minX + Math.random() * (b.maxX - b.minX), zz = b.minZ + Math.random() * (b.maxZ - b.minZ);
      const gx = Math.floor((x - b.minX) / (b.maxX - b.minX + 1) * G), gz = Math.floor((zz - b.minZ) / (b.maxZ - b.minZ + 1) * G);
      if (occ[gz * G + gx]) continue;
      if (fbm(x / S / ext * 6 + seed, zz / S / ext * 6, 3) < -0.15 + (kind === 'rock' ? 0.1 : 0)) continue;
      const lx = x / S, lz = zz / S;
      dummy.position.set(lx, hAt(lx, lz), lz);
      dummy.rotation.y = Math.random() * Math.PI;
      const sc = 0.6 + Math.random() * 0.8; dummy.scale.set(sc, sc * (0.8 + Math.random() * 0.5), sc);
      dummy.updateMatrix(); inst.setMatrixAt(placed++, dummy.matrix);
    }
    inst.count = placed;
    return inst;
  }

  _makePrefabs() {
    const m = (c, extra = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85, flatShading: true, ...extra });
    return {
      stone: m(0x8a8578), wood: m(0x6a4a2e), roof: m(0x7a3a2a), tent: m(0xb8a27a), spire: m(0x9fb8d8, { emissive: 0x2a4a7a, emissiveIntensity: 0.6 }),
      portal: new THREE.MeshBasicMaterial({ color: 0xe8d59a, transparent: true, opacity: 0.9 }),
      fire: new THREE.MeshBasicMaterial({ color: 0xff8a3a }), dark: new THREE.MeshBasicMaterial({ color: 0x0a0806 }),
      water: new THREE.MeshBasicMaterial({ color: 0x3a7ab0, transparent: true, opacity: 0.8 }), flag: new THREE.MeshBasicMaterial({ color: 0xe8d59a }),
      mob: new THREE.MeshBasicMaterial({ color: 0xff6a6a }),
    };
  }

  _landmarkMesh(kind, ext) {
    const P = this.prefabs; const s = Math.max(0.8, Math.min(2.2, ext / 300));
    const g = new THREE.Group();
    const add = (geo, mat, x = 0, y = 0, z = 0, ry = 0) => { const mm = new THREE.Mesh(geo, mat); mm.position.set(x, y, z); mm.rotation.y = ry; g.add(mm); return mm; };
    switch (kind) {
      case 'zoneline': {
        const ring = add(new THREE.TorusGeometry(1.6 * s, 0.16 * s, 8, 24), P.portal, 0, 0.2 * s, 0); ring.rotation.x = Math.PI / 2; g.userData.spin = ring;
        add(new THREE.CylinderGeometry(0.9 * s, 1.3 * s, 10 * s, 12, 1, true), new THREE.MeshBasicMaterial({ color: 0xe8d59a, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false }), 0, 5 * s, 0);
        const pick = add(new THREE.CylinderGeometry(1.8 * s, 1.8 * s, 8 * s, 8), new THREE.MeshBasicMaterial({ visible: false }), 0, 4 * s, 0); g.userData.pick = pick;
        break;
      }
      case 'ring': { for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; add(new THREE.BoxGeometry(0.35 * s, 1.1 * s, 0.25 * s), P.stone, Math.cos(a) * 1.5 * s, 0.55 * s, Math.sin(a) * 1.5 * s, -a); } break; }
      case 'spire': { add(new THREE.ConeGeometry(0.5 * s, 4 * s, 4), P.spire, 0, 2 * s, 0); add(new THREE.BoxGeometry(1.6 * s, 0.3 * s, 1.6 * s), P.stone, 0, 0.15 * s, 0); break; }
      case 'camp': { add(new THREE.ConeGeometry(0.9 * s, 1.1 * s, 6), P.tent, -0.9 * s, 0.55 * s, 0); add(new THREE.ConeGeometry(0.8 * s, 1.0 * s, 6), P.tent, 0.9 * s, 0.5 * s, 0.4 * s); add(new THREE.SphereGeometry(0.22 * s, 6, 6), P.fire, 0, 0.2 * s, -0.6 * s); break; }
      case 'tower': { add(new THREE.CylinderGeometry(0.6 * s, 0.75 * s, 3.2 * s, 8), P.stone, 0, 1.6 * s, 0); add(new THREE.ConeGeometry(0.8 * s, 0.9 * s, 8), P.roof, 0, 3.6 * s, 0); break; }
      case 'house': { add(new THREE.BoxGeometry(1.6 * s, 1.0 * s, 1.3 * s), P.wood, 0, 0.5 * s, 0); const r = add(new THREE.ConeGeometry(1.25 * s, 0.8 * s, 4), P.roof, 0, 1.4 * s, 0); r.rotation.y = Math.PI / 4; break; }
      case 'dock': { add(new THREE.BoxGeometry(3 * s, 0.2 * s, 0.8 * s), P.wood, 0, 0.1 * s, 0); add(new THREE.CylinderGeometry(0.08 * s, 0.08 * s, 2 * s), P.wood, 1.2 * s, 0.8 * s, 0); break; }
      case 'lift': { add(new THREE.CylinderGeometry(0.08 * s, 0.08 * s, 4 * s), P.wood, 0, 2 * s, 0); add(new THREE.BoxGeometry(1.2 * s, 0.15 * s, 1.2 * s), P.wood, 0, 0.1 * s, 0); break; }
      case 'ruin': { add(new THREE.BoxGeometry(0.4 * s, 1.6 * s, 0.4 * s), P.stone, -0.6 * s, 0.8 * s, 0); add(new THREE.BoxGeometry(0.4 * s, 1.0 * s, 0.4 * s), P.stone, 0.6 * s, 0.5 * s, 0.3 * s); break; }
      case 'cave': { const t = add(new THREE.TorusGeometry(0.9 * s, 0.25 * s, 8, 12, Math.PI), P.stone, 0, 0.1 * s, 0); add(new THREE.CircleGeometry(0.85 * s, 12, 0, Math.PI), P.dark, 0, 0.1 * s, 0.01); break; }
      case 'water': { const c = add(new THREE.CircleGeometry(1.2 * s, 12), P.water, 0, 0.05, 0); c.rotation.x = -Math.PI / 2; break; }
      case 'rock': { add(new THREE.DodecahedronGeometry(0.8 * s, 0), P.stone, 0, 0.5 * s, 0); break; }
      case 'mob': { add(new THREE.SphereGeometry(0.3 * s, 8, 8), P.mob, 0, 0.3 * s, 0); break; }
      default: { add(new THREE.CylinderGeometry(0.05 * s, 0.05 * s, 2.4 * s), P.flag, 0, 1.2 * s, 0); add(new THREE.PlaneGeometry(0.9 * s, 0.5 * s), new THREE.MeshBasicMaterial({ color: 0xe8d59a, side: THREE.DoubleSide }), 0.45 * s, 2.1 * s, 0); }
    }
    if (kind !== 'zoneline') {
      const pick = new THREE.Mesh(new THREE.CylinderGeometry(1.6 * s, 1.6 * s, 3 * s, 6), new THREE.MeshBasicMaterial({ visible: false }));
      pick.position.y = 1.5 * s; g.add(pick); g.userData.pick = pick;
    }
    return g;
  }

  _buildContinentLabels(Z) {
    for (const cont of ['antonica', 'odus', 'faydwer', 'kunark', 'velious']) {
      const m = Object.values(Z).filter((z) => z.cont === cont && z.type === 'outdoor');
      let sx = 0, sz = 0, minZ = Infinity;
      for (const z of m) { const g = this.zoneGroups.get(z.short); if (!g) continue; sx += g.position.x; sz += g.position.z; minZ = Math.min(minZ, g.position.z - g.userData.ext / 2); }
      const l = makeLabel(CONTINENTS[cont].toUpperCase(), { px: 28, color: '#e8d59a', bold: true });
      l.position.set(sx / m.length, 120, sz / m.length);
      this.contLabels.push(l); this.group.add(l);
    }
  }

  // ---------- queries ----------
  zoneCenterWorld(short) {
    const g = this.zoneGroups.get(short); if (!g) return new THREE.Vector3();
    const c = g.userData.center.clone(); c.y = g.userData.hAt(c.x, c.z); return g.localToWorld(c);
  }
  zoneExtent(short) { return this.zoneGroups.get(short)?.userData.ext || 300; }
  /** bounding box of all surface zones, world units */
  surfaceBox() {
    const box = new THREE.Box3();
    for (const g of this.zoneGroups.values()) {
      if (g.userData.zone.level !== 0) continue;
      const lb = g.userData.lb;
      box.expandByPoint(new THREE.Vector3(g.position.x + lb.minX, 0, g.position.z + lb.minZ));
      box.expandByPoint(new THREE.Vector3(g.position.x + lb.maxX, 0, g.position.z + lb.maxZ));
    }
    return box;
  }
  heightAtWorld(x, z) {
    // highest surface terrain under the point
    let best = -4;
    for (const g of this.zoneGroups.values()) {
      const z0 = g.userData.zone; if (z0.level !== 0) continue;
      const lx = x - g.position.x, lz = z - g.position.z;
      const e = g.userData.ext;
      if (Math.abs(lx - g.userData.center.x) > e * 0.7 || Math.abs(lz - g.userData.center.z) > e * 0.7) continue;
      best = Math.max(best, g.userData.hAt(lx, lz) + g.position.y);
    }
    return best;
  }

  // ---------- layers ----------
  setLayer(layer) {
    this.layer = layer;
    for (const g of this.zoneGroups.values()) {
      const z = g.userData.zone;
      const d = z.depth;
      let mode;
      if (layer === 0) mode = d <= 0 ? 'full' : 'hidden';
      else mode = d === layer ? 'full' : (d < layer && d >= 0 ? 'ghost' : (d < 0 ? 'full' : 'hidden'));
      g.visible = mode !== 'hidden';
      const ghost = mode === 'ghost';
      // ghost: only the terrain stays, as a faint shadow of the surface above the dungeons
      for (const o of g.children) {
        if (!o.isMesh || o.userData.landmark) continue;
        const isTerrain = o.userData.zone !== undefined;
        if (!isTerrain) { o.userData.ghostHidden = ghost; if (ghost) o.visible = false; continue; }
        const base = o.userData.baseOpacity ?? (o.userData.baseOpacity = o.material.opacity ?? 1);
        const wasT = o.material.transparent;
        if (ghost) { o.material.transparent = true; o.material.opacity = 0.1; o.material.depthWrite = false; }
        else { o.material.opacity = base; o.material.depthWrite = true; o.material.transparent = base < 1; }
        if (wasT !== o.material.transparent) o.material.needsUpdate = true; // opaque materials are compiled with alpha forced to 1
      }
      if (g.userData.landmarks) g.userData.landmarks.visible = !ghost;
      g.userData.ghost = ghost;
    }
    this.ocean.visible = layer === 0;
    for (const s of this.shelves || []) s.visible = layer === 0;
  }

  setLabelsVisible(v) { this.labelsOn = v; if (!v) { for (const l of this.landmarks) l.sprite.visible = false; } }

  // ---------- per frame ----------
  update(dt, camera, target) {
    this.t += dt;
    this.waterUniforms.time.value = this.t;
    const camDist = camera.position.distanceTo(target);
    this._frame = (this._frame || 0) + 1;
    // zone groups: LOD by distance
    const camPos = camera.position;
    const tmp = new THREE.Vector3();
    for (const g of this.zoneGroups.values()) {
      if (!g.visible) continue;
      tmp.copy(g.userData.center); g.localToWorld(tmp);
      const d = tmp.distanceTo(camPos);
      const ext = g.userData.ext;
      const near = d < Math.max(1800, ext * 6), ghost = g.userData.ghost;
      if (g.userData.walls) g.userData.walls.visible = near && !ghost;
      if (g.userData.veg) g.userData.veg.visible = d < Math.max(1400, ext * 4) && !ghost;
      if (g.userData.flats) g.userData.flats.visible = d < Math.max(5000, ext * 12) && !ghost;
      if (g.userData.landmarks) g.userData.landmarks.visible = !ghost && d < Math.max(900, ext * 3);
      g.userData.dist = d;
    }
    // zone name labels
    for (const l of this.zoneLabels) {
      const g = l.group; if (!g.visible) { l.sprite.visible = false; continue; }
      const d = g.userData.dist || 1e9;
      const hi = l.big ? 7000 : 2500, lo = l.big ? Math.max(250, l.ext * 1.2) : 120;
      const op = clamp01((hi - d) / (hi * 0.3)) * clamp01((d - lo) / (lo * 0.8));
      l.sprite.visible = op > 0.02 && !g.userData.ghost; l.sprite.material.opacity = op;
    }
    for (const l of this.contLabels) { const op = clamp01((camDist - 5000) / 4000); l.visible = op > 0.02; l.material.opacity = op; }
    // landmark labels: nearest to the orbit target
    if (this.labelsOn && this._frame % 6 === 0) {
      const cand = [];
      for (const l of this.landmarks) {
        const g = l.group; if (!g.visible || g.userData.ghost || !g.userData.landmarks?.visible) { l.sprite.visible = false; continue; }
        tmp.copy(l.local); g.localToWorld(tmp);
        const d = tmp.distanceTo(target);
        if (d < 700 || (l.kind === 'zoneline' && d < 1300)) cand.push({ l, d, zl: l.kind === 'zoneline' }); else l.sprite.visible = false;
      }
      cand.sort((a, b) => (b.zl - a.zl) || (a.d - b.d));
      const maxN = camDist < 60 ? 110 : camDist < 160 ? 60 : camDist < 600 ? 40 : 24;
      cand.forEach((c, i) => { c.l.sprite.visible = i < maxN; });
    }
    // spin portals
    for (const g of this.zoneGroups.values()) if (g.userData.landmarks?.visible) for (const o of g.userData.landmarks.children) if (o.userData.spin) o.userData.spin.rotation.z = this.t * 0.8;
  }
}
