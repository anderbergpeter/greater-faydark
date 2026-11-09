import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { loadZones, zones, zone, edgesFrom, reverseEdge, toLoc } from './data.js';
import { WorldView } from './world.js';
import { ZoneView } from './zone.js';
import { UI } from './ui.js';
import { onResizeLabels } from './labels.js';

class Atlas {
  constructor() {
    this.mode = 'world';
    this.enabledExp = [true, true, true];
    this.labelsOn = true;
    this.fly = false;
    this.keys = new Set();
    this.clock = new THREE.Clock();
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.pointerPx = { x: 0, y: 0 };
    this.hover = null;
    this.camAnim = null;
    this.busy = false;
  }

  async init() {
    const status = document.getElementById('introstatus');
    status.textContent = 'Laddar zondata…';
    await loadZones();
    status.textContent = `${Object.keys(zones()).length} zoner laddade.`;

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    document.getElementById('app').appendChild(this.renderer.domElement);

    this.camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.5, 60000);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true; this.controls.dampingFactor = 0.08;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.02;
    this.controls.screenSpacePanning = false;
    this.controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
    this.controls.listenToKeyEvents(window);
    this.camera.userData.target = this.controls.target;

    this.worldScene = this._makeScene('world');
    this.zoneScene = this._makeScene('zone');
    this.world = new WorldView(this.worldScene);
    this.world.build();
    this.zoneView = null;

    this.ui = new UI(this);
    this._wireInput();
    this._applyHash(true);
    if (this.mode === 'world') this._setWorldCamera();

