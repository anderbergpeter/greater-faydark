// The forest of Greater Faydark: terrain, paths, trees, undergrowth, sky, particles.
import * as THREE from 'three';
import { mulberry32, fbm, clamp, lerp, smoothstep, distToPolyline, barkTexture, fernTexture, glowTexture, leafCanopyTexture } from './util.js';

export const WORLD = {
  size: 800,
  zoneRadius: 340,
  kelethinHeight: 46,
  // Kelethin mega trees (x, z, trunk radius)
  kTrees: [
    { x: -35, z: -40, r: 9 },
    { x: 22, z: -68, r: 10 },
    { x: -12, z: -112, r: 9.5 },
    { x: 48, z: -118, r: 8.5 },
  ],
  liftBases: [
    { x: -35, z: -14, tree: 0 },   // south lift, main entrance
    { x: 50, z: -92, tree: 3 },    // east lift
  ],
  orcCamp: { x: 110, z: 45 },
  spawn: { x: 0, z: 125 },
};

// Trails through the forest
const PATHS = [
  [[0, 170], [0, 90], [-12, 40], [-30, 0], [-35, -14]],            // spawn -> south lift
  [[-8, 60], [40, 52], [80, 48], [110, 45]],                       // fork -> orc camp
  [[-12, 40], [-70, 30], [-130, 0], [-170, -50]],                  // west trail into the deep woods
  [[110, 45], [160, 10], [190, -40]],                              // beyond the camp
];

const FLAT_SPOTS = [
  { x: WORLD.spawn.x, z: WORLD.spawn.z, r: 14, y: 1.0 },
  { x: WORLD.liftBases[0].x, z: WORLD.liftBases[0].z, r: 12, y: 0.8 },
  { x: WORLD.liftBases[1].x, z: WORLD.liftBases[1].z, r: 12, y: 0.8 },
  { x: WORLD.orcCamp.x, z: WORLD.orcCamp.z, r: 22, y: 0.6 },
];

export function terrainHeight(x, z) {
  let h = fbm(x * 0.012 + 13.7, z * 0.012 + 91.2, 4) * 14 - 5;
  h += fbm(x * 0.05, z * 0.05, 2) * 1.6;
  // gentle bowl so the horizon rises a touch
  const d = Math.sqrt(x * x + z * z);
  h += smoothstep(220, 380, d) * 14;
  // flatten near paths
  const pd = distToPolyline(x, z, PATHS[0]);
  let pmin = pd;
  for (let i = 1; i < PATHS.length; i++) pmin = Math.min(pmin, distToPolyline(x, z, PATHS[i]));
  if (pmin < 10) {
    const t = smoothstep(3, 10, pmin);
    const flatH = fbm(x * 0.012 + 13.7, z * 0.012 + 91.2, 2) * 8 - 3;
    h = lerp(flatH, h, t);
  }
  // hard flat spots
  for (const s of FLAT_SPOTS) {
    const dd = Math.sqrt((x - s.x) ** 2 + (z - s.z) ** 2);
    if (dd < s.r + 10) h = lerp(s.y, h, smoothstep(s.r, s.r + 10, dd));
  }
  return h;
}

export function pathDistance(x, z) {
  let pmin = Infinity;
  for (const p of PATHS) pmin = Math.min(pmin, distToPolyline(x, z, p));
  return pmin;
}

