import * as THREE from 'three';
import { bounds, buildings, buildingsAt, eachStreet, ground, insideBuilding, nearestStreet, places, pushFromWalls, ramps, sightline, surface, verts, ways } from './map.js';
import { cyclist } from './models.js';
import { BIKES, COLOURS, RIDE, TONES, bikeOf, scores, tidy } from './bikes.js';
import { CONTROLS, MOVES, bound, byKey, keyName, label, loadKeys, rebind, resetKeys } from './keys.js';
import { Lens } from './lens.js';
import { Player } from './player.js';
import { createSky } from './sky.js';
import { People, Traffic } from './traffic.js';
import { buildTown } from './town.js';
import { LANDMARKS } from './landmarks.js';
import { RACES, Racing, clock, ordinal } from './race.js';
import { drawAtlas, drawRadar } from './radar.js';
import { runs } from './roofs.js';
import { GOALS, Style, mark, reached } from './style.js';
import { BASICS, Coach } from './coach.js';
import { Trouble, fail, ready, stage } from './load.js';
import { Quality } from './quality.js';
import { Dust, kickUp } from './dust.js';
import { bell, chime, clickSound, crashSound, honk, hopSound, hush, rideSound, setMusic, setMuted, setVolume, smash, startAudio, thud, townSound, whoosh } from './audio.js';

const $ = (s) => document.querySelector(s), touch = matchMedia('(pointer: coarse)').matches;
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas: $('#view'), antialias: true, powerPreference: 'high-performance' }); } catch (e) {
  throw new Trouble('This game needs WebGL', 'This browser has it switched off, or the graphics chip is busy. Try another browser, or close other games.');
}
renderer.autoClear = false;
renderer.shadowMap.enabled = true;
await Promise.race([document.fonts.load('800 54px "Overpass Variable"'), new Promise((r) => setTimeout(r, 1500))]).catch(() => {});

// Best times and places found stay on this device
const saved = { best: {}, place: {}, found: [], learned: null, look: {}, set: {}, keys: {}, style: {}, tally: {} };
const USUAL = { sound: true, ride: 0.8, town: 0.7, music: 0.3, picture: 'auto', view: 0, shake: !matchMedia('(prefers-reduced-motion: reduce)').matches, pass: true };
try { Object.assign(saved, JSON.parse(localStorage.getItem('gangtok-downhill') ?? '{}')); } catch { /* a private window, or nothing saved */ }
const save = () => { try { localStorage.setItem('gangtok-downhill', JSON.stringify({ ...saved, found: [...found] })); } catch { /* fine, just not remembered */ } };
if (saved.set && !saved.set.soft) { if (saved.set.music === 0.5) delete saved.set.music; saved.set.soft = true; } // the music got quieter
const found = new Set(saved.found), set = { ...USUAL, ...saved.set };
saved.look = tidy(saved.look); saved.set = set; loadKeys(saved.keys);
for (const k of ['ride', 'town', 'music']) { set[k] = Math.min(1, Math.max(0, +set[k] || 0)); setVolume(k, set[k]); }
if (![0, 1, 2].includes(set.view)) set.view = 0;
if (!['auto', 'best', 'fast'].includes(set.picture)) set.picture = 'auto';

