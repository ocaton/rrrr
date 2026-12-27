// Every sound is made on the spot, nothing is downloaded: the bike, the town around you, and the music.
const vol = { ride: 0.8, town: 0.7, music: 0.3 }, LOUD = { ride: 0.95, town: 0.9, music: 0.8 };
const MASTER = 2.4; // the limiter after it catches the peaks
let ctx, out, bus = {}, echo, n = {}, muted = false, hushed = false, made = null;

// ---------- Raw material, worked out once ----------
const buffer = (secs, rate, fill) => { const b = ctx.createBuffer(1, Math.round(secs * rate), rate); fill(b.getChannelData(0), rate); return b; };
/** Make the ends of a loop meet. */
const seam = (d, k = 900) => { for (let i = 0; i < k; i++) { const t = i / k; d[d.length - k + i] = d[d.length - k + i] * (1 - t) + d[i] * t; } d.copyWithin(0, k); };
function prepare() {
  const R = Math.random;
  const white = buffer(2.5, ctx.sampleRate, (d) => { for (let i = 0; i < d.length; i++) d[i] = R() * 2 - 1; });
  // Gravel: thousands of small separate knocks rather than a hiss
  const grit = buffer(3, 32000, (d, sr) => { for (let k = 0; k < 2600; k++) { const at = (R() * (d.length - 600)) | 0, f = 700 + R() * 3600, a = (0.15 + R() ** 3) * 0.6, len = 60 + R() * 420; for (let i = 0; i < len; i++) d[at + i] += Math.sin((i / sr) * f * 6.283) * a * Math.exp(-i / (len * 0.22)) * (R() * 0.6 + 0.4); } });
  // The freewheel at four paces, so that the clicks get closer together without changing pitch
  const hubs = [14, 28, 56, 112].map((rate) => buffer(1, 32000, (d, sr) => { for (let k = 0; k < rate; k++) { const at = ((k + (R() - 0.5) * 0.06 + 0.1) / rate) * sr | 0, a = 0.75 + R() * 0.25; for (let i = 0; i < 170 && at + i < d.length; i++) d[at + i] += (Math.sin(i * 0.72) * 0.6 + Math.sin(i * 1.13) * 0.35 + (R() - 0.5) * 0.5) * a * Math.exp(-i / 26); } }));
  // A crowd: a dozen voices murmuring over each other, too many to follow any one
  const crowd = buffer(6, 16000, (d, sr) => {
    for (let v = 0; v < 13; v++) {
      const f0 = v % 2 ? 105 + R() * 45 : 185 + R() * 60; let ph = R(), s1 = 0, s2 = 0, q1 = 0, q2 = 0, left = 0, f1 = 500, f2 = 1500, amp = 0, goal = 0, pitch = f0;
      for (let i = 0; i < d.length; i++) {
        if (left-- <= 0) { left = sr * (0.09 + R() * 0.16); goal = R() < 0.24 ? 0 : 0.4 + R() * 0.6; f1 = 300 + R() * 520; f2 = 950 + R() * 1300; pitch = f0 * (0.86 + R() * 0.34); }
        amp += (goal - amp) * 0.0018; ph += pitch / sr; if (ph > 1) ph -= 1;
        const x = (ph < 0.12 ? 1 : -0.12) + (R() - 0.5) * 0.14, w1 = (6.283 * f1) / sr, w2 = (6.283 * f2) / sr;
        s1 += w1 * q1; q1 += w1 * (x - s1 - q1 * 0.16); s2 += w2 * q2; q2 += w2 * (x - s2 - q2 * 0.14);
        d[i] += (q1 * 0.6 + q2 * 0.32) * amp * 0.055;
      }
    }
    seam(d, 1600);
  });
  const crickets = buffer(4, 24000, (d, sr) => { for (const [f, r, p] of [[4300, 3.1, 0], [4720, 2.6, 0.4], [3950, 3.7, 0.7]]) for (let i = 0; i < d.length; i++) { const t = i / sr, c = (t * r + p) % 1, on = c < 0.42 ? Math.sin(c / 0.42 * Math.PI) : 0; d[i] += Math.sin(t * f * 6.283) * on * (0.5 + 0.5 * Math.sin(t * 6.283 * 46)) * 0.2; } seam(d); });
  // A plucked string for each note of the tune (Karplus and Strong's trick: a burst of noise going round a short loop)
  const pluck = (f, bright = 0.5) => buffer(1.9, 32000, (d, sr) => { const len = sr / f, N = Math.floor(len), frac = len - N, line = Float32Array.from({ length: N + 1 }, () => R() * 2 - 1); let k = 0, last = 0; for (let i = 0; i < d.length; i++) { const a = line[k], b = line[(k + 1) % (N + 1)], y = a * (1 - frac) + b * frac; const s = (y * bright + last * (1 - bright)) * 0.9965; last = y; line[k] = s; k = (k + 1) % (N + 1); d[i] = y * Math.min(1, i / 40) * Math.min(1, (d.length - i) / 4000); } });
  const hall = ctx.createBuffer(2, ctx.sampleRate * 1.9, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = hall.getChannelData(c); let low = 0; for (let i = 0; i < d.length; i++) { const t = i / d.length; low += ((R() * 2 - 1) - low) * (0.75 - t * 0.6); d[i] = low * (1 - t) ** 3.2; } }
  return { white, grit, hubs, crowd, crickets, hall, strings: NOTES.map((f) => pluck(f)), bass: BASS.map((f) => pluck(f, 0.62)) };
}

