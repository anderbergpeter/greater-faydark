// The wood elf bard, Crushbone orcs, and wandering wisps.
import * as THREE from 'three';
import { WORLD, terrainHeight } from './world.js';
import { glowTexture, makeNameSprite, fbm } from './util.js';

function box(w, h, d, color, opts = {}) {
  const m = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshStandardMaterial({ color, roughness: opts.rough ?? 0.85, metalness: opts.metal ?? 0 })
  );
  m.castShadow = true;
  return m;
}

// ---------------------------------------------------------------- player --
export function buildBard(scene) {
  const root = new THREE.Group();   // at the feet
  scene.add(root);

  const SKIN = 0xc89a6d;      // wood elf tan
  const TUNIC = 0x3f6134;     // forest green
  const TUNIC_DARK = 0x2e4726;
  const PANTS = 0x4a3826;
  const BOOTS = 0x2d2118;
  const HAIR = 0x6e4a22;

  // torso
  const torso = new THREE.Group();
  torso.position.y = 0.88;
  root.add(torso);
  const chest = box(0.40, 0.50, 0.23, TUNIC);
  chest.position.y = 0.25;
  torso.add(chest);
  const belt = box(0.42, 0.08, 0.25, 0x241a10);
  belt.position.y = 0.02;
  torso.add(belt);
  const collar = box(0.30, 0.10, 0.20, TUNIC_DARK);
  collar.position.y = 0.50;
  torso.add(collar);

  // head
  const headG = new THREE.Group();
  headG.position.y = 0.62;
  torso.add(headG);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.145, 12, 10), new THREE.MeshStandardMaterial({ color: SKIN, roughness: 0.7 }));
  head.castShadow = true;
  head.position.y = 0.10;
  head.scale.set(0.92, 1.08, 0.95);
  headG.add(head);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.155, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.62), new THREE.MeshStandardMaterial({ color: HAIR, roughness: 0.95 }));
  hair.position.y = 0.13;
  hair.rotation.x = -0.25;
  headG.add(hair);
  const tail = box(0.06, 0.26, 0.06, HAIR);
  tail.position.set(0, 0.02, -0.16);
  tail.rotation.x = 0.5;
  headG.add(tail);
  // pointed ears
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.16, 5), new THREE.MeshStandardMaterial({ color: SKIN, roughness: 0.7 }));
    ear.position.set(s * 0.15, 0.12, -0.01);
    ear.rotation.z = s * -1.9;
    ear.rotation.y = s * 0.4;
    headG.add(ear);
  }

  // arms (pivot at shoulder)
  function makeArm(side) {
    const g = new THREE.Group();
    g.position.set(side * 0.255, 0.46, 0);
    const sleeve = box(0.11, 0.30, 0.13, TUNIC_DARK);
    sleeve.position.y = -0.14;
    g.add(sleeve);
    const fore = box(0.09, 0.30, 0.10, SKIN);
    fore.position.y = -0.42;
    g.add(fore);
    torso.add(g);
    return g;
  }
  const armL = makeArm(-1), armR = makeArm(1);

  // legs (pivot at hip)
  function makeLeg(side) {
    const g = new THREE.Group();
    g.position.set(side * 0.115, 0.88, 0);
    const thigh = box(0.14, 0.52, 0.16, PANTS);
    thigh.position.y = -0.27;
    g.add(thigh);
    const boot = box(0.15, 0.34, 0.17, BOOTS);
    boot.position.y = -0.70;
    g.add(boot);
    const toe = box(0.15, 0.10, 0.10, BOOTS);
    toe.position.set(0, -0.83, 0.10);
    g.add(toe);
    root.add(g);
    return g;
  }
  const legL = makeLeg(-1), legR = makeLeg(1);

  // cape
  const capeGeo = new THREE.PlaneGeometry(0.46, 0.78, 1, 6);
  capeGeo.translate(0, -0.39, 0);
  const cape = new THREE.Mesh(capeGeo, new THREE.MeshStandardMaterial({
    color: 0x5e2424, roughness: 1, side: THREE.DoubleSide,
  }));
  cape.position.set(0, 0.50, -0.135);
  cape.castShadow = true;
  torso.add(cape);

  // lute on the back
  const lute = new THREE.Group();
  const luteWood = new THREE.MeshStandardMaterial({ color: 0x8a5a28, roughness: 0.6 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), luteWood);
  body.scale.set(0.85, 1.1, 0.34);
  body.castShadow = true;
  lute.add(body);
  const soundHole = new THREE.Mesh(new THREE.CircleGeometry(0.045, 10), new THREE.MeshStandardMaterial({ color: 0x1a0f06 }));
  soundHole.position.set(0, 0.02, 0.062);
  lute.add(soundHole);
  const neck = box(0.05, 0.4, 0.035, 0x5a3a18);
  neck.position.set(0, 0.34, 0);
  lute.add(neck);
  const peg = box(0.07, 0.09, 0.045, 0x3a2410);
  peg.position.set(0, 0.55, 0);
  peg.rotation.x = -0.3;
  lute.add(peg);
  // strings (thin bright lines)
  const strMat = new THREE.MeshBasicMaterial({ color: 0xd9cfa8 });
  for (let i = 0; i < 3; i++) {
    const s = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.52, 0.004), strMat);
    s.position.set((i - 1) * 0.016, 0.24, 0.062);
    lute.add(s);
  }
  // stowed on back
  const luteStow = { pos: new THREE.Vector3(0.05, 0.22, -0.21), rot: new THREE.Euler(0.15, 0, 2.6) };
  const lutePlay = { pos: new THREE.Vector3(-0.04, 0.05, 0.24), rot: new THREE.Euler(0.3, 0, 1.85) };
  lute.position.copy(luteStow.pos);
  lute.rotation.copy(luteStow.rot);
  torso.add(lute);

  // nameplate
  const plate = makeNameSprite('Abac', '#aee3ff', 0.55);
  plate.position.y = 2.1;
  root.add(plate);

  // music notes while playing
  const noteTex = glowTexture('rgba(190,230,255,1)', 'rgba(120,180,255,0)');
  const notes = [];
  for (let i = 0; i < 8; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: noteTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0,
    }));
    sp.scale.set(0.16, 0.16, 1);
    root.add(sp);
    notes.push({ sp, t: i / 8 });
  }

  const state = {
    root, torso, head: headG,
    phase: 0, playing: false, playBlend: 0,
  };

  state.update = function (dt, speed, grounded, time) {
    // run cycle
    const target = speed > 0.5 ? Math.min(1, speed / 8) : 0;
    state.phase += dt * (4 + speed * 1.35);
    const ph = state.phase;
    const sw = Math.sin(ph) * 0.78 * target;
    const swA = Math.sin(ph) * 0.6 * target * (1 - state.playBlend);

    legL.rotation.x = sw;
    legR.rotation.x = -sw;
    if (!grounded) {
      legL.rotation.x = 0.45; legR.rotation.x = -0.25;
    }
    armL.rotation.x = -swA;
    armR.rotation.x = swA;

    // idle breathing + run bob/lean
    const bob = Math.abs(Math.sin(ph)) * 0.06 * target;
    torso.position.y = 0.88 + bob + Math.sin(time * 1.8) * 0.008;
    torso.rotation.x = 0.16 * target;
    torso.rotation.z = Math.sin(ph) * 0.03 * target;

    // cape sway
    cape.rotation.x = 0.25 + target * 0.75 + Math.sin(time * 2.6) * 0.05 + Math.sin(ph * 2) * 0.06 * target;

    // playing pose
    state.playBlend += ((state.playing ? 1 : 0) - state.playBlend) * Math.min(1, dt * 5);
    const pb = state.playBlend;
    lute.position.lerpVectors(luteStow.pos, lutePlay.pos, pb);
    lute.rotation.x = luteStow.rot.x + (lutePlay.rot.x - luteStow.rot.x) * pb;
    lute.rotation.y = luteStow.rot.y + (lutePlay.rot.y - luteStow.rot.y) * pb;
    lute.rotation.z = luteStow.rot.z + (lutePlay.rot.z - luteStow.rot.z) * pb;
    if (pb > 0.1) {
      // left hand on the neck, right hand strumming
      armL.rotation.x = -1.15 * pb + armL.rotation.x * (1 - pb);
      armL.rotation.z = 0.55 * pb;
      armR.rotation.x = (-0.95 + Math.sin(time * 9) * 0.12) * pb;
      armR.rotation.z = -0.35 * pb;
      headG.rotation.z = Math.sin(time * 2.2) * 0.06 * pb;
    } else {
      armL.rotation.z = 0; armR.rotation.z = 0;
      headG.rotation.z = 0;
    }

    // notes
    for (const n of notes) {
      if (state.playing || n.sp.material.opacity > 0.01) {
        n.t += dt * 0.45;
        if (n.t > 1) n.t = state.playing ? 0 : 1;
        const a = n.t * Math.PI * 2 + time * 0.4;
        n.sp.position.set(Math.cos(a) * 0.7, 1.45 + n.t * 1.4, Math.sin(a) * 0.7 + 0.2);
        n.sp.material.opacity = state.playing ? Math.sin(n.t * Math.PI) * 0.55 : Math.max(0, n.sp.material.opacity - dt * 2);
      }
    }
  };

  return state;
}