const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62, 1, 0.25, 8000);
await stage('Raising the hills', 0.55);
const sky = createSky(scene), town = await buildTown(scene, stage);
await stage('Waking the town', 0.92);
const traffic = new Traffic(scene, touch ? 70 : 110), people = new People(scene, touch ? 130 : 210);
let model = cyclist(saved.look);
const player = new Player(model, bikeOf(saved.look.bike).ride), racing = new Racing(scene, player), dust = new Dust(scene);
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
const held = new Set(), HOLDS = new Set(['gas', 'brake', 'left', 'right', 'hop', 'sprint', 'trick']);
let playing = false, paused = false, view = set.view, quiet = !set.sound, offer = null;
setMuted(quiet);
const actions = {
  view() { view = set.view = (view + 1) % 3; snap = true; save(); },
  time() { sky.skip(); },
  reset() { player.reset(); endChain(); snap = true; },
  mute() { quiet = !quiet; set.sound = !quiet; setMuted(quiet); save(); shout(quiet ? 'Sound off' : 'Sound on'); },
  menu() { if (!$('#panel').hidden) closePanel(); else if (paused) resume(); else openMenu(); },
  bell() { bell(saved.look.bike === 'roadster'); player.bell = 1.2; coach.note('bell'); },
  trick() {
    if (player.down) return;
    if (player.airborne) { if (player.startTrick(input)) whoosh(); return; }
    const hit = racing.kick();
    if (hit) { shout(`${hit} is down`, plus(style.add('kick', 'Kick', 300)), 'good'); player.energy = Math.min(1, player.energy + 0.3); thud(8); } else thud(1.5);
  },
  map() { if (!$('#panel').hidden) closePanel(); else if (!paused) openPanel(); },
  enter() { if (offer) begin(offer[0]); },
};
addEventListener('keydown', (e) => {
  if (listening) { hear(e); return; }
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.code === 'Escape' && !e.repeat) { if (!$('#menu').hidden && screen !== 'home') { e.preventDefault(); show('home'); return; } if (playing) { e.preventDefault(); actions.menu(); } return; }
  const what = byKey[e.code];
  if (!playing || !$('#menu').hidden) return;
  if (paused) { if (what === 'map' && !e.repeat) actions.map(); return; }
  if (e.code === 'Enter') { if (!e.repeat && !e.target.closest?.('button')) actions.enter(); return; }
  if (HOLDS.has(what)) { held.add(e.code); e.preventDefault(); if (what === 'trick' && !e.repeat) { readInput(); actions.trick(); } } else if (what && !e.repeat) actions[what]();
});
addEventListener('keyup', (e) => held.delete(e.code));
const letGo = () => { held.clear(); document.querySelectorAll('.held').forEach((b) => b.classList.remove('held')); };
addEventListener('blur', letGo);
document.addEventListener('visibilitychange', () => { letGo(); setMuted(quiet || document.hidden); });
addEventListener('contextmenu', (e) => { if (playing) e.preventDefault(); });
for (const b of document.querySelectorAll('[data-hold]')) {
  const id = `touch:${b.dataset.hold}`, up = () => { held.delete(id); b.classList.remove('held'); };
  byKey[id] = b.dataset.hold;
  b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); held.add(id); b.classList.add('held'); });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, up);
}
for (const b of document.querySelectorAll('[data-tap]')) b.addEventListener('pointerdown', (e) => { e.preventDefault(); readInput(); held.add(`touch:${b.dataset.tap}`); b.setPointerCapture(e.pointerId); b.classList.add('held'); actions[b.dataset.tap](); });
for (const b of document.querySelectorAll('[data-tap]')) { byKey[`touch:${b.dataset.tap}`] = b.dataset.tap; for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, () => { held.delete(`touch:${b.dataset.tap}`); b.classList.remove('held'); }); }
for (const b of document.querySelectorAll('[data-do]')) b.addEventListener('click', () => { actions[b.dataset.do](); b.blur(); });
const input = { gas: 0, brake: 0, steer: 0, hop: false, sprint: false, trick: false };
let padWas = [];
function readInput() {
  const on = (n) => [...held].some((k) => byKey[k] === n);
  const pad = navigator.getGamepads?.().find((p) => p?.connected);
  if (held.size) coach.pad = false; else if (pad?.buttons.some((b) => b.pressed)) coach.pad = true; // name the controls being used
  input.gas = Math.max(+on('gas'), pad?.buttons[7]?.value ?? 0);
  input.brake = Math.max(+on('brake'), pad?.buttons[6]?.value ?? 0);
  const x = pad?.axes[0] ?? 0;
  input.steer = +on('left') - +on('right') - (Math.abs(x) > 0.12 ? x : 0);
  input.hop = on('hop') || !!pad?.buttons[0]?.pressed;
  input.trick = on('trick') || !!pad?.buttons[2]?.pressed;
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
function play() {
  startAudio(); setMusic('calm');
  playing = true; resume();
  document.body.classList.remove('menu');
}
function begin(race) {
  if (!playing) play();
  coach.stop(); closePanel(); setMusic('race');
  style.reset(); endChain(); racing.start(race); snap = true; $('#result').hidden = true;
  $('#card').classList.remove('on');
  $('#race').hidden = false; $('#race em').textContent = race.name;
}
function quitRace() { endChain(); racing.quit(); setMusic('calm'); $('#race').hidden = $('#result').hidden = true; }
$('#go').addEventListener('click', () => { if (playing) resume(); else play(); });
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
  letGo(); paused = true; coach.note('map'); hush(true);
  $('#panel').hidden = false;
  raceList.replaceChildren(...RACES.map((r) => {
    const b = document.createElement('button'); b.type = 'button';
    b.innerHTML = '<strong></strong><span></span><em></em>';
    b.children[0].textContent = r.name; b.children[1].textContent = `${r.about}. ${(r.length / 1000).toFixed(1)} km, ${r.drop} m down`;
    b.children[2].textContent = saved.best[r.id] ? `Best ${clock(saved.best[r.id])}, ${ordinal(saved.place[r.id])}${saved.style[r.id] ? `, ${num(saved.style[r.id])} points` : ''}` : 'Not ridden yet';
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
function closePanel() { paused = false; hush(false); $('#panel').hidden = true; }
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

// ---------- The menu: riders and bikes, the tutorial, settings ----------
let screen = 'home', listening = null, turning = 0.6, dragging = null;
/** Open the menu over a ride, which waits. */
function openMenu() { letGo(); paused = true; hush(true); $('#hud').hidden = true; $('#menu').hidden = false; show('home'); }
function resume() { paused = false; snap = true; hush(false); $('#menu').hidden = true; $('#hud').hidden = false; }
function show(name) {
  const from = screen; screen = name; listening = null;
  for (const id of ['home', 'garage', 'howto', 'goals', 'settings']) $(`#${id}`).hidden = id !== name;
  $('#menu').dataset.screen = name; $(`#${name}`).scrollTop = 0;
  $('#go').textContent = playing ? 'Back to the ride' : 'Ride freely';
  $('#goalcount').textContent = `${reached(saved.tally)} of ${GOALS.length}`;
  if (name === 'goals') fillGoals(); else if (name === 'garage') fillGarage(); else if (name === 'howto') fillControls(); else if (name === 'settings') fillSettings();
  if (name !== 'home') { $(`#${name} .back`).focus({ preventScroll: true }); } else (from === 'home' ? $('#go') : $(`[data-open=${from}]`)).focus({ preventScroll: true });
}
for (const b of document.querySelectorAll('[data-open]')) b.addEventListener('click', () => show(b.dataset.open));
for (const b of document.querySelectorAll('.back')) b.addEventListener('click', () => show('home'));
$('#menu').addEventListener('click', (e) => { startAudio(); if (e.target.closest('button')) clickSound(); });

/** A row of choices where one is picked. Arrow keys move along it. */
function choices(el, list, now, choose, dress) {
  el.replaceChildren(...list.map(([name, value]) => {
    const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'radio');
    const on = value === now(); b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1; b.dataset.value = value;
    if (dress) dress(b, name, value); else b.textContent = name;
    b.addEventListener('click', () => { choose(value); for (const q of el.children) { const yes = q.dataset.value === String(now()); q.setAttribute('aria-checked', yes); q.tabIndex = yes ? 0 : -1; } });
    return b;
  }));
  if (!el.querySelector('[tabindex="0"]') && el.firstChild) el.firstChild.tabIndex = 0;
  el.onkeydown = (e) => {
    const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.code], all = [...el.children], i = all.indexOf(document.activeElement);
    if (!by || i < 0) return;
    e.preventDefault(); const next = all[(i + by + all.length) % all.length]; next.focus(); if (!next.disabled) next.click();
  };
}
/** Put on what was chosen. */
function wear() {
  model.dispose(); model = cyclist(saved.look); scene.add(model.root); player.model = model;
  player.ride = { ...RIDE, ...bikeOf(saved.look.bike).ride };
  player.pose(0, { gas: 0, brake: 0 }); save();
}
const swatch = (b, name, value) => { b.style.setProperty('--c', value); b.setAttribute('aria-label', name); b.title = name; };
function fillGarage() {
  const look = saved.look, locked = !!racing.race && !racing.over, pick = (k) => (v) => { look[k] = v; wear(); if (k === 'bike') tell(); };
  const tell = () => {
    const b = bikeOf(look.bike); $('#about').textContent = b.about;
    $('#scores').replaceChildren(...scores(b).flatMap(([name, v]) => { const dt = document.createElement('dt'), dd = document.createElement('dd'), i = document.createElement('i'); dt.textContent = name; i.style.width = `${Math.round(v * 100)}%`; dd.append(i); dd.setAttribute('aria-label', `${Math.round(v * 5)} out of 5`); return [dt, dd]; }));
  };
  choices($('#bikes'), BIKES.map((b) => [b.name, b.id]), () => look.bike, pick('bike'));
  for (const b of $('#bikes').children) b.disabled = locked;
  $('#nochange').hidden = !locked; tell();
  choices($('[data-look=body]'), [['Man', 'man'], ['Woman', 'woman']], () => look.body, pick('body'));
  for (const [k, list] of [['frame', COLOURS], ['shirt', COLOURS], ['skin', TONES]]) choices($(`[data-look=${k}]`), list, () => look[k], pick(k), swatch);
}
function fillControls() {
  const device = touch ? 'touch' : 'keys', dl = $('#controls');
  dl.replaceChildren(...Object.entries(CONTROLS).filter(([k]) => label(k, device)).flatMap(([k, c]) => {
    const dt = document.createElement('dt'), dd = document.createElement('dd');
    if (touch) dt.append(Object.assign(document.createElement('kbd'), { textContent: label(k, device) }));
    else { const b = Object.assign(document.createElement('button'), { type: 'button', textContent: keyName(bound[k]) }); b.dataset.bind = k; b.setAttribute('aria-label', `${c[0]}: ${keyName(bound[k])}. Change this key`); b.addEventListener('click', () => { if (listening) fillControls(); listening = k; const now = $(`[data-bind=${k}]`); now.textContent = 'Press a key'; now.classList.add('wait'); now.focus(); }); dt.append(b); }
    dd.append(Object.assign(document.createElement('strong'), { textContent: c[0] + (c[1] ? '. ' : '') }), c[1]);
    return [dt, dd];
  }));
  $('#moves').replaceChildren(...MOVES.flatMap(([name, keys]) => {
    const dt = document.createElement('dt'), dd = Object.assign(document.createElement('dd'), { textContent: name });
    keys.forEach((k, i) => dt.append(...(i ? [' + '] : []), Object.assign(document.createElement('kbd'), { textContent: label(k, device) })));
    return [dt, dd];
  }));
  $('#keyhelp').hidden = $('#resetkeys').hidden = touch;
  for (const el of document.querySelectorAll('[data-key]')) el.textContent = keyName(bound[el.dataset.key]);
}
function fillGoals() {
  const t = saved.tally;
  $('#bestchain').textContent = t.chain ? `Best chain so far: ${num(t.chain)}. Rooftop lines ridden: ${t.lines ?? 0} of ${runs.length}.` : `There are ${runs.length} rooftop lines to find. They are pink on the map.`;
  $('#goallist').replaceChildren(...GOALS.map((g) => {
    const li = document.createElement('li'), now = Math.min(g.at, Math.floor(t[g.what] ?? 0)), done = now >= g.at;
    li.classList.toggle('done', done);
    li.append(Object.assign(document.createElement('span'), { textContent: g.name }), Object.assign(document.createElement('b'), { textContent: done ? 'Done' : g.at > 1 ? `${num(now)} of ${num(g.at)}` : '' }));
    return li;
  }));
}
/** The next key pressed goes to the control being changed. */
function hear(e) {
  if (e.repeat) return;
  e.preventDefault(); e.stopPropagation();
  const k = listening; listening = null;
  if (e.code !== 'Escape') { rebind(k, e.code); saved.keys = { ...bound }; save(); }
  fillControls(); $(`[data-bind=${k}]`)?.focus();
}
$('#resetkeys').addEventListener('click', () => { resetKeys(); saved.keys = {}; save(); fillControls(); });
$('#practise').addEventListener('click', () => {
  if (!playing) play(); else resume();
  quitRace(); player.place(nearestStreet(...PRACTICE)); player.energy = 1; cardAge = 99; $('#card').classList.remove('on');
  coach.practise(() => { shout('That’s every move', 'Ride on, or open the map for a race', 'good'); chime([523, 659, 784, 1047]); });
});
const HOURS = [['Morning', 7.2], ['Midday', 11.5], ['Sunset', 17.3], ['Night', 21]];
function fillSettings() {
  $('#sound').checked = set.sound; $('#shaking').checked = set.shake; $('#passing').checked = set.pass;
  for (const el of document.querySelectorAll('[data-vol]')) { el.value = Math.round(set[el.dataset.vol] * 100); el.style.setProperty('--v', `${el.value}%`); }
  const about = () => { $('#picturehelp').textContent = { auto: 'Adjusts itself to keep the ride smooth.', best: 'Full sharpness and every effect. Needs a strong graphics card.', fast: 'Softer picture without effects. Easiest on the battery.' }[set.picture]; };
  choices($('[data-set=picture]'), [['Automatic', 'auto'], ['Best', 'best'], ['Fast', 'fast']], () => set.picture, (v) => { set.picture = v; quality.hold(v); save(); about(); }); about();
  choices($('[data-set=view]'), [['Near', 0], ['Far', 1], ['Rider’s eyes', 2]], () => view, (v) => { view = set.view = v; snap = true; save(); });
  let hour = HOURS.reduce((m, h) => (Math.abs(h[1] - sky.hour) < Math.abs(m[1] - sky.hour) ? h : m))[1];
  choices($('[data-set=hour]'), HOURS, () => hour, (v) => { hour = sky.hour = v; sky.goal = 0; });
}
$('#sound').addEventListener('change', (e) => { set.sound = e.target.checked; quiet = !set.sound; setMuted(quiet); save(); });
$('#shaking').addEventListener('change', (e) => { set.shake = e.target.checked; save(); });
$('#passing').addEventListener('change', (e) => { set.pass = e.target.checked; save(); });
for (const el of document.querySelectorAll('[data-vol]')) {
  el.addEventListener('input', () => { const k = el.dataset.vol; set[k] = el.value / 100; el.style.setProperty('--v', `${el.value}%`); setVolume(k, set[k]); save(); });
  el.addEventListener('change', () => { startAudio(); if (el.dataset.vol === 'ride') { hush(false); bell(saved.look.bike === 'roadster'); } else if (el.dataset.vol === 'town') honk(20); }); // hear what you set
}
{ // Turn the rider round by dragging
  const el = $('#menu');
  el.addEventListener('pointerdown', (e) => { if (screen === 'garage' && e.target === el) { dragging = { x: e.clientX, from: turning }; el.setPointerCapture(e.pointerId); } });
  el.addEventListener('pointermove', (e) => { if (dragging) turning = dragging.from - (e.clientX - dragging.x) * 0.011; });
  for (const t of ['pointerup', 'pointercancel']) el.addEventListener(t, () => { dragging = null; });
}
/** Behind the garage screen the camera circles the rider, who stands clear of the sign. */
function showroom(dt) {
  if (!dragging && !calm.matches) turning += dt * 0.32;
  const box = $('.board').getBoundingClientRect(), W = innerWidth, H = innerHeight, side = W - box.right > W * 0.3, x = side ? (box.right + W) / 2 : W / 2, y = side ? H * 0.5 : Math.max(70, box.top / 2), room = side ? Math.min(W - box.right, H * 0.95) : Math.min(W, box.top);
  const p = player.pos, a = player.yaw + turning, fov = 34, d = Math.min(14, (1.18 / Math.tan((fov * Math.PI) / 360)) * (H / Math.max(120, room))) * 1.02;
  const cx = p.x + Math.sin(a) * d, cz = p.z + Math.cos(a) * d;
  camera.fov = fov; camera.position.set(cx, Math.max(p.y + 1.25, ground(cx, cz) + 0.4), cz); camera.lookAt(p.x, p.y + 0.86, p.z);
  camera.setViewOffset(W, H, W / 2 - x, H / 2 - y, W, H);
  model.root.visible = true;
}

// ---------- Riding with style ----------
const style = new Style(), num = (n) => Math.round(n).toLocaleString('en'), plus = (n) => `+${num(n)}`;
/** Note a number a goal may be waiting for. */
function tell(what, value) {
  const hit = mark(saved.tally, what, value);
  for (const g of hit) { if (racing.over) $('#points').append(` Goal reached: ${g.name.toLowerCase()}.`); else shout('Goal reached', g.name, 'good'); chime([523, 659, 784, 1047, 1319]); player.energy = 1; }
  if (hit.length) save();
}
const more = (what, n = 1) => tell(what, (saved.tally[what] ?? 0) + n);
function endChain() { style.clear(); player.flow = 0; line = roof = null; }
function banked(got) {
  if (!got) return;
  player.energy = Math.min(1, player.energy + got.points / 6000);
  const best = got.points > (saved.tally.chain ?? 0);
  if (got.points >= 400) { shout(num(got.points), best && got.points > 1000 ? 'Best chain yet' : 'Chain banked', 'good'); chime([659, 784, 988]); coach.note('bank'); }
  tell('chain', got.points); tell('drop', Math.floor(got.metres));
  save();
}
let roof = null, leapt = false, line = null, grounded = 0;
/** Follows you over the rooftops: new roofs, gaps jumped, and lines ridden from end to end. */
function rooftops(dt) {
  const p = player.pos, k = player.way?.k;
  if (player.airborne) { if (player.airTime > 0.3) leapt = true; return; }
  if (k === 'roof') {
    grounded = 0;
    const b = buildingsAt(p.x, p.z).find((q) => q.roof && Math.abs(q.top - p.y) < 3.8 && insideBuilding(q, p.x, p.z));
    if (b && b !== roof) {
      coach.note('roof');
      if (roof && leapt && !player.down) { shout('Roof to roof', plus(style.add('gap', 'Roof gap', 250)), 'good'); more('gaps'); } else style.add('roof', 'Rooftop', 60, 0.5);
      roof = b;
      if (b.run) { if (line?.run !== b.run) line = { run: b.run, seen: new Set() }; line.seen.add(b); }
    }
  } else if (k !== 'plank') { grounded += dt; if (grounded > 1.5) roof = null; if (grounded > 6) line = null; }
  leapt = false;
  if (line && k !== 'roof') {
    const end = line.run.line.at(-1), n = line.run.roofs.length;
    if (line.seen.size >= n * 0.7 && Math.hypot(end.x - p.x, end.z - p.z) < 12 && Math.abs(end.y - p.y) < 3) {
      const s = line.run.line[0], id = `${Math.round(s.x)},${Math.round(s.z)}`, list = (saved.tally.ridden ??= []), fresh = !list.includes(id);
      if (fresh) list.push(id);
      shout('Rooftop line', `${plus(style.add('line', 'Whole line', 300 + n * 100))}${fresh ? `, ${list.length} of ${runs.length} ridden` : ''}`, 'good'); chime([523, 659, 784, 1047]);
      line = null; tell('lines', list.length); save();
    }
  }
}
/** Break whatever the bike, or a rival, runs into. */
function smashes() {
  const s = Math.sin(player.yaw), c = Math.cos(player.yaw), v = player.vel;
  for (const h of town.loose.hit(player.pos.x + s * 0.7, player.pos.y, player.pos.z + c * 0.7, 0.45, v.x, v.z)) {
    v.multiplyScalar(1 - h.w * (0.6 - 0.35 * player.flow));
    smash(h.how, 1); burst(h); shake = Math.max(shake, 0.12 + h.w);
    if (player.down) continue;
    style.add('smash', h.name, h.pts, 0.5); style.smashed++; more('smashes'); tell('smashrun', style.smashed);
  }
  if (racing.race && racing.count <= 0) for (const r of racing.crew) {
    const q = r.m.root.position, d = Math.hypot(q.x - player.pos.x, q.z - player.pos.z);
    if (d < 80 && !r.down && !r.done) for (const h of town.loose.hit(q.x, q.y, q.z, 0.4, Math.sin(r.yaw) * r.v, Math.cos(r.yaw) * r.v)) { burst(h); if (d < 40) smash(h.how, 0.6 * (1 - d / 40), panTo(q.x, q.z)); }
  }
}
const DUST = new THREE.Color('#cbbfa6'), WATER = new THREE.Color('#cfe4ee');
function burst(h) {
  const r = () => Math.random() - 0.5, v = player.vel;
  for (let i = 0; i < 5; i++) dust.puff(h.x + r(), h.y + 0.4 + r() * 0.5, h.z + r(), v.x * 0.25 + r() * 3, 0.8 + Math.random(), v.z * 0.25 + r() * 3, DUST, 0.5, 0.26, 0.7);
  for (let i = 0; i < h.spray; i++) dust.puff(h.x + r() * 0.5, h.y + 0.6, h.z + r() * 0.5, v.x * 0.4 + r() * 7, 2 + Math.random() * 3, v.z * 0.4 + r() * 7, WATER, 0.22, 0.5, 0.9);
}
let wheeled = 0, carRest = 0, spoken = '';
function riding(dt) {
  smashes(); rooftops(dt);
  if (player.wheelie > 0.6) { if ((wheeled -= dt) <= 0) { wheeled = 0.7; style.add('wheelie', 'Wheelie', 60, 0.3); } } else wheeled = 0;
  carRest -= dt;
  if (carRest <= 0 && player.speed > 8 && !player.down) for (const c of traffic.cars) if (!c.away && Math.abs(c.y - player.pos.y) < 2 && Math.hypot(c.x - player.pos.x, c.z - player.pos.z) < 2.1) { carRest = 2.5; style.add('close', 'Close to a car', 100); break; }
  if (!player.airborne && !player.down) { const kmh = Math.floor(player.speed * 3.6); if (kmh > (saved.tally.speed ?? 0)) tell('speed', kmh); }
  banked(style.update(dt, player));
  player.flow += (style.flow - player.flow) * (1 - Math.exp(-2.5 * dt));
  // The chain, on screen
  const el = $('#chain');
  el.classList.toggle('on', style.on);
  if (!style.on) return;
  const words = style.said.map((s) => `${s.name}${s.n > 1 ? ` ×${s.n}` : ''}|${plus(s.got)}`).reverse().join('\n');
  $('#chain b').textContent = num(style.points); $('#chain em').textContent = `×${Math.floor(style.mult)}`;
  $('#chain i').style.transform = `scaleX(${Math.max(0, style.left / 4.2).toFixed(3)})`;
  el.style.setProperty('--flow', style.flow.toFixed(2));
  if (words !== spoken) { spoken = words; $('#chain ul').replaceChildren(...words.split('\n').filter(Boolean).map((w) => { const li = document.createElement('li'), [a, b] = w.split('|'); li.append(a, Object.assign(document.createElement('span'), { textContent: b })); return li; })); }
}

// ---------- Camera ----------
let snap = true, shake = 0;
const eye = new THREE.Vector3(), aim = new THREE.Vector3(), want = new THREE.Vector3(), mid = new THREE.Vector3();
const calm = matchMedia('(prefers-reduced-motion: reduce)');
/** How built-up it is here, from 0 in the woods to 1 in the bazaar. */
const buildingsNear = (x, z) => { let k = 0; for (const [a, b] of [[0, 0], [45, 0], [-45, 0], [0, 45], [0, -45]]) if (buildingsAt(x + a, z + b).length) k++; return k / 5; };
// Where practice starts: a quiet stretch with room to jump
const PRACTICE = [880, -1419];
let camYaw = 0;
function follow(dt, time) {
  if (screen === 'garage' && !$('#menu').hidden) { showroom(dt); return; }
  if (camera.view?.enabled) { camera.clearViewOffset(); snap = true; }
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
  if (rattle > 0.004 && set.shake) { camera.position.x += (Math.random() - 0.5) * rattle; camera.position.y += (Math.random() - 0.5) * rattle; }
  shake *= Math.exp(-7 * dt);
  camera.lookAt(aim);
  // The horizon tips with you, and the view sinks when the springs do
  if (!calm.matches) { camera.rotateZ(player.lean * (view === 2 ? -0.55 : -0.16)); camera.position.y -= player.bob * (view === 2 ? 0.8 : 0.3); }
  else if (view === 2) camera.rotateZ(player.lean * -0.5);
  const fov = (innerWidth < innerHeight ? 76 : 64) + Math.min(20, sp * 0.8) + (player.sprinting ? 4 : 0) + player.flow * 5;
  camera.fov += (fov - camera.fov) * (snap ? 1 : 1 - Math.exp(-4 * dt));
  camera.updateProjectionMatrix();
  model.root.visible = view !== 2;
  snap = false;
}

// ---------- Readouts ----------
const NAMES = { steps: 'Stairway', trail: 'Dirt trail', roof: 'Rooftops', plank: 'Rooftops', footway: 'Footpath', path: 'Footpath', service: 'Service lane', pedestrian: 'Pedestrian street', trunk: 'National Highway', primary: 'Main road', secondary: 'Main road' };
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
    if (n.crash) { const lost = style.lose(); player.flow = 0; shout({ wall: 'Crashed', trick: 'Landed too soon', fall: 'Too far down', tree: 'Hit a tree', nose: 'Nose first' }[n.crash], lost > 100 ? `${num(lost)} points gone` : '', 'bad'); crashSound(); shake = 0.6; }
    if (n.trick) coach.note('trick');
    if (n.hop) coach.note('hop');
    if (n.smooth && !player.down) coach.note('smooth');
    if (n.trick) {
      let got = style.add(n.kind, n.trick, n.points);
      style.tricks.add(n.kind); tell('trickrun', style.tricks.size); tell('double', n.nth);
      if (n.nth > 1) got += style.add('double', `${n.nth} in one jump`, 200 * (n.nth - 1));
      shout(n.trick, plus(got), 'good'); chime([784, 988]);
    }
    if (n.fell > 3 && !player.down) style.add('fell', `${Math.round(n.fell)} m drop`, n.fell * 35, 0.5);
    if (n.air > 0.6 && n.smooth && !player.down) { shout('Smooth landing', plus(style.add('smooth', 'Smooth landing', 60, 0.5)), 'good'); player.energy = Math.min(1, player.energy + 0.08); }
    else if (n.air > 0.9 && !player.down) { style.add('air', 'Big air', n.air * 100, 0.5); shout('Big air', `${n.air.toFixed(1)} seconds`, 'good'); player.energy = Math.min(1, player.energy + 0.1); }
    if (n.hop) hopSound();
  }
  player.news.length = 0;
}
function raceNews(list) {
  for (const n of list) {
    if (n.count) { shout(String(n.count), n.count === 3 ? racing.race.about : ''); chime([392]); }
    if (n.go) { shout('Go!', '', 'good'); chime([784]); }
    if (n.gate) { shout('Halfway', `Now for ${racing.race.about.split(' to ').at(-1)}`, 'good'); chime([659, 880]); player.energy = 1; }
    if (n.cut) { style.add('cut', 'Short cut', 300); shout('Short cut', `${n.cut} m saved`, 'good'); chime([659, 784, 988]); player.energy = Math.min(1, player.energy + 0.2); }
    if (n.shoved) thud(4);
    if (n.lost) shout('Going the long way', touch ? 'Tap Reset to go back' : `Press ${keyName(bound.reset)} to go back`);
    if (n.back) snap = true;
    if (n.finish) {
      const { place, time, cuts } = n.finish, id = racing.race.id, old = saved.best[id];
      style.left = Math.min(style.left, 0.001); banked(style.update(1, player)); // the line banks what you were holding
      const points = style.total, most = saved.style[id] ?? 0; saved.style[id] = Math.max(most, points);
      saved.best[id] = Math.min(old ?? 1e9, time); saved.place[id] = Math.min(saved.place[id] ?? 9, place); save();
      $('#race').hidden = true; $('#result').hidden = false;
      $('#result h2').textContent = place === 1 ? 'You won' : `${ordinal(place)} of 6`;
      $('#result p').textContent = `${racing.race.name} in ${clock(time)}. ${!old ? 'First time down.' : time < old ? `${(old - time).toFixed(1)} s faster than your best.` : `Your best is ${clock(old)}.`}${cuts ? ` ${cuts} short cut${cuts > 1 ? 's' : ''} taken.` : ''}`;
      $('#points').textContent = `${num(points)} style points${points > most && most ? ', your most here' : most > points ? `. Your most here is ${num(most)}` : ''}`;
      tell('wins', Object.values(saved.place).filter((q) => q === 1).length);
      $('#shout').classList.remove('on'); // the card says it all
      chime(place === 1 ? [523, 659, 784, 1047, 1319] : [523, 659, 784]);
      if (!touch) $('#next').focus({ preventScroll: true });
    }
  }
}

