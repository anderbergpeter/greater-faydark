// Zone view: the real map geometry of one zone rendered in 3D over a terrain fitted to the map's heights.
import * as THREE from 'three';
import { zone, loadMap, edgesFrom, zones } from './data.js';
import { BIOME, fbm, hexToRgb, lerp3, clamp01, gridFromSamples, meshFromGrid, sampleGrid } from './terrain.js';
import { makeLabel, disposeLabel } from './labels.js';

const KIND_COLOR = { line: 0xe8d59a, boat: 0x6ab0ff, portal: 0xc89aff };

export class ZoneView {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.pickables = [];
    this.labels = [];
    this.portals = [];
    this.t = 0;
    this.zone = null;
    this.map = null;
  }

  async load(short) {
    this.zone = zone(short);
    this.map = await loadMap(short);
    const z = this.zone, m = this.map;
    const b = m.bounds;
    const w = b.maxX - b.minX, d = b.maxZ - b.minZ;
    const padX = Math.max(w * 0.12, 150), padZ = Math.max(d * 0.12, 150);
    this.bounds = { minX: b.minX - padX, maxX: b.maxX + padX, minZ: b.minZ - padZ, maxZ: b.maxZ + padZ };
    this.center = new THREE.Vector3((b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2, (b.minZ + b.maxZ) / 2);
    this.extent = Math.max(w, d);
    this.indoor = z.type === 'dungeon' || z.type === 'city' || z.type === 'plane';
    this._buildTerrain();
    this._buildLines();
    this._buildLabels();
    this._buildPortals();
    this._buildFrame();
    this.scene.add(this.group);
  }

  _buildTerrain() {
    const m = this.map, z = this.zone;
    // samples: every segment end point
    const n = m.n;
    const samples = new Float32Array(n * 6);
    for (let i = 0; i < n; i++) {
      samples[i * 6 + 0] = m.positions[i * 6 + 0]; samples[i * 6 + 1] = m.positions[i * 6 + 1]; samples[i * 6 + 2] = m.positions[i * 6 + 2];
      samples[i * 6 + 3] = m.positions[i * 6 + 3]; samples[i * 6 + 4] = m.positions[i * 6 + 4]; samples[i * 6 + 5] = m.positions[i * 6 + 5];
    }
    const N = 160;
    const binN = this.indoor ? 34 : 44;
    const grid = gridFromSamples(samples, n * 2, this.bounds, N, binN, this.indoor ? 3 : 2, this.indoor ? 0.9 : 0.75);
    // sit the surface a little under the lines, and add gentle natural relief outdoors
    const biome = BIOME[z.biome] || BIOME.plains;
    const relief = this.indoor ? 0 : Math.min(this.extent * 0.006, 30) * biome.rough;
    const drop = this.indoor ? this.extent * 0.004 + 4 : 3.5;
    const seed = z.short.length * 17.3;
    for (let gz = 0; gz < N; gz++) for (let gx = 0; gx < N; gx++) {
      const i = gz * N + gx;
      const x = this.bounds.minX + gx / (N - 1) * (this.bounds.maxX - this.bounds.minX);
      const zz = this.bounds.minZ + gz / (N - 1) * (this.bounds.maxZ - this.bounds.minZ);
      let y = grid[i] - drop;
      if (relief) y += fbm(x / this.extent * 9 + seed, zz / this.extent * 9, 4) * relief;
      // fall away toward the edges so the zone reads as an island of terrain
      const ex = Math.min(x - this.bounds.minX, this.bounds.maxX - x) / (this.bounds.maxX - this.bounds.minX);
      const ez = Math.min(zz - this.bounds.minZ, this.bounds.maxZ - zz) / (this.bounds.maxZ - this.bounds.minZ);
      const edge = clamp01(Math.min(ex, ez) / 0.08);
      y -= (1 - edge) * (1 - edge) * this.extent * 0.06;
      grid[i] = y;
    }
    this.grid = grid; this.N = N;
    // the zone view is lit like a Norrath night so the parchment map lines carry the picture: darken the palette
    const dimK = this.indoor ? 0.85 : 0.55;
    const dim = (c) => c.map((v) => v * dimK);
    const low = dim(hexToRgb(biome.low)), high = dim(hexToRgb(biome.high)), rock = dim(hexToRgb(biome.rock)), snow = dim(hexToRgb('#eef2f6'));
    const minY = this.map.bounds.minY, maxY = this.map.bounds.maxY, span = Math.max(maxY - minY, 1);
    const glow = biome.glow ? hexToRgb(biome.glow) : null;
    const mesh = meshFromGrid(grid, N, this.bounds, (x, zz, y, slope) => {
      const t = clamp01((y - minY) / span);
      let c = lerp3(low, high, t);
      c = lerp3(c, rock, clamp01(slope * 3.0 - 0.3));
      if (z.biome === 'snow' && t > 0.55) c = lerp3(c, snow, clamp01((t - 0.55) / 0.3));
      if (glow && fbm(x * 0.01 + 3, zz * 0.01, 3) > 0.35) c = lerp3(c, glow, 0.35);
      const v = 1 + fbm(x * 0.02, zz * 0.02, 2) * 0.1;
      return [c[0] * v, c[1] * v, c[2] * v];
    }, { opacity: this.indoor ? 0.7 : 1 });
    mesh.castShadow = !this.indoor;
    this.terrain = mesh;
    this.group.add(mesh);
    if (!this.indoor) this._buildVegetation(biome);

    // water plane for zones with water
    if (biome.water) {
      const wg = new THREE.PlaneGeometry(this.bounds.maxX - this.bounds.minX, this.bounds.maxZ - this.bounds.minZ);
      wg.rotateX(-Math.PI / 2);
      const wm = new THREE.MeshStandardMaterial({ color: 0x1d4a6a, transparent: true, opacity: 0.55, roughness: 0.3, metalness: 0.2 });
      const water = new THREE.Mesh(wg, wm);
      water.position.set((this.bounds.minX + this.bounds.maxX) / 2, minY - 1, (this.bounds.minZ + this.bounds.maxZ) / 2);
      this.group.add(water);
    }
  }

  /** scattered low-poly props: trees for forests, rocks for mountains, cacti for deserts, dead trunks for swamps */
  _buildVegetation(biome) {
    const z = this.zone;
    const kind = ({ forest: 'tree', darkforest: 'tree', jungle: 'tree', deadforest: 'dead', swamp: 'dead', hills: 'tree', plains: 'tree',
      mountain: 'rock', snow: 'rock', tundra: 'pine', desert: 'cactus', lava: 'rock', lake: 'tree', water: null, ocean: null })[z.biome];
    if (!kind) return;
    const density = { forest: 1.0, darkforest: 1.0, jungle: 1.1, deadforest: 0.6, swamp: 0.5, hills: 0.35, plains: 0.25, mountain: 0.5, snow: 0.4, tundra: 0.45, desert: 0.2, lava: 0.5, lake: 0.4 }[z.biome] || 0.4;
    const count = Math.min(1400, Math.round(this.extent * this.extent / 22000 * density));
    const s = Math.max(this.extent * 0.012, 8);
    let geo, color;
    if (kind === 'tree') { geo = new THREE.ConeGeometry(s * 0.5, s * 1.6, 6); color = z.biome === 'darkforest' ? 0x14281a : z.biome === 'jungle' ? 0x1f4a22 : 0x1e4020; }
    else if (kind === 'pine') { geo = new THREE.ConeGeometry(s * 0.35, s * 1.8, 5); color = 0x1e3428; }
    else if (kind === 'dead') { geo = new THREE.CylinderGeometry(s * 0.08, s * 0.16, s * 1.2, 5); color = 0x3a2c1e; }
    else if (kind === 'cactus') { geo = new THREE.CylinderGeometry(s * 0.12, s * 0.14, s * 0.9, 6); color = 0x2e4e26; }
    else { geo = new THREE.DodecahedronGeometry(s * 0.45, 0); color = z.biome === 'snow' ? 0x6a7480 : z.biome === 'lava' ? 0x2a1814 : 0x4a463e; }
    geo.translate(0, geo.boundingBox ? 0 : (kind === 'rock' ? s * 0.25 : s * (kind === 'dead' ? 0.6 : kind === 'cactus' ? 0.45 : 0.8)), 0);
    const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.95, flatShading: true });
    const inst = new THREE.InstancedMesh(geo, mat, count);
    const dummy = new THREE.Object3D();
    const b = this.map.bounds;
    let placed = 0, tries = 0;
    const seed = z.short.length * 3.1;
    while (placed < count && tries < count * 6) {
      tries++;
      const x = b.minX + Math.random() * (b.maxX - b.minX), zz = b.minZ + Math.random() * (b.maxZ - b.minZ);
      // cluster with noise so there are clearings and groves
      if (fbm(x / this.extent * 6 + seed, zz / this.extent * 6, 3) < -0.15 + (kind === 'rock' ? 0.1 : 0)) continue;
      // stay off the map's path lines (where people walk): skip if a label is close
      const y = this.terrainHeight(x, zz);
      dummy.position.set(x, y, zz);
      dummy.rotation.y = Math.random() * Math.PI;
      const sc = 0.6 + Math.random() * 0.8; dummy.scale.set(sc, sc * (0.8 + Math.random() * 0.5), sc);
      dummy.updateMatrix(); inst.setMatrixAt(placed++, dummy.matrix);
    }
    inst.count = placed; inst.castShadow = true; inst.receiveShadow = true;
    this.group.add(inst);
  }

  _buildLines() {
    const m = this.map;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(m.positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(m.colors, 3));
    const mat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 1 });
    const lines = new THREE.LineSegments(geo, mat);
    lines.position.y = 0.8;
    this.lines = lines;
    this.group.add(lines);
    // a second pass without depth test so lines under the terrain still read as a map
    const ghost = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: this.indoor ? 0.5 : 0.3, depthTest: false }));
    ghost.renderOrder = 2; ghost.position.y = 0.8;
    this.group.add(ghost);
  }

  _buildLabels() {
    const m = this.map;
    const b = m.bounds, mx = (b.maxX - b.minX) * 0.03, mz = (b.maxZ - b.minZ) * 0.03;
    const inside = (l) => l.x >= b.minX - mx && l.x <= b.maxX + mx && l.z >= b.minZ - mz && l.z <= b.maxZ + mz;
    const shown = m.labels.filter((l) => !/^to /i.test(l.text) && !/plane of knowledge|^legend$/i.test(l.text) && inside(l));
    // prefer bigger labels first, cap the count so the scene stays readable
    shown.sort((a, b) => b.size - a.size);
    const cap = this.indoor ? 90 : 160;
    this.pois = [];
    for (const l of shown.slice(0, cap)) {
      const col = `rgb(${Math.min(255, l.r + 90)},${Math.min(255, l.g + 90)},${Math.min(255, l.b + 90)})`;
      const spr = makeLabel(l.text, { px: l.size >= 3 ? 13 : 11, color: col, maxWidth: 260 });
      spr.position.set(l.x, l.y + 6, l.z);
      spr.userData.poi = l;
      this.labels.push(spr); this.pois.push(spr); this.group.add(spr);
    }
    this.poisOn = true;
  }

  _buildPortals() {
    const z = this.zone;
    const Z = zones();
    const ringGeo = new THREE.TorusGeometry(1, 0.12, 8, 32);
    for (const e of edgesFrom(z.short)) {
      if (e.ax == null) continue;
      const target = Z[e.b]; if (!target) continue;
      const g = new THREE.Group();
      const groundY = this.terrainHeight(e.ax, e.ay);
      const y = Math.max(e.az ?? groundY, groundY) + 1;
      g.position.set(e.ax, y, e.ay);
      const size = Math.max(this.extent * 0.012, 6);
      const col = KIND_COLOR[e.kind] || 0xffffff;
      const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.9 }));
      ring.scale.setScalar(size); ring.rotation.x = Math.PI / 2; ring.position.y = 0.5;
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(size * 0.55, size * 0.75, size * 9, 16, 1, true),
        new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }));
      beam.position.y = size * 4.5;
      const light = new THREE.PointLight(col, 1.5, size * 14); light.position.y = size * 1.5;
      const pick = new THREE.Mesh(new THREE.CylinderGeometry(size * 1.3, size * 1.3, size * 6, 10), new THREE.MeshBasicMaterial({ visible: false }));
      pick.position.y = size * 3; pick.userData.edge = e; pick.userData.zone = e.b;
      const prefix = e.kind === 'boat' ? '⛵ ' : e.kind === 'portal' ? '✦ ' : '→ ';
      const label = makeLabel(prefix + target.long, { px: 14, color: '#ffffff', bg: 'rgba(10,14,18,0.75)', bold: true });
      label.position.y = size * 2.6 + 2;
      g.add(ring, beam, light, pick, label);
      g.userData.ring = ring; g.userData.edge = e; g.userData.approx = !!e.approx;
      this.portals.push(g); this.pickables.push(pick); this.labels.push(label);
      this.group.add(g);
    }
  }

  _buildFrame() {
    // zone name + compass rose on the ground at the north edge
    const z = this.zone;
    const title = makeLabel(z.long.toUpperCase(), { px: 22, color: '#e8d59a', bold: true });
    title.position.set(this.center.x, this.center.y + this.extent * 0.12, this.bounds.minZ);
    this.labels.push(title); this.group.add(title);
    const n = makeLabel('N', { px: 18, color: '#ffffff', bold: true });
    n.position.set(this.bounds.maxX, this.center.y + 10, this.bounds.minZ); this.labels.push(n); this.group.add(n);
    const s = makeLabel('S', { px: 14, color: '#aaaaaa' });
    s.position.set(this.bounds.maxX, this.center.y + 10, this.bounds.maxZ); this.labels.push(s); this.group.add(s);
  }

  terrainHeight(x, z) { return sampleGrid(this.grid, this.N, this.bounds, x, z); }

  /** camera placement: [position, target] looking at the whole zone from the south */
  overview() {
    const target = new THREE.Vector3(this.center.x, this.center.y, this.center.z);
    const pos = new THREE.Vector3(this.center.x, this.center.y + this.extent * 0.8, this.center.z + this.extent * 0.75);
    return [pos, target];
  }
  /** camera placement when arriving through an edge: close to the arrival point, looking into the zone */
  arrival(edge) {
    if (!edge || edge.bx == null) return this.overview();
    const p = new THREE.Vector3(edge.bx, Math.max(edge.bz ?? 0, this.terrainHeight(edge.bx, edge.by)) + 2, edge.by);
    const toC = this.center.clone().sub(p).setY(0).normalize();
    const d = Math.max(this.extent * 0.16, 120);
    const target = p.clone().add(toC.clone().multiplyScalar(d * 0.9));
    const pos = p.clone().sub(toC.multiplyScalar(d * 0.5)).add(new THREE.Vector3(0, d * 0.55, 0));
    return [pos, target];
  }

  setLabelsVisible(v) { this.poisOn = v; for (const l of this.pois) l.visible = v; }

  /** only the points of interest nearest the camera focus are shown, so the map stays readable from afar */
  cullLabels(target, camDist) {
    if (!this.poisOn) return;
    const maxN = camDist > this.extent * 1.2 ? 12 : camDist > this.extent * 0.6 ? 40 : 110;
    const scored = this.pois.map((s) => ({ s, d: s.position.distanceTo(target) }));
    scored.sort((a, b) => a.d - b.d);
    scored.forEach((o, i) => { o.s.visible = i < maxN && o.d < this.extent * 1.1; });
  }

  highlightPortal(edge) {
    for (const p of this.portals) {
      const on = p.userData.edge === edge;
      p.userData.ring.material.opacity = on ? 1 : 0.9;
      p.scale.setScalar(on ? 1.25 : 1);
    }
  }

  update(dt) {
    this.t += dt;
    for (let i = 0; i < this.portals.length; i++) {
      const p = this.portals[i];
      p.userData.ring.rotation.z = this.t * 0.6 + i;
      p.userData.ring.position.y = 0.5 + Math.sin(this.t * 2 + i) * 0.6;
    }
  }

  dispose() {
    this.scene.remove(this.group);
    this.group.traverse((o) => { if (o.geometry && !o.isSprite) o.geometry.dispose(); if (o.material && !o.isSprite) o.material.dispose(); });
    for (const l of this.labels) disposeLabel(l);
  }
}