// ---------- Building blocks ----------
const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
const filter = (type, f, q = 0.7) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
/** A looping buffer through a filter, silent until its level is raised. */
function loop(buf, type, f, q, to, rate = 1) {
  const s = ctx.createBufferSource(), fl = filter(type, f, q), g = gain(0, to);
  s.buffer = buf; s.loop = true; s.playbackRate.value = rate; s.connect(fl).connect(g); s.start(0, Math.random() * buf.duration * 0.9);
  return { s, f: fl.frequency, g: g.gain };
}
/** One burst of a buffer. */
function hit(buf, { at = 0, vol: v = 0.2, len = 0.3, type = 'lowpass', f = 900, to = f, q = 0.7, rate = 1, pan = 0, dest = bus.ride, wet = 0 }) {
  const t = ctx.currentTime + at, s = ctx.createBufferSource(), fl = filter(type, f, q), g = gain(0), p = ctx.createStereoPanner();
  s.buffer = buf; s.playbackRate.value = rate; p.pan.value = pan;
  fl.frequency.setValueAtTime(f, t); if (to !== f) fl.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0006, t + len);
  s.connect(fl).connect(g).connect(p).connect(dest); if (wet) p.connect(gain(wet, echo));
  s.start(t, Math.random() * Math.max(0, buf.duration - len - 0.1)); s.stop(t + len + 0.02);
}
/** One note that swells and dies away. `slide` is the pitch it ends on. */
function tone(f, { at = 0, vol: v = 0.1, up = 0.005, len = 0.4, type = 'sine', slide = f, pan = 0, dest = bus.ride, wet = 0, wobble = 0 }) {
  const t = Math.max(0, ctx.currentTime + at), o = ctx.createOscillator(), g = gain(0), p = ctx.createStereoPanner();
  o.type = type; o.frequency.setValueAtTime(f, t); if (slide !== f) o.frequency.exponentialRampToValueAtTime(slide, t + len);
  if (wobble) { const l = ctx.createOscillator(), lg = gain(0, o.frequency); l.frequency.value = 5.3; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(f * wobble, t + Math.min(len, 0.5)); l.connect(lg); l.start(t); l.stop(t + len + 0.05); }
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + up); g.gain.exponentialRampToValueAtTime(0.0005, t + len); p.pan.value = pan;
  o.connect(g).connect(p).connect(dest); if (wet) p.connect(gain(wet, echo));
  o.start(t); o.stop(t + len + 0.05);
}

