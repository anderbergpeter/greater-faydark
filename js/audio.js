// Procedural audio: forest ambience, the bard's lute, Selo's drums, footsteps.
let ctx = null;
let master = null;

export function initAudio() {
  if (ctx) return;
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  master = ctx.createGain();
  master.gain.value = 0.55;
  master.connect(ctx.destination);
  startWind();
  startCrickets();
  startOwl();
}

export function resumeAudio() {
  if (ctx && ctx.state === 'suspended') ctx.resume();
}

// ------------------------------------------------------------- ambience --
function noiseBuffer(seconds = 2) {
  const len = ctx.sampleRate * seconds;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    // brown-ish noise
    const white = Math.random() * 2 - 1;
    last = (last + 0.02 * white) / 1.02;
    d[i] = last * 3.5;
  }
  return buf;
}

function startWind() {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(4);
  src.loop = true;
  const filt = ctx.createBiquadFilter();
  filt.type = 'lowpass';
  filt.frequency.value = 320;
  const g = ctx.createGain();
  g.gain.value = 0.05;
  src.connect(filt).connect(g).connect(master);
  src.start();
  // slow swell LFO
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 0.07;
  const lfoG = ctx.createGain();
  lfoG.gain.value = 0.028;
  lfo.connect(lfoG).connect(g.gain);
  lfo.start();
  // leaves rustle: a second, higher band
  const src2 = ctx.createBufferSource();
  src2.buffer = noiseBuffer(3);
  src2.loop = true;
  const f2 = ctx.createBiquadFilter();
  f2.type = 'bandpass'; f2.frequency.value = 2400; f2.Q.value = 0.7;
  const g2 = ctx.createGain(); g2.gain.value = 0.012;
  src2.connect(f2).connect(g2).connect(master);
  src2.start();
  const lfo2 = ctx.createOscillator();
  lfo2.frequency.value = 0.13;
  const lg2 = ctx.createGain(); lg2.gain.value = 0.008;
  lfo2.connect(lg2).connect(g2.gain);
  lfo2.start();
}

function chirp(when, freq) {
  const o = ctx.createOscillator();
  o.type = 'sine';
  o.frequency.value = freq;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, when);
  o.connect(g).connect(master);
  // a few rapid pulses
  for (let i = 0; i < 4; i++) {
    const t = when + i * 0.045;
    g.gain.setValueAtTime(0.0, t);
    g.gain.linearRampToValueAtTime(0.016, t + 0.012);
    g.gain.linearRampToValueAtTime(0.0, t + 0.04);
  }
  o.start(when);
  o.stop(when + 0.3);
}

function startCrickets() {
  function loop() {
    if (!ctx) return;
    const now = ctx.currentTime;
    if (Math.random() < 0.8) chirp(now + Math.random() * 0.6, 4200 + Math.random() * 900);
    if (Math.random() < 0.4) chirp(now + Math.random() * 0.8, 3500 + Math.random() * 600);
    setTimeout(loop, 700 + Math.random() * 1500);
  }
  loop();
}

function startOwl() {
  function hoot(when, f) {
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(f, when);
    o.frequency.linearRampToValueAtTime(f * 0.93, when + 0.35);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, when);
    g.gain.linearRampToValueAtTime(0.05, when + 0.06);
    g.gain.exponentialRampToValueAtTime(0.001, when + 0.5);
    o.connect(g).connect(master);
    o.start(when); o.stop(when + 0.6);
  }
  function loop() {
    if (!ctx) return;
    const now = ctx.currentTime;
    hoot(now, 340);
    hoot(now + 0.5, 320);
    setTimeout(loop, 16000 + Math.random() * 22000);
  }
  setTimeout(loop, 9000);
}

// ------------------------------------------------------------ bard lute --
// Wistful E-dorian melody, an homage to the Kelethin feel.
const MELODY = [
  // [semitone from E3, beats]
  [12, 1], [14, 0.5], [15, 0.5], [19, 1.5], [17, 0.5], [15, 1], [14, 1],
  [12, 1.5], [10, 0.5], [12, 2],
  [15, 1], [14, 0.5], [12, 0.5], [10, 1.5], [7, 0.5], [10, 1], [12, 1],
  [14, 1.5], [15, 0.5], [12, 2],
  [19, 1], [17, 0.5], [15, 0.5], [14, 1.5], [12, 0.5], [10, 1], [12, 1],
  [7, 1.5], [10, 0.5], [12, 2.5],
];
const E3 = 164.81;
let luteTimer = null;
let lutePlaying = false;
let luteDelay = null;

function pluck(when, freq, vol = 0.16) {
  const o = ctx.createOscillator();
  o.type = 'triangle';
  o.frequency.value = freq;
  const o2 = ctx.createOscillator();
  o2.type = 'sine';
  o2.frequency.value = freq * 2.002;
  const g = ctx.createGain();
  const g2 = ctx.createGain();
  g2.gain.value = 0.35;
  g.gain.setValueAtTime(0, when);
  g.gain.linearRampToValueAtTime(vol, when + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0008, when + 1.4);
  const filt = ctx.createBiquadFilter();
  filt.type = 'lowpass';
  filt.frequency.setValueAtTime(3200, when);
  filt.frequency.exponentialRampToValueAtTime(700, when + 1.0);
  o.connect(g);
  o2.connect(g2).connect(g);
  g.connect(filt);
  filt.connect(master);
  if (luteDelay) filt.connect(luteDelay);
  o.start(when); o.stop(when + 1.6);
  o2.start(when); o2.stop(when + 1.6);
}

