import * as THREE from 'three';
import { bounds, buildings, eachStreet, ground, nearestStreet, places, pushFromWalls, ramps, sightline, surface, verts, ways } from './map.js';
import { cyclist } from './models.js';
import { Player } from './player.js';
import { createSky } from './sky.js';
import { People, Traffic } from './traffic.js';
import { buildTown } from './town.js';
import { LANDMARKS } from './landmarks.js';
import { RACES, Racing, clock, ordinal } from './race.js';
import { drawAtlas, drawRadar } from './radar.js';
import { BASICS, Coach } from './coach.js';
import { Trouble, fail, ready, stage } from './load.js';
import { Quality } from './quality.js';
import { Dust, kickUp } from './dust.js';
import { bell, chime, honk, rideSound, setMuted, startAudio, thud } from './audio.js';

const $ = (s) => document.querySelector(s), touch = matchMedia('(pointer: coarse)').matches;
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas: $('#view'), antialias: true, powerPreference: 'high-performance' }); } catch (e) {
  throw new Trouble('This game needs WebGL', 'This browser has it switched off, or the graphics chip is busy. Try another browser, or close other games.');
}
renderer.autoClear = false;
renderer.shadowMap.enabled = true;
await Promise.race([document.fonts.load('800 54px "Overpass Variable"'), new Promise((r) => setTimeout(r, 1500))]).catch(() => {});

// Best times and places found stay on this device
const saved = { best: {}, place: {}, found: [], learned: null };
try { Object.assign(saved, JSON.parse(localStorage.getItem('gangtok-downhill') ?? '{}')); } catch { /* a private window, or nothing saved */ }
const save = () => { try { localStorage.setItem('gangtok-downhill', JSON.stringify({ ...saved, found: [...found] })); } catch { /* fine, just not remembered */ } };
const found = new Set(saved.found);

const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62, 1, 0.25, 8000);
await stage('Raising the hills', 0.55);
const sky = createSky(scene), town = await buildTown(scene, stage);
await stage('Waking the town', 0.92);
const traffic = new Traffic(scene, touch ? 70 : 110), people = new People(scene, touch ? 130 : 210);
const model = cyclist(), player = new Player(model), racing = new Racing(scene, player), dust = new Dust(scene);
traffic.people = people;
scene.add(model.root);
const beam = new THREE.SpotLight('#ffe9c0', 0, 60, 0.5, 0.7, 1.1);
scene.add(beam, beam.target);

// Start on MG Marg, just up the street from Gandhi
const mall = ways.find((w) => w.n === 'Mahatma Gandhi Marg');
{
  const c = mall.v.map((i) => verts[i]), near = c.reduce((m, v, i) => (Math.hypot(v[0] + 181, v[1] + 154) < Math.hypot(c[m][0] + 181, c[m][1] + 154) ? i : m), 0), dir = near > c.length / 2 ? -1 : 1;
  const at = Math.min(c.length - 1, Math.max(0, near - dir * 4)), a = c[at], b = c[Math.min(c.length - 1, Math.max(0, at + dir * 2))], yaw = Math.atan2(b[0] - a[0], b[1] - a[1]);
  player.place({ x: a[0] + Math.cos(yaw) * 3.2, y: a[2], z: a[1] - Math.sin(yaw) * 3.2, yaw });
}

// ---------- Words on screen ----------
let shoutAge = 9;
function shout(text, small = '', kind = '') {
  const el = $('#shout');
  el.className = kind; el.innerHTML = '';
  el.append(Object.assign(document.createElement('strong'), { textContent: text }), Object.assign(document.createElement('span'), { textContent: small }));
  void el.offsetWidth; el.classList.add('on'); shoutAge = 0;
}
let cardAge = 99;
function showCard(l, fresh) {
  $('#card strong').textContent = l.name; $('#card p').textContent = l.fact;
  $('#card span').textContent = `${fresh ? 'New place' : 'Visited'}: ${found.size} of ${LANDMARKS.length} found`;
  $('#card').classList.add('on'); cardAge = 0;
}

