// Greater Faydark — an homage to the EverQuest zone. Explore as a wood elf bard.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { buildWorld, terrainHeight, WORLD } from './world.js';
import { buildKelethin } from './kelethin.js';
import { buildBard, buildOrcs, buildWisps } from './entities.js';
import { initAudio, resumeAudio, toggleLute, toggleSelos, footstep, jumpSound, isLutePlaying } from './audio.js';
import { clamp, lerp } from './util.js';

// ---------------------------------------------------------------- setup --
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.35;
document.getElementById('app').appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0a151a);
scene.fog = new THREE.FogExp2(0x0e1c20, 0.0082);

const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 2000);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.55, 0.5, 0.62);
composer.addPass(bloom);
composer.addPass(new OutputPass());

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
});

// ---------------------------------------------------------------- world --
const world = buildWorld(scene);
const kelethin = buildKelethin(scene);
const bard = buildBard(scene);
const orcs = buildOrcs(scene);
const wisps = buildWisps(scene);

// ----------------------------------------------------------------- chat --
const chatEl = document.getElementById('chat');
function chat(msg, color = '#e8e0c0') {
  const div = document.createElement('div');
  div.textContent = msg;
  div.style.color = color;
  chatEl.appendChild(div);
  while (chatEl.children.length > 9) chatEl.removeChild(chatEl.firstChild);
  chatEl.scrollTop = chatEl.scrollHeight;
}

function zoneText(msg) {
  const el = document.getElementById('zonetext');
  el.textContent = msg;
  el.style.opacity = 1;
  setTimeout(() => { el.style.opacity = 0; }, 4500);
}

const AMBIENT_LINES = [
  ['The lights of Kelethin twinkle high above the forest floor.', '#b8c8d8'],
  ['Crickets sing in the eternal twilight of the Faydark.', '#b8c8d8'],
  ['You hear faint orc drums to the east...', '#d8a8a8'],
  ['A cool breeze stirs the ferns around you.', '#b8c8d8'],
  ['Fireflies drift lazily between the great trees.', '#b8c8d8'],
  ['Somewhere above, a wood elf sentry calls the hour.', '#b8c8d8'],
];
let ambientIdx = 0;

// --------------------------------------------------------------- player --
const player = {
  x: WORLD.spawn.x, y: 2, z: WORLD.spawn.z,
  vy: 0, grounded: false, heading: Math.PI, // facing -z (north)
  speed: 0, hp: 100, selos: false,
  lastSupport: 'ground',
};
player.y = terrainHeight(player.x, player.z);

const keys = {};
let camYaw = 0;           // camera south of the player, looking north (-z)
let camPitch = 0.24;
let camDist = 6.5;
let pointerLocked = false;

const canvas = renderer.domElement;
canvas.addEventListener('click', () => {
  if (started && !pointerLocked) canvas.requestPointerLock();
});
document.addEventListener('pointerlockchange', () => {
  pointerLocked = document.pointerLockElement === canvas;
  document.getElementById('mousehint').style.display = pointerLocked ? 'none' : 'block';
});
document.addEventListener('mousemove', (e) => {
  if (!pointerLocked) return;
  camYaw -= e.movementX * 0.0024;
  camPitch = clamp(camPitch + e.movementY * 0.0022, -0.55, 1.25);
});
document.addEventListener('wheel', (e) => {
  camDist = clamp(camDist + e.deltaY * 0.004, 2.2, 13);
});
document.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  keys[e.code] = true;
  if (e.code === 'Space' && player.grounded) {
    player.vy = 8.6;
    player.grounded = false;
    jumpSound();
  }
  if (e.code === 'KeyM') {
    const on = toggleLute();
    bard.playing = on;
    chat(on ? 'You begin to play an ancient melody of Kelethin.' : 'You stop playing.', '#a8d8ff');
  }
  if (e.code === 'Digit1') {
    const on = toggleSelos();
    player.selos = on;
    chat(on ? "You begin to play Selo's Accelerando." : "Selo's Accelerando fades.", '#a8d8ff');
    document.getElementById('selos').style.display = on ? 'block' : 'none';
  }
  if (e.code === 'KeyH') {
    const h = document.getElementById('help');
    h.style.display = h.style.display === 'none' ? 'block' : 'none';
  }
});
document.addEventListener('keyup', (e) => { keys[e.code] = false; });