export function toggleLute() {
  if (!ctx) return false;
  lutePlaying = !lutePlaying;
  if (lutePlaying) {
    if (!luteDelay) {
      luteDelay = ctx.createDelay(1.0);
      luteDelay.delayTime.value = 0.34;
      const fb = ctx.createGain(); fb.gain.value = 0.3;
      const wet = ctx.createGain(); wet.gain.value = 0.35;
      luteDelay.connect(fb).connect(luteDelay);
      luteDelay.connect(wet).connect(master);
    }
    const beat = 0.42;
    let idx = 0;
    let nextAt = ctx.currentTime + 0.1;
    function schedule() {
      if (!lutePlaying) return;
      while (nextAt < ctx.currentTime + 1.2) {
        const [semi, beats] = MELODY[idx % MELODY.length];
        pluck(nextAt, E3 * Math.pow(2, semi / 12));
        // soft low harmony every other bar
        if (idx % 4 === 0) pluck(nextAt, E3 * Math.pow(2, (semi - 12) / 12), 0.07);
        nextAt += beats * beat;
        idx++;
        if (idx % MELODY.length === 0) nextAt += beat; // breath between repeats
      }
      luteTimer = setTimeout(schedule, 300);
    }
    schedule();
  } else {
    clearTimeout(luteTimer);
  }
  return lutePlaying;
}

// --------------------------------------------------------- Selo's drums --
let selosOn = false;
let selosTimer = null;

function drumHit(when, type) {
  if (type === 'kick') {
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(150, when);
    o.frequency.exponentialRampToValueAtTime(45, when + 0.12);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.30, when);
    g.gain.exponentialRampToValueAtTime(0.001, when + 0.18);
    o.connect(g).connect(master);
    o.start(when); o.stop(when + 0.25);
  } else {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(0.3);
    const f = ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = type === 'shaker' ? 6000 : 2000;
    const g = ctx.createGain();
    g.gain.setValueAtTime(type === 'shaker' ? 0.06 : 0.12, when);
    g.gain.exponentialRampToValueAtTime(0.001, when + (type === 'shaker' ? 0.05 : 0.12));
    src.connect(f).connect(g).connect(master);
    src.start(when); src.stop(when + 0.2);
  }
}

export function toggleSelos() {
  if (!ctx) return false;
  selosOn = !selosOn;
  if (selosOn) {
    const beat = 60 / 142;
    let bar = 0;
    let nextAt = ctx.currentTime + 0.05;
    function schedule() {
      if (!selosOn) return;
      while (nextAt < ctx.currentTime + 1.0) {
        drumHit(nextAt, 'kick');
        drumHit(nextAt + beat * 0.5, 'shaker');
        if (bar % 2 === 1) drumHit(nextAt + beat * 0.5, 'snare');
        drumHit(nextAt + beat * 0.75, 'shaker');
        // jaunty fife every 4th bar
        if (bar % 4 === 2) {
          const f = [659, 740, 831, 988][Math.floor(Math.random() * 4)];
          const o = ctx.createOscillator();
          o.type = 'square';
          o.frequency.value = f;
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.0, nextAt);
          g.gain.linearRampToValueAtTime(0.03, nextAt + 0.02);
          g.gain.exponentialRampToValueAtTime(0.001, nextAt + beat * 0.7);
          const filt = ctx.createBiquadFilter();
          filt.type = 'lowpass'; filt.frequency.value = 2400;
          o.connect(g).connect(filt).connect(master);
          o.start(nextAt); o.stop(nextAt + beat);
        }
        nextAt += beat;
        bar++;
      }
      selosTimer = setTimeout(schedule, 250);
    }
    schedule();
  } else {
    clearTimeout(selosTimer);
  }
  return selosOn;
}

// ------------------------------------------------------------ footsteps --
let lastStep = 0;
export function footstep(onWood) {
  if (!ctx) return;
  const now = ctx.currentTime;
  if (now - lastStep < 0.05) return;
  lastStep = now;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(0.15);
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = onWood ? 900 : 400;
  const g = ctx.createGain();
  g.gain.setValueAtTime(onWood ? 0.10 : 0.07, now);
  g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
  src.connect(f).connect(g).connect(master);
  src.start(now);
  if (onWood) {
    // knock
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(190 + Math.random() * 40, now);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.05, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    o.connect(og).connect(master);
    o.start(now); o.stop(now + 0.1);
  }
}

export function jumpSound() {
  if (!ctx) return;
  const now = ctx.currentTime;
  const o = ctx.createOscillator();
  o.frequency.setValueAtTime(220, now);
  o.frequency.linearRampToValueAtTime(330, now + 0.08);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.04, now);
  g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
  o.connect(g).connect(master);
  o.start(now); o.stop(now + 0.15);
}

export function isLutePlaying() { return lutePlaying; }
export function isSelosOn() { return selosOn; }