// ---------- Controls ----------
const held = new Set(), keys = { KeyW: 'gas', ArrowUp: 'gas', KeyS: 'brake', ArrowDown: 'brake', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', Space: 'hop', ShiftLeft: 'sprint', ShiftRight: 'sprint' };
let playing = false, paused = false, view = 0, quiet = false, offer = null;
const actions = {
  view() { view = (view + 1) % 3; snap = true; },
  time() { sky.skip(); },
  reset() { player.reset(); snap = true; },
  mute() { quiet = !quiet; setMuted(quiet); $('[data-do=mute]').classList.toggle('off', quiet); },
  bell() { bell(); player.bell = 1.2; coach.note('bell'); },
  trick() {
    if (player.down) return;
    if (player.airborne) { player.startTrick(input); return; }
    const hit = racing.kick();
    if (hit) { shout(`${hit} is down`, 'Energy up', 'good'); player.energy = Math.min(1, player.energy + 0.3); thud(8); } else thud(1.5);
  },
  map() { if (paused) closePanel(); else openPanel(); },
  enter() { if (offer) begin(offer[0]); },
};
const shortcuts = { KeyC: 'view', KeyT: 'time', KeyR: 'reset', KeyN: 'mute', KeyB: 'bell', KeyH: 'bell', KeyE: 'trick', KeyF: 'trick', KeyM: 'map', Enter: 'enter' };
addEventListener('keydown', (e) => {
  if (!playing || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.code === 'Escape' || (paused && e.code === 'KeyM')) { if (!e.repeat) { e.preventDefault(); actions.map(); } return; }
  if (paused) return;
  if (keys[e.code]) { held.add(e.code); e.preventDefault(); } else if (shortcuts[e.code] && !e.repeat) { if (e.code === 'Enter' && e.target.closest?.('button')) return; actions[shortcuts[e.code]](); }
});
addEventListener('keyup', (e) => held.delete(e.code));
const letGo = () => { held.clear(); document.querySelectorAll('.held').forEach((b) => b.classList.remove('held')); };
addEventListener('blur', letGo);
document.addEventListener('visibilitychange', () => { letGo(); setMuted(quiet || document.hidden); });
addEventListener('contextmenu', (e) => { if (playing) e.preventDefault(); });
for (const b of document.querySelectorAll('[data-hold]')) {
  const id = `touch:${b.dataset.hold}`, up = () => { held.delete(id); b.classList.remove('held'); };
  keys[id] = b.dataset.hold;
  b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); held.add(id); b.classList.add('held'); });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, up);
}
for (const b of document.querySelectorAll('[data-tap]')) b.addEventListener('pointerdown', (e) => { e.preventDefault(); readInput(); actions[b.dataset.tap](); });
for (const b of document.querySelectorAll('[data-do]')) b.addEventListener('click', () => { actions[b.dataset.do](); b.blur(); });
const input = { gas: 0, brake: 0, steer: 0, hop: false, sprint: false };
let padWas = [];
function readInput() {
  const on = (n) => [...held].some((k) => keys[k] === n);
  const pad = navigator.getGamepads?.().find((p) => p?.connected);
  if (held.size) coach.pad = false; else if (pad?.buttons.some((b) => b.pressed)) coach.pad = true; // name the controls being used
  input.gas = Math.max(+on('gas'), pad?.buttons[7]?.value ?? 0);
  input.brake = Math.max(+on('brake'), pad?.buttons[6]?.value ?? 0);
  const x = pad?.axes[0] ?? 0;
  input.steer = +on('left') - +on('right') - (Math.abs(x) > 0.12 ? x : 0);
  input.hop = on('hop') || !!pad?.buttons[0]?.pressed;
  input.sprint = on('sprint') || !!pad?.buttons[5]?.pressed;
  if (pad) {
    const now = pad.buttons.map((b) => b.pressed), press = (i) => now[i] && !padWas[i];
    for (const [i, a] of [[2, 'trick'], [1, 'bell'], [3, 'view'], [8, 'map'], [9, 'enter']]) if (press(i)) actions[a]();
    padWas = now;
  }
}

