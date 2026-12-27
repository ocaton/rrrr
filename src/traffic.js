// Everyone else on the street. Drivers keep left, wait their turn, stop for people crossing, overtake a slow bicycle when
// it is clear, and pick up fares. People stroll, window-shop, chat, wait for a gap and watch out for you.
import * as THREE from 'three';
import { FOOT, Squares, buildingsAt, trafficLinks, verts, ways } from './map.js';
import { paintwork, personParts, walking, traffic as KINDS } from './models.js';
import { glowMaterial } from './town.js';
import { LANDMARKS } from './landmarks.js';

const rnd = Math.random, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), V = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1);
const { clamp, damp } = THREE.MathUtils, turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const small = matchMedia('(pointer: coarse)').matches, SEEN = small ? 260 : 420; // metres

/** Somewhere between r0 and r1 metres away, taken from things filed by square. */
function around(squares, x, z, r0, r1, ok) {
  for (let k = 0; k < 10; k++) {
    const a = rnd() * 6.283, d = r0 + rnd() * (r1 - r0), l = squares.at(x + Math.cos(a) * d, z + Math.sin(a) * d);
    if (!l.length) continue;
    const got = l[(rnd() * l.length) | 0];
    if (ok(got)) return got;
  }
  return null;
}

/** People standing in the road right now, for drivers to stop for. */
const crossing = [];
/** People at the kerb with an arm out for a taxi. */
const hailing = [];