// ---------- Setting up ----------
/** Browsers only allow sound after a tap or a key press, so this waits to be called from one. */
export function startAudio(given) {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume?.(); return; }
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!given?.sampleRate && !Audio) return;
  ctx = given?.sampleRate ? given : new Audio();
  const limit = ctx.createDynamicsCompressor(); limit.threshold.value = -12; limit.knee.value = 10; limit.ratio.value = 12; limit.attack.value = 0.004; limit.release.value = 0.18;
  out = gain(muted ? 0 : MASTER); out.connect(limit).connect(ctx.destination);
  for (const k in vol) bus[k] = gain(level(k), out);
  made = prepare();
  echo = ctx.createConvolver(); echo.buffer = made.hall; echo.connect(gain(0.5, out));
  // The bike
  n.tyre = loop(made.white, 'bandpass', 700, 0.6, bus.ride); n.grit = loop(made.grit, 'highpass', 300, 0.5, bus.ride); n.rumble = loop(made.white, 'lowpass', 170, 0.9, bus.ride);
  n.skid = loop(made.white, 'bandpass', 1500, 2.4, bus.ride); n.wind = loop(made.white, 'lowpass', 420, 0.5, bus.ride); n.whistle = loop(made.white, 'bandpass', 1100, 1.6, bus.ride);
  n.chain = loop(made.white, 'bandpass', 2300, 2.2, bus.ride); n.pads = loop(made.white, 'bandpass', 3100, 1.4, bus.ride);
  n.hubs = made.hubs.map((b) => loop(b, 'highpass', 900, 0.5, bus.ride));
  const sq = ctx.createOscillator(), sf = filter('bandpass', 1900, 9); sq.type = 'sawtooth'; sq.frequency.value = 940; n.squeal = gain(0, bus.ride); sq.connect(sf).connect(n.squeal); sq.start(); n.squealer = sq.frequency;
  // The town
  n.crowd = loop(made.crowd, 'lowpass', 2600, 0.3, bus.town); n.crowd2 = loop(made.crowd, 'lowpass', 1500, 0.3, bus.town, 0.93); n.leaves = loop(made.white, 'bandpass', 900, 0.4, bus.town); n.night = loop(made.crickets, 'highpass', 1500, 0.4, bus.town); n.city = loop(made.white, 'lowpass', 130, 0.5, bus.town);
  n.cars = [0, 1, 2].map(() => { const o = ctx.createOscillator(), o2 = ctx.createOscillator(), f = filter('lowpass', 380, 1.2), g = gain(0), p = ctx.createStereoPanner(); o.type = 'sawtooth'; o2.type = 'square'; o.connect(f); o2.connect(gain(0.4, f)); f.connect(g).connect(p).connect(bus.town); o.start(); o2.start(); return { o: o.frequency, o2: o2.frequency, g: g.gain, p: p.pan, f: f.frequency }; });
  if (!given?.sampleRate) setInterval(() => { if (ctx.state === 'running') musicTo(ctx.currentTime + 0.45); }, 150);
}
const level = (k) => vol[k] ** 1.6 * LOUD[k] * (hushed && k === 'ride' ? 0 : 1);
const glide = (p, v, t = 0.05) => p.setTargetAtTime(v, ctx.currentTime, t);
export function setMuted(m) { muted = m; if (ctx) glide(out.gain, m ? 0 : MASTER, 0.03); }
/** `which` is ride, town or music; `v` runs from 0 to 1. */
export function setVolume(which, v) { vol[which] = v; if (ctx) glide(bus[which].gain, level(which), 0.04); }
/** Quieten the bike while a menu is open. */
export function hush(on) { hushed = on; if (ctx) { glide(bus.ride.gain, level('ride'), 0.08); glide(bus.town.gain, level('town') * (on ? 0.45 : 1), 0.3); } }