// ---------- Starting, racing, travelling ----------
/** Learned moves are remembered. Anyone who has finished a race already knows the basics. */
const coach = new Coach($('#help'), saved.learned ?? (Object.keys(saved.best).length ? BASICS : []), touch, (l) => { saved.learned = l; save(); });
/** Is someone on foot just in front? */
const ahead = () => { const s = Math.sin(player.yaw), c = Math.cos(player.yaw), { x, y, z } = player.pos; return people.list.some((q) => { const f = (q.x - x) * s + (q.z - z) * c; return f > 4 && f < 16 && Math.abs((q.x - x) * c - (q.z - z) * s) < 2.5 && Math.abs(q.y - y) < 2; }); };
$('#lessons').addEventListener('click', () => { coach.again(); cardAge = 99; $('#card').classList.remove('on'); closePanel(); });
function play() {
  startAudio();
  playing = true; snap = true;
  document.body.classList.remove('menu');
  $('#menu').hidden = true; $('#hud').hidden = false;
  
}
function begin(race) {
  if (!playing) play();
  closePanel();
  racing.start(race); snap = true; $('#result').hidden = true;
  $('#card').classList.remove('on');
  $('#race').hidden = false; $('#race em').textContent = race.name;
}
function quitRace() { racing.quit(); $('#race').hidden = $('#result').hidden = true; }
$('#go').addEventListener('click', play);
$('#races').addEventListener('click', () => { play(); openPanel(); });
$('#offer').addEventListener('click', () => { if (offer) begin(offer[0]); });
$('#again').addEventListener('click', () => begin(racing.race));
$('#next').addEventListener('click', () => begin(RACES[(RACES.indexOf(racing.race) + 1) % RACES.length]));
$('#roam').addEventListener('click', quitRace);

/** What the big map is showing. */
const look = { x: 0, z: 0, zoom: 1 };
let toMap = null;
const raceList = $('#racelist'), placeList = $('#placelist');
function openPanel() {
  letGo(); paused = true; coach.note('map'); rideSound({ speed: 0, gas: 1, slide: 0, air: false, chatter: 0 });
  $('#panel').hidden = false;
  raceList.replaceChildren(...RACES.map((r) => {
    const b = document.createElement('button'); b.type = 'button';
    b.innerHTML = '<strong></strong><span></span><em></em>';
    b.children[0].textContent = r.name; b.children[1].textContent = `${r.about}. ${(r.length / 1000).toFixed(1)} km, ${r.drop} m down`;
    b.children[2].textContent = saved.best[r.id] ? `Best ${clock(saved.best[r.id])}, ${ordinal(saved.place[r.id])}` : 'Not ridden yet';
    b.addEventListener('click', () => begin(r));
    const show = (on) => () => { toMap = drawAtlas($('#atlas'), player, racing, found, look, on ? r : null); };
    b.addEventListener('pointerenter', show(true)); b.addEventListener('pointerleave', show(false)); b.addEventListener('focus', show(true)); b.addEventListener('blur', show(false));
    return b;
  }));
  placeList.replaceChildren(...LANDMARKS.map((l) => {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = l.name; b.classList.toggle('found', found.has(l.id));
    b.addEventListener('click', () => travel(l.x, l.z));
    return b;
  }));
  $('#tally').textContent = `${found.size} of ${LANDMARKS.length} found`;
  $('#leave').hidden = !racing.race;
  Object.assign(look, { x: player.pos.x, z: player.pos.z, zoom: 1 });
  toMap = drawAtlas($('#atlas'), player, racing, found, look);
  $('#close').focus({ preventScroll: true });
}
function closePanel() { paused = false; $('#panel').hidden = true; }
function travel(x, z) {
  quitRace();
  player.place(nearestStreet(x, z)); player.energy = Math.max(player.energy, 0.5);
  snap = true; closePanel();
}
$('#close').addEventListener('click', closePanel);
$('#leave').addEventListener('click', () => { quitRace(); closePanel(); });
{ // Drag to move the map, wheel or button to zoom, tap to ride from there
  const el = $('#atlas'), redraw = () => { toMap = drawAtlas(el, player, racing, found, look); };
  let held = null;
  const zoom = (to) => { look.zoom = Math.min(4, Math.max(look.least ?? 0.2, to)); redraw(); $('#zoom').textContent = look.zoom > (look.least ?? 0) * 1.05 ? 'Whole map' : 'Closer'; };
  el.addEventListener('pointerdown', (e) => { held = { x: e.clientX, y: e.clientY, mx: look.x, mz: look.z, moved: false }; el.setPointerCapture(e.pointerId); });
  el.addEventListener('pointermove', (e) => {
    if (!held) return;
    const dx = e.clientX - held.x, dy = e.clientY - held.y;
    if (!held.moved && Math.hypot(dx, dy) < 7) return;
    held.moved = true; look.x = held.mx - dx / look.k; look.z = held.mz - dy / look.k; redraw();
  });
  el.addEventListener('pointercancel', () => { held = null; });
  el.addEventListener('pointerup', (e) => {
    const tap = held && !held.moved; held = null;
    if (!tap) return;
    const [x, z] = toMap(e.clientX, e.clientY);
    if (x > bounds.x0 && x < bounds.x1 && z > bounds.z0 && z < bounds.z1) travel(x, z);
  });
  el.addEventListener('wheel', (e) => { e.preventDefault(); zoom(look.zoom * Math.exp(-e.deltaY * 0.0012)); }, { passive: false });
  $('#zoom').onclick = () => zoom(look.zoom > (look.least ?? 0) * 1.05 ? 0 : 1);
}