// ------------------------------------------------------------------ orcs --
export function buildOrcs(scene) {
  const orcs = [];
  const oc = WORLD.orcCamp;
  const defs = [
    { name: 'an orc pawn', dx: 3.5, dz: 2.5, patrol: false, scale: 0.95 },
    { name: 'an orc pawn', dx: -4, dz: 3.5, patrol: false, scale: 1.0 },
    { name: 'an orc centurion', dx: 0, dz: -5, patrol: true, scale: 1.15 },
  ];
  for (const d of defs) {
    const g = new THREE.Group();
    const SKIN = 0x55663b, RAGS = 0x4a3a2a;
    const torso = box(0.55, 0.55, 0.34, RAGS);
    torso.position.y = 1.05;
    torso.rotation.x = 0.22; // hunched
    g.add(torso);
    const headG = new THREE.Group();
    headG.position.set(0, 1.38, 0.12);
    g.add(headG);
    const head = box(0.30, 0.26, 0.30, SKIN);
    headG.add(head);
    // tusks
    for (const s of [-1, 1]) {
      const tusk = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.09, 5), new THREE.MeshStandardMaterial({ color: 0xd8cfb0 }));
      tusk.position.set(s * 0.07, -0.10, 0.15);
      headG.add(tusk);
    }
    // eyes (dull red, slight glow)
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 4), new THREE.MeshStandardMaterial({ color: 0x991111, emissive: 0x660808, emissiveIntensity: 1.5 }));
      eye.position.set(s * 0.08, 0.03, 0.155);
      headG.add(eye);
    }
    const armL = box(0.14, 0.6, 0.16, SKIN); armL.position.set(-0.36, 0.95, 0.06); armL.rotation.x = 0.3; g.add(armL);
    const armR = box(0.14, 0.6, 0.16, SKIN); armR.position.set(0.36, 0.95, 0.06); armR.rotation.x = 0.3; g.add(armR);
    const legL = new THREE.Group(); legL.position.set(-0.16, 0.75, 0); g.add(legL);
    const legR = new THREE.Group(); legR.position.set(0.16, 0.75, 0); g.add(legR);
    const ll = box(0.18, 0.75, 0.2, 0x3a3026); ll.position.y = -0.38; legL.add(ll);
    const rl = box(0.18, 0.75, 0.2, 0x3a3026); rl.position.y = -0.38; legR.add(rl);
    // crude axe for the centurion
    if (d.patrol) {
      const haft = box(0.05, 0.8, 0.05, 0x4a3018);
      haft.position.set(0.45, 1.0, 0.1); haft.rotation.z = 0.3;
      g.add(haft);
      const blade = box(0.22, 0.18, 0.03, 0x777777, { metal: 0.6, rough: 0.4 });
      blade.position.set(0.55, 1.32, 0.1);
      g.add(blade);
    }
    g.scale.setScalar(d.scale);
    const px = oc.x + d.dx, pz = oc.z + d.dz;
    g.position.set(px, terrainHeight(px, pz), pz);
    const plate = makeNameSprite(d.name, '#ff8888', 0.8);
    plate.position.y = 1.85;
    g.add(plate);
    scene.add(g);
    orcs.push({ g, legL, legR, headG, ...d, baseX: px, baseZ: pz, t: Math.random() * 10 });
  }

  function update(time, dt) {
    for (const o of orcs) {
      o.t += dt;
      if (o.patrol) {
        // walk a slow circle around the camp
        const a = o.t * 0.18;
        const px = WORLD.orcCamp.x + Math.cos(a) * 9;
        const pz = WORLD.orcCamp.z + Math.sin(a) * 9;
        o.g.position.set(px, terrainHeight(px, pz), pz);
        o.g.rotation.y = -a;  // face along the circle
        const sw = Math.sin(o.t * 5) * 0.5;
        o.legL.rotation.x = sw; o.legR.rotation.x = -sw;
      } else {
        // idle: shift weight, look around
        o.g.rotation.y = Math.sin(o.t * 0.25) * 0.7;
        o.headG.rotation.y = Math.sin(o.t * 0.5) * 0.4;
        o.g.position.y = terrainHeight(o.g.position.x, o.g.position.z) + Math.abs(Math.sin(o.t * 1.2)) * 0.015;
      }
    }
  }
  return { orcs, update };
}