// ---------- The bike ----------
// What each kind of ground sounds like: [pitch of the hiss, hiss, gravel, low rumble]
const GROUND = { trail: [900, 0.05, 0.5, 0.22], path: [800, 0.06, 0.3, 0.18], steps: [500, 0.05, 0.04, 0.3], footway: [620, 0.09, 0.03, 0.14], pedestrian: [560, 0.1, 0.02, 0.15], service: [800, 0.09, 0.09, 0.1], plank: [420, 0.05, 0.02, 0.2], roof: [700, 0.09, 0.05, 0.14] }, ROAD = [760, 0.1, 0.015, 0.05], GRASS = [600, 0.12, 0.12, 0.16];
let stair = 0, last = 0;
export function rideSound({ speed: v, gas, brake = 0, slide, air, ground, onRoad = true, hub = 1, crank = 0 }) {
  if (!ctx) return;
  const t = ctx.currentTime, dt = Math.min(0.1, t - last); last = t;
  const [pitch, hiss, gravel, low] = GROUND[ground] ?? (onRoad ? ROAD : GRASS), k = Math.min(1.25, v / 12), roll = air ? 0 : k;
  glide(n.tyre.f, pitch * (0.7 + k * 0.7)); glide(n.tyre.g, hiss * roll * 0.95); glide(n.grit.g, gravel * 0.6 * roll ** 0.7); glide(n.grit.s.playbackRate, 0.75 + k * 0.5); glide(n.rumble.g, low * roll * 1.7, 0.03);
  // Clicking when you coast. Two neighbouring loops share the work so the pace changes smoothly.
  const rate = Math.max(6, v * 9.5), coast = gas && !air ? 0.06 : Math.min(1, v / 3), at = Math.max(0, Math.min(3, Math.log2(rate / 14)));
  n.hubs.forEach((h, i) => { const near = Math.max(0, 1 - Math.abs(at - i)); glide(h.g, near * coast * 0.13 * hub, 0.03); if (near) glide(h.s.playbackRate, rate / (14 * 2 ** i), 0.03); });
  glide(n.chain.g, gas && !air ? (0.018 + 0.016 * Math.abs(Math.sin(crank))) * Math.min(1, v / 3 + 0.3) : 0, 0.02);
  glide(n.pads.g, brake && !air ? Math.min(0.05, v * 0.006) : 0, 0.04);
  glide(n.squeal.gain, brake > 0.5 && !air && v > 1.5 && v < 6 ? 0.012 * hub : 0, 0.09); glide(n.squealer, 900 + v * 16);
  glide(n.skid.g, air ? 0 : Math.min(0.17, Math.max(0, slide - 1.6) * 0.055), 0.04); glide(n.skid.f, gravel > 0.1 ? 900 : 1700);
  glide(n.wind.g, Math.min(0.26, v * v * 0.0007) * (air ? 1.3 : 1), 0.1); glide(n.wind.f, 260 + v * 42, 0.1); glide(n.whistle.g, Math.min(0.05, Math.max(0, v - 9) ** 2 * 0.0006), 0.15); glide(n.whistle.f, 800 + v * 45, 0.2);
  if (ground === 'plank' && !air && v > 1.2) { stair += Math.min(v / 0.6, 12) * dt; if (stair > 1) { stair = 0; tone(150 + Math.random() * 60, { vol: 0.055, len: 0.07, slide: 90 }); hit(made.white, { vol: 0.045, len: 0.04, f: 700, to: 260 }); } } // boards rattle
  else if (ground === 'steps' && !air && v > 1.2) { stair += Math.min(v / 0.42, 13) * dt; if (stair > 1) { stair = 0; hit(made.white, { vol: 0.13 + Math.min(0.16, v * 0.013), len: 0.07, f: 950, to: 160, rate: 0.8 + Math.random() * 0.3 }); tone(118 + Math.random() * 24, { vol: 0.09, len: 0.06, slide: 62 }); } } else stair = 0.8;
}
/** Something breaking. `v` is how loud, for things further off. */
export function smash(how, v = 1, pan = 0) {
  if (!ctx) return;
  const o = { pan, wet: 0.12 }, r = Math.random;
  if (how === 'glass') { hit(made.white, { ...o, vol: 0.34 * v, len: 0.16, type: 'highpass', f: 3200 }); for (let i = 0; i < 11; i++) tone(2300 + r() * 4200, { ...o, at: 0.02 + r() * r() * 0.6, vol: 0.05 * v, len: 0.08 + r() * 0.2, pan: pan + r() * 0.5 - 0.25 }); }
  else if (how === 'wood') { for (let i = 0; i < 5; i++) { const at = i * 0.035 + r() * 0.03; hit(made.grit, { ...o, at, vol: (1.3 / (i + 1)) * v, len: 0.13, type: 'bandpass', f: 900 + r() * 900, to: 400, q: 1.1 }); tone(230 + r() * 190, { ...o, at, vol: (0.42 / (i + 1)) * v, len: 0.08, slide: 120, type: 'triangle' }); } }
  else if (how === 'card') { hit(made.white, { ...o, vol: 1.1 * v, len: 0.18, type: 'bandpass', f: 480, to: 260, q: 0.8 }); tone(130, { ...o, vol: 0.42 * v, len: 0.12, slide: 70 }); }
  else if (how === 'pot') { hit(made.grit, { ...o, vol: 1.6 * v, len: 0.2, type: 'bandpass', f: 1700, to: 800, q: 0.9 }); for (let i = 0; i < 5; i++) tone(850 + r() * 1100, { ...o, at: r() * 0.22, vol: 0.12 * v, len: 0.06, type: 'triangle' }); }
  else if (how === 'metal') for (let i = 0; i < 4; i++) { const f = 420 + r() * 420, at = i * 0.07 + r() * 0.04; for (const m of [1, 2.76, 5.4]) tone(f * m, { ...o, at, vol: (0.11 / m / (i * 0.5 + 1)) * v, len: 0.35 / m + 0.06 }); }
  else if (how === 'plastic') { tone(165, { ...o, vol: 0.42 * v, len: 0.22, slide: 78 }); hit(made.white, { ...o, vol: 0.25 * v, len: 0.1, f: 900, to: 300 }); tone(120, { ...o, at: 0.24, vol: 0.16 * v, len: 0.14, slide: 70 }); }
  else hit(made.white, { ...o, vol: 0.6 * v, len: 0.3, type: 'bandpass', f: 700, to: 1700, q: 0.7 }); // cloth
}
/** A knock, bump or landing. */
export function thud(force) {
  if (!ctx) return;
  const v = Math.min(1.5, 0.08 + force * 0.11);
  hit(made.white, { vol: v * 0.8, len: 0.14 + force * 0.012, f: 1500, to: 110 }); tone(105, { vol: v, len: 0.2, slide: 42 });
  if (force > 3) for (const f of [410, 673, 1180]) tone(f * (0.95 + Math.random() * 0.1), { vol: v * 0.05, len: 0.13, type: 'triangle', at: 0.015 }); // the bike rattles
}
export function crashSound() { if (!ctx) return; thud(11); for (let i = 0; i < 6; i++) { const at = 0.05 + i * 0.09 + Math.random() * 0.05; hit(made.grit, { at, vol: 0.9 / (i + 1), len: 0.22, type: 'bandpass', f: 1500, q: 0.6 }); tone(300 + Math.random() * 900, { at, vol: 0.11 / (i + 1), len: 0.16, type: 'triangle' }); } }
/** Pushing off the ground, and the rush of a trick. */
export function hopSound() { if (ctx) { hit(made.white, { vol: 0.16, len: 0.16, type: 'bandpass', f: 500, to: 1500, q: 1 }); tone(90, { vol: 0.16, len: 0.12, slide: 150 }); } }
export function whoosh() { if (ctx) hit(made.white, { vol: 0.3, len: 0.5, type: 'bandpass', f: 420, to: 2100, q: 1.3 }); }
/** The bell: one clear ding-ding, or the long trill of an old town bike. */
export function bell(old) {
  if (!ctx) return;
  const ding = (at, f, v, len) => { for (const [r, a] of [[1, 1], [2.05, 0.45], [2.71, 0.28], [4.2, 0.12]]) tone(f * r, { at, vol: v * a, len: len / (0.7 + r * 0.3), up: 0.002, wet: 0.2 }); };
  if (old) for (let i = 0; i < 14; i++) ding(i * 0.052 + (i > 6 ? 0.16 : 0), i % 2 ? 1720 : 1780, 0.09, 0.45); else for (const at of [0, 0.17]) ding(at, 2093, 0.12, 1);
}
/** A little run of notes for tricks, gates and finds. */
export function chime(notes, v = 0.1) { if (ctx) notes.forEach((f, i) => { tone(f, { at: i * 0.09, vol: v, len: 0.7, type: 'triangle', wet: 0.3 }); tone(f * 2, { at: i * 0.09, vol: v * 0.3, len: 0.4 }); }); }
export const clickSound = () => { if (ctx) tone(620, { vol: 0.03, len: 0.05, slide: 480, type: 'triangle', dest: out }); };