// ---------- Camera ----------
let snap = true, shake = 0;
const eye = new THREE.Vector3(), aim = new THREE.Vector3(), want = new THREE.Vector3(), mid = new THREE.Vector3();
const calm = matchMedia('(prefers-reduced-motion: reduce)');
let camYaw = 0;
function follow(dt, time) {
  if (!playing) { // Drift slowly over the town, looking towards Kangchenjunga
    const t = calm.matches ? 0 : time, a = 0.9 + Math.sin(t * 0.05) * 0.12, m = verts[mall.v[mall.v.length >> 1]], x = m[0] + Math.sin(a) * 175, z = m[1] + Math.cos(a) * 175;
    camera.position.set(x, Math.max(m[2] + 60, ground(x, z) + 30), z);
    const b = a + Math.PI + 0.42; // peaks sit to the right of the sign
    camera.lookAt(x + Math.sin(b) * 100, camera.position.y - 9, z + Math.cos(b) * 100);
    camera.fov = 58;
    camera.updateProjectionMatrix();
    return;
  }
  const thrown = player.down && player.fling && view < 2; // after a crash, watch the rider as well as the bike
  const p = thrown ? mid.lerpVectors(player.pos, player.fling, 0.6) : player.pos, sp = player.speed, back = player.vel.x * Math.sin(player.yaw) + player.vel.z * Math.cos(player.yaw) < -1.8;
  const [dist, high, ahead] = [[4.3, 2.15, 5], [8.5, 4.4, 6], [-0.1, 1.72, 12]][view];
  const goal = player.airborne && sp > 3 && view < 2 ? Math.atan2(player.vel.x, player.vel.z) : player.down ? camYaw : player.yaw + (back && view < 2 ? Math.PI : player.tip * 0.1), // look a little into the bend
     k = snap ? 1 : 1 - Math.exp(-(view === 2 ? 24 : 5) * dt);
  camYaw += Math.atan2(Math.sin(goal - camYaw), Math.cos(goal - camYaw)) * k;
  const s = Math.sin(camYaw), c = Math.cos(camYaw);
  let d = dist + (view < 2 ? sp * 0.05 : 0) + (thrown ? 1.6 : 0);
  if (view < 2) d *= Math.max(0.3, sightline(p.x, p.z, p.x - s * d, p.z - c * d, p.y + high));
  want.set(p.x - s * d, 0, p.z - c * d);
  const tilt = player.airborne ? 0 : Math.sin(-player.pitch) * d * (view === 2 ? 0 : 0.75);
  want.y = Math.max(p.y + high - tilt * (back ? -1 : 1), view === 2 ? -1e9 : ground(want.x, want.z) + 0.9);
  if (view < 2) eachStreet(want.x, want.z, 0.6, (w, h) => { if (h > want.y - 1.2 && h < want.y + 0.8) want.y = h + 1.2; });
  const kp = snap || view === 2 ? 1 : 1 - Math.exp(-13 * dt);
  eye.x += (want.x - eye.x) * kp; eye.z += (want.z - eye.z) * kp; eye.y += (want.y - eye.y) * (snap || view === 2 ? 1 : 1 - Math.exp(-7 * dt));
  aim.set(p.x + s * ahead, p.y + (view === 2 ? 1.5 : 1.2) + Math.sin(-player.pitch) * ahead * (back ? -1 : 1) * 0.8, p.z + c * ahead);
  camera.position.copy(eye);
  const rattle = shake + (player.chatter ?? 0) * 0.035;
  if (rattle > 0.004 && !calm.matches) { camera.position.x += (Math.random() - 0.5) * rattle; camera.position.y += (Math.random() - 0.5) * rattle; }
  shake *= Math.exp(-7 * dt);
  camera.lookAt(aim);
  // The horizon tips with you, and the view sinks when the springs do
  if (!calm.matches) { camera.rotateZ(player.lean * (view === 2 ? -0.55 : -0.16)); camera.position.y -= player.bob * (view === 2 ? 0.8 : 0.3); }
  else if (view === 2) camera.rotateZ(player.lean * -0.5);
  const fov = (innerWidth < innerHeight ? 76 : 64) + Math.min(20, sp * 0.8) + (player.sprinting ? 4 : 0);
  camera.fov += (fov - camera.fov) * (snap ? 1 : 1 - Math.exp(-4 * dt));
  camera.updateProjectionMatrix();
  model.root.visible = view !== 2;
  snap = false;
}

