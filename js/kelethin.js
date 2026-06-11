// Kelethin: the wood elf city in the trees. Platforms, rope bridges, huts,
// lanterns and the famous lifts. Also the Crushbone orc camp on the ground.
import * as THREE from 'three';
import { WORLD, terrainHeight } from './world.js';
import { mulberry32, plankTexture, glowTexture, makeNameSprite } from './util.js';

const H = WORLD.kelethinHeight;

export function buildKelethin(scene) {
  const rng = mulberry32(2042);
  const group = new THREE.Group();
  scene.add(group);

  const plank = plankTexture();
  const woodMat = new THREE.MeshStandardMaterial({ map: plank, roughness: 0.85 });
  const darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x4a3622, roughness: 0.9 });
  const ropeMat = new THREE.MeshStandardMaterial({ color: 0x6b5a3e, roughness: 1 });
  const thatchMat = new THREE.MeshStandardMaterial({ color: 0x5d6b35, roughness: 1, flatShading: true });

  // walkable supports the player physics will query
  const supports = {
    discs: [],     // {x, z, r, y}
    rects: [],     // {x, z, hw, hd, angle, getY()}
    bridges: [],   // {ax, az, bx, bz, hw, y0, sag}
  };

  const trees = WORLD.kTrees;

  // ---- Platforms around each mega tree ----
  const platR = [15, 17, 14, 13];
  for (let i = 0; i < trees.length; i++) {
    const t = trees[i];
    const r = platR[i];
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.92, 0.9, 28), woodMat);
    disc.position.set(t.x, H - 0.45, t.z);
    disc.castShadow = true; disc.receiveShadow = true;
    group.add(disc);
    supports.discs.push({ x: t.x, z: t.z, r: r - 0.3, y: H });

    // support struts down to the trunk
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, r * 1.15, 6), darkWoodMat);
      strut.position.set(t.x + Math.cos(a) * r * 0.55, H - r * 0.32, t.z + Math.sin(a) * r * 0.55);
      strut.rotation.z = Math.cos(a) * 0.9;
      strut.rotation.x = -Math.sin(a) * 0.9;
      group.add(strut);
    }

    // railing: posts + top ring
    const posts = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.09, 0.09, 1.15, 5), darkWoodMat, 26);
    const m = new THREE.Matrix4();
    for (let k = 0; k < 26; k++) {
      const a = (k / 26) * Math.PI * 2;
      m.makeTranslation(t.x + Math.cos(a) * (r - 0.35), H + 0.55, t.z + Math.sin(a) * (r - 0.35));
      posts.setMatrixAt(k, m);
    }
    group.add(posts);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r - 0.35, 0.07, 6, 40), ropeMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(t.x, H + 1.12, t.z);
    group.add(ring);
  }

  // ---- Bridges ----
  const bridgePairs = [[0, 1], [1, 3], [0, 2], [2, 3], [1, 2]];
  for (const [a, b] of bridgePairs) {
    const ta = trees[a], tb = trees[b];
    const dx = tb.x - ta.x, dz = tb.z - ta.z;
    const len = Math.sqrt(dx * dx + dz * dz);
    const ux = dx / len, uz = dz / len;
    const ra = platR[a], rbb = platR[b];
    const ax = ta.x + ux * (ra - 0.5), az = ta.z + uz * (ra - 0.5);
    const bx = tb.x - ux * (rbb - 0.5), bz = tb.z - uz * (rbb - 0.5);
    const span = Math.sqrt((bx - ax) ** 2 + (bz - az) ** 2);
    const sag = Math.min(2.2, span * 0.045);
    supports.bridges.push({ ax, az, bx, bz, hw: 1.5, y0: H, sag });

    const nPlanks = Math.ceil(span / 0.62);
    const plankGeo = new THREE.BoxGeometry(3.0, 0.12, 0.5);
    const planks = new THREE.InstancedMesh(plankGeo, woodMat, nPlanks);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const eu = new THREE.Euler();
    const heading = Math.atan2(bx - ax, bz - az);
    for (let k = 0; k < nPlanks; k++) {
      const t = (k + 0.5) / nPlanks;
      const x = ax + (bx - ax) * t;
      const z = az + (bz - az) * t;
      const y = H - sag * 4 * t * (1 - t);
      const slope = -sag * 4 * (1 - 2 * t) / span; // dy/dt scaled
      eu.set(slope * 2.0, heading, (rng() - 0.5) * 0.04);
      q.setFromEuler(eu);
      m.compose(new THREE.Vector3(x, y - 0.06, z), q, new THREE.Vector3(1, 1, 1));
      planks.setMatrixAt(k, m);
    }
    planks.castShadow = true;
    group.add(planks);

    // rope rails: tube along sagging curve, both sides
    for (const side of [-1, 1]) {
      const pts = [];
      const px = -uz * side * 1.5, pz = ux * side * 1.5;
      for (let k = 0; k <= 16; k++) {
        const t = k / 16;
        pts.push(new THREE.Vector3(
          ax + (bx - ax) * t + px,
          H - sag * 4 * t * (1 - t) + 1.0 - Math.sin(Math.PI * t) * 0.15,
          az + (bz - az) * t + pz
        ));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.05, 5), ropeMat);
      group.add(tube);
      // vertical rope stays
      for (let k = 2; k <= 14; k += 3) {
        const t = k / 16;
        const top = pts[k];
        const stay = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.0, 4), ropeMat);
        stay.position.set(top.x, top.y - 0.5, top.z);
        group.add(stay);
      }
    }
  }

  // ---- Huts on platforms ----
  const lanternPoints = [];
  const hutDefs = [
    { tree: 0, ang: 2.4, name: 'Songweavers Hall', big: true },
    { tree: 1, ang: 0.6, name: 'Heartwood Tavern', big: true },
    { tree: 1, ang: 3.6, name: 'Bank of Kelethin', big: false },
    { tree: 2, ang: 4.4, name: 'Faydark’s Champions', big: false },
    { tree: 3, ang: 1.2, name: 'Trueshot Bows', big: false },
  ];
  for (const hd of hutDefs) {
    const t = trees[hd.tree];
    const r = platR[hd.tree];
    const hr = hd.big ? 4.4 : 3.2;
    const hx = t.x + Math.cos(hd.ang) * (r - hr - 0.6);
    const hz = t.z + Math.sin(hd.ang) * (r - hr - 0.6);
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(hr, hr, 3.4, 12, 1, false), woodMat);
    wall.position.set(hx, H + 1.7, hz);
    wall.castShadow = true;
    group.add(wall);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(hr + 1.1, hd.big ? 3.6 : 2.8, 12), thatchMat);
    roof.position.set(hx, H + 3.4 + (hd.big ? 1.8 : 1.4), hz);
    roof.castShadow = true;
    group.add(roof);
    // door (faces platform center)
    const da = Math.atan2(t.z - hz, t.x - hx);
    const door = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 2.1), new THREE.MeshStandardMaterial({ color: 0x241a10, roughness: 1 }));
    door.position.set(hx + Math.cos(da) * (hr + 0.02), H + 1.05, hz + Math.sin(da) * (hr + 0.02));
    door.rotation.y = da + Math.PI / 2 - Math.PI / 2 + Math.PI; // face outward
    door.rotation.y = da; door.rotateY(Math.PI / 2);
    group.add(door);
    // glowing window
    const win = new THREE.Mesh(
      new THREE.PlaneGeometry(0.7, 0.7),
      new THREE.MeshStandardMaterial({ color: 0xffc878, emissive: 0xff9d3c, emissiveIntensity: 1.1 })
    );
    const wa = da + 1.5;
    win.position.set(hx + Math.cos(wa) * (hr + 0.02), H + 1.9, hz + Math.sin(wa) * (hr + 0.02));
    win.rotation.y = wa; win.rotateY(Math.PI / 2);
    group.add(win);
    // sign
    const sign = makeNameSprite(hd.name, '#ffe9a8', 1.4);
    sign.position.set(hx + Math.cos(da) * (hr + 0.4), H + 3.0, hz + Math.sin(da) * (hr + 0.4));
    group.add(sign);
  }

  // city name floating high (visible from the ground)
  const cityName = makeNameSprite('K E L E T H I N', '#cfe8ff', 4);
  cityName.position.set(5, H + 22, -80);
  group.add(cityName);

  // ---- Lanterns ----
  const glowTex = glowTexture('rgba(255,196,110,1)', 'rgba(255,140,40,0)');
  const lanternSpots = [];
  for (let i = 0; i < trees.length; i++) {
    const t = trees[i], r = platR[i];
    for (const a of [0.3, 2.2, 4.3]) {
      lanternSpots.push([t.x + Math.cos(a) * (r - 0.6), H + 1.7, t.z + Math.sin(a) * (r - 0.6), i === 0 || i === 1]);
    }
  }
  const lanternMat = new THREE.MeshStandardMaterial({ color: 0xffc878, emissive: 0xff9d3c, emissiveIntensity: 2.6 });
  for (const [lx, ly, lz, withLight] of lanternSpots) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.6, 5), darkWoodMat);
    post.position.set(lx, ly - 0.8, lz);
    group.add(post);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), lanternMat);
    bulb.position.set(lx, ly, lz);
    group.add(bulb);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.5, fog: false,
    }));
    halo.scale.set(3.2, 3.2, 1);
    halo.position.set(lx, ly, lz);
    group.add(halo);
    if (withLight) {
      const pl = new THREE.PointLight(0xffa050, 18, 22, 2);
      pl.position.set(lx, ly + 0.1, lz);
      group.add(pl);
      lanternPoints.push(pl);
    }
  }

  // soft warm under-glow beneath each platform so the city reads from the ground
  for (let i = 0; i < trees.length; i++) {
    const t = trees[i];
    const under = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex, transparent: true, blending: THREE.AdditiveBlending,
      depthWrite: false, opacity: 0.3, color: 0xffb060, fog: false,
    }));
    under.scale.set(platR[i] * 2.6, platR[i] * 1.6, 1);
    under.position.set(t.x, H - 3.5, t.z);
    group.add(under);
  }

  // ---- Lifts ----
  const lifts = [];
  for (let li = 0; li < WORLD.liftBases.length; li++) {
    const base = WORLD.liftBases[li];
    const tree = trees[base.tree];
    const gy = terrainHeight(base.x, base.z) + 0.25;
    // frame: two tall posts + crossbeam at top
    const postGeo = new THREE.CylinderGeometry(0.35, 0.45, H + 6 - gy, 8);
    for (const side of [-1, 1]) {
      const px = base.x + side * 2.6;
      const post = new THREE.Mesh(postGeo, darkWoodMat);
      post.position.set(px, gy + (H + 6 - gy) / 2, base.z);
      post.castShadow = true;
      group.add(post);
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.5, 0.6), darkWoodMat);
    beam.position.set(base.x, H + 5.6, base.z);
    group.add(beam);

    // moving platform
    const cab = new THREE.Group();
    const floor = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.25, 4.2), woodMat);
    floor.castShadow = true; floor.receiveShadow = true;
    cab.add(floor);
    for (const [rx, rz] of [[-2, 0], [2, 0], [0, -2], [0, 2]]) {
      if (rz === 2) continue; // open side
      const rail = new THREE.Mesh(new THREE.BoxGeometry(rx === 0 ? 4.2 : 0.12, 1.0, rz === 0 ? 0.12 : 4.2), darkWoodMat);
      rail.position.set(rx, 0.6, rz);
      cab.add(rail);
    }
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1, 5), ropeMat);
    cab.add(rope);
    cab.position.set(base.x, gy, base.z);
    group.add(cab);

    // bridge from lift top to the platform
    const tdx = tree.x - base.x, tdz = tree.z - base.z;
    const tlen = Math.sqrt(tdx * tdx + tdz * tdz);
    const tux = tdx / tlen, tuz = tdz / tlen;
    const bAx = base.x + tux * 2.2, bAz = base.z + tuz * 2.2;
    const bBx = tree.x - tux * (platR[base.tree] - 0.5), bBz = tree.z - tuz * (platR[base.tree] - 0.5);
    const bspan = Math.sqrt((bBx - bAx) ** 2 + (bBz - bAz) ** 2);
    const walk = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.18, bspan), woodMat);
    walk.position.set((bAx + bBx) / 2, H - 0.09, (bAz + bBz) / 2);
    walk.rotation.y = Math.atan2(bBx - bAx, bBz - bAz);
    walk.castShadow = true;
    group.add(walk);
    supports.bridges.push({ ax: bAx, az: bAz, bx: bBx, bz: bBz, hw: 1.3, y0: H, sag: 0 });

    // sign at ground level
    const sign = makeNameSprite('Kelethin Lift', '#ffe9a8', 1.2);
    sign.position.set(base.x + 3.4, gy + 2.6, base.z + 1.5);
    group.add(sign);

    const lift = {
      x: base.x, z: base.z, hw: 2.1,
      lowY: gy + 0.15, highY: H,
      y: gy + 0.15, t: rng() * 20,
      cab, rope,
    };
    lifts.push(lift);
    supports.rects.push({
      x: base.x, z: base.z, hw: 2.1, hd: 2.1,
      getY: () => lift.y,
    });
  }

  // ---- Orc camp on the forest floor ----
  const oc = WORLD.orcCamp;
  const ocy = terrainHeight(oc.x, oc.z);
  // fire pit
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x55504a, roughness: 1, flatShading: true });
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * Math.PI * 2;
    const st = new THREE.Mesh(new THREE.DodecahedronGeometry(0.35, 0), stoneMat);
    st.position.set(oc.x + Math.cos(a) * 1.3, ocy + 0.15, oc.z + Math.sin(a) * 1.3);
    st.rotation.set(rng() * 3, rng() * 3, rng() * 3);
    group.add(st);
  }
  for (let k = 0; k < 3; k++) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.6, 6), darkWoodMat);
    log.position.set(oc.x, ocy + 0.3, oc.z);
    log.rotation.set(Math.PI / 2.3, (k / 3) * Math.PI, 0);
    group.add(log);
  }
  const fireLight = new THREE.PointLight(0xff7a28, 60, 35, 2);
  fireLight.position.set(oc.x, ocy + 1.4, oc.z);
  fireLight.castShadow = false;
  group.add(fireLight);

  // fire particles
  const FIRE_N = 70;
  const fireGeo = new THREE.BufferGeometry();
  const firePos = new Float32Array(FIRE_N * 3);
  const fireLife = new Float32Array(FIRE_N);
  for (let i = 0; i < FIRE_N; i++) fireLife[i] = Math.random();
  fireGeo.setAttribute('position', new THREE.BufferAttribute(firePos, 3));
  fireGeo.setAttribute('life', new THREE.BufferAttribute(fireLife, 1));
  const fireMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { time: { value: 0 } },
    vertexShader: `
      attribute float life;
      uniform float time;
      varying float vL;
      void main() {
        float l = fract(life + time * 0.55);
        vL = l;
        vec3 p = position;
        p.y += l * 2.6;
        p.x += sin(time * 3.0 + life * 40.0) * 0.12 * l;
        p.z += cos(time * 2.6 + life * 47.0) * 0.12 * l;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = (1.0 - l) * 14.0 * (40.0 / max(1.0, -mv.z)) + 2.0;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      varying float vL;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        float a = smoothstep(1.0, 0.0, d) * (1.0 - vL);
        vec3 col = mix(vec3(1.0, 0.85, 0.3), vec3(1.0, 0.25, 0.05), vL);
        gl_FragColor = vec4(col, a);
      }`,
  });
  const fire = new THREE.Points(fireGeo, fireMat);
  // base positions around the pit
  for (let i = 0; i < FIRE_N; i++) {
    firePos[i * 3] = oc.x + (Math.random() - 0.5) * 0.8;
    firePos[i * 3 + 1] = ocy + 0.3;
    firePos[i * 3 + 2] = oc.z + (Math.random() - 0.5) * 0.8;
  }
  group.add(fire);

  // tents
  const hideMat = new THREE.MeshStandardMaterial({ color: 0x4f4034, roughness: 1, flatShading: true });
  for (const [tx, tz, ta] of [[oc.x - 7, oc.z + 4, 0.4], [oc.x + 5, oc.z + 8, 2.2], [oc.x + 8, oc.z - 5, 4.0]]) {
    const tent = new THREE.Mesh(new THREE.ConeGeometry(2.6, 3.2, 7), hideMat);
    tent.position.set(tx, terrainHeight(tx, tz) + 1.5, tz);
    tent.rotation.y = ta;
    tent.castShadow = true;
    group.add(tent);
  }
  // crude banner
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 4.5, 5), darkWoodMat);
  pole.position.set(oc.x - 3, ocy + 2.2, oc.z - 6);
  group.add(pole);
  const banner = new THREE.Mesh(
    new THREE.PlaneGeometry(1.4, 1.8),
    new THREE.MeshStandardMaterial({ color: 0x7a1f1f, roughness: 1, side: THREE.DoubleSide })
  );
  banner.position.set(oc.x - 2.2, ocy + 3.6, oc.z - 6);
  group.add(banner);

  function update(time, dt) {
    // lifts: bottom pause 4s, up 9s, top pause 4s, down 9s  (cycle 26s)
    for (const lift of lifts) {
      lift.t = (lift.t + dt) % 26;
      const t = lift.t;
      let f;
      if (t < 4) f = 0;
      else if (t < 13) f = (t - 4) / 9;
      else if (t < 17) f = 1;
      else f = 1 - (t - 17) / 9;
      // smooth ends
      f = f * f * (3 - 2 * f);
      lift.y = lift.lowY + (lift.highY - lift.lowY) * f;
      lift.cab.position.y = lift.y;
      const ropeLen = Math.max(0.2, H + 5.3 - lift.y);
      lift.rope.scale.y = ropeLen;
      lift.rope.position.y = ropeLen / 2;
    }
    // flicker
    fireLight.intensity = 52 + Math.sin(time * 11) * 8 + Math.sin(time * 23.7) * 5;
    fireMat.uniforms.time.value = time;
    for (let i = 0; i < lanternPoints.length; i++) {
      lanternPoints[i].intensity = 17 + Math.sin(time * 7 + i * 2.1) * 2.0;
    }
  }

  return { group, supports, lifts, update };
}