// ---------- The town ----------
export function honk(distance, pan = 0) {
  if (!ctx || distance > 75) return;
  const v = 0.075 * (1 - distance / 75) ** 1.4, f = [392, 415, 440, 466][(Math.random() * 4) | 0];
  for (const [at, len] of Math.random() < 0.6 ? [[0, 0.12], [0.19, 0.3]] : [[0, 0.42]]) for (const r of [1, 1.26]) { const t = ctx.currentTime + at, o = ctx.createOscillator(), g = gain(0), fl = filter('lowpass', 2600), p = ctx.createStereoPanner(); o.type = 'sawtooth'; o.frequency.value = f * r; p.pan.value = pan; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.015); g.gain.setValueAtTime(v, t + len - 0.03); g.gain.linearRampToValueAtTime(0.0001, t + len); o.connect(fl).connect(g).connect(p).connect(bus.town); p.connect(gain(0.35, echo)); o.start(t); o.stop(t + len); }
}
const wait = { bird: 2, gong: 6 };
function bird() {
  const pan = Math.random() * 1.6 - 0.8, v = 0.018 + Math.random() * 0.03, o = { pan, dest: bus.town, wet: 0.35 }, kind = Math.random();
  if (kind < 0.22) { tone(700, { ...o, vol: v * 1.3, up: 0.04, len: 0.26, slide: 690 }); tone(555, { ...o, at: 0.36, vol: v * 1.3, up: 0.04, len: 0.38, slide: 545 }); } // a cuckoo across the valley
  else if (kind < 0.6) { const f = 2300 + Math.random() * 1300, k = 3 + ((Math.random() * 5) | 0); for (let i = 0; i < k; i++) tone(f * (1 + (i % 2) * 0.16), { ...o, at: i * 0.11, vol: v, up: 0.015, len: 0.09, slide: f * 1.25 }); }
  else { const f = 1700 + Math.random() * 900; tone(f, { ...o, vol: v, up: 0.05, len: 0.4, slide: f * 1.5, wobble: 0.01 }); tone(f * 1.4, { ...o, at: 0.45, vol: v, up: 0.03, len: 0.25, slide: f * 1.05 }); }
}
/** A temple bell, and now and then the long low horns. */
function gong(near) {
  const v = 0.05 + near * 0.09, o = { dest: bus.town, wet: 0.7, pan: Math.random() - 0.5 };
  if (Math.random() < 0.62) for (const [r, a] of [[1, 1], [2.02, 0.5], [2.98, 0.35], [4.1, 0.2], [5.4, 0.12]]) tone(196 * r, { ...o, vol: v * a, len: 5.5 / r ** 0.6, up: 0.004 });
  else for (const [f, a] of [[62, 1], [93.5, 0.4], [124, 0.55], [187, 0.28], [249, 0.12]]) { tone(f, { ...o, vol: v * a * 0.9, up: 1.1, len: 4.6, wobble: 0.004 }); tone(f * 1.008, { ...o, vol: v * a * 0.6, up: 1.4, len: 4.4 }); }
}
/** `crowd`, `woods`, `road`, `temple` and `night` run from 0 to 1; `cars` lists what is close by. */
export function townSound(dt, { crowd = 0, woods = 0, road = 0, temple = 0, night = 0, cars = [] }) {
  if (!ctx) return;
  const awake = 1 - night * 0.7;
  glide(n.crowd.g, crowd * 0.62 * awake, 0.5); glide(n.crowd2.g, crowd * 0.45 * awake, 0.7); glide(n.leaves.g, (0.012 + woods * 0.05) * (0.75 + 0.25 * Math.sin(ctx.currentTime * 0.6)), 0.5); glide(n.night.g, night * (0.05 + woods * 0.16), 0.8); glide(n.city.g, 0.05 + road * 0.2, 0.8);
  n.cars.forEach((e, i) => { const c = cars[i], f = c ? (c.big ? 24 : 31) + c.v * 4.4 : 30; glide(e.g, c ? (0.17 * (1 + c.v * 0.05)) / (1 + (c.d / 6) ** 2) : 0, 0.08); if (c) { glide(e.p, c.pan, 0.08); glide(e.o, f, 0.12); glide(e.o2, f * 1.51, 0.12); glide(e.f, 210 + c.v * 40, 0.12); } });
  if ((wait.bird -= dt * (0.25 + woods)) < 0) { wait.bird = 1.5 + Math.random() * 5; if (night < 0.4) bird(); }
  if (temple > 0.05 && (wait.gong -= dt) < 0) { wait.gong = 9 + Math.random() * 11; gong(temple); }
}