export class Traffic {
  constructor(scene, count = 84) {
    this.cars = []; this.meshes = [];
    this.starts = new Squares(70);
    trafficLinks.forEach((l, i) => { if (l.length) this.starts.add(i, verts[i][0], verts[i][1]); });
    // Corners where three or more streets meet: one car at a time
    const joined = verts.map(() => new Set());
    trafficLinks.forEach((l, a) => l.forEach((b) => { joined[a].add(b); joined[b].add(a); }));
    this.busy = new Map(); this.isCorner = joined.map((s) => s.size > 2);
    this.glow = glowMaterial('#ffe2a8');
    this.beams = new THREE.InstancedMesh(new THREE.PlaneGeometry(5, 11).rotateX(-Math.PI / 2).translate(0, 0.16, 7), this.glow, count);
    const lamp = new THREE.BoxGeometry(0.2, 0.12, 0.05);
    this.brakes = new THREE.InstancedMesh(lamp, new THREE.MeshBasicMaterial({ color: '#ff2a1c' }), count * 2);
    for (const m of [this.beams, this.brakes]) { m.frustumCulled = false; scene.add(m); }
    for (const [name, k] of Object.entries(KINDS)) {
      const n = Math.round(count * k.share), mesh = new THREE.InstancedMesh(k.geo(), paintwork, n);
      mesh.castShadow = true;
      mesh.frustumCulled = false;
      scene.add(mesh); this.meshes.push(mesh);
      for (let i = 0; i < n && this.cars.length < count; i++) {
        const tint = k.tint && new THREE.Color(k.tint[(rnd() * k.tint.length) | 0]);
        if (tint) mesh.setColorAt(i, tint);
        this.cars.push({ name, mesh, tint, r: k.r, cruise: 5.5 + rnd() * 4 + (name === 'bike' ? 2 : 0), away: true, rest: rnd() * 20 });
      }
    }
  }
  /** Put a car on a street near the player but out of sight. Far-off traffic is recycled this way. */
  bring(c, px, pz, r0) {
    const a = around(this.starts, px, pz, r0, SEEN + 40, (i) => { const v = verts[i]; return Math.hypot(v[0] - px, v[1] - pz) > r0 && !this.cars.some((o) => !o.away && Math.hypot(o.x - v[0], o.z - v[1]) < 14); });
    if (a === null) return;
    const b = trafficLinks[a][(rnd() * trafficLinks[a].length) | 0], p = verts[a];
    Object.assign(c, { a, b, t: 0, v: 5, x: p[0], y: p[2], z: p[1], yaw: Math.atan2(verts[b][0] - p[0], verts[b][1] - p[1]), pitch: 0, kx: 0, kz: 0, wait: 0, stun: 0, side: 1, fare: null, pull: 0, away: false, toot: 0, roll: 0, spin: 0 });
  }
  next(c) {
    const out = trafficLinks[c.b].filter((n) => n !== c.a), from = c.b;
    let to = out.length ? out[(rnd() * out.length) | 0] : c.a;
    if (!trafficLinks[from].length) { [c.a, c.b] = [c.b, c.a]; return; }
    // Prefer carrying straight on
    if (out.length > 1 && rnd() < 0.6) {
      const h = Math.atan2(verts[from][0] - verts[c.a][0], verts[from][1] - verts[c.a][1]);
      to = out.reduce((m, n) => (Math.abs(turn(h, Math.atan2(verts[n][0] - verts[from][0], verts[n][1] - verts[from][1]))) < Math.abs(turn(h, Math.atan2(verts[m][0] - verts[from][0], verts[m][1] - verts[from][1]))) ? n : m));
    }
    c.a = from; c.b = to;
  }
  /** Moves everyone. Returns what the player ran into, if anything. */
  update(dt, player, onHonk) {
    let bump = null;
    const px = player.pos.x, pz = player.pos.z, py = player.pos.y, pr = 0.55, vx = player.vel.x, vz = player.vel.z;
    for (const m of this.meshes) m.count = 0;
    this.beams.count = this.brakes.count = 0;
    this.clock = (this.clock ?? 0) + dt;
    for (const c of this.cars) {
      if (!c.away && Math.hypot(c.x - px, c.z - pz) > SEEN + 90) c.away = true;
      if (c.away) { this.bring(c, px, pz, this.settled ? SEEN * 0.62 : 30); if (c.away) continue; }
      let A = verts[c.a], B = verts[c.b], len = Math.hypot(B[0] - A[0], B[1] - A[1]) || 0.1;
      const hx = Math.sin(c.yaw), hz = Math.cos(c.yaw), width = B[3];
      let want = c.cruise * (width < 5.5 ? 0.7 : 1), lane = 1, held = false;
      const ahead = (x, z) => (x - c.x) * hx + (z - c.z) * hz, across = (x, z) => (x - c.x) * hz - (z - c.z) * hx;
      const near = Math.abs(py - c.y) < 2.5, pa = ahead(px, pz), pl = across(px, pz), far = Math.hypot(c.x - px, c.z - pz);

      // Cars in front, and whether anything is coming the other way
      let oncoming = 99;
      if (far < 280) for (const o of this.cars) {
        if (o === c || o.away) continue;
        const f = ahead(o.x, o.z), l = Math.abs(across(o.x, o.z)), same = Math.cos(o.yaw - c.yaw);
        if (Math.abs(o.y - c.y) > 2.5 || f < 0 || f > 50) continue;
        if (same > -0.3 && f < 6 + c.r + o.r + c.v * 0.7 && l < 1.5) want = Math.min(want, Math.max(0, (f - c.r - o.r - 0.8) * 1.3));
        else if (same < -0.3 && l < 7) oncoming = Math.min(oncoming, f);
      }
      // People crossing: slow early, stop short, and lose patience politely
      for (const p of crossing) {
        const f = ahead(p.x, p.z);
        if (f > 0.5 && f < 6 + c.v * 1.8 && Math.abs(across(p.x, p.z)) < 2.7 && Math.abs(p.y - c.y) < 2) { want = Math.min(want, Math.max(0, (f - c.r - 2.2) * 0.9)); held = true; if (c.wait > 3 && c.wait - dt <= 3) { onHonk(c); p.hurry = 1; } }
      }
      // The rider
      const along = vx * hx + vz * hz, coming = near && along < -1 && pa > 0 && pa < 26 && Math.abs(pl) < 2.6;
      const blocked = near && pa > 0 && pa < 5 + c.v * 1.1 && Math.abs(pl) < 1.7;
      if (coming) { // someone coming the wrong way: brake, flash the horn, hug the kerb
        want = Math.min(want, 2.5); lane = 1.55;
        if (c.toot <= 0 && pa < 20) { c.toot = 5; onHonk(c); }
      } else if (near && pa > 0 && pa < 18 && Math.abs(pl) < 2.6 && along < c.cruise - 1.5 && along > -1) {
        // A slow bicycle: swing out and go round if the other side is clear, otherwise sit behind
        if (oncoming > 42 && width > 6.4 && !held) { lane = -0.75; if (blocked) want = Math.min(want, Math.max(2.5, along + 1.2)); if (c.toot <= 0) { c.toot = 9; if (rnd() < 0.5) onHonk(c); } } else if (blocked) want = Math.min(want, Math.max(0, (pa - 4) * 1.1 + along * 0.8));
      } else if (blocked) want = Math.min(want, Math.max(0, (pa - 4.2) * 1.2));
      if (c.side < 0.2 && near && pa < 1 && pa > -5) lane = -0.75; // don't cut back in on top of you
      c.toot -= dt;

      // Corners are first come, first served
      if (this.isCorner[c.b] && len - c.t < 8 + c.v) {
        const b = this.busy.get(c.b);
        if (!b || b.c === c || this.clock - b.t > 4 || b.from === c.a) { if (!b || b.c !== c) this.busy.set(c.b, { c, t: this.clock, from: c.a }); } else if (len - c.t > 3) { want = Math.min(want, Math.max(0, (len - c.t - 4) * 1.1)); held = true; }
      }
      // Taxis pull in for a raised arm, wait while the fare climbs in, and set them down further on
      if (c.name === 'taxi') {
        c.rest -= dt;
        if (!c.fare && c.rest <= 0) for (const p of hailing) { const f = ahead(p.x, p.z); if (!p.taxi && f > 3 && f < 24 && Math.abs(across(p.x, p.z)) < 6 && Math.abs(p.y - c.y) < 2) { c.fare = p; p.taxi = c; c.pull = 9; break; } }
        if (c.fare) {
          lane = 1.45; const f = ahead(c.fare.x, c.fare.z);
          want = Math.min(want, Math.max(0, f * 0.9 - 0.3)); c.pull -= dt;
          if (c.v < 0.4 && f < 3) c.fare.boarding = true;
          if (c.pull <= 0 || c.fare.gone) { if (!c.fare.gone) c.fare.taxi = null; c.rest = c.fare.gone ? 14 + rnd() * 20 : 8; c.drop = c.fare.gone; c.fare = null; }
        } else if (c.drop && c.rest <= 0 && far < SEEN * 0.5) { lane = 1.45; want = 0; if (c.v < 0.2) { c.drop = false; c.rest = 4; this.people?.alight(c); } }
        if (c.rest > 0 && c.rest < 4 && !c.drop && c.v < 1) { want = 0; lane = 1.45; }
      }
      if (c.stun > 0) { c.stun -= dt; want = 0; }
      c.wait = want < 0.5 && c.v < 0.6 ? c.wait + dt : 0;
      if (blocked && !held && c.wait > 1.6 && c.wait - dt <= 1.6) onHonk(c);
      if (c.wait > 6 && !blocked && !c.fare) want = 3; // squeeze past rather than sit in a jam for ever
      const was = c.v;
      c.v = Math.max(0, c.v + clamp(want - c.v, -(want < 0.6 ? 13 : 8) * dt, 3.4 * dt));
      const braking = c.v < was - 1.5 * dt || c.v < 0.3;
      c.side = damp(c.side, lane, 1.9, dt);

      c.t += c.v * dt;
      while (c.t > len) { c.t -= len; this.next(c); A = verts[c.a]; B = verts[c.b]; len = Math.hypot(B[0] - A[0], B[1] - A[1]) || 0.1; }
      const k = c.t / len, ux = (B[0] - A[0]) / len, uz = (B[1] - A[1]) / len, off = (A[3] + (B[3] - A[3]) * k) * 0.235 * c.side;
      const tx = A[0] + (B[0] - A[0]) * k + uz * off, tz = A[1] + (B[1] - A[1]) * k - ux * off, ty = A[2] + (B[2] - A[2]) * k;
      c.kx *= Math.exp(-1.1 * dt); c.kz *= Math.exp(-1.1 * dt); c.spin *= Math.exp(-1.6 * dt);
      const f = 1 - Math.exp(-6 * dt);
      c.x += (tx + c.kx - c.x) * f; c.z += (tz + c.kz - c.z) * f; c.y += (ty - c.y) * (1 - Math.exp(-12 * dt));
      const bend = turn(c.yaw, Math.atan2(ux, uz) + (c.side - lane) * -0.1);
      if (c.v > 0.4) c.yaw += bend * (1 - Math.exp(-5 * dt));
      // The body leans on its springs: nose down under braking, out of the bend in a corner
      c.pitch += (-Math.atan((B[2] - A[2]) / len) + clamp((was - c.v) / Math.max(dt, 0.001), -4, 12) * 0.0045 - c.pitch) * f;
      c.roll = damp(c.roll, clamp(bend * c.v * (c.name === 'bike' ? -0.16 : 0.035), -0.4, 0.4), 5, dt);

      // Against the player: a couple of circles along each body
      if (near && Math.hypot(px - c.x, pz - c.z) < 6) for (const e of [c.r * 0.55, -c.r * 0.55]) {
        const qx = px - (c.x + hx * e), qz = pz - (c.z + hz * e), d = Math.hypot(qx, qz), min = pr + c.r * 0.52;
        if (d >= min || !d) continue;
        const nx = qx / d, nz = qz / d, into = -(player.vel.x * nx + player.vel.z * nz) + c.v * (hx * nx + hz * nz);
        player.pos.x += nx * (min - d); player.pos.z += nz * (min - d);
        if (into > 0) {
          player.vel.x += nx * into * 0.9; player.vel.z += nz * into * 0.9;
          c.kx -= nx * Math.min(into * 0.3, 3); c.kz -= nz * Math.min(into * 0.3, 3); c.spin += clamp((nx * hz - nz * hx) * Math.sign(e) * into * -0.012, -0.12, 0.12);
          c.v = 0;
          if (into > 2) { if (c.stun <= 0) onHonk(c); c.stun = 2.6; }
          bump = Math.max(bump ?? 0, into);
        }
      }
      if (far > SEEN) continue;
      M.compose(V.set(c.x, c.y + 0.03, c.z), Q.setFromEuler(E.set(c.pitch, c.yaw + c.spin, c.roll)), ONE);
      const slot = c.mesh.count++; // only cars near enough to see are drawn
      c.mesh.setMatrixAt(slot, M); if (c.tint) c.mesh.setColorAt(slot, c.tint);
      this.beams.setMatrixAt(this.beams.count++, M);
      if (braking && far < 160) for (const s of c.name === 'bike' ? [0] : [-1, 1]) {
        const w = c.name === 'jeep' ? 0.76 : 0.68, back = c.name === 'bike' ? 1.03 : c.name === 'jeep' ? 2.16 : 1.86, up = c.name === 'bike' ? 0.82 : c.name === 'jeep' ? 0.9 : 0.72, q = c.yaw + c.spin;
        M.compose(V.set(c.x + Math.cos(q) * w * s - Math.sin(q) * back, c.y + up + Math.sin(c.pitch) * back, c.z - Math.sin(q) * w * s - Math.cos(q) * back), Q.setFromEuler(E.set(c.pitch, q, 0)), ONE);
        this.brakes.setMatrixAt(this.brakes.count++, M);
      }
    }
    this.settled = true;
    for (const m of this.meshes) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
    this.beams.instanceMatrix.needsUpdate = this.brakes.instanceMatrix.needsUpdate = true;
    return bump;
  }
  night(n) { this.glow.opacity = n * 0.5; this.beams.visible = n > 0.02; }
}

