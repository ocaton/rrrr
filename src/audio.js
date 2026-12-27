// Every sound is made on the spot: freewheel, tyres, bumps, bell, horns and wind.
let ctx, out, tyres, wind, rumble, hub, click, clickGain, muted = false;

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
  tyres = band('bandpass', 1500, 2.5);
  wind = band('lowpass', 500);
  rumble = band('lowpass', 260);
  // The freewheel: a bright hiss switched on and off by a square wave, one click per tooth
  hub = band('bandpass', 4200, 3);
  click = ctx.createOscillator(); click.type = 'square'; click.frequency.value = 10;
  clickGain = ctx.createGain(); clickGain.gain.value = 0;
  click.connect(clickGain).connect(hub.gain); click.start();
}
export function setMuted(m) { muted = m; if (ctx) out.gain.setTargetAtTime(m ? 0 : 0.6, ctx.currentTime, 0.03); }

export function rideSound({ speed, gas, slide, air, chatter }) {
  if (!ctx) return;
  const t = ctx.currentTime, coast = gas && !air ? 0 : Math.min(1, speed / 5);
  click.frequency.setTargetAtTime(6 + speed * 5, t, 0.05);
  hub.gain.setTargetAtTime(coast * 0.05, t, 0.05); clickGain.gain.setTargetAtTime(coast * 0.05, t, 0.05);
  rumble.gain.setTargetAtTime(air ? 0 : Math.min(0.5, speed * 0.014 + chatter * 0.4) * (chatter ? 0.65 + 0.35 * Math.sin(t * 60) : 1), t, 0.02);
  tyres.gain.setTargetAtTime(air ? 0 : Math.min(0.22, Math.max(0, slide - 1.6) * 0.06), t, 0.04);
  wind.gain.setTargetAtTime(Math.min(0.42, speed * speed * 0.0011), t, 0.1);
}
/** A little run of notes for tricks, gates and finds. */
export function chime(notes, vol = 0.09) {
  if (!ctx) return;
  notes.forEach((f, i) => {
    const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + i * 0.09;
    o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
    o.connect(g).connect(out); o.start(t); o.stop(t + 0.42);
  });
}
/** Ding ding. */
export function bell() {
  if (!ctx) return;
  for (const at of [0, 0.16]) for (const [f, v] of [[2093, 0.12], [4310, 0.05], [5620, 0.03]]) {
    const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at;
    o.frequency.value = f; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0008, t + 0.7);
    o.connect(g).connect(out); o.start(t); o.stop(t + 0.75);
  }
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
export function honk(distance) { if (ctx && distance < 60) { const v = 0.06 * (1 - distance / 60); beep(410, 0, 0.13, v); beep(410, 0.2, 0.3, v); } }