// ---------- Music ----------
// Kept in the background: slow chords and the odd plucked string on five notes (D E F# A B).
const NOTES = [146.83, 164.81, 185, 220, 246.94, 293.66, 329.63, 369.99, 440, 493.88, 587.33, 659.26], BASS = [73.42, 82.41, 98, 110, 123.47];
const song = { mode: 'calm', next: 0, step: 0, rest: 0 };
/** 'calm' for menus and free riding, 'race' for something with more push. */
export function setMusic(mode) { if (song.mode !== mode) { song.mode = mode; song.step = 0; song.rest = 0; if (ctx) song.next = ctx.currentTime + 0.25; } }
function string(buf, at, v, pan = 0) { const t = Math.max(ctx.currentTime, at), s = ctx.createBufferSource(), g = gain(v), p = ctx.createStereoPanner(), f = filter('lowpass', 1500); s.buffer = buf; p.pan.value = pan; s.connect(f).connect(g).connect(p).connect(bus.music); p.connect(gain(0.3, echo)); s.start(t); }
/** Write out the music as far as time `until`: a soft chord now and then, a few quiet notes over it, and a lot of room. */
const CHORDS = [[0, 2, 3], [4, 0, 2], [2, 3, 5], [3, 1, 4]];
export function musicTo(until) {
  if (!ctx || !vol.music) return;
  if (song.next < ctx.currentTime - 0.5) song.next = ctx.currentTime + 0.1;
  const race = song.mode === 'race';
  while (song.next < until) {
    const t = song.next, at = Math.max(0, t - ctx.currentTime), chord = CHORDS[song.step % CHORDS.length], span = race ? 6.4 : 9;
    chord.forEach((k, i) => tone(NOTES[k], { at: at + i * 0.25, vol: 0.026, up: 2.4, len: span + 1.5, dest: bus.music, wet: 0.5, pan: (i - 1) * 0.4 }));
    tone(BASS[[0, 4, 2, 3][song.step % 4]], { at, vol: 0.05, up: 1.6, len: span + 1, dest: bus.music });
    for (let i = 0, n = 1 + ((Math.random() * 3) | 0); i < n; i++) string(made.strings[chord[(Math.random() * 3) | 0] + (Math.random() < 0.4 ? 5 : 0)], t + 1.2 + (i + Math.random() * 0.5) * (span / 4), 0.055, Math.random() * 0.8 - 0.4);
    if (race) for (let k = 0; k < 8; k++) tone(BASS[[0, 4, 2, 3][song.step % 4]], { at: at + k * 0.8, vol: k % 2 ? 0.02 : 0.035, up: 0.02, len: 0.5, dest: bus.music }); // a slow heartbeat, no drums
    song.step++; song.next += span;
  }
}