const pal = (l) => l.map((c) => new THREE.Color(c)), pick = (l) => l[(rnd() * l.length) | 0];
const WHITE = new THREE.Color('#ffffff'), TEMPLES = LANDMARKS.filter((l) => ['enchey', 'tsuk', 'chorten', 'gonjang', 'nit'].includes(l.id));
const KHO = pal(['#5a1f2a', '#1f3f5c', '#2f5a47', '#6d3a1d', '#3b2f55', '#8a2f45', '#2b2d33', '#a0692a', '#3f7480']), SASH = pal(['#d99a1c', '#c9527e', '#e8d9b0', '#3c8a5a', '#c8352b']), CHOLO = pal(['#8f1f24', '#b3271e', '#1f5a45', '#3b2255', '#1d3a63']), PALE = pal(['#ece7da', '#d5cdb8', '#c3c9cb', '#e3d6c0']), DARK = pal(['#26282c', '#3a3128', '#2a3a4c', '#4b2a28', '#54574f']), MAROON = pal(['#6d1f22', '#7d2623', '#5a1a20']), [CREAM, SAFFRON] = pal(['#efe8d6', '#d9921f']);
const SHIRTS = pal(['#26282c', '#2f4a6b', '#6d7f8c', '#7e2f2c', '#d8d3c6', '#3f5a43', '#b98a34', '#4a3b5c', '#8c8f8a', '#1d2f45', '#a8492f', '#e8e4d8', '#586b3a']), TROUSERS = pal(['#23262d', '#2f4057', '#4b5a6e', '#6c6250', '#1c1c1e', '#8a7c62']), SILK = pal(['#b3271e', '#d99a1c', '#2f62ad', '#7a2a5c', '#2f7f57', '#c9527e', '#e0762a', '#345c73']), BAGS = pal(['#e9e6dc', '#c8352b', '#2f62ad', '#e87ca6', '#6b4a2c']), TONES = pal(['#ffffff', '#f3e2d6', '#dcc7b8', '#fff2e6']);
const CROWD = { pedestrian: 1, living_street: 0.8, steps: 0.3, footway: 0.35, tertiary: 0.34, primary: 0.3, secondary: 0.3, trunk: 0.16, unclassified: 0.24, residential: 0.22, service: 0.12, path: 0.06, trail: 0.02 };