// ------------------------------------------------------------------------
export function buildWorld(scene) {
  const rng = mulberry32(1999);
  const group = new THREE.Group();
  scene.add(group);

  // ---- Terrain ----
  const segs = 220;
  const geo = new THREE.PlaneGeometry(WORLD.size, WORLD.size, segs, segs);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const cMoss = new THREE.Color('#3a5c30');
  const cMossDark = new THREE.Color('#203418');
  const cDirt = new THREE.Color('#4d3b24');
  const cDirtDark = new THREE.Color('#33271a');
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const h = terrainHeight(x, z);
    pos.setY(i, h);
    const n = fbm(x * 0.07 + 4.4, z * 0.07 + 9.1, 3);
    tmp.lerpColors(cMossDark, cMoss, clamp(n * 1.4 - 0.1, 0, 1));
    // dirt on the trails
    const pd = pathDistance(x, z);
    if (pd < 5.5) {
      const t = smoothstep(2.4, 5.5, pd + (n - 0.5) * 2.2);
      const dirt = tmp.clone().lerpColors(cDirtDark, cDirt, n);
      tmp.lerpColors(dirt, tmp, t);
    }
    colors[i * 3] = tmp.r; colors[i * 3 + 1] = tmp.g; colors[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const terrainMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 });
  const terrain = new THREE.Mesh(geo, terrainMat);
  terrain.receiveShadow = true;
  group.add(terrain);

  // ---- Mega trees (Kelethin pillars + scattered ancients) ----
  const bark = barkTexture();
  const barkMat = new THREE.MeshStandardMaterial({ map: bark, roughness: 0.92, color: 0xb8a890 });
  const megaTrees = [...WORLD.kTrees];
  for (let i = 0; i < 9; i++) {
    const a = rng() * Math.PI * 2;
    const d = 130 + rng() * 180;
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (pathDistance(x, z) < 14) continue;
    megaTrees.push({ x, z, r: 5.5 + rng() * 4 });
  }
  const canopyTex = leafCanopyTexture();
  const canopyMat = new THREE.MeshLambertMaterial({ map: canopyTex, color: 0x9fb890 });
  const canopyGeo = new THREE.IcosahedronGeometry(1, 1);
  for (const t of megaTrees) {
    const h = 230;
    const tg = new THREE.CylinderGeometry(t.r * 0.55, t.r * 1.35, h, 14, 24, true);
    // gnarl the trunk
    const tp = tg.attributes.position;
    for (let i = 0; i < tp.count; i++) {
      const vx = tp.getX(i), vy = tp.getY(i), vz = tp.getZ(i);
      const ang = Math.atan2(vz, vx);
      const n = fbm(Math.cos(ang) * 2 + t.x, vy * 0.04 + Math.sin(ang) * 2 + t.z, 3);
      const bulge = 1 + (n - 0.5) * 0.34 + smoothstep(-h / 2 + 26, -h / 2, vy) * 0.9;
      tp.setX(i, vx * bulge); tp.setZ(i, vz * bulge);
    }
    tg.computeVertexNormals();
    const mesh = new THREE.Mesh(tg, barkMat);
    const gy = terrainHeight(t.x, t.z);
    mesh.position.set(t.x, gy + h / 2 - 6, t.z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    // canopy blobs way up top
    for (let i = 0; i < 5; i++) {
      const cb = new THREE.Mesh(canopyGeo, canopyMat);
      cb.position.set(
        t.x + (rng() - 0.5) * t.r * 7,
        gy + h - 35 + (rng() - 0.5) * 26,
        t.z + (rng() - 0.5) * t.r * 7
      );
      const s = t.r * (2.6 + rng() * 1.8);
      cb.scale.set(s, s * 0.55, s);
      group.add(cb);
    }
  }

  // ---- Regular forest: instanced trees ----
  const treeCount = 380;
  const trunkGeo = new THREE.CylinderGeometry(0.55, 1.05, 1, 7, 1);
  trunkGeo.translate(0, 0.5, 0); // pivot at base, unit height
  const trunkMesh = new THREE.InstancedMesh(trunkGeo, barkMat, treeCount);
  trunkMesh.castShadow = true;
  const blobMesh = new THREE.InstancedMesh(canopyGeo, canopyMat, treeCount * 2);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const v = new THREE.Vector3();
  const treeColliders = [];
  let ti = 0, bi = 0;
  let guard = 0;
  while (ti < treeCount && guard++ < 9000) {
    const x = (rng() - 0.5) * (WORLD.size - 80);
    const z = (rng() - 0.5) * (WORLD.size - 80);
    if (pathDistance(x, z) < 7) continue;
    let near = false;
    for (const s of FLAT_SPOTS) if ((x - s.x) ** 2 + (z - s.z) ** 2 < (s.r + 5) ** 2) near = true;
    for (const t of megaTrees) if ((x - t.x) ** 2 + (z - t.z) ** 2 < (t.r * 2.4) ** 2) near = true;
    if (near) continue;
    const h = 26 + rng() * 34;
    const r = 0.9 + rng() * 1.5;
    const y = terrainHeight(x, z) - 0.4;
    e.set((rng() - 0.5) * 0.07, rng() * Math.PI * 2, (rng() - 0.5) * 0.07);
    q.setFromEuler(e);
    m.compose(v.set(x, y, z), q, new THREE.Vector3(r, h, r));
    trunkMesh.setMatrixAt(ti, m);
    if ((x * x + z * z) < 360 * 360) treeColliders.push({ x, z, r: r * 0.95 });
    // canopy
    for (let k = 0; k < 2; k++) {
      const s = 4.5 + rng() * 5 + r * 2;
      e.set(rng() * 3, rng() * 3, rng() * 3);
      q.setFromEuler(e);
      m.compose(
        v.set(x + (rng() - 0.5) * 6, y + h - 4 + (rng() - 0.5) * 7, z + (rng() - 0.5) * 6),
        q, new THREE.Vector3(s, s * 0.6, s)
      );
      blobMesh.setMatrixAt(bi++, m);
    }
    ti++;
  }
  trunkMesh.count = ti;
  blobMesh.count = bi;
  group.add(trunkMesh, blobMesh);
  for (const t of megaTrees) treeColliders.push({ x: t.x, z: t.z, r: t.r * 1.18 });

  // ---- Ferns ----
  const fernTex = fernTexture();
  const fernMat = new THREE.MeshLambertMaterial({
    map: fernTex, alphaTest: 0.35, side: THREE.DoubleSide, color: 0xd8f0c0,
    emissive: 0x0e1c0a,
  });
  const fernPlane = new THREE.PlaneGeometry(1, 1);
  fernPlane.translate(0, 0.5, 0);
  const crossGeo = mergePlanes(fernPlane);
  const fernCount = 1600;
  const ferns = new THREE.InstancedMesh(crossGeo, fernMat, fernCount);
  let fi = 0; guard = 0;
  while (fi < fernCount && guard++ < 20000) {
    const x = (rng() - 0.5) * (WORLD.size - 100);
    const z = (rng() - 0.5) * (WORLD.size - 100);
    if (pathDistance(x, z) < 3.5) continue;
    const clump = fbm(x * 0.03 + 50, z * 0.03 + 20, 2);
    if (clump < 0.45 && rng() > 0.25) continue;
    const s = 0.9 + rng() * 1.8;
    e.set(0, rng() * Math.PI * 2, 0);
    q.setFromEuler(e);
    m.compose(v.set(x, terrainHeight(x, z) - 0.08, z), q, new THREE.Vector3(s, s * (0.8 + rng() * 0.5), s));
    ferns.setMatrixAt(fi++, m);
  }
  ferns.count = fi;
  group.add(ferns);

  // ---- Rocks ----
  const rockGeo = new THREE.DodecahedronGeometry(1, 0);
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x5a6258, roughness: 0.9, flatShading: true });
  const rocks = new THREE.InstancedMesh(rockGeo, rockMat, 90);
  for (let i = 0; i < 90; i++) {
    const x = (rng() - 0.5) * (WORLD.size - 120);
    const z = (rng() - 0.5) * (WORLD.size - 120);
    const s = 0.4 + rng() * 1.7;
    e.set(rng() * 3, rng() * 3, rng() * 3);
    q.setFromEuler(e);
    m.compose(v.set(x, terrainHeight(x, z) + s * 0.1, z), q, new THREE.Vector3(s, s * 0.7, s));
    rocks.setMatrixAt(i, m);
  }
  rocks.castShadow = true;
  group.add(rocks);

  // ---- Glowing mushrooms ----
  const shroomCapGeo = new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2);
  const shroomCapMat = new THREE.MeshStandardMaterial({
    color: 0x53d8c0, emissive: 0x2fbfa6, emissiveIntensity: 0.85, roughness: 0.5,
  });
  const shroomStemGeo = new THREE.CylinderGeometry(0.22, 0.32, 1, 6);
  shroomStemGeo.translate(0, 0.5, 0);
  const shroomStemMat = new THREE.MeshStandardMaterial({ color: 0xcfd6c0, roughness: 0.8 });
  const NSHROOM = 160;
  const caps = new THREE.InstancedMesh(shroomCapGeo, shroomCapMat, NSHROOM);
  const stems = new THREE.InstancedMesh(shroomStemGeo, shroomStemMat, NSHROOM);
  let si = 0; guard = 0;
  while (si < NSHROOM && guard++ < 9000) {
    const cx = (rng() - 0.5) * (WORLD.size - 140);
    const cz = (rng() - 0.5) * (WORLD.size - 140);
    if (pathDistance(cx, cz) < 2.5 || pathDistance(cx, cz) > 30) continue; // keep them near trails where you'll see them
    const n = 1 + Math.floor(rng() * 3);
    for (let k = 0; k < n && si < NSHROOM; k++) {
      const x = cx + (rng() - 0.5) * 2.5, z = cz + (rng() - 0.5) * 2.5;
      const s = 0.10 + rng() * 0.18;
      const y = terrainHeight(x, z) - 0.03;
      e.set(0, rng() * Math.PI * 2, (rng() - 0.5) * 0.3);
      q.setFromEuler(e);
      m.compose(v.set(x, y, z), q, new THREE.Vector3(s, s * 1.6, s));
      stems.setMatrixAt(si, m);
      m.compose(v.set(x, y + s * 1.6, z), q, new THREE.Vector3(s * 1.5, s, s * 1.5));
      caps.setMatrixAt(si, m);
      si++;
    }
  }
  caps.count = si; stems.count = si;
  group.add(caps, stems);

  // ---- Sky: stars + moon ----
  const starGeo = new THREE.BufferGeometry();
  const starPos = new Float32Array(700 * 3);
  for (let i = 0; i < 700; i++) {
    const a = rng() * Math.PI * 2;
    const elev = Math.acos(rng() * 0.85); // bias up
    const rr = 1500;
    starPos[i * 3] = Math.cos(a) * Math.sin(elev) * rr;
    starPos[i * 3 + 1] = Math.cos(elev) * rr + 80;
    starPos[i * 3 + 2] = Math.sin(a) * Math.sin(elev) * rr;
  }
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({
    color: 0xcfe2ff, size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0.8, fog: false,
  }));
  group.add(stars);

  const moonTex = glowTexture('rgba(225,238,255,1)', 'rgba(180,200,255,0)');
  const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: moonTex, transparent: true, fog: false, opacity: 0.95 }));
  moon.position.set(-600, 700, -900);
  moon.scale.set(220, 220, 1);
  group.add(moon);

  // ---- Light shafts ----
  const shafts = [];
  const shaftMaterial = new THREE.MeshBasicMaterial({
    color: 0x8fc4a8, transparent: true, opacity: 0.045,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  });
  const shaftGeo = new THREE.CylinderGeometry(1.6, 6.5, 70, 10, 1, true);
  const shaftSpots = [
    [0, 95], [-18, 25], [60, 50], [-80, 25], [12, -20], [140, 20], [-140, -10], [80, -60],
  ];
  for (const [sx, sz] of shaftSpots) {
    const s = new THREE.Mesh(shaftGeo, shaftMaterial);
    s.position.set(sx, terrainHeight(sx, sz) + 33, sz);
    s.rotation.z = 0.18; s.rotation.x = 0.05;
    group.add(s);
    shafts.push(s);
  }

  // ---- Fireflies (custom point shader) ----
  const FCOUNT = 420;
  const fGeo = new THREE.BufferGeometry();
  const fPos = new Float32Array(FCOUNT * 3);
  const fPhase = new Float32Array(FCOUNT);
  const fBase = [];
  for (let i = 0; i < FCOUNT; i++) {
    const x = (rng() - 0.5) * 560;
    const z = (rng() - 0.5) * 560;
    const y = terrainHeight(x, z) + 0.5 + rng() * 4.5;
    fPos[i * 3] = x; fPos[i * 3 + 1] = y; fPos[i * 3 + 2] = z;
    fPhase[i] = rng() * Math.PI * 2;
    fBase.push({ x, y, z, s: 0.4 + rng() * 0.9 });
  }
  fGeo.setAttribute('position', new THREE.BufferAttribute(fPos, 3));
  fGeo.setAttribute('phase', new THREE.BufferAttribute(fPhase, 1));
  const fMat = new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute float phase;
      uniform float time;
      varying float vTw;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        float tw = 0.5 + 0.5 * sin(time * 1.7 + phase * 7.0);
        vTw = tw * tw;
        gl_PointSize = (5.0 + 7.0 * vTw) * (60.0 / max(1.0, -mv.z));
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      varying float vTw;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        float a = smoothstep(1.0, 0.0, d);
        a *= a;
        gl_FragColor = vec4(0.75, 1.0, 0.45, a * vTw * 0.9);
      }`,
  });
  const fireflies = new THREE.Points(fGeo, fMat);
  group.add(fireflies);

  // ---- Drifting spores ----
  const SCOUNT = 250;
  const sGeo = new THREE.BufferGeometry();
  const sPos = new Float32Array(SCOUNT * 3);
  const sPhase = new Float32Array(SCOUNT);
  for (let i = 0; i < SCOUNT; i++) {
    const x = (rng() - 0.5) * 500, z = (rng() - 0.5) * 500;
    sPos[i * 3] = x;
    sPos[i * 3 + 1] = terrainHeight(x, z) + 1 + rng() * 22;
    sPos[i * 3 + 2] = z;
    sPhase[i] = rng() * Math.PI * 2;
  }
  sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
  sGeo.setAttribute('phase', new THREE.BufferAttribute(sPhase, 1));
  const sMat = new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute float phase;
      uniform float time;
      varying float vA;
      void main() {
        vec3 p = position;
        p.x += sin(time * 0.13 + phase) * 3.0;
        p.y += sin(time * 0.21 + phase * 2.0) * 1.5;
        p.z += cos(time * 0.17 + phase) * 3.0;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vA = 0.35 + 0.3 * sin(time * 0.6 + phase * 3.0);
        gl_PointSize = 3.0 * (60.0 / max(1.0, -mv.z));
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      varying float vA;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        float a = smoothstep(1.0, 0.0, d);
        gl_FragColor = vec4(0.7, 0.85, 0.8, a * vA * 0.35);
      }`,
  });
  const spores = new THREE.Points(sGeo, sMat);
  group.add(spores);

  // ---- Lighting ----
  const hemi = new THREE.HemisphereLight(0x5d8276, 0x18221a, 1.15);
  scene.add(hemi);
  const moonLight = new THREE.DirectionalLight(0x9cc4de, 1.9);
  moonLight.position.set(-60, 120, -90);
  moonLight.castShadow = true;
  moonLight.shadow.mapSize.set(2048, 2048);
  moonLight.shadow.camera.near = 10;
  moonLight.shadow.camera.far = 400;
  const sc = 70;
  moonLight.shadow.camera.left = -sc; moonLight.shadow.camera.right = sc;
  moonLight.shadow.camera.top = sc; moonLight.shadow.camera.bottom = -sc;
  moonLight.shadow.bias = -0.0008;
  scene.add(moonLight);
  scene.add(moonLight.target);

  const ambient = new THREE.AmbientLight(0x2e4038, 1.1);
  scene.add(ambient);

  function update(time, dt, playerPos) {
    fMat.uniforms.time.value = time;
    sMat.uniforms.time.value = time;
    // firefly slow drift
    const fp = fGeo.attributes.position;
    for (let i = 0; i < FCOUNT; i++) {
      const b = fBase[i];
      fp.setX(i, b.x + Math.sin(time * 0.23 * b.s + i) * 2.4);
      fp.setY(i, b.y + Math.sin(time * 0.31 * b.s + i * 2.1) * 0.8);
      fp.setZ(i, b.z + Math.cos(time * 0.19 * b.s + i) * 2.4);
    }
    fp.needsUpdate = true;
    // shadow camera follows player
    moonLight.position.set(playerPos.x - 60, playerPos.y + 120, playerPos.z - 90);
    moonLight.target.position.set(playerPos.x, playerPos.y, playerPos.z);
    // light shafts breathe
    shaftMaterial.opacity = 0.04 + Math.sin(time * 0.4) * 0.012;
  }

  return { group, treeColliders, update, megaTrees };
}

function mergePlanes(plane) {
  // two crossed quads as a single non-indexed geometry
  const g1 = plane.clone().toNonIndexed();
  const g2 = plane.clone().toNonIndexed();
  g2.rotateY(Math.PI / 2);
  const total = g1.attributes.position.count + g2.attributes.position.count;
  const out = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'uv']) {
    const a1 = g1.attributes[name], a2 = g2.attributes[name];
    const arr = new Float32Array(total * a1.itemSize);
    arr.set(a1.array, 0);
    arr.set(a2.array, a1.array.length);
    out.setAttribute(name, new THREE.BufferAttribute(arr, a1.itemSize));
  }
  return out;
}
