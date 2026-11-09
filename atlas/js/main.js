import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { loadZones, zones, zone, toLoc } from './data.js';
import { World, S } from './world.js';
import { UI } from './ui.js';
import { onResizeLabels } from './labels.js';

class Atlas {
  constructor() {
    this.labelsOn = true;
    this.fly = false;
    this.keys = new Set();
    this.clock = new THREE.Clock();
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.pointerPx = { x: 0, y: 0 };
    this.pointerSeen = false;
    this.hover = null;
    this.camAnim = null;
    this.layer = 0;
  }

  async init() {
    const status = document.getElementById('introstatus');
    status.textContent = 'Laddar zondata…';
    await loadZones();

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', logarithmicDepthBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    document.getElementById('app').appendChild(this.renderer.domElement);

    this.camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.5, 400000);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true; this.controls.dampingFactor = 0.1;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.03;
    this.controls.screenSpacePanning = false;
    this.controls.zoomToCursor = true;
    this.controls.minDistance = 2; this.controls.maxDistance = 60000;
    this.controls.zoomSpeed = 1.4;
    this.controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
    this.controls.listenToKeyEvents(window);
    this.controls.keyPanSpeed = 30;

    this.scene = this._makeScene();
    this.ui = new UI(this);
    this.world = new World(this.scene);
    await this.world.build((d, t, n) => this.ui.progress(d, t, n));
    status.textContent = `${Object.keys(zones()).length} zoner byggda.`;

    this._wireInput();
    this.flyWorld(0);
    this._applyHash();
    this._updateHint();