// ---------- Readouts ----------
const NAMES = { steps: 'Stairway', trail: 'Dirt trail', footway: 'Footpath', path: 'Footpath', service: 'Service lane', pedestrian: 'Pedestrian street', trunk: 'National Highway', primary: 'Main road', secondary: 'Main road' };
const spots = [...places.filter((p) => !['bank', 'travel_agency', 'taxi'].includes(p[1])).map((p) => [p[0], p[2], p[3], 20]), ...LANDMARKS.map((l) => [l.name, l.x, l.z, l.r]), ['VIP Colony', 520, -1075, 90]];
let lastPlace = '', placeAge = 9;
function drawText(dt) {
  $('#dial b').textContent = Math.round(player.speed * 3.6);
  $('#energy i').style.transform = `scaleX(${player.energy.toFixed(3)})`;
  const h = Math.floor(sky.hour), m = Math.floor((sky.hour % 1) * 6) * 10;
  $('#clock').textContent = `${h}:${String(m).padStart(2, '0')}, ${Math.round(player.pos.y + 1008)} m up`;
  if ((shoutAge += dt) > 1.6) $('#shout').classList.remove('on');
  if ((cardAge += dt) > 11) $('#card').classList.remove('on');
  if (racing.race && !racing.over) {
    $('#race b').textContent = ordinal(racing.place); $('#race span').textContent = clock(racing.time);
    $('#race i').style.transform = `scaleX(${racing.progress.toFixed(3)})`;
  }
  offer = racing.nearStart();
  $('#offer').hidden = !offer;
  if (offer) { $('#offer strong').textContent = `Race: ${offer[0].name}`; $('#offer span').textContent = `${(offer[0].length / 1000).toFixed(1)} km, ${offer[0].drop} m down`; }
  if ((!racing.race || racing.over) && !coach.starting) { // on a first ride, reading waits until you can pedal and steer
    const far = (l) => Math.hypot(l.x - player.pos.x, l.z - player.pos.z) / l.r, l = LANDMARKS.reduce((m, q) => (far(q) < far(m) ? q : m));
    if (lastCard && far(lastCard) > 1.8) lastCard = null;
    if (l !== lastCard && far(l) < (lastCard ? 0.6 : 1)) {
      lastCard = l;
      const fresh = !found.has(l.id); found.add(l.id);
      if (fresh) { save(); chime([523, 659, 784, 1047]); player.energy = 1; }
      showCard(l, fresh);
    }
  }
  placeAge += dt;
  if (placeAge < 0.6) return;
  const { x, z } = player.pos, w = player.way;
  let near = null, bd = 1e9;
  for (const l of spots) { const d = Math.hypot(l[1] - x, l[2] - z); if (d < l[3] && d < bd) { bd = d; near = l[0]; } }
  const road = player.edge ? 'Edge of the map' : w ? (w.n === 'Mahatma Gandhi Marg' ? 'MG Marg' : w.n) || NAMES[w.k] || 'Back street' : player.airborne ? lastPlace.split('|')[0] : 'Off the road';
  const text = `${road}|${near ?? ''}`;
  if (text === lastPlace) return;
  lastPlace = text; placeAge = 0;
  $('#place strong').textContent = road;
  $('#place span').textContent = near && near !== road ? near : '';
}
let lastCard = null;

