import './style.css';
import * as THREE from 'three';
import { FOOT, bounds, buildings, eachStreet, ground, places, pushFromWalls, sightline, surface, verts, ways } from './map.js';
import { playerBike, playerCar } from './models.js';
import { Player } from './player.js';
import { createSky } from './sky.js';
import { People, Traffic } from './traffic.js';
import { buildTown } from './town.js';
import { engineSound, honk, horn, setMuted, startAudio, thud } from './audio.js';

const $ = (s) => document.querySelector(s), touch = matchMedia('(pointer: coarse)').matches;
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas: $('#view'), antialias: true, powerPreference: 'high-performance' }); } catch (e) {
  $('.board p').textContent = 'This game needs WebGL, which this browser has switched off.';
  throw e;
}
renderer.autoClear = false;
renderer.shadowMap.enabled = true;
await Promise.race([document.fonts.load('800 54px "Overpass Variable"'), new Promise((r) => setTimeout(r, 1500))]).catch(() => {});

const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62, 1, 0.3, 3200);
const sky = createSky(scene), town = buildTown(scene), traffic = new Traffic(scene, touch ? 60 : 84), people = new People(scene, touch ? 100 : 150);
const models = { car: playerCar(), bike: playerBike() };
scene.add(models.car.root, models.bike.root);
const player = new Player(models);

const beam = new THREE.SpotLight('#ffe9c0', 0, 60, 0.5, 0.7, 1.1);
scene.add(beam, beam.target);

// Start on MG Marg, looking down the street
const mall = ways.find((w) => w.n === 'Mahatma Gandhi Marg');
{
  const at = Math.min(4, mall.v.length - 2), a = verts[mall.v[at]], b = verts[mall.v[at + 1]], yaw = Math.atan2(b[0] - a[0], b[1] - a[1]);
  player.place({ x: a[0] + Math.cos(yaw) * 2.6, y: a[2], z: a[1] - Math.sin(yaw) * 2.6, yaw });
}

