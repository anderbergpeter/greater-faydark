// World overview: continents as 3D islands with every zone marked and connected.
import * as THREE from 'three';
import { zones, CONTINENTS } from './data.js';
import { BIOME, fbm, ridged, hexToRgb, lerp3, clamp01, meshFromGrid, sampleGrid } from './terrain.js';
import { makeLabel, disposeLabel, setLabelScale } from './labels.js';

const TYPE_COLOR = { outdoor: 0xe8d59a, city: 0x7fd0ff, dungeon: 0xff8a5a, ocean: 0x6ab0ff, plane: 0xc89aff };
const EXP_COLOR = [0x9ad27a, 0xe0a060, 0x9fd6ff];
const PLANE_H = 16;

export class WorldView {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.pickables = [];
    this.markers = new Map();
    this.edgeLines = [];
    this.labels = [];
    this.terrains = [];
    this.waterUniforms = { time: { value: 0 } };
    this.t = 0;
    this.built = false;
  }

  build() {
    if (this.built) return;
    this.built = true;
    const Z = zones();
    this._buildOcean();
    this._buildContinents(Z);
    this._buildMarkers(Z);
    this._buildEdges(Z);
    this._buildContinentLabels(Z);
    this.scene.add(this.group);
  }

  _buildContinentLabels(Z) {
    this.contLabels = [];
    for (const cont of ['antonica', 'odus', 'faydwer', 'kunark', 'velious']) {
      const m = Object.values(Z).filter((z) => z.cont === cont);
      let sx = 0, sz = 0, maxX = -Infinity, minX = Infinity, minZ = Infinity;
      for (const z of m) { sx += z.pos[0]; sz += -z.pos[1]; minZ = Math.min(minZ, -z.pos[1]); maxX = Math.max(maxX, z.pos[0]); minX = Math.min(minX, z.pos[0]); }
      const l = makeLabel(CONTINENTS[cont].toUpperCase(), { px: 26, color: '#e8d59a', bold: true });
      l.position.set(sx / m.length, 9, minZ - 6);
      l.userData.cont = true;
      this.contLabels.push(l); this.group.add(l);
    }
  }

  // ---------- ocean ----------
  _buildOcean() {
    const geo = new THREE.PlaneGeometry(420, 260, 1, 1);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.ShaderMaterial({
      uniforms: { time: this.waterUniforms.time, deep: { value: new THREE.Color('#0b2740') }, shallow: { value: new THREE.Color('#1d5a7a') }, foam: { value: new THREE.Color('#6fb8d8') } },
      vertexShader: `varying vec3 vW; void main(){ vW=(modelMatrix*vec4(position,1.0)).xyz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: `uniform float time; uniform vec3 deep, shallow, foam; varying vec3 vW;
        float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
        float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        void main(){
          vec2 p=vW.xz*0.35;
          float w=n(p+vec2(time*0.08,time*0.05))*0.6+n(p*2.3-vec2(time*0.11,0.0))*0.4;
          float d=n(vW.xz*0.06)*0.5+0.5;
          vec3 c=mix(deep, shallow, d*0.55+w*0.25);
          float sparkle=smoothstep(0.78,0.92,n(p*6.0+vec2(time*0.3,-time*0.2)));
          c+=foam*sparkle*0.25;
          gl_FragColor=vec4(c,1.0);
        }`,
    });
    const ocean = new THREE.Mesh(geo, mat);
    ocean.position.set(50, -0.05, 15);
    ocean.receiveShadow = true;
    this.group.add(ocean);
  }

  // ---------- continents ----------
  _buildContinents(Z) {
    const groups = {};
    for (const z of Object.values(Z)) {
      if (z.type === 'plane') continue;
      (groups[z.cont] ||= []).push(z);
    }
    for (const [cont, members] of Object.entries(groups)) {
      if (cont === 'ocean') { for (const z of members) this._buildIsland([z], 0.35); continue; }
      this._buildIsland(members, 1.0);
    }
  }

  _buildIsland(members, scale) {
    const pad = 7;
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const z of members) {
      const x = z.pos[0], zz = -z.pos[1];
      minX = Math.min(minX, x - z.r - pad); maxX = Math.max(maxX, x + z.r + pad);
      minZ = Math.min(minZ, zz - z.r - pad); maxZ = Math.max(maxZ, zz + z.r + pad);
    }
    const bounds = { minX, maxX, minZ, maxZ };
    const span = Math.max(maxX - minX, maxZ - minZ);
    const N = Math.min(220, Math.max(64, Math.round(span * 3)));
    const grid = new Float32Array(N * N);
    const biomeW = new Float32Array(N * N * 3); // blended biome color accumulators
    const peak = new Float32Array(N * N);
    const seed = (minX * 13.7 + minZ * 7.1);
    const data = members.map((z) => ({ z, x: z.pos[0], zz: -z.pos[1], r: z.r * scale, b: BIOME[z.biome] || BIOME.plains, type: z.type }));
    for (let gz = 0; gz < N; gz++) for (let gx = 0; gx < N; gx++) {
      const x = minX + (gx / (N - 1)) * (maxX - minX), zc = minZ + (gz / (N - 1)) * (maxZ - minZ);
      let land = 0, h = 0, wsum = 0, cr = 0, cg = 0, cb = 0, pk = 0;
      // coastline wobble
      const wob = fbm(x * 0.22 + seed, zc * 0.22 - seed, 3) * 1.6;
      for (const d of data) {
        const dist = Math.hypot(x - d.x, zc - d.zz) + wob;
        const R = d.r + 3.0;
        const inf = clamp01(1 - dist / (R * 1.75));
        if (inf <= 0) continue;
        const s = inf * inf * (3 - 2 * inf);
        land = Math.max(land, s);
        // relief by biome
        const nx = x * 0.9 + seed, nz = zc * 0.9;
        let rel = 0;
        if (d.b.relief > 1.5) rel = ridged(nx * 0.8, nz * 0.8) * d.b.relief * 2.2 - 1.0;
        else rel = fbm(nx, nz, 4) * d.b.relief * 1.6 + d.b.relief * 0.25;
        if (d.b.water && d.type !== 'ocean') rel -= 1.6 * clamp01(1 - dist / (d.r * 0.75)) * 1.2; // lake basin
        if (d.type === 'ocean') rel = fbm(nx * 2, nz * 2, 3) * 0.35 - 0.1; // small rocky islets
        const w = s * s;
        h += (0.9 + rel) * w; wsum += w;
        const col = d.b.low; const c = hexToRgb(col);
        cr += c[0] * w; cg += c[1] * w; cb += c[2] * w; pk = Math.max(pk, d.b.relief * s);
      }
      let y = -1.2 + land * 1.5; // sea floor to coast
      if (wsum > 0) y += (h / wsum) * land;
      const i = gz * N + gx;
      grid[i] = y;
      if (wsum > 0) { biomeW[i * 3] = cr / wsum; biomeW[i * 3 + 1] = cg / wsum; biomeW[i * 3 + 2] = cb / wsum; }
      peak[i] = pk;
    }
    const sand = hexToRgb('#cdb98a'), snow = hexToRgb('#eef2f6'), rock = hexToRgb('#7a7468'), deep = hexToRgb('#1d4a66');
    const mesh = meshFromGrid(grid, N, bounds, (x, z, y, slope) => {
      const fx = (x - minX) / (maxX - minX) * (N - 1), fz = (z - minZ) / (maxZ - minZ) * (N - 1);
      const i = Math.round(fz) * N + Math.round(fx);
      let c = [biomeW[i * 3], biomeW[i * 3 + 1], biomeW[i * 3 + 2]];
      if (c[0] + c[1] + c[2] === 0) c = sand;
      if (y < 0.15) c = lerp3(deep, sand, clamp01((y + 1.2) / 1.35));
      else if (y < 0.45) c = lerp3(sand, c, clamp01((y - 0.15) / 0.3));
      c = lerp3(c, rock, clamp01(slope * 2.2 - 0.25));
      if (y > 3.6 && peak[i] > 1.4) c = lerp3(c, snow, clamp01((y - 3.6) / 1.6));
      // subtle variation
      const v = 1 + fbm(x * 1.7, z * 1.7, 2) * 0.08;
      return [c[0] * v, c[1] * v, c[2] * v];
    });
    mesh.castShadow = true;
    mesh.userData.grid = { grid, N, bounds };
    this.terrains.push(mesh);
    this.group.add(mesh);
  }

  heightAt(x, z) {
    let best = -1.2;
    for (const t of this.terrains) {
      const { grid, N, bounds } = t.userData.grid;
      if (x < bounds.minX || x > bounds.maxX || z < bounds.minZ || z > bounds.maxZ) continue;
      best = Math.max(best, sampleGrid(grid, N, bounds, x, z));
    }
    return best;
  }

  // ---------- markers ----------
  _buildMarkers(Z) {
    const ringGeo = new THREE.RingGeometry(0.72, 1, 40);
    ringGeo.rotateX(-Math.PI / 2);
    const discGeo = new THREE.CircleGeometry(0.72, 40); discGeo.rotateX(-Math.PI / 2);
    for (const z of Object.values(Z)) {
      const g = new THREE.Group();
      const x = z.pos[0], zz = -z.pos[1];
      let y = this.heightAt(x, zz);
      if (z.type === 'plane') y = PLANE_H;
      g.position.set(x, Math.max(y, 0.05) + 0.03, zz);
      const col = TYPE_COLOR[z.type] || 0xffffff;
      const r = z.type === 'outdoor' || z.type === 'ocean' ? Math.max(1.4, z.r * 0.55) : 0.9;
      const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.75, side: THREE.DoubleSide, depthWrite: false }));
      ring.scale.setScalar(r);
      const disc = new THREE.Mesh(discGeo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.12, depthWrite: false }));
      disc.scale.setScalar(r);
      g.add(ring, disc);
      // type glyph
      if (z.type === 'city') {
        const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 1.1, 8), new THREE.MeshStandardMaterial({ color: 0xcfd8e0, roughness: 0.6 }));
        tower.position.y = 0.55; const roof = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.5, 8), new THREE.MeshStandardMaterial({ color: 0x6fa0c8 }));
        roof.position.y = 1.35; g.add(tower, roof); tower.castShadow = roof.castShadow = true;
      } else if (z.type === 'dungeon') {
        const arch = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.1, 8, 16, Math.PI), new THREE.MeshStandardMaterial({ color: 0x5a4a40, roughness: 0.9 }));
        arch.position.y = 0.05; const dark = new THREE.Mesh(new THREE.CircleGeometry(0.4, 16, 0, Math.PI), new THREE.MeshBasicMaterial({ color: 0x120a08 }));
        dark.position.y = 0.05; g.add(arch, dark);
      } else if (z.type === 'plane') {
        const isle = new THREE.Mesh(new THREE.ConeGeometry(1.6, 2.2, 7), new THREE.MeshStandardMaterial({ color: 0x4a3a6a, roughness: 0.9, flatShading: true }));
        isle.rotation.x = Math.PI; isle.position.y = -1.1;
        const top = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 0.25, 7), new THREE.MeshStandardMaterial({ color: 0x8a7ab0, roughness: 0.8, flatShading: true }));
        top.position.y = 0.0;
        const glow = new THREE.PointLight(0xc89aff, 2.5, 10); glow.position.y = 1.2;
        g.add(isle, top, glow);
        if (z.floatsOver) {
          const base = Z[z.floatsOver];
          const bx = base.pos[0], bz = -base.pos[1]; const by = this.heightAt(bx, bz);
          const pts = [new THREE.Vector3(bx - x, by - PLANE_H, bz - zz), new THREE.Vector3(0, -0.3, 0)];
          const beam = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineDashedMaterial({ color: 0xc89aff, dashSize: 0.5, gapSize: 0.35, transparent: true, opacity: 0.6 }));
          beam.computeLineDistances(); g.add(beam);
        }
      } else if (z.type === 'ocean') {
        const boat = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.22, 0.36), new THREE.MeshStandardMaterial({ color: 0x8a5a3a }));
        boat.position.y = 0.15; const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.9), new THREE.MeshStandardMaterial({ color: 0xd8c8a0 }));
        mast.position.y = 0.7; const sail = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.55), new THREE.MeshStandardMaterial({ color: 0xf0e8d0, side: THREE.DoubleSide }));
        sail.position.set(0.1, 0.72, 0); g.add(boat, mast, sail);
      } else {
        const flag = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.3), new THREE.MeshBasicMaterial({ color: 0xe8d59a }));
        flag.position.y = 0.65; const pen = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.3), new THREE.MeshBasicMaterial({ color: EXP_COLOR[z.exp], side: THREE.DoubleSide }));
        pen.position.set(0.26, 1.15, 0); g.add(flag, pen);
      }
      // pick target (invisible, generous)
      const pick = new THREE.Mesh(new THREE.CylinderGeometry(Math.max(0.9, r * 0.9), Math.max(0.9, r * 0.9), 1.2, 12), new THREE.MeshBasicMaterial({ visible: false }));
      pick.position.y = 0.4; pick.userData.zone = z.short; g.add(pick); this.pickables.push(pick);
      // label
      const isBig = z.type === 'outdoor' || z.type === 'ocean' || z.type === 'plane';
      const label = makeLabel(z.long, { px: isBig ? 15 : 12, color: isBig ? '#f0e4b8' : '#b8d8ff', bold: isBig });
      label.position.y = isBig ? 1.9 : 1.7; label.userData.big = isBig; g.add(label); this.labels.push(label);
      g.userData.zone = z; g.userData.ring = ring; g.userData.label = label;
      this.markers.set(z.short, g);
      this.group.add(g);
    }
  }

  // ---------- edges ----------
  _buildEdges(Z) {
    const done = new Set();
    for (const z of Object.values(Z)) for (const e of z.edges) {
      const key = [e.a, e.b].sort().join('|'); if (done.has(key)) continue; done.add(key);
      const a = Z[e.a], b = Z[e.b]; if (!a || !b) continue;
      if (a.type === 'plane' || b.type === 'plane') continue; // drawn as beams from the island
      const pts = [];
      const ax = a.pos[0], az = -a.pos[1], bx = b.pos[0], bz = -b.pos[1];
      const segs = Math.max(6, Math.round(Math.hypot(bx - ax, bz - az) * 2));
      for (let i = 0; i <= segs; i++) {
        const t = i / segs, x = ax + (bx - ax) * t, zz = az + (bz - az) * t;
        let y = this.heightAt(x, zz) + 0.12;
        if (e.kind === 'boat') y = Math.max(y, 0.12) + Math.sin(t * Math.PI) * 0.6;
        pts.push(new THREE.Vector3(x, Math.max(y, 0.12), zz));
      }
      const color = e.kind === 'boat' ? 0x6ab0ff : e.kind === 'portal' ? 0xc89aff : 0xe8d59a;
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const mat = e.kind === 'line'
        ? new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.8 })
        : new THREE.LineDashedMaterial({ color, dashSize: 0.6, gapSize: 0.4, transparent: true, opacity: 0.8 });
      const line = new THREE.Line(geo, mat);
      if (e.kind !== 'line') line.computeLineDistances();
      line.userData.edge = e;
      this.edgeLines.push(line);
      this.group.add(line);
    }
  }

  // ---------- runtime ----------
  setExpansionFilter(enabled /* [bool, bool, bool] */) {
    const Z = zones();
    for (const [short, g] of this.markers) g.visible = enabled[Z[short].exp];
    for (const l of this.edgeLines) { const e = l.userData.edge; l.visible = enabled[Z[e.a].exp] && enabled[Z[e.b].exp]; }
  }
  setLabelsVisible(v) { for (const l of this.labels) l.visible = v; for (const l of this.contLabels) l.visible = v; }

  highlight(short) {
    if (this._hl && this._hl !== short) { const g = this.markers.get(this._hl); if (g) { g.userData.ring.material.opacity = 0.75; g.userData.ring.scale.multiplyScalar(1 / 1.25); setLabelScale(g.userData.label, 1); } }
    if (short && short !== this._hl) { const g = this.markers.get(short); if (g) { g.userData.ring.material.opacity = 1; g.userData.ring.scale.multiplyScalar(1.25); setLabelScale(g.userData.label, 1.3); } }
    this._hl = short;
  }

  markerPosition(short) { const g = this.markers.get(short); return g ? g.position.clone() : new THREE.Vector3(); }

  update(dt, camera) {
    this.t += dt;
    this.waterUniforms.time.value = this.t;
    // fade small labels when zoomed out
    const d = camera.position.distanceTo(camera.userData.target || new THREE.Vector3());
    const smallOp = clamp01((70 - d) / 35), bigOp = clamp01((150 - d) / 60), contOp = clamp01((d - 70) / 60);
    for (const l of this.labels) l.material.opacity = l.userData.big ? bigOp : smallOp;
    for (const l of this.contLabels) l.material.opacity = contOp;
  }

  dispose() {
    this.scene.remove(this.group);
    this.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material && !o.isSprite) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } });
    for (const l of this.labels) disposeLabel(l);
    for (const l of this.contLabels) disposeLabel(l);
    this.built = false;
  }
}