// ----------------------------------------------------------------- wisps --
export function buildWisps(scene) {
  const tex = glowTexture('rgba(220,245,255,1)', 'rgba(140,200,255,0)');
  const wisps = [];
  const spots = [[-60, 80], [70, -10], [-120, -60], [30, 120]];
  for (let i = 0; i < spots.length; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: tex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    sp.scale.set(1.6, 1.6, 1);
    const light = i < 3 ? new THREE.PointLight(0xbfe4ff, 26, 24, 2) : null;
    if (light) scene.add(light);
    scene.add(sp);
    const plate = makeNameSprite('a wisp', '#ccccff', 0.7);
    scene.add(plate);
    wisps.push({ sp, light, plate, cx: spots[i][0], cz: spots[i][1], seed: i * 17.3 });
  }
  function update(time) {
    for (const w of wisps) {
      const x = w.cx + (fbm(time * 0.02 + w.seed, w.seed, 2) - 0.5) * 90;
      const z = w.cz + (fbm(w.seed, time * 0.02 + w.seed + 9, 2) - 0.5) * 90;
      const y = terrainHeight(x, z) + 1.6 + Math.sin(time * 0.8 + w.seed) * 0.5;
      w.sp.position.set(x, y, z);
      const pulse = 1.4 + Math.sin(time * 2.1 + w.seed) * 0.35;
      w.sp.scale.set(pulse, pulse, 1);
      if (w.light) {
        w.light.position.set(x, y, z);
        w.light.intensity = 22 + Math.sin(time * 3 + w.seed) * 7;
      }
      w.plate.position.set(x, y + 1.2, z);
    }
  }
  return { wisps, update };
}