function news() {
  for (const n of player.news) {
    if (n.crash) { shout({ wall: 'Crashed', trick: 'Landed too soon', fall: 'Too far down', tree: 'Hit a tree', nose: 'Nose first' }[n.crash], '', 'bad'); thud(12); shake = 0.6; }
    if (n.trick) coach.note('trick');
    if (n.hop) coach.note('hop');
    if (n.smooth && !player.down) coach.note('smooth');
    if (n.trick) { shout(n.trick, 'Energy up', 'good'); chime([784, 988]); }
    if (n.air > 0.6 && n.smooth && !player.down) { shout('Smooth landing', 'Speed kept', 'good'); player.energy = Math.min(1, player.energy + 0.08); }
    else if (n.air > 0.9 && !player.down) { shout('Big air', `${n.air.toFixed(1)} seconds`, 'good'); player.energy = Math.min(1, player.energy + 0.1); }
    if (n.hop) thud(1.2);
  }
  player.news.length = 0;
}
function raceNews(list) {
  for (const n of list) {
    if (n.count) { shout(String(n.count), n.count === 3 ? racing.race.about : ''); chime([392]); }
    if (n.go) { shout('Go!', '', 'good'); chime([784]); }
    if (n.gate) { shout('Halfway', `Now for ${racing.race.about.split(' to ').at(-1)}`, 'good'); chime([659, 880]); player.energy = 1; }
    if (n.cut) { shout('Short cut', `${n.cut} m saved`, 'good'); chime([659, 784, 988]); player.energy = Math.min(1, player.energy + 0.2); }
    if (n.shoved) thud(4);
    if (n.lost) shout('Going the long way', touch ? 'Tap Reset to go back' : 'Press R to go back');
    if (n.back) snap = true;
    if (n.finish) {
      const { place, time, cuts } = n.finish, id = racing.race.id, old = saved.best[id];
      saved.best[id] = Math.min(old ?? 1e9, time); saved.place[id] = Math.min(saved.place[id] ?? 9, place); save();
      $('#race').hidden = true; $('#result').hidden = false;
      $('#result h2').textContent = place === 1 ? 'You won' : `${ordinal(place)} of 6`;
      $('#result p').textContent = `${racing.race.name} in ${clock(time)}. ${!old ? 'First time down.' : time < old ? `${(old - time).toFixed(1)} s faster than your best.` : `Your best is ${clock(old)}.`}${cuts ? ` ${cuts} short cut${cuts > 1 ? 's' : ''} taken.` : ''}`;
      chime(place === 1 ? [523, 659, 784, 1047, 1319] : [523, 659, 784]);
      if (!touch) $('#next').focus({ preventScroll: true });
    }
  }
}

// ---------- Loop ----------
const quality = new Quality(Math.min(devicePixelRatio, touch ? 1.5 : 2), () => { const was = snap; resize(); snap = was; });
function resize() {
  renderer.setPixelRatio(quality.ratio);
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  snap = true;
  if (paused) toMap = drawAtlas($('#atlas'), player, racing, found, look);
}
addEventListener('resize', resize);
resize();