// ---------- Controls ----------
const held = new Set(), keys = { KeyW: 'gas', ArrowUp: 'gas', KeyS: 'brake', ArrowDown: 'brake', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', Space: 'slide' };
let playing = false, view = 0, quiet = false;
const actions = {
  swap() { player.choose(player.kind === 'car' ? 'bike' : 'car'); },
  view() { view = (view + 1) % 3; snap = true; },
  time() { sky.skip(); },
  reset() { player.reset(); snap = true; },
  mute() { quiet = !quiet; setMuted(quiet); $('[data-do=mute]').classList.toggle('off', quiet); },
  horn,
};
const shortcuts = { KeyV: 'swap', KeyC: 'view', KeyT: 'time', KeyR: 'reset', KeyM: 'mute', KeyH: 'horn' };
addEventListener('keydown', (e) => {
  if (!playing || e.metaKey || e.ctrlKey || e.altKey) return;
  if (keys[e.code]) { held.add(e.code); e.preventDefault(); } else if (shortcuts[e.code] && !e.repeat) actions[shortcuts[e.code]]();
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
for (const b of document.querySelectorAll('[data-do]')) b.addEventListener('click', () => { actions[b.dataset.do](); b.blur(); });
for (const b of document.querySelectorAll('[data-ride]')) {
  b.disabled = false;
  b.addEventListener('click', () => {
    startAudio();
    player.choose(b.dataset.ride);
    playing = true; snap = true;
    document.body.classList.remove('menu');
    $('#menu').hidden = true; $('#hud').hidden = false;
    b.blur();
    setTimeout(() => $('#help').classList.add('gone'), 9000);
  });
}
const input = { gas: 0, brake: 0, steer: 0, slide: false };
function readInput() {
  const on = (n) => [...held].some((k) => keys[k] === n);
  const pad = navigator.getGamepads?.().find((p) => p?.connected);
  input.gas = Math.max(+on('gas'), pad?.buttons[7]?.value ?? 0);
  input.brake = Math.max(+on('brake'), pad?.buttons[6]?.value ?? 0);
  const x = pad?.axes[0] ?? 0;
  input.steer = +on('left') - +on('right') - (Math.abs(x) > 0.12 ? x : 0);
  input.slide = on('slide') || !!pad?.buttons[0]?.pressed;
}

// ---------- Camera ----------
let snap = true, shake = 0;
const eye = new THREE.Vector3(), aim = new THREE.Vector3(), want = new THREE.Vector3();
const calm = matchMedia('(prefers-reduced-motion: reduce)');
let camYaw = 0;
function follow(dt, time) {
  if (!playing) { // Drift slowly over the town, looking towards Kangchenjunga
    const t = calm.matches ? 0 : time, a = 0.9 + Math.sin(t * 0.05) * 0.12, m = verts[mall.v[mall.v.length >> 1]], x = m[0] + Math.sin(a) * 175, z = m[1] + Math.cos(a) * 175 - 0;
    camera.position.set(x, Math.max(m[2] + 60, ground(x, z) + 30), z);
    const b = a + Math.PI + 0.42; // peaks sit to the right of the sign
    camera.lookAt(x + Math.sin(b) * 100, camera.position.y - 9, z + Math.cos(b) * 100);
    camera.fov = 58;
    camera.updateProjectionMatrix();
    return;
  }
  const p = player.pos, sp = player.speed, back = player.vel.x * Math.sin(player.yaw) + player.vel.z * Math.cos(player.yaw) < -2.5;
  const [dist, high, ahead] = [[6.2, 2.5, 5], [10.5, 4.6, 6], [-0.35, player.kind === 'car' ? 1.72 : 1.95, 12]][view];
  const goal = player.yaw + (back && view < 2 ? Math.PI : 0), k = snap ? 1 : 1 - Math.exp(-(view === 2 ? 24 : 4.2) * dt);
  camYaw += Math.atan2(Math.sin(goal - camYaw), Math.cos(goal - camYaw)) * k;
  const s = Math.sin(camYaw), c = Math.cos(camYaw);
  let d = dist + (view < 2 ? sp * 0.045 : 0);
  if (view < 2) d *= Math.max(0.28, sightline(p.x, p.z, p.x - s * d, p.z - c * d, p.y + high));
  want.set(p.x - s * d, 0, p.z - c * d);
  const tilt = player.airborne ? 0 : Math.sin(-player.pitch) * d * (view === 2 ? 0 : 0.75);
  want.y = Math.max(p.y + high - tilt * (back ? -1 : 1), view === 2 ? -1e9 : ground(want.x, want.z) + 1);
  if (view < 2) eachStreet(want.x, want.z, 0.6, (w, h) => { if (h > want.y - 1.4 && h < want.y + 0.8) want.y = h + 1.4; });
  const kp = snap || view === 2 ? 1 : 1 - Math.exp(-13 * dt);
  eye.x += (want.x - eye.x) * kp; eye.z += (want.z - eye.z) * kp; eye.y += (want.y - eye.y) * (snap || view === 2 ? 1 : 1 - Math.exp(-7 * dt));
  aim.set(p.x + s * ahead, p.y + (view === 2 ? 1.5 : 1.25) + Math.sin(-player.pitch) * ahead * (back ? -1 : 1) * 0.8, p.z + c * ahead);
  camera.position.copy(eye);
  if (shake > 0.01 && !calm.matches) { camera.position.x += (Math.random() - 0.5) * shake; camera.position.y += (Math.random() - 0.5) * shake; shake *= Math.exp(-7 * dt); }
  camera.lookAt(aim);
  if (view === 2 && player.model.leans) camera.rotateZ(player.lean * -0.5);
  const fov = (innerWidth < innerHeight ? 74 : 60) + Math.min(14, sp * 0.45);
  camera.fov += (fov - camera.fov) * (snap ? 1 : 1 - Math.exp(-4 * dt));
  camera.updateProjectionMatrix();
  models[player.kind].root.visible = view !== 2;
  snap = false;
}

// ---------- Minimap ----------
const mini = $('#minimap').getContext('2d'), SCALE = 1.6, sheet = document.createElement('canvas');
sheet.width = (bounds.x1 - bounds.x0) * SCALE; sheet.height = (bounds.z1 - bounds.z0) * SCALE;
{
  const g = sheet.getContext('2d'), X = (x) => (x - bounds.x0) * SCALE, Z = (z) => (z - bounds.z0) * SCALE;
  g.fillStyle = '#7f9f63'; g.fillRect(0, 0, sheet.width, sheet.height);
  g.fillStyle = '#c9bfa6';
  for (const b of buildings) { g.beginPath(); for (let i = 0; i < b.p.length; i += 2) g.lineTo(X(b.p[i]), Z(b.p[i + 1])); g.fill(); }
  g.lineCap = g.lineJoin = 'round';
  for (const pass of [0, 1]) for (const w of ways) {
    const foot = FOOT.has(w.k);
    if (foot === !!pass) continue;
    g.strokeStyle = foot ? '#a4957a' : w.k === 'pedestrian' ? '#f6c21c' : '#fffdf5';
    g.lineWidth = (foot ? 2 : 7) * SCALE;
    g.beginPath(); for (const i of w.v) g.lineTo(X(verts[i][0]), Z(verts[i][1])); g.stroke();
  }
}
function drawMinimap() {
  const { x, z } = player.pos;
  mini.save();
  mini.clearRect(0, 0, 360, 360);
  mini.beginPath(); mini.arc(180, 180, 180, 0, 7); mini.clip();
  mini.fillStyle = '#5f7d4b'; mini.fillRect(0, 0, 360, 360);
  mini.translate(180, 205); mini.rotate(Math.PI + player.yaw); mini.scale(1.1, 1.1);
  mini.drawImage(sheet, (bounds.x0 - x) * SCALE, (bounds.z0 - z) * SCALE);
  mini.fillStyle = '#3d5b73';
  for (const c of traffic.cars) if (Math.abs(c.x - x) < 130 && Math.abs(c.z - z) < 130) { mini.beginPath(); mini.arc((c.x - x) * SCALE, (c.z - z) * SCALE, 4.5, 0, 7); mini.fill(); }
  mini.restore();
  mini.fillStyle = '#d6281e'; mini.strokeStyle = '#fff'; mini.lineWidth = 4;
  mini.beginPath(); mini.moveTo(180, 186); mini.lineTo(194, 222); mini.lineTo(180, 214); mini.lineTo(166, 222); mini.closePath(); mini.stroke(); mini.fill();
}

// ---------- Signs on screen ----------
const NAMES = { steps: 'Stairway', footway: 'Footpath', path: 'Footpath', service: 'Service lane', pedestrian: 'Pedestrian street', trunk: 'National Highway', primary: 'Main road', secondary: 'Main road' };
const landmarks = [...places.filter((p) => !['bank', 'travel_agency', 'taxi'].includes(p[1])).map((p) => [p[0], p[2], p[3], 22]), ...buildings.filter((b) => b.n).map((b) => [b.n, b.cx, b.cz, 45])];
let lastPlace = '', placeAge = 9;
function drawText(dt) {
  $('#dial b').textContent = Math.round(player.speed * 3.6);
  const h = Math.floor(sky.hour), m = Math.floor((sky.hour % 1) * 6) * 10;
  $('#clock').textContent = `${h}:${String(m).padStart(2, '0')}`;
  placeAge += dt;
  if (placeAge < 0.6) return;
  const { x, z } = player.pos, w = player.way;
  let near = null, bd = 1e9;
  for (const l of landmarks) { const d = Math.hypot(l[1] - x, l[2] - z); if (d < l[3] && d < bd) { bd = d; near = l[0]; } }
  const road = player.edge ? 'Edge of the map' : player.airborne && player.airTime > 0.5 ? 'Airborne' : w ? (w.n === 'Mahatma Gandhi Marg' ? 'MG Marg' : w.n) || NAMES[w.k] || 'Back street' : 'Off the road';
  const text = road + '|' + (near ?? '');
  if (text === lastPlace) return;
  lastPlace = text; placeAge = 0;
  $('#place strong').textContent = road;
  $('#place span').textContent = near ? `Near ${near}` : '';
}

// ---------- Loop ----------
let ratio = Math.min(devicePixelRatio, touch ? 1.5 : 2), slow = 0, fast = 0;
function resize() {
  renderer.setPixelRatio(ratio);
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  snap = true;
}
addEventListener('resize', resize);
resize();

let before = performance.now(), time = 0;
function frame(now) {
  const raw = (now - before) / 1000, dt = Math.min(raw, 0.05);
  before = now; time += dt;
  // Drop the resolution a little if this device can't keep up
  slow = raw > 0.026 && raw < 0.3 ? slow + 1 : Math.max(0, slow - 1);
  if (slow > 70 && ratio > 0.8) { ratio = Math.max(0.8, ratio * 0.82); slow = 0; resize(); snap = false; }

  if (playing) {
    readInput();
    player.update(dt, input);
    const bump = traffic.update(dt, player, (c) => honk(Math.hypot(c.x - player.pos.x, c.z - player.pos.z)));
    const hit = town.loose.hit(player.pos.x + Math.sin(player.yaw) * 0.9, player.pos.y, player.pos.z + Math.cos(player.yaw) * 0.9, player.kind === 'car' ? 0.95 : 0.55, player.vel.x, player.vel.z);
    if (hit) { player.vel.multiplyScalar(Math.max(0.6, 1 - hit * (player.kind === 'car' ? 0.4 : 0.7))); thud(5); }
    const knock = Math.max(player.impact, bump ?? 0, player.landed * 0.6);
    if (knock > 2.5) { thud(knock); shake = Math.min(0.7, knock * 0.035); }
    engineSound(player.speed, input.gas, player.kind === 'bike', player.slide, player.airborne);
    drawText(dt);
    drawMinimap();
  } else traffic.update(dt, player, () => {});
  people.update(dt, time, player);
  town.loose.update(dt, player.pos.x, player.pos.z);
  sky.advance(playing ? dt : 0);
  follow(dt, time);
  sky.update(playing ? player.pos : aim.copy(camera.position).setY(camera.position.y - 80), time);
  town.update(time);
  town.night(sky.night); traffic.night(sky.night);
  const p = player.pos, s = Math.sin(player.yaw), c = Math.cos(player.yaw);
  beam.intensity = sky.night * 90;
  beam.position.set(p.x + s * 1.6, p.y + player.model.lamp + 0.3, p.z + c * 1.6);
  beam.target.position.set(p.x + s * 14, p.y - 0.4 + Math.sin(-player.pitch) * 13, p.z + c * 14);
  renderer.clear();
  sky.render(renderer, camera);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
if (import.meta.env.DEV || location.hash === '#debug') window.game = { surface, pushFromWalls, ground, eachStreet, sky, loose: town.loose, player, traffic, camera, renderer, verts, ways, scene, setView: (v) => { view = v; snap = true; } };