// support query: highest walkable surface at (x,z) that is below feet+step
function findSupport(x, z, feetY) {
  let best = terrainHeight(x, z);
  let kind = 'ground';
  const sup = kelethin.supports;
  const step = 0.65;
  for (const d of sup.discs) {
    const dd = (x - d.x) ** 2 + (z - d.z) ** 2;
    if (dd < d.r * d.r && d.y <= feetY + step && d.y > best) { best = d.y; kind = 'wood'; }
  }
  for (const r of sup.rects) {
    if (Math.abs(x - r.x) < r.hw && Math.abs(z - r.z) < r.hd) {
      const y = r.getY();
      if (y <= feetY + step && y > best) { best = y; kind = 'lift'; }
    }
  }
  for (const b of sup.bridges) {
    const dx = b.bx - b.ax, dz = b.bz - b.az;
    const len2 = dx * dx + dz * dz;
    let t = ((x - b.ax) * dx + (z - b.az) * dz) / len2;
    if (t < 0 || t > 1) continue;
    const px = b.ax + dx * t, pz = b.az + dz * t;
    const perp = Math.sqrt((x - px) ** 2 + (z - pz) ** 2);
    if (perp < b.hw) {
      const y = b.y0 - b.sag * 4 * t * (1 - t);
      if (y <= feetY + step + 0.3 && y > best) { best = y; kind = 'wood'; }
    }
  }
  return { y: best, kind };
}

let stepAcc = 0;
function updatePlayer(dt, time) {
  // input direction relative to camera
  let ix = 0, iz = 0;
  if (keys['KeyW'] || keys['ArrowUp']) iz -= 1;
  if (keys['KeyS'] || keys['ArrowDown']) iz += 1;
  if (keys['KeyA'] || keys['ArrowLeft']) ix -= 1;
  if (keys['KeyD'] || keys['ArrowRight']) ix += 1;
  const moving = ix !== 0 || iz !== 0;
  const baseSpeed = player.selos ? 13.5 : 8.0;
  let vx = 0, vz = 0;
  if (moving) {
    const len = Math.hypot(ix, iz);
    ix /= len; iz /= len;
    const sin = Math.sin(camYaw), cos = Math.cos(camYaw);
    vx = (ix * cos + iz * sin) * baseSpeed;
    vz = (-ix * sin + iz * cos) * baseSpeed;
    // face movement direction
    const target = Math.atan2(vx, vz);
    let d = target - player.heading;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    player.heading += d * Math.min(1, dt * 12);
  }
  player.speed = lerp(player.speed, moving ? baseSpeed : 0, Math.min(1, dt * 8));

  let nx = player.x + vx * dt;
  let nz = player.z + vz * dt;

  // zone boundary
  const dd = Math.hypot(nx, nz);
  if (dd > WORLD.zoneRadius) {
    const s = WORLD.zoneRadius / dd;
    nx *= s; nz *= s;
    if (moving && Math.random() < dt * 2) chat('You cannot go that way.', '#d0d0d0');
  }

  // tree collision (only matters near the ground)
  const support0 = findSupport(player.x, player.z, player.y);
  if (player.y < terrainHeight(player.x, player.z) + 4) {
    for (const t of world.treeColliders) {
      const ddx = nx - t.x, ddz = nz - t.z;
      const dist = Math.hypot(ddx, ddz);
      const min = t.r + 0.45;
      if (dist < min && dist > 0.001) {
        nx = t.x + (ddx / dist) * min;
        nz = t.z + (ddz / dist) * min;
      }
    }
  }

  player.x = nx; player.z = nz;

  // vertical
  player.vy -= 24 * dt;
  player.y += player.vy * dt;
  const support = findSupport(player.x, player.z, player.y + 0.5);
  if (player.y <= support.y) {
    if (!player.grounded && player.vy < -16) {
      const dmg = Math.floor((-player.vy - 16) * 3);
      player.hp = Math.max(5, player.hp - dmg);
      chat(`You have taken ${dmg} points of falling damage!`, '#ff6060');
      document.getElementById('redflash').style.opacity = 0.5;
      setTimeout(() => { document.getElementById('redflash').style.opacity = 0; }, 250);
    }
    player.y = support.y;
    player.vy = 0;
    player.grounded = true;
    player.lastSupport = support.kind;
  } else if (player.y > support.y + 0.05) {
    // ride lifts down: if we were standing on the lift and it moved down, snap
    if (player.grounded && player.lastSupport === 'lift' && support.kind === 'lift' && player.y - support.y < 1.2) {
      player.y = support.y;
      player.vy = 0;
    } else if (player.grounded && player.y - support.y < 0.7) {
      // walking down slopes
      player.y = support.y;
    } else {
      player.grounded = false;
    }
  }

  // footsteps
  if (player.grounded && player.speed > 1) {
    stepAcc += dt * player.speed;
    if (stepAcc > 3.2) {
      stepAcc = 0;
      footstep(player.lastSupport !== 'ground');
    }
  }

  // hp regen (bards are sturdy)
  player.hp = Math.min(100, player.hp + dt * 1.5);

  // move character
  bard.root.position.set(player.x, player.y, player.z);
  bard.root.rotation.y = player.heading;
  bard.update(dt, player.speed, player.grounded, time);
}