let before = performance.now(), time = 0, closeRest = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const raw = (now - before) / 1000, dt = Math.min(raw, 0.05);
  before = now;
  if (paused) return;
  time += dt;
  quality.frame(raw);

  if (playing) {
    readInput();
    player.bell = Math.max(0, (player.bell ?? 0) - dt);
    const ride = racing.over ? { gas: 0, brake: 1, steer: input.steer, hop: false, sprint: false } : input;
    player.update(dt, ride);
    if (racing.over && player.speed < 1) player.vel.multiplyScalar(0.8);
    raceNews(racing.update(dt, time));
    const bump = traffic.update(dt, player, (c) => honk(Math.hypot(c.x - player.pos.x, c.z - player.pos.z)));
    if (bump > 7.5) player.crash('wall');
    const hit = town.loose.hit(player.pos.x + Math.sin(player.yaw) * 0.7, player.pos.y, player.pos.z + Math.cos(player.yaw) * 0.7, 0.5, player.vel.x, player.vel.z);
    if (hit) { player.vel.multiplyScalar(Math.max(0.65, 1 - hit * 0.6)); thud(5); }
    news();
    const knock = Math.max(player.impact, bump ?? 0, player.landed * 0.55);
    if (knock > 2.5) { thud(knock); shake = Math.min(0.5, knock * 0.03); }
    if (player.close && time > closeRest) { closeRest = time + 1.5; player.energy = Math.min(1, player.energy + 0.06); }
    player.close = null;
    rideSound({ speed: player.speed, gas: input.gas, slide: player.slide, air: player.airborne, chatter: player.chatter ?? 0 });
    drawText(dt);
    coach.update(dt, { p: player, input, people: ahead, racing: !!racing.race, busy: (cardAge < 11 && !coach.starting) || !!offer || !!racing.over });
    drawRadar(player, racing, traffic, found, dt);
  } else { traffic.update(dt, player, () => {}); racing.update(dt, time); player.pose(dt, input); }
  people.update(dt, time, player, traffic);
  if (playing) kickUp(dust, player, dt);
  dust.update(dt, 1 - sky.night * 0.75, renderer.domElement.height * 0.9);
  town.loose.update(dt, player.pos.x, player.pos.z);
  sky.advance(playing ? dt : 0);
  follow(dt, time);
  sky.update(playing ? player.pos : aim.copy(camera.position).setY(camera.position.y - 80), time);
  town.update(time, camera.position);
  town.night(sky.night); traffic.night(sky.night);
  const p = player.pos, s = Math.sin(player.yaw), c = Math.cos(player.yaw);
  beam.intensity = sky.night * 90;
  beam.position.set(p.x + s * 1.1, p.y + 1.3, p.z + c * 1.1);
  beam.target.position.set(p.x + s * 14, p.y - 0.4 + Math.sin(-player.pitch) * 13, p.z + c * 14);
  renderer.clear();
  sky.render(renderer, camera);
  renderer.render(scene, camera);
}
// Prepare every material and draw once before offering the buttons, so the first ride doesn't start with a stall
await stage('Nearly there', 0.96);
follow(0, 0); sky.update(camera.position, 0); town.update(0, camera.position); town.night(0); traffic.night(0);
await Promise.race([renderer.compileAsync(scene, camera).catch(() => {}), new Promise((r) => setTimeout(r, 6000))]);
frame(performance.now());
$('#view').addEventListener('webglcontextlost', (e) => { e.preventDefault(); paused = true; setMuted(true); fail('The graphics stopped', 'Your best times are saved. Start again to carry on.'); });
ready();
if (import.meta.env.DEV || location.hash === '#debug') window.game = { THREE, coach, quality, RACES, LANDMARKS, racing, ramps, buildings, begin, travel, play, input, actions, surface, pushFromWalls, ground, eachStreet, nearestStreet, sky, loose: town.loose, player, traffic, people, camera, renderer, verts, ways, scene, setView: (v) => { view = v; snap = true; }, pause: (v) => { paused = v; } };