// ---------- Loop ----------
const lens = new Lens(renderer);
const quality = new Quality(Math.min(devicePixelRatio, touch ? 1.5 : 2), () => { const was = snap; resize(); snap = was; }, lens.ok ? (touch ? 1 : 2) : 0);
function resize() {
  renderer.setPixelRatio(quality.ratio);
  renderer.setSize(innerWidth, innerHeight, false);
  lens.level = quality.fx; lens.resize(renderer.domElement.width, renderer.domElement.height);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  snap = true;
  if (!$('#panel').hidden) toMap = drawAtlas($('#atlas'), player, racing, found, look);
}
addEventListener('resize', resize);
if (set.picture === 'auto') resize(); else quality.hold(set.picture);

let before = performance.now(), time = 0, closeRest = 0, near = 1e9, nearRest = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const raw = (now - before) / 1000, dt = Math.min(raw, 0.05);
  before = now;
  if (paused && $('#menu').hidden) return; // behind the map nothing moves
  time += dt;
  quality.frame(raw);
  if (paused) { follow(dt, time); draw(); return; } // the menu is open over a ride

  advance(dt);
  follow(dt, time);
  draw();
}
let drive = null; // tests can ride in place of the keys
/** Everything that moves, apart from the camera. */
function advance(dt) {
  if (playing) {
    if (drive) Object.assign(input, drive()); else readInput();
    player.bell = Math.max(0, (player.bell ?? 0) - dt);
    const ride = racing.over ? { gas: 0, brake: 1, steer: input.steer, hop: false, sprint: false, trick: false } : input;
    player.update(dt, ride);
    if (racing.over && player.speed < 1) player.vel.multiplyScalar(0.8);
    raceNews(racing.update(dt, time));
    const bump = traffic.update(dt, player, (c) => honk(Math.hypot(c.x - player.pos.x, c.z - player.pos.z), panTo(c.x, c.z)));
    if (bump > 7.5) player.crash('wall');
    news();
    if (!racing.over) riding(dt); else $('#chain').classList.remove('on');
    const knock = Math.max(player.impact, bump ?? 0, player.landed * 0.55);
    if (knock > 2.5) { thud(knock); shake = Math.min(0.5, knock * 0.03); }
    if (player.close && time > closeRest) { closeRest = time + 1.5; player.energy = Math.min(1, player.energy + 0.06); }
    player.close = null;
    rideSound({ speed: player.down ? 0 : player.speed, gas: input.gas, brake: input.brake, slide: player.slide, air: player.airborne, ground: player.way?.k, onRoad: !!player.way, hub: bikeOf(saved.look.bike).hub, crank: player.crank });
    listen(dt);
    drawText(dt);
    if ((nearRest -= dt) < 0) { nearRest = 0.5; near = Math.min(...runs.map((r) => Math.hypot(r.line[0].x - player.pos.x, r.line[0].z - player.pos.z) + Math.abs(r.line[0].y - player.pos.y) * 3)); }
    coach.update(dt, { p: player, input, people: ahead, racing: !!racing.race, chain: style.mult > 2.5, roof: near < 30, busy: (cardAge < 11 && !coach.starting) || !!offer || !!racing.over });
    drawRadar(player, racing, traffic, found, dt);
  } else { if (screen !== 'garage') $('#go').disabled || listen(dt); traffic.update(dt, player, () => {}); racing.update(dt, time); player.pose(dt, input); }
  people.update(dt, time, player, traffic);
  if (playing) kickUp(dust, player, dt);
  dust.update(dt, 1 - sky.night * 0.75, renderer.domElement.height * 0.9);
  town.loose.update(dt, player.pos.x, player.pos.z);
  sky.advance(playing && (set.pass || sky.goal) ? dt : 0);
}
function draw() {
  const garage = screen === 'garage' && !$('#menu').hidden;
  sky.update(playing || garage ? player.pos : aim.copy(camera.position).setY(camera.position.y - 80), time);
  town.update(time, camera.position);
  town.night(sky.night); traffic.night(sky.night);
  const p = player.pos, s = Math.sin(player.yaw), c = Math.cos(player.yaw);
  beam.intensity = sky.night * 90;
  beam.position.set(p.x + s * 1.1, p.y + 1.3, p.z + c * 1.1);
  beam.target.position.set(p.x + s * 14, p.y - 0.4 + Math.sin(-player.pitch) * 13, p.z + c * 14);
  lens.begin();
  sky.render(renderer, camera);
  renderer.render(scene, camera);
  lens.finish(camera, sky.toSun, sky.light, 1 - sky.night);
}
/** Which ear a place is nearer to, from -1 on the left to 1 on the right. */
const panTo = (x, z) => { const dx = x - camera.position.x, dz = z - camera.position.z, d = Math.hypot(dx, dz) || 1, e = camera.matrixWorld.elements; return Math.max(-0.9, Math.min(0.9, ((dx * e[0] + dz * e[2]) / d) * 0.9)); };
const HOLY = LANDMARKS.filter((l) => ['enchey', 'tsuk', 'chorten', 'gonjang', 'ganesh', 'hanuman'].includes(l.id));
let heard = 0, around = {};
/** What there is to hear from here. */
function listen(dt) {
  const { x, z, y } = player.pos, near = traffic.cars.filter((c) => !c.away && Math.abs(c.x - x) < 40 && Math.abs(c.z - z) < 40).map((c) => ({ d: Math.hypot(c.x - x, c.z - z, c.y - y), v: c.v, big: c.name === 'jeep', pan: panTo(c.x, c.z) })).sort((a, b) => a.d - b.d).slice(0, 3);
  if ((heard -= dt) < 0) {
    heard = 0.4;
    let folk = 0; for (const q of people.list) if (!q.away) { const d = Math.hypot(q.x - x, q.z - z); if (d < 40) folk += 1 - d / 40; }
    const built = buildingsNear(x, z), road = player.way && !['roof', 'plank', 'trail', 'path', 'steps', 'footway', 'pedestrian'].includes(player.way.k) ? 1 : 0.3;
    around = { crowd: Math.min(1, folk / 16), woods: 1 - built, road: road * (0.25 + built * 0.75), temple: Math.max(0, ...HOLY.map((l) => 1 - Math.hypot(l.x - x, l.z - z) / 160)) };
  }
  townSound(dt, { ...around, night: sky.night, cars: near });
}
// Prepare every material and draw once before offering the buttons, so the first ride doesn't start with a stall
await stage('Nearly there', 0.96);
follow(0, 0); sky.update(camera.position, 0); town.update(0, camera.position); town.night(0); traffic.night(0);
lens.begin(); // materials are prepared for the picture they will be drawn into
await Promise.race([renderer.compileAsync(scene, camera).catch(() => {}), new Promise((r) => setTimeout(r, 6000))]);
frame(performance.now());
$('#view').addEventListener('webglcontextlost', (e) => { e.preventDefault(); paused = true; setMuted(true); show('home'); fail('The graphics stopped', 'Your best times are saved. Start again to carry on.'); });
$('#goalcount').textContent = `${reached(saved.tally)} of ${GOALS.length}`;
ready();
if (import.meta.env.DEV || location.hash === '#debug') window.game = { THREE, advance: (dt) => { time += dt; advance(dt); }, drive: (f) => { drive = f; }, runs, style, coach, quality, lens, saved, set, show, openMenu, wear, BIKES, RACES, LANDMARKS, racing, ramps, buildings, begin, travel, play, input, actions, surface, pushFromWalls, ground, eachStreet, nearestStreet, sky, loose: town.loose, player, traffic, people, camera, renderer, verts, ways, scene, setView: (v) => { view = v; snap = true; }, pause: (v) => { paused = v; } };