// --------------------------------------------------------------- camera --
function updateCamera(dt) {
  const tx = player.x, ty = player.y + 1.45, tz = player.z;
  // ideal orbit position
  const cx = tx + Math.sin(camYaw) * Math.cos(camPitch) * camDist;
  const cy = ty + Math.sin(camPitch) * camDist;
  const cz = tz + Math.cos(camYaw) * Math.cos(camPitch) * camDist;
  // view direction from ideal position (preserved even if the camera gets
  // pushed up by the terrain, so you can look up at Kelethin)
  const vx = tx - cx, vy = ty - cy, vz = tz - cz;
  const minY = terrainHeight(cx, cz) + 0.4;
  const clampedY = Math.max(cy, minY);
  camera.position.set(cx, clampedY, cz);
  camera.lookAt(cx + vx, clampedY + vy, cz + vz);
}

// ------------------------------------------------------------------ HUD --
const compassEl = document.getElementById('compassneedle');
const DIRS = ['N', 'NW', 'W', 'SW', 'S', 'SE', 'E', 'NE'];
function updateHUD() {
  // camYaw 0 = looking north (-z); increasing camYaw turns the view westward
  let a = (camYaw % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
  const idx = Math.round(a / (Math.PI / 4)) % 8;
  compassEl.textContent = DIRS[idx];
  document.getElementById('hpbar').style.width = player.hp + '%';
  // location hint
  const locEl = document.getElementById('loc');
  if (player.y > 30) locEl.textContent = 'Kelethin';
  else {
    const doc = Math.hypot(player.x - WORLD.orcCamp.x, player.z - WORLD.orcCamp.z);
    locEl.textContent = doc < 35 ? 'Orc Camp' : 'Greater Faydark';
  }
}

// --------------------------------------------------------------- launch --
let started = false;
let lastT = performance.now();

// game code loaded — tell the loading screen we're ready for the player
{
  const hint = document.getElementById('loadhint');
  hint.classList.remove('blink');
  hint.textContent = 'CLICK "ENTER NORRATH" TO BEGIN';
}
document.addEventListener('keydown', (e) => {
  if (e.code === 'Enter' && !started) document.getElementById('enterbtn').click();
});

document.getElementById('enterbtn').addEventListener('click', () => {
  if (started) return;
  initAudio();
  resumeAudio();
  const load = document.getElementById('loading');
  load.style.opacity = 0;
  setTimeout(() => { load.style.display = 'none'; }, 1200);
  started = true;
  canvas.requestPointerLock();
  setTimeout(() => {
    zoneText('You have entered Greater Faydark.');
    chat('Welcome to Greater Faydark, Abac.', '#ffe9a8');
    chat('It is dusk in the Faydark. It is always dusk in the Faydark.', '#b8c8d8');
    chat('Hold H for help. M plays your lute, 1 plays Selo’s.', '#9fd2a0');
  }, 600);
  setInterval(() => {
    const [line, color] = AMBIENT_LINES[ambientIdx % AMBIENT_LINES.length];
    ambientIdx++;
    chat(line, color);
  }, 26000);
});

// debug hook for testing (teleport: GFD.tp(x, z, y?, yaw?))
window.GFD = {
  player, cam: camera, scene,
  tp(x, z, y, yaw) {
    player.x = x; player.z = z;
    player.y = y !== undefined ? y : terrainHeight(x, z);
    player.vy = 0;
    if (yaw !== undefined) camYaw = yaw;
  },
  setCam(yaw, pitch, dist) { camYaw = yaw; if (pitch !== undefined) camPitch = pitch; if (dist !== undefined) camDist = dist; },
};

// ----------------------------------------------------------------- loop --
function animate() {
  requestAnimationFrame(animate);
  const now = performance.now();
  const dt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;
  const time = now / 1000;

  if (started) {
    updatePlayer(dt, time);
    updateHUD();
  } else {
    // slow cinematic orbit behind the loading screen
    camYaw += dt * 0.04;
  }
  updateCamera(dt);
  world.update(time, dt, bard.root.position);
  kelethin.update(time, dt);
  orcs.update(time, dt);
  wisps.update(time);

  composer.render();
}
animate();