export class People {
  constructor(scene, count = 150) {
    // Every corner of every street, with how likely someone is to be there
    this.spots = new Squares(50);
    for (const w of ways) {
      if (w.v.length < 4) continue;
      w.v.forEach((id, i) => {
        if (i > w.v.length - 2) return;
        const v = verts[id], town = buildingsAt(v[0], v[1]).length > 0, sight = LANDMARKS.some((l) => Math.hypot(l.x - v[0], l.z - v[1]) < l.r);
        this.spots.add({ w, i, x: v[0], z: v[1], p: (CROWD[w.k] ?? 0.1) * (town || sight ? 1 : 0.1) + (sight ? 0.35 : 0) }, v[0], v[1]);
      });
    }
    const parts = personParts();
    // One mesh for each piece of clothing. Every piece keeps its own list of who is wearing it.
    this.m = {};
    for (const k in parts) {
      const m = this.m[k] = new THREE.InstancedMesh(parts[k], walking, count);
      m.aPose = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4); m.stride = new THREE.InstancedBufferAttribute(new Float32Array(count), 1);
      parts[k].setAttribute('aPose', m.aPose); parts[k].setAttribute('stride', m.stride);
      m.setColorAt(0, SHIRTS[0]); m.castShadow = true; m.frustumCulled = false; m.count = 0; scene.add(m);
    }
    this.list = Array.from({ length: count }, () => ({ away: true }));
    // Some come in twos and threes
    this.list.forEach((p, i) => { if (i % 4 === 1 || i % 12 === 2) p.lead = this.list[i - (i % 4 === 1 ? 1 : 2)]; });
  }
  /** What to wear. Mostly jeans and jackets, as on any day, with the dress of Sikkim's Bhutia, Nepali and Lepcha people among them. */
  outfit(p, x = p.x, z = p.z) {
    const temple = TEMPLES.some((l) => Math.hypot(l.x - x, l.z - z) < 170), she = rnd() < 0.5, child = rnd() < 0.09, k = rnd(), wear = [], on = (part, color = WHITE) => wear.push([part, color]);
    let shirt = pick(SHIRTS), legs = pick(TROUSERS), long = false, head = she ? (rnd() < 0.6 ? 'long' : 'bun') : 'crop';
    if (!child && temple && k < 0.45) { shirt = pick(MAROON); legs = MAROON[0]; on('kho', pick(MAROON)); on('shawl', MAROON[1]); on('sash', SAFFRON); long = true; head = null; } // monks
    else if (!child && k < 0.17) { // Bhutia
      if (she) { shirt = pick(SILK); on('kho', pick(KHO)); on('sash', pick(SASH)); if (rnd() < 0.6) on('pangden'); long = true; head = rnd() < 0.7 ? 'bun' : 'long'; } else { shirt = CREAM; on('coat', pick(KHO)); on('sash', pick(SASH)); if (rnd() < 0.4) head = 'cap'; }
    } else if (!child && k < 0.35) { // Nepali
      if (she) { shirt = pick(CHOLO); on('skirt', pick(SILK)); on('sash', pick(SASH)); if (rnd() < 0.65) on('shawl', pick(SILK)); long = true; } else { shirt = legs = pick(PALE); on('daura', shirt); on('waistcoat', pick(DARK)); head = 'topi'; }
    } else if (!child && k < 0.42) { // Lepcha
      if (she) { shirt = pick(SILK); on('kho', pick(SILK)); on('sash', pick(CHOLO)); long = true; head = 'bun'; } else { shirt = CREAM; legs = CREAM; on('dumpra'); head = 'cap'; }
    } else if (rnd() < 0.5) on('jacket', pick(SHIRTS));
    if (head) on(head); if (head === 'crop' && rnd() < 0.22) on('beanie', pick(SHIRTS));
    if (rnd() < 0.26) on('bag', pick(BAGS));
    Object.assign(p, { shirt, legs, wear, long, tone: pick(TONES), size: (0.9 + rnd() * 0.19) * (child ? 0.68 : she ? 0.96 : 1), phase: rnd() * 6, step: rnd() * 6, v0: 0.75 + rnd() * 0.65 });
  }
  bring(p, px, pz, r0, r1) {
    if (p.lead) { if (p.lead.away) return; this.outfit(p, p.lead.x, p.lead.z); Object.assign(p, { away: false, mode: 'walk', ox: 0, oz: 0, hop: 0, look: 0, armR: 0, armL: 0, yaw: p.lead.yaw, x: p.lead.x, y: p.lead.y, z: p.lead.z, beside: rnd() < 0.5 ? 0.75 : -0.75, v: 0, mood: 0, amp: 1 }); return; }
    const s = around(this.spots, px, pz, r0, r1, (q) => rnd() < q.p && Math.hypot(q.x - px, q.z - pz) > r0);
    if (!s) return;
    this.outfit(p, s.x, s.z);
    const road = !FOOT.has(s.w.k) && s.w.k !== 'pedestrian' && s.w.k !== 'living_street', mall = s.w.n === 'Mahatma Gandhi Marg';
    Object.assign(p, { w: s.w, s: s.i + rnd() * 0.9, dir: rnd() < 0.5 ? 1 : -1, road, off: (rnd() < 0.5 ? -1 : 1) * (road ? 0.42 : mall ? 0.1 + rnd() * 0.33 : 0.06 + rnd() * 0.3), mode: 'walk', t: 3 + rnd() * 14, ox: 0, oz: 0, hop: 0, look: 0, armR: 0, armL: 0, v: p.v0, mood: 0, hurry: 0, away: false, gone: false, taxi: null, boarding: false, amp: 1, yaw: rnd() * 6 });
    if (rnd() < 0.22) { p.mode = 'stand'; p.t = 4 + rnd() * 12; p.face = rnd() * 6.3; }
  }
  /** Someone steps out of a taxi. */
  alight(c) {
    const p = this.list.find((q) => q.away && !q.lead);
    if (!p) return;
    const s = this.spots.at(c.x, c.z).reduce((m, q) => (!FOOT.has(q.w.k) && Math.hypot(q.x - c.x, q.z - c.z) < (m ? Math.hypot(m.x - c.x, m.z - c.z) : 20) ? q : m), null);
    if (!s) return;
    this.outfit(p, s.x, s.z);
    Object.assign(p, { w: s.w, s: s.i + 0.1, dir: rnd() < 0.5 ? 1 : -1, road: true, off: 0.42, mode: 'walk', t: 12, ox: 0, oz: 0, hop: 0, look: 0, armR: 0, armL: 0, v: p.v0, mood: 0, hurry: 0, away: false, gone: false, taxi: null, boarding: false, amp: 1, yaw: c.yaw });
  }
  update(dt, time, player, traffic) {
    const px = player.pos.x, pz = player.pos.z, py = player.pos.y, sp = player.speed, R = SEEN * 0.5;
    const hx = player.vel.x / (sp || 1), hz = player.vel.z / (sp || 1);
    for (const k in this.m) this.m[k].count = 0;
    const put = (k, p, color) => { const m = this.m[k], i = m.count++; m.setMatrixAt(i, M); m.setColorAt(i, color); m.stride.setX(i, p.step); m.aPose.setXYZW(i, p.look, p.armR, p.armL, p.amp * (p.long ? 0.5 : 1)); };
    crossing.length = hailing.length = 0;
    for (const p of this.list) {
      if (!p.away && Math.hypot(p.x - px, p.z - pz) > R + 30) p.away = true;
      if (p.lead?.away) p.away = true;
      if (p.away) { p.x = 1e6; if (rnd() < (this.settled ? 0.12 : 1)) this.bring(p, px, pz, this.settled ? R * 0.48 : 6, R); if (p.away) continue; }
      let x, y, z, walk, moving = 0;
      if (p.lead) { // keep step beside a friend, and turn to them when you stop
        const l = p.lead, c = Math.cos(l.yaw), q = Math.sin(l.yaw), halt = l.mode !== 'walk' && l.mode !== 'cross';
        const gx = l.x + (halt ? q * 0.85 : c * p.beside) + (halt ? c * p.beside * 0.4 : 0), gz = l.z + (halt ? c * 0.85 : -q * p.beside) - (halt ? q * p.beside * 0.4 : 0);
        x = p.x - p.ox; z = p.z - p.oz; const f = 1 - Math.exp(-3.5 * dt), nx = x + (gx - x) * f, nz = z + (gz - z) * f; moving = Math.hypot(nx - x, nz - z) / Math.max(dt, 0.001);
        x = nx; z = nz; y = l.floor; walk = halt ? Math.atan2(l.x - x, l.z - z) : l.yaw;
        if (halt && l.mode !== 'wait') { p.talk = (p.talk ?? 0) + dt; if (l.mode === 'stand') l.chat = Math.atan2(x - l.x, z - l.z); }
        if (l.mode === 'cross') crossing.push(p);
        p.mode = halt ? 'stand' : 'walk'; p.w = l.w;
      } else {
        const n = p.w.v.length - 1, k = Math.min(n - 1, p.s | 0), A = verts[p.w.v[k]], B = verts[p.w.v[k + 1]], len = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1, t = p.s - k, ux = (B[0] - A[0]) / len, uz = (B[1] - A[1]) / len, w = A[3] + (B[3] - A[3]) * t;
        p.t -= dt;
        walk = Math.atan2(ux * p.dir, uz * p.dir);
        if (p.mode === 'walk') {
          p.v = damp(p.v, p.v0 * (p.dodge > 0 ? 0.35 : p.hurry ? 2.2 : 1), 4, dt); moving = p.v;
          p.s += (p.dir * p.v * dt) / len;
          if (p.s <= 0.01 || p.s >= n - 0.01) { p.s = clamp(p.s, 0.02, n - 0.02); p.dir *= -1; }
          if (p.t <= 0) {
            const what = rnd();
            if (p.road && what < 0.42 && w > 5.5) { p.mode = 'wait'; p.t = 14; } else if (p.road && what < 0.62 && w > 5.5) { p.mode = 'hail'; p.t = 16; }
            else { p.mode = 'stand'; p.t = 3 + rnd() * 9; p.phone = rnd() < 0.35; p.face = rnd() < 0.65 ? Math.atan2(uz * Math.sign(p.off), -ux * Math.sign(p.off)) : rnd() * 6.3; } // look in a shop window, or just stop
          }
        } else if (p.mode === 'stand') { walk = p.chat ?? p.face ?? walk; p.chat = null; if (p.t <= 0) { p.mode = 'walk'; p.t = 6 + rnd() * 22; p.phone = false; if (rnd() < 0.3) p.dir *= -1; } }
        else if (p.mode === 'wait') { // at the kerb: look for a gap, and after a while put a hand up and step out
          walk = Math.atan2(-uz * Math.sign(p.off), ux * Math.sign(p.off));
          let clear = true, slow = true;
          for (const c of traffic.cars) if (!c.away && Math.abs(c.y - p.y) < 3) { const d = Math.hypot(c.x - p.x, c.z - p.z), to = (p.x - c.x) * Math.sin(c.yaw) + (p.z - c.z) * Math.cos(c.yaw); if (to > 0 && d < 6 + c.v * 3.2 && !(c.v < 0.4 && d > 3)) clear = false; if ((to > 0 && d < 5 + c.v * 1.5) || (d < 4.4 && c.v > 0.4)) slow = clear = false; }
          if (sp > 3 && Math.hypot(px - p.x, pz - p.z) < 8 + sp * 1.6) clear = slow = false; // and not in front of a bicycle
          p.scan = Math.sin(time * 1.7 + p.phase) * 1.1;
          if (clear || (p.t < 8 && slow)) { p.mode = 'cross'; p.hand = !clear; p.to = -Math.sign(p.off) * Math.abs(p.off); p.hurry = 0; } else if (p.t <= 0) { p.mode = 'walk'; p.t = 10; }
        } else if (p.mode === 'cross') {
          walk = Math.atan2(uz * Math.sign(p.to - p.off || 1), -ux * Math.sign(p.to - p.off || 1));
          p.v = damp(p.v, p.v0 * (p.hurry ? 2.3 : 1.25), 5, dt); moving = p.v;
          const go = (p.v * dt) / w; p.off += clamp(p.to - p.off, -go, go);
          if (Math.abs(p.off) < 0.36) crossing.push(p);
          for (const c of traffic.cars) { // a car stopped in the way: walk round whichever end is nearer
            const dx = p.x - c.x, dz = p.z - c.z;
            if (c.away || Math.abs(dx) > 4 || Math.abs(dz) > 4) continue;
            const q = Math.sin(c.yaw), e = Math.cos(c.yaw), f = dx * q + dz * e;
            if (Math.abs(f) > c.r + 0.5 || Math.abs(dx * e - dz * q) > 1.6) continue;
            const g = Math.sign(f) || 1; p.ox += q * g * 2.6 * dt; p.oz += e * g * 2.6 * dt; p.off -= Math.sign(p.to - p.off) * Math.min(go, Math.abs(p.to - p.off)) * 0.85; p.dodge = 0.4;
          }
          if (Math.abs(p.to - p.off) < 0.004) { p.mode = 'walk'; p.t = 14 + rnd() * 20; p.hurry = 0; p.hand = false; }
        } else if (p.mode === 'hail') {
          walk = Math.atan2(-uz * Math.sign(p.off), ux * Math.sign(p.off));
          if (!p.taxi) { if (p.t <= 0) { p.mode = 'walk'; p.t = 12; } } else if (p.boarding) { // over to the door, and in
            const c = p.taxi, dx = c.x - p.x, dz = c.z - p.z, d = Math.hypot(dx, dz) || 1; walk = Math.atan2(dx, dz); p.ox += (dx / d) * 1.3 * dt; p.oz += (dz / d) * 1.3 * dt; moving = 1.3;
            if (d < 1.35) { p.gone = p.away = true; p.x = 1e6; continue; }
          }
          hailing.push(p);
        }
        // At this offset across the street
        x = A[0] + (B[0] - A[0]) * t + uz * w * p.off; z = A[1] + (B[1] - A[1]) * t - ux * w * p.off; y = A[2] + (B[2] - A[2]) * t;
      }
      p.floor = y;

      // Seeing you coming. The further off you are noticed the calmer the step aside; the bell helps.
      const ex = x + p.ox - px, ez = z + p.oz - pz, d = Math.hypot(ex, ez) || 1, level = Math.abs(y - py) < 3, front = ex * hx + ez * hz, aside = ex * hz - ez * hx, warned = player.bell > 0 ? 1.7 * player.ride.bell : 1;
      p.dodge = Math.max(0, (p.dodge ?? 0) - dt);
      if (level && sp > 2.2 && front > -0.4 && front < (3 + sp * 1.15) * warned && Math.abs(aside) < 1.55) {
        const s = Math.sign(aside) || (p.phase > 3 ? 1 : -1), late = front < 1.2 + sp * 0.3, v = late ? 5.5 : 2.6;
        p.ox += hz * s * v * dt; p.oz -= hx * s * v * dt; p.dodge = 0.8; p.mood = Math.max(p.mood, 0.6);
        if (late && !p.hop && sp > 5) p.hop = 0.001;
      } else if (!p.dodge && !p.boarding) { const f = Math.exp(-0.9 * dt); p.ox *= f; p.oz *= f; }
      if (level && d < 0.95) { p.ox += (ex / d) * (0.95 - d); p.oz += (ez / d) * (0.95 - d); } // nobody ever gets hit
      if (level && d < 1.7 && sp > 7 && !player.airborne) { player.close = p; p.cross = 1.8; }
      if (level && d < 16 && player.trick && !p.cross) p.cheer = 1.6;
      if (level && player.down && d < 14 && d > 1.5) p.gasp = 1.2;
      if (p.hop) { p.hop += dt * 2.6; if (p.hop > 1) p.hop = 0; }
      x += p.ox; z += p.oz;

      // Arms and heads: waving a taxi down, a hand up to traffic, a phone, a cheer, a shaken fist
      let r = 0, l = 0;
      if (p.mode === 'hail' && !p.boarding) r = -1.9 + Math.sin(time * 5 + p.phase) * 0.3;
      if (p.mode === 'cross' && p.hand) r = -1.35;
      if (p.mode === 'stand' && p.phone) r = -0.95;
      if (p.lead && p.mode === 'stand') { const g = Math.sin(time * 2.3 + p.phase); r = g > 0 ? -0.75 * g : 0; }
      if (p.gasp > 0) { p.gasp -= dt; r = l = -2.2; }
      if (p.cheer > 0) { p.cheer -= dt; r = -2.7 + Math.sin(time * 13 + p.phase) * 0.3; l = -2.7 - Math.sin(time * 13 + p.phase) * 0.3; }
      if (p.cross > 0) { p.cross -= dt; if (sp > 2 && front < 0) { r = -2.4 + Math.sin(time * 16) * 0.35; walk = Math.atan2(-ex, -ez); moving = 0; } }
      p.armR = damp(p.armR, r, 9, dt); p.armL = damp(p.armL, l, 9, dt);
      p.yaw += turn(p.yaw, walk) * (1 - Math.exp(-6 * dt));
      const watch = level && d < 13 && (sp > 1.5 || d < 4) ? clamp(turn(p.yaw, Math.atan2(-ex, -ez)), -1.15, 1.15) : p.mode === 'wait' ? p.scan : p.phone ? 0 : Math.sin(time * 0.4 + p.phase * 3) * 0.3;
      p.look = damp(p.look, watch, 6, dt);
      p.amp = damp(p.amp, clamp(moving / 0.9, 0, 1.5), 8, dt); p.step += dt * (1.2 + moving * 4.6) * (p.amp > 0.08 ? 1 : 0) / p.size;
      p.x = x; p.z = z; p.y = y;
      if (d > Math.min(R, 135)) continue;
      const up = Math.sin(p.hop * Math.PI) * 0.55 + Math.abs(Math.cos(p.step)) * 0.03 * p.amp + 0.02;
      M.compose(V.set(x, y + up, z), Q.setFromEuler(E.set(p.dodge ? -0.06 : p.hurry ? 0.12 : 0, p.yaw, Math.sin(p.step) * 0.025 * p.amp)), ONE.setScalar(p.size));
      put('body', p, p.shirt); put('legs', p, p.legs); put('rest', p, p.tone);
      for (const [k, color] of p.wear) put(k, p, color);
    }
    this.settled = true;
    ONE.setScalar(1);
    for (const k in this.m) { const m = this.m[k]; m.visible = m.count > 0; m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = m.stride.needsUpdate = m.aPose.needsUpdate = true; }
  }
}