    const btn = document.getElementById('enterbtn');
    btn.disabled = false;
    btn.onclick = () => { const i = document.getElementById('intro'); i.style.opacity = 0; setTimeout(() => i.remove(), 1000); };
    this.renderer.setAnimationLoop(() => this._frame());
  }

  _makeScene() {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0a1a2a');
    const hemi = new THREE.HemisphereLight('#bcd4f0', '#3a3020', 0.8); scene.add(hemi);
    const sun = new THREE.DirectionalLight('#fff1d6', 2.0); sun.position.set(-0.5, 1, 0.4).multiplyScalar(1000); scene.add(sun);
    const fill = new THREE.DirectionalLight('#8fb0e0', 0.5); fill.position.set(1000, 600, -800); scene.add(fill);
    // stars
    const sg = new THREE.BufferGeometry(); const sp = [];
    for (let i = 0; i < 1600; i++) { const v = new THREE.Vector3().randomDirection(); if (v.y < 0.03) v.y = Math.abs(v.y) + 0.03; sp.push(v.multiplyScalar(300000)); }
    sg.setFromPoints(sp);
    scene.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xcfd8ff, size: 400, sizeAttenuation: true })));
    return scene;
  }

  // ---------- camera moves ----------
  _flyTo(pos, target, seconds = 1.4) {
    if (seconds <= 0) { this.camera.position.copy(pos); this.controls.target.copy(target); this.controls.update(); this.camAnim = null; return; }
    this.camAnim = { p0: this.camera.position.clone(), t0: this.controls.target.clone(), p1: pos.clone(), t1: target.clone(), t: 0, dur: seconds };
  }
  flyWorld(seconds = 1.6) {
    // everything from above, looking north
    const box = this.world.surfaceBox();
    const c = box.getCenter(new THREE.Vector3()); c.y = 0;
    const size = box.getSize(new THREE.Vector3());
    const aspect = this.camera.aspect > 0.2 && isFinite(this.camera.aspect) ? this.camera.aspect : 1.6;
    const d = Math.max(size.x / aspect, size.z) * 1.05;
    this._flyTo(new THREE.Vector3(c.x, d * 0.95, c.z + d * 0.5), c, seconds);
    this.ui.setCrumbs(null); this.ui.hidePanel(); this._selected = null;
    location.hash = '';
  }
  flyContinent(cont) {
    const Z = Object.values(zones()).filter((z) => z.cont === cont && z.level === 0);
    const box = new THREE.Box3();
    for (const z of Z) { const c = this.world.zoneCenterWorld(z.short); const e = this.world.zoneExtent(z.short) / 2; box.expandByPoint(c.clone().addScalar(e)); box.expandByPoint(c.clone().subScalar(e)); }
    const c = box.getCenter(new THREE.Vector3()); c.y = 0; const size = box.getSize(new THREE.Vector3()); const d = Math.max(size.x, size.z) * 0.9;
    this._flyTo(new THREE.Vector3(c.x, d * 0.8, c.z + d * 0.55), c, 1.6);
    location.hash = `#c/${cont}`;
  }
  /** how = overview (whole zone) | close (landmark level) */
  flyToZone(short, how = 'overview', seconds = 1.6) {
    const z = zone(short); if (!z) return;
    if (z.depth > 0 && this.layer !== z.depth) this.setLayer(z.depth);
    else if (z.depth <= 0 && this.layer !== 0) this.setLayer(0);
    const c = this.world.zoneCenterWorld(short); const ext = this.world.zoneExtent(short);
    const d = how === 'close' ? Math.max(40, ext * 0.25) : ext * 1.1 + 60;
    this._flyTo(new THREE.Vector3(c.x, c.y + d * 0.85, c.z + d * 0.6), c, seconds);
    location.hash = `#z/${short}`;
  }
  flyToEdge(e) {
    if (!e) return;
    const z = zone(e.a); const g = this.world.zoneGroups.get(e.a); if (!g) return;
    const p = new THREE.Vector3(e.ax / S, 0, e.ay / S); p.y = g.userData.hAt(p.x, p.z) + 1; g.localToWorld(p);
    const t = zone(e.b);
    if (t && t.depth !== z.depth) { this.selectZone(e.b); this.flyToZone(e.b, 'overview'); return; }
    this._flyTo(new THREE.Vector3(p.x, p.y + 90, p.z + 70), p, 1.4);
  }

  selectZone(short, fly = false) {
    const z = zone(short); if (!z) return;
    this._selected = short;
    this.ui.showZone(z); this.ui.setCrumbs(z);
    if (fly) this.flyToZone(short, 'overview');
    else location.hash = `#z/${short}`;
  }

  _applyHash() {
    const h = location.hash.replace(/^#/, ''); const [kind, arg] = h.split('/');
    if (kind === 'z' && zone(arg)) { this.selectZone(arg); this.flyToZone(arg, 'overview', 0); }
    else if (kind === 'c' && arg) this.flyContinent(arg);
  }

  // ---------- layers ----------
  setLayer(l) {
    l = Math.max(0, Math.min(this.world.maxDepth, l));
    if (l === this.layer) return;
    // follow the layer down/up so the view stays centred on what is now shown
    const dy = -90 * (l - this.layer);
    if (this.camAnim) { this.camAnim.p1.y += dy; this.camAnim.t1.y += dy; }
    else this._flyTo(this.camera.position.clone().add(new THREE.Vector3(0, dy, 0)), this.controls.target.clone().add(new THREE.Vector3(0, dy, 0)), 0.8);
    this.layer = l;
    this.world.setLayer(l);
    document.querySelectorAll('#layers .tb').forEach((b) => b.classList.toggle('active', +b.dataset.layer === l));
    this._updateHint();
  }

  // ---------- input ----------
  _wireInput() {
    const el = this.renderer.domElement;
    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight; this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight); onResizeLabels();
    });
    el.addEventListener('pointermove', (ev) => {
      this.pointerPx = { x: ev.clientX, y: ev.clientY }; this.pointerSeen = true;
      this.pointer.set((ev.clientX / window.innerWidth) * 2 - 1, -(ev.clientY / window.innerHeight) * 2 + 1);
      if (this.fly && document.pointerLockElement === el) this._flyLook(ev.movementX, ev.movementY);
    });
    let downAt = null;
    el.addEventListener('pointerdown', (ev) => { downAt = { x: ev.clientX, y: ev.clientY, t: performance.now() }; });
    el.addEventListener('pointerup', (ev) => {
      if (!downAt) return;
      const moved = Math.hypot(ev.clientX - downAt.x, ev.clientY - downAt.y), quick = performance.now() - downAt.t < 400;
      downAt = null;
      if (moved < 5 && quick && ev.button === 0) this._click();
    });
    el.addEventListener('dblclick', () => { if (this.hover?.zone) this.flyToZone(this.hover.zone, 'close'); });
    window.addEventListener('keydown', (ev) => {
      if (ev.target.tagName === 'INPUT') return;
      this.keys.add(ev.code);
      if (ev.code === 'KeyF') this.toggleFly();
      if (ev.code === 'KeyL') this.toggleLabels();
      if (ev.code === 'ArrowDown' && !this.fly) { ev.preventDefault(); this.setLayer(this.layer + 1); }
      if (ev.code === 'ArrowUp' && !this.fly) { ev.preventDefault(); this.setLayer(this.layer - 1); }
      if (ev.code === 'Escape') { if (this.fly) this.toggleFly(); else this.flyWorld(); }
      if (ev.code === 'Slash') { ev.preventDefault(); document.getElementById('searchbox').focus(); }
    });
    window.addEventListener('keyup', (ev) => this.keys.delete(ev.code));
    document.getElementById('btn-world').onclick = () => this.flyWorld();
    document.getElementById('btn-fly').onclick = () => this.toggleFly();
    document.getElementById('btn-labels').onclick = () => this.toggleLabels();
    document.querySelectorAll('#layers .tb').forEach((b) => b.onclick = () => this.setLayer(+b.dataset.layer));
    document.querySelectorAll('#expfilter input').forEach((cb) => cb.addEventListener('change', () => {
      const on = [...document.querySelectorAll('#expfilter input')].map((c) => c.checked);
      for (const [short, g] of this.world.zoneGroups) g.userData.expHidden = !on[zone(short).exp];
      this.world.setLayer(this.layer);
      for (const [short, g] of this.world.zoneGroups) if (g.userData.expHidden) g.visible = false;
    }));
    document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement !== el && this.fly) this._setFly(false); });
  }

  _click() {
    if (!this.hover) return;
    if (this.hover.landmark) {
      const lm = this.hover.landmark;
      if (lm.kind === 'zoneline') { // find the edge for this zone line and follow it
        const e = zone(lm.zone).edges.find((x) => Math.hypot(x.ax - lm.x, x.ay - lm.z) < 120) || null;
        if (e) { this.selectZone(e.b); this.flyToEdge({ ...e, a: e.b, b: e.a, ax: e.bx ?? e.ax, ay: e.by ?? e.ay }); return; }
      }
      this.selectZone(lm.zone);
      return;
    }
    if (this.hover.zone) this.selectZone(this.hover.zone);
  }

  _pick() {
    this.raycaster.setFromCamera(this.pointer, this.camera);
    let next = null;
    const lm = this.raycaster.intersectObjects(this.world.landmarkPick.filter((o) => o.parent?.parent?.visible && o.parent.parent.parent?.visible), false)[0];
    if (lm) next = { landmark: lm.object.userData.landmark, zone: lm.object.userData.landmark.zone };
    else {
      const hit = this.raycaster.intersectObjects(this.world.terrainPick.filter((o) => o.parent.visible && !o.parent.userData.ghost), false)[0];
      if (hit) next = { zone: hit.object.userData.zone, point: hit.point };
    }
    this.hover = next;
    if (next?.landmark) {
      const z = zone(next.zone), l = next.landmark;
      const what = l.kind === 'zoneline' ? 'Zonlinje' : 'Landmärke';
      this.ui.showTip(`<b>${l.text.replace(/^to /i, '→ ')}</b><div class="m">${what} i ${z.long} · loc ${toLoc(l.x, l.z)}${l.kind === 'zoneline' ? ' · klicka för att följa' : ''}</div>`, this.pointerPx.x, this.pointerPx.y);
    } else if (next?.zone) {
      this.ui.showTip(this.ui.zoneTip(zone(next.zone)), this.pointerPx.x, this.pointerPx.y);
    } else this.ui.hideTip();
    this.renderer.domElement.style.cursor = next ? 'pointer' : '';
  }

  // ---------- fly mode ----------
  toggleFly() { this._setFly(!this.fly); }
  _setFly(on) {
    this.fly = on;
    document.getElementById('btn-fly').classList.toggle('active', on);
    this.controls.enabled = !on;
    const el = this.renderer.domElement;
    if (on) {
      el.requestPointerLock?.();
      const d = this.controls.target.clone().sub(this.camera.position);
      this.yaw = Math.atan2(-d.x, -d.z); this.pitch = Math.asin(Math.max(-1, Math.min(1, d.normalize().y)));
      this.camAnim = null;
    } else {
      if (document.pointerLockElement === el) document.exitPointerLock();
      const dir = new THREE.Vector3(); this.camera.getWorldDirection(dir);
      const h = Math.max(5, this.camera.position.y - this.world.heightAtWorld(this.camera.position.x, this.camera.position.z));
      this.controls.target.copy(this.camera.position).add(dir.multiplyScalar(h * 1.5)); this.controls.update();
    }
    this._updateHint();
  }
  _flyLook(dx, dy) { this.yaw -= dx * 0.0022; this.pitch = Math.max(-1.5, Math.min(1.5, this.pitch - dy * 0.0022)); }
  _flyStep(dt) {
    const p = this.camera.position;
    const ground = this.world.heightAtWorld(p.x, p.z);
    const h = Math.max(3, p.y - ground);
    const speed = (h * 1.2 + 6) * (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') ? 3 : 1) * dt;
    const fwd = new THREE.Vector3(-Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) p.addScaledVector(fwd, speed);
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) p.addScaledVector(fwd, -speed);
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) p.addScaledVector(right, -speed);
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) p.addScaledVector(right, speed);
    if (this.keys.has('KeyE') || this.keys.has('Space')) p.y += speed;
    if (this.keys.has('KeyQ') || this.keys.has('KeyC')) p.y -= speed;
    const floor = this.layer === 0 ? this.world.heightAtWorld(p.x, p.z) + 1.5 : -1e9;
    if (p.y < floor) p.y = floor;
    this.camera.lookAt(p.clone().add(fwd));
    this.controls.target.copy(p).add(fwd.multiplyScalar(Math.max(h, 20)));
  }

  toggleLabels() {
    this.labelsOn = !this.labelsOn;
    document.getElementById('btn-labels').classList.toggle('active', this.labelsOn);
    this.world.setLabelsVisible(this.labelsOn);
  }

  _updateHint() {
    const h = document.getElementById('hint');
    if (this.fly) h.textContent = 'Flygläge: WASD flyg · Q/E ner/upp · Shift snabbare · mus titta · F eller Esc avslutar';
    else if (this.layer > 0) h.textContent = `Underjord ${this.layer}: ytan visas som skugga · pil upp för ytan · scroll zooma · klicka på en dungeon för info`;
    else h.textContent = 'Scroll: zooma mot muspekaren · Vänster mus: rotera · Höger mus: panorera · Klicka på en zon eller ett landmärke · Dubbelklick: zooma ner · Pil ner: underjorden · F: flyg';
  }

  // ---------- frame ----------
  _frame() {
    const dt = Math.min(this.clock.getDelta(), 0.1);
    if (this.camAnim) {
      const a = this.camAnim; a.t += dt;
      const k = Math.min(1, a.t / a.dur), s = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      this.camera.position.lerpVectors(a.p0, a.p1, s); this.controls.target.lerpVectors(a.t0, a.t1, s);
      if (k >= 1) this.camAnim = null;
    }
    if (this.fly) this._flyStep(dt);
    else {
      this.controls.update();
      // never let the orbit camera dive under the ground
      const floor = this.layer === 0 ? this.world.heightAtWorld(this.camera.position.x, this.camera.position.z) + 1.2 : -1e9;
      if (this.camera.position.y < floor) this.camera.position.y = floor;
    }
    if (this.pointerSeen && !this.fly && (this._fc = (this._fc || 0) + 1) % 2 === 0) this._pick();
    this.world.update(dt, this.camera, this.controls.target);
    this.renderer.render(this.scene, this.camera);
  }
}

const app = new Atlas();
app.init().catch((e) => { console.error(e); document.getElementById('introstatus').textContent = 'Fel vid laddning: ' + e.message; });
window.atlas = app;