    const btn = document.getElementById('enterbtn');
    btn.disabled = false;
    btn.onclick = () => { const i = document.getElementById('intro'); i.style.opacity = 0; setTimeout(() => i.remove(), 1000); };
    this.renderer.setAnimationLoop(() => this._frame());
  }

  _makeScene(kind) {
    const scene = new THREE.Scene();
    if (kind === 'world') {
      scene.background = new THREE.Color('#0a1a2a');
      scene.fog = new THREE.FogExp2('#0a1a2a', 0.0045);
      const hemi = new THREE.HemisphereLight('#bcd4f0', '#3a3020', 0.9); scene.add(hemi);
      const sun = new THREE.DirectionalLight('#fff1d6', 2.2); sun.position.set(-60, 120, 40);
      sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
      const sc = sun.shadow.camera; sc.left = -120; sc.right = 120; sc.top = 120; sc.bottom = -120; sc.near = 10; sc.far = 400;
      sun.target.position.set(50, 0, 10); scene.add(sun, sun.target);
      scene.userData.sun = sun;
      // stars
      const sg = new THREE.BufferGeometry(); const sp = [];
      for (let i = 0; i < 1500; i++) { const v = new THREE.Vector3().randomDirection(); if (v.y < 0.05) v.y = Math.abs(v.y) + 0.05; sp.push(v.multiplyScalar(3000)); }
      sg.setFromPoints(sp);
      scene.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xcfd8ff, size: 4, sizeAttenuation: true, fog: false })));
    } else {
      scene.background = new THREE.Color('#0b1420');
      const hemi = new THREE.HemisphereLight('#9ab0d0', '#1a1810', 0.7); scene.add(hemi);
      const sun = new THREE.DirectionalLight('#ffe9c8', 1.2); sun.position.set(-1, 2, 1); scene.add(sun);
      scene.userData.sun = sun;
    }
    return scene;
  }

  // ---------- navigation ----------
  _setWorldCamera(cont) {
    const Z = zones();
    let cx = 50, cz = -4, dist = 165;
    if (cont) {
      const m = Object.values(Z).filter((z) => z.cont === cont);
      if (m.length) {
        let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
        for (const z of m) { minX = Math.min(minX, z.pos[0]); maxX = Math.max(maxX, z.pos[0]); minZ = Math.min(minZ, -z.pos[1]); maxZ = Math.max(maxZ, -z.pos[1]); }
        cx = (minX + maxX) / 2; cz = (minZ + maxZ) / 2; dist = Math.max(maxX - minX, maxZ - minZ) * 1.1 + 30;
      }
    }
    this._flyTo(new THREE.Vector3(cx, dist * 0.75, cz + dist * 0.6), new THREE.Vector3(cx, 0, cz), cont ? 1.6 : 0);
  }

  _flyTo(pos, target, seconds = 1.2) {
    if (seconds <= 0) { this.camera.position.copy(pos); this.controls.target.copy(target); this.controls.update(); this.camAnim = null; return; }
    this.camAnim = { p0: this.camera.position.clone(), t0: this.controls.target.clone(), p1: pos.clone(), t1: target.clone(), t: 0, dur: seconds };
  }

  async goWorld(cont) {
    if (this.busy) return;
    if (this.mode === 'zone') {
      this.busy = true;
      const from = this.zoneView?.zone;
      await this.ui.loading('LOADING, PLEASE WAIT...', from ? `Lämnar ${from.long}` : '', async () => {
        this.zoneView?.dispose(); this.zoneView = null;
        this.mode = 'world';
        this.controls.minDistance = 4; this.controls.maxDistance = 400;
        this.camera.near = 0.5; this.camera.far = 60000; this.camera.updateProjectionMatrix();
        this._setWorldCamera(cont || from?.cont);
        if (from) { this.world.highlight(from.short); this.ui.showZone(from); this.ui.setCrumbs(null); this._selected = from.short; }
        location.hash = cont ? `#world/${cont}` : '#world';
      });
      this.busy = false;
    } else {
      this._setWorldCamera(cont);
      if (!cont) { this.ui.hidePanel(); this.ui.setCrumbs(null); this.world.highlight(null); this._selected = null; }
      location.hash = cont ? `#world/${cont}` : '#world';
    }
    this._updateHint();
  }

  /** world view: pick a zone -> show panel and swoop the camera to it */
  selectZone(short) {
    const z = zone(short); if (!z) return;
    this._selected = short;
    this.world.highlight(short);
    this.ui.showZone(z); this.ui.setCrumbs(null);
    const p = this.world.markerPosition(short);
    const d = Math.max(14, z.r * 5);
    this._flyTo(new THREE.Vector3(p.x + d * 0.15, p.y + d * 0.7, p.z + d * 0.75), p, 1.1);
  }

  async enterZone(short, edge = null) {
    const z = zone(short); if (!z || this.busy) return;
    this.busy = true;
    const via = edge ? `${zone(edge.a)?.long} → ${z.long}` : `Zonar till ${z.long}`;
    await this.ui.loading(`LOADING, PLEASE WAIT...`, via, async () => {
      const view = new ZoneView(this.zoneScene);
      await view.load(short);
      this.zoneView?.dispose();
      this.zoneView = view;
      this.mode = 'zone';
      view.setLabelsVisible(this.labelsOn);
      const ext = view.extent;
      this.controls.minDistance = 5; this.controls.maxDistance = ext * 4;
      this.camera.near = 1; this.camera.far = ext * 30; this.camera.updateProjectionMatrix();
      const [pos, target] = edge ? view.arrival(edge) : view.overview();
      this._flyTo(pos, target, 0);
      if (edge) { // ease out from the arrival point to a wider view
        const [op, ot] = view.overview();
        this._flyTo(op, ot, 2.4);
      }
      this.zoneScene.userData.sun.position.set(view.center.x - ext, view.center.y + ext * 1.2, view.center.z + ext * 0.6);
      this.zoneScene.fog = new THREE.Fog('#0b1420', ext * 1.5, ext * 6);
      this.ui.showZone(z, { inZone: true }); this.ui.setCrumbs(z);
      location.hash = `#zone/${short}`;
    });
    this.busy = false;
    this._updateHint();
  }

  hoverFromPanel(short) { if (this.mode === 'world') this.world.highlight(short || this._selected); }

  _applyHash(initial) {
    const h = location.hash.replace(/^#/, '');
    const [kind, arg] = h.split('/');
    if (kind === 'zone' && zone(arg)) { this.enterZone(arg); return; }
    if (kind === 'world' && arg) { this.mode = 'world'; this._setWorldCamera(arg); return; }
    if (!initial) this.goWorld();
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
      const moved = Math.hypot(ev.clientX - downAt.x, ev.clientY - downAt.y);
      const quick = performance.now() - downAt.t < 400;
      downAt = null;
      if (moved < 5 && quick && ev.button === 0) this._click();
    });
    el.addEventListener('dblclick', () => { if (this.hover?.zone) this.enterZone(this.hover.zone, this.hover.edge || null); });
    window.addEventListener('keydown', (ev) => {
      if (ev.target.tagName === 'INPUT') return;
      this.keys.add(ev.code);
      if (ev.code === 'KeyF') this.toggleFly();
      if (ev.code === 'KeyL') this.toggleLabels();
      if (ev.code === 'KeyW' && !this.fly && ev.shiftKey) this.goWorld();
      if (ev.code === 'Escape') { if (this.fly) this.toggleFly(); else if (this.mode === 'zone') this.goWorld(); }
      if (ev.code === 'Slash') { ev.preventDefault(); document.getElementById('searchbox').focus(); }
    });
    window.addEventListener('keyup', (ev) => this.keys.delete(ev.code));
    window.addEventListener('hashchange', () => { if (!this.busy) this._applyHashChange(); });
    document.getElementById('btn-world').onclick = () => this.goWorld();
    document.getElementById('btn-fly').onclick = () => this.toggleFly();
    document.getElementById('btn-labels').onclick = () => this.toggleLabels();
    document.querySelectorAll('#expfilter input').forEach((cb) => cb.addEventListener('change', () => {
      this.enabledExp[+cb.dataset.exp] = cb.checked; this.world.setExpansionFilter(this.enabledExp);
    }));
    document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement !== el && this.fly) this._setFly(false); });
  }
  _applyHashChange() {
    const h = location.hash.replace(/^#/, ''); const [kind, arg] = h.split('/');
    if (kind === 'zone' && zone(arg) && this.zoneView?.zone.short !== arg) this.enterZone(arg);
    else if (kind === 'world' && this.mode !== 'world') this.goWorld(arg);
  }

  _click() {
    if (!this.hover) { if (this.mode === 'world') { this.ui.hidePanel(); this.world.highlight(null); this._selected = null; } return; }
    if (this.mode === 'world') {
      if (this._selected === this.hover.zone) this.enterZone(this.hover.zone); else this.selectZone(this.hover.zone);
    } else {
      this.enterZone(this.hover.zone, this.hover.edge);
    }
  }

  _pick() {
    const list = this.mode === 'world' ? this.world.pickables : (this.zoneView?.pickables || []);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(list, false);
    const hit = hits.find((h) => h.object.parent?.visible !== false);
    const next = hit ? { zone: hit.object.userData.zone, edge: hit.object.userData.edge || null } : null;
    const changed = (next?.zone !== this.hover?.zone) || (next?.edge !== this.hover?.edge);
    this.hover = next;
    if (this.mode === 'world') {
      if (changed) this.world.highlight(next?.zone || this._selected);
      if (next) this.ui.showTip(this.ui.zoneTip(zone(next.zone)), this.pointerPx.x, this.pointerPx.y); else this.ui.hideTip();
    } else {
      if (changed) this.zoneView?.highlightPortal(next?.edge || null);
      if (next) {
        const e = next.edge, t = zone(next.zone);
        const what = e.kind === 'boat' ? 'Båt till' : e.kind === 'portal' ? 'Portal till' : 'Zonlinje till';
        this.ui.showTip(`<b>${what} ${t.long}</b><div class="m">${e.label !== 'Zone line' ? e.label + ' · ' : ''}loc ${toLoc(e.ax, e.ay)}${e.approx ? ' (ungefärlig)' : ''} · klicka för att zona</div>`, this.pointerPx.x, this.pointerPx.y);
      } else this.ui.hideTip();
    }
    this.renderer.domElement.style.cursor = next ? 'pointer' : '';
  }

  // ---------- fly mode ----------
  toggleFly() { this._setFly(!this.fly); }
  _setFly(on) {
    this.fly = on;
    document.getElementById('btn-fly').classList.toggle('active', on);
    this.controls.enabled = !on;
    const el = this.renderer.domElement;
    if (on) { el.requestPointerLock?.(); this.yaw = Math.atan2(-(this.controls.target.x - this.camera.position.x), -(this.controls.target.z - this.camera.position.z)); const d = this.controls.target.clone().sub(this.camera.position); this.pitch = Math.asin(d.normalize().y); }
    else if (document.pointerLockElement === el) document.exitPointerLock();
    if (!on) { // re-seat orbit target in front of the camera
      const dir = new THREE.Vector3(); this.camera.getWorldDirection(dir);
      const dist = this.mode === 'world' ? 40 : (this.zoneView?.extent || 1000) * 0.3;
      this.controls.target.copy(this.camera.position).add(dir.multiplyScalar(dist)); this.controls.update();
    }
    this._updateHint();
  }
  _flyLook(dx, dy) {
    this.yaw -= dx * 0.0022; this.pitch = Math.max(-1.5, Math.min(1.5, this.pitch - dy * 0.0022));
  }
  _flyStep(dt) {
    const speedBase = this.mode === 'world' ? 30 : (this.zoneView?.extent || 1000) * 0.35;
    const speed = speedBase * (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') ? 3 : 1) * dt;
    const fwd = new THREE.Vector3(-Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const p = this.camera.position;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) p.addScaledVector(fwd, speed);
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) p.addScaledVector(fwd, -speed);
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) p.addScaledVector(right, -speed);
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) p.addScaledVector(right, speed);
    if (this.keys.has('KeyE') || this.keys.has('Space')) p.y += speed;
    if (this.keys.has('KeyQ') || this.keys.has('KeyC')) p.y -= speed;
    const floor = this.mode === 'world' ? this.world.heightAt(p.x, p.z) + 0.6 : (this.zoneView ? this.zoneView.terrainHeight(p.x, p.z) + 3 : -Infinity);
    if (p.y < floor) p.y = floor;
    this.camera.lookAt(p.clone().add(fwd));
  }

  toggleLabels() {
    this.labelsOn = !this.labelsOn;
    document.getElementById('btn-labels').classList.toggle('active', this.labelsOn);
    this.world.setLabelsVisible(this.labelsOn); this.zoneView?.setLabelsVisible(this.labelsOn);
  }

  _updateHint() {
    const h = document.getElementById('hint');
    if (this.fly) h.textContent = 'Flygläge: WASD flyg · Q/E ner/upp · Shift snabbare · mus titta · F eller Esc avslutar';
    else if (this.mode === 'world') h.textContent = 'Vänster mus: rotera · Höger mus: panorera · Scroll: zooma · Klicka på en zon, klicka igen (eller dubbelklicka) för att zona in · F: flyg';
    else h.textContent = 'Klicka på en glödande zonlinje för att zona vidare · Esc: tillbaka till världen · F: flyg · L: etiketter';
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
    if (this.fly) this._flyStep(dt); else this.controls.update();
    if (!this.busy && this.pointerSeen && !this.fly) this._pick();
    if (this.mode === 'world') { this.world.update(dt, this.camera); this.renderer.render(this.worldScene, this.camera); }
    else if (this.zoneView) {
      this.zoneView.update(dt);
      if ((this._fc = (this._fc || 0) + 1) % 8 === 0) this.zoneView.cullLabels(this.controls.target, this.camera.position.distanceTo(this.controls.target));
      this.renderer.render(this.zoneScene, this.camera);
    }
  }
}

const app = new Atlas();
app.init().catch((e) => { console.error(e); document.getElementById('introstatus').textContent = 'Fel vid laddning: ' + e.message; });
window.atlas = app;
