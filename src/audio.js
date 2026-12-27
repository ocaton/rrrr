// Every sound is made on the spot: engine, tyres, bumps, horns and wind.
let ctx, out, engine, gain, filter, tyres, wind, muted = false;

function noise() {
  const b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const s = ctx.createBufferSource();
  s.buffer = b; s.loop = true;
  return s;
}
function band(type, f, q = 1) {
  const s = noise(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
  fl.type = type; fl.frequency.value = f; fl.Q.value = q; g.gain.value = 0;
  s.connect(fl).connect(g).connect(out);
  s.start();
  return g;
}
export function startAudio() {
  if (ctx) return ctx.resume();
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return;
  ctx = new Audio();
  out = ctx.createGain();
  out.gain.value = muted ? 0 : 0.6;
  const comp = ctx.createDynamicsCompressor();
  out.connect(comp).connect(ctx.destination);
  filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  gain = ctx.createGain();
  gain.gain.value = 0;
  engine = [['sawtooth', 1], ['square', 0.5], ['sawtooth', 2.02]].map(([type, ratio], i) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; g.gain.value = [0.5, 0.45, 0.14][i];
    o.connect(g).connect(filter);
    o.start();
    return { o, ratio };
  });
  filter.connect(gain).connect(out);
  tyres = band('bandpass', 1500, 2.5);
  wind = band('lowpass', 500);
}
export function setMuted(m) { muted = m; if (ctx) out.gain.setTargetAtTime(m ? 0 : 0.6, ctx.currentTime, 0.03); }

export function engineSound(speed, gas, bike, slide, air) {
  if (!ctx) return;
  const t = ctx.currentTime, gears = bike ? [0, 7, 13, 20, 27] : [0, 6, 11, 17, 24];
  let g = 0;
  while (g < gears.length - 1 && speed > gears[g + 1]) g++;
  const lo = gears[g], hi = gears[g + 1] ?? lo + 9, rev = (air ? 0.9 : g ? 0.42 : 0.12) + ((speed - lo) / (hi - lo)) * (g ? 0.5 : 0.8), f = (bike ? 34 : 46) + rev * (bike ? 62 : 88);
  for (const { o, ratio } of engine) o.frequency.setTargetAtTime(f * ratio, t, 0.05);
  filter.frequency.setTargetAtTime(220 + rev * 700 + gas * 700, t, 0.06);
  gain.gain.setTargetAtTime(0.09 + gas * 0.1 + rev * 0.04, t, 0.06);
  tyres.gain.setTargetAtTime(air ? 0 : Math.min(0.22, Math.max(0, slide - 2.2) * 0.05), t, 0.04);
  wind.gain.setTargetAtTime(Math.min(0.3, speed * speed * 0.00035), t, 0.1);
}
export function thud(force) {
  if (!ctx) return;
  const t = ctx.currentTime, s = noise(), f = ctx.createBiquadFilter(), g = ctx.createGain(), v = Math.min(0.9, force * 0.06);
  f.type = 'lowpass'; f.frequency.setValueAtTime(1400, t); f.frequency.exponentialRampToValueAtTime(90, t + 0.25);
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
  s.connect(f).connect(g).connect(out);
  s.start(t, Math.random()); s.stop(t + 0.35);
}
function beep(f, at, len, vol) {
  const g = ctx.createGain(), t = ctx.currentTime + at;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.012); g.gain.setValueAtTime(vol, t + len - 0.03); g.gain.linearRampToValueAtTime(0, t + len);
  for (const r of [1, 1.26]) { const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = f * r; o.connect(g); o.start(t); o.stop(t + len); }
  g.connect(out);
}
/** Your horn is one of those musical ones. */
export function horn() { if (ctx) [[392, 0], [523, 0.13], [659, 0.26], [523, 0.39], [784, 0.52]].forEach(([f, t], i) => beep(f, t, i === 4 ? 0.34 : 0.12, 0.07)); }
export function honk(distance) { if (ctx && distance < 60) { const v = 0.06 * (1 - distance / 60); beep(410, 0, 0.13, v); beep(410, 0.2, 0.3, v); } }
