// Downhill races: routes through real stairs and lanes, rivals, gates and results.
import * as THREE from 'three';
import { cornerNear, nearestStreet, verts, ways, waysTo } from './map.js';
import { cyclist } from './models.js';

// Any way down counts. `via` is the one place a long race has to pass through.
export const RACES = [
  { id: 'steps', name: 'Palace Steps', stops: [[40, 240], [-275, 250]], about: 'Tsuklakhang to Lal Bazaar', pace: 0.86 },
  { id: 'ridge', name: 'Ridge Rush', stops: [[209, -345], [-275, 235]], about: 'The Flower Centre to Lal Bazaar', pace: 0.9 },
  { id: 'enchey', name: 'Enchey Drop', stops: [[500, -883], [-142, -215]], about: 'The monastery to MG Marg', pace: 0.94 },
  { id: 'ropeway', name: 'Beat the Ropeway', stops: [[-71, 528], [-750, 1177]], about: 'Tashiling to Deorali', pace: 0.97 },
  { id: 'bottom', name: 'Top to Bottom', stops: [[500, -883], [-162, -198], [-884, 1386]], about: 'Enchey to Do Drul Chorten', pace: 1 },
  { id: 'forest', name: 'Forest Run', stops: [[735, -1465], [471, -989], [-162, -198]], about: 'Ganesh Tok through the woods to MG Marg', pace: 0.96 },
  { id: 'kangch', name: 'Kangchenjunga Run', stops: [[735, -1465], [150, -4670]], about: 'Ganesh Tok to Tashi View Point', pace: 1 },
];
const STEP = 3, G = 9.4;
// The yellow line keeps to streets and stairs. Trails, and better stairs, are for you to find.
const SAFE = { foot: 1.9, trail: 80 }, QUICK = { foot: 0.95, trail: 0.9 };
const TASTES = [{ foot: 3, trail: 80 }, { foot: 1.1, trail: 20 }, { foot: 0.7, trail: 1 }, { foot: 0.9, trail: 0.65 }, { foot: 0.5, trail: 0.5 }];

// MG Marg has lamps and trees down the middle, so everyone keeps to the left of them there
const LEFT = 3, split = new Set(ways.filter((w) => w.n === 'Mahatma Gandhi Marg').flatMap((w) => w.v).filter((i) => verts[i][3] > 11));

/** A route as even steps, with the bend, slope and time left at each one. */
function line(ids, left) {
  const pts = [];
  let carry = 0;
  for (let i = 1; i < ids.length; i++) {
    const a = verts[ids[i - 1]], b = verts[ids[i]], len = Math.hypot(b[0] - a[0], b[1] - a[1]), l0 = left[i - 1], l1 = left[i];
    let d = carry;
    for (; d < len; d += STEP) { const t = d / len; pts.push({ x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, y: a[2] + (b[2] - a[2]) * t, half: (a[3] + (b[3] - a[3]) * t) / 2, left: l0 + (l1 - l0) * t, out: split.has(ids[i - 1]) && split.has(ids[i]) ? LEFT : 0 }); }
    carry = d - len;
  }
  const at = (i) => pts[Math.max(0, Math.min(pts.length - 1, i))];
  pts.forEach((p, i) => {
    const a = at(i - 2), b = at(i + 2), d = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    p.yaw = Math.atan2(b.x - a.x, b.z - a.z); p.fall = (a.y - b.y) / d;
  });
  const outs = pts.map((_, i) => { let s = 0; for (let k = -3; k <= 3; k++) s += at(i + k).out; return s / 7; });
  pts.forEach((p, i) => { p.x += Math.cos(p.yaw) * outs[i]; p.z -= Math.sin(p.yaw) * outs[i]; });
  pts.forEach((p, i) => {
    const a = at(i - 2).yaw, b = at(i + 2).yaw, k = Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a))) / (4 * STEP);
    p.limit = Math.min(19, Math.sqrt(13 / Math.max(k, 0.02)));
  });
  for (let i = pts.length - 2; i >= 0; i--) pts[i].limit = Math.min(pts[i].limit, Math.sqrt(pts[i + 1].limit ** 2 + 2 * 7 * STEP)); // brake in time
  return pts;
}
/** Work a race out the first time it is needed. */
function survey(r) {
  if (r.legs) return r;
  const ids = r.stops.map((s) => nearestStreet(...s).i), n = ids.length - 1;
  r.legs = [];
  for (let k = n - 1; k >= 0; k--) {
    const quick = waysTo(ids[k + 1], QUICK), safe = waysTo(ids[k + 1], SAFE), later = r.legs[0];
    r.legs.unshift({ to: ids[k + 1], quick, safe, extra: later ? later.extra + later.quick.cost[ids[k + 1]] : 0, metres: later ? later.metres + later.safe.metres[ids[k + 1]] : 0 });
  }
  r.along = (fields) => { // follow a set of directions from start to finish
    const out = [ids[0]], left = [r.legs[0].extra + r.legs[0].quick.cost[ids[0]]];
    r.legs.forEach((leg, k) => { let v = ids[k], guard = 0; while (v !== leg.to && guard++ < 4000) { v = fields[k].next[v]; if (v < 0) break; out.push(v); left.push(leg.extra + leg.quick.cost[v]); } });
    return line(out, left);
  };
  r.pts = r.along(r.legs.map((l) => l.safe));
  r.length = r.pts.length * STEP; r.drop = Math.round(r.pts[0].y - r.pts.at(-1).y); r.total = r.pts[0].left;
  return r;
}
for (const r of RACES) survey(r);
const linesFor = (r) => (r.lines ??= TASTES.map((t) => r.along(r.legs.map((l) => waysTo(l.to, t)))));

const CREW = [['Pema', '#2f6f8f', 'woman', 'trail'], ['Karma', '#7a4a78', 'man', 'downhill'], ['Tshering', '#3f7f56', 'man', 'bmx'], ['Diki', '#e87c3a', 'woman', 'racer'], ['Nima', '#f0efe8', 'man', 'roadster']];
export const ordinal = (n) => n + (['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] ?? 'th');
export const clock = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;

export class Racing {
  constructor(scene, player) {
    this.player = player; this.race = null; this.over = null;
    this.crew = CREW.map(([name, shirt, body, bike], i) => { const m = cyclist({ body, bike, frame: shirt, shirt, skin: ['#c08c64', '#9a6845', '#b07a58'][i % 3], helmet: '#e9e4d6' }); m.root.visible = false; scene.add(m.root); return { name, m }; });
    // A glowing ring of light marks the next gate; chevrons on the ground lead to it
    const glow = (color, o) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: o, side: THREE.DoubleSide, depthWrite: false, fog: false });
    const fade = document.createElement('canvas'); fade.width = 4; fade.height = 64;
    { const g = fade.getContext('2d'), f = g.createLinearGradient(0, 0, 0, 64); f.addColorStop(0, '#000'); f.addColorStop(1, '#fff'); g.fillStyle = f; g.fillRect(0, 0, 4, 64); }
    const alphaMap = new THREE.CanvasTexture(fade), drum = new THREE.CylinderGeometry(1, 1, 1, 28, 1, true).translate(0, 0.5, 0);
    const marker = (color, o) => { const m = new THREE.Mesh(drum, glow(color, o)); m.material.alphaMap = alphaMap; scene.add(m); return m; };
    this.gate = marker('#ffd02e', 0.75); this.gate.visible = false;
    const v = [], arrow = [[0, 0, 1], [0.85, 0, -0.1], [0.85, 0, -0.7], [0, 0, 0.4], [-0.85, 0, -0.7], [-0.85, 0, -0.1]];
    for (const t of [[0, 1, 2], [0, 2, 3], [0, 3, 4], [0, 4, 5]]) for (const i of t) v.push(...arrow[i]);
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    this.arrows = new THREE.InstancedMesh(geo, glow('#ffd02e', 0.9), 10);
    this.arrows.frustumCulled = false; this.arrows.visible = false; scene.add(this.arrows);
    this.starts = RACES.map((r) => {
      const p = r.pts[0], m = marker('#ff5a36', 0.6), c = document.createElement('canvas'); c.width = 512; c.height = 128;
      m.position.set(p.x, p.y, p.z); m.scale.set(3, 3.5, 3);
      const g = c.getContext('2d'); g.fillStyle = '#d6281e'; g.fillRect(0, 0, 512, 128); g.strokeStyle = '#fff'; g.lineWidth = 8; g.strokeRect(10, 10, 492, 108);
      g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '800 60px "Overpass Variable", sans-serif'; g.fillText(r.name, 256, 70, 460);
      const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, fog: false })); s.scale.set(5.2, 1.3, 1);
      s.position.set(p.x, p.y + 5 + (['bottom', 'kangch'].includes(r.id) ? 1.5 : 0), p.z); scene.add(s); // two races share a start line
      return { race: r, m, s };
    });
  }
  nearStart() {
    if (this.race) return null;
    const { pos, speed } = this.player, near = this.starts.filter((s) => Math.hypot(s.m.position.x - pos.x, s.m.position.z - pos.z) < 9 && Math.abs(s.m.position.y - pos.y) < 5);
    return speed < 9 && near.length ? near.map((s) => s.race) : null;
  }
  showStarts(on) { for (const s of this.starts) s.m.visible = s.s.visible = on; }

  start(race) {
    this.quit();
    Object.assign(this, { race, time: 0, count: 3.4, leg: 0, corner: -1, left: race.total, best: race.total, near: 1e9, lost: 0, over: null, place: 6, finished: 0, rode: 0, trip: null, cuts: 0, path: [] });
    this.showStarts(false);
    const p = race.pts[0], pl = this.player, ang = race.pts[1].yaw, lines = linesFor(race);
    pl.place({ x: p.x, y: p.y, z: p.z, yaw: ang });
    pl.held = true; pl.energy = 0.6;
    this.crew.forEach((r, i) => {
      const pts = lines[i];
      Object.assign(r, { pts, s: 5 + Math.floor(i / 2) * 3.2 + (i % 2), lane: (i % 2 ? 1 : -1) * 0.8, v: 0, down: 0, y: null, vy: 0, air: false, crank: i, done: 0, skill: race.pace * (0.92 + i * 0.03), shove: 0, yaw: pts[1].yaw, pitch: 0, lean: 0, left: race.total });
      r.m.root.visible = true;
    });
    this.aimGate();
    this.locate();
  }
  quit() {
    if (!this.race) return;
    this.race = null; this.player.held = false;
    this.gate.visible = this.arrows.visible = false;
    for (const r of this.crew) r.m.root.visible = false;
    this.showStarts(true);
  }
  aimGate() {
    const p = verts[this.race.legs[this.leg].to], last = this.leg === this.race.legs.length - 1, r = Math.max(5, p[3] / 2 + 1.5);
    this.gate.visible = true; this.gate.position.set(p[0], p[2] - 0.5, p[1]);
    this.gate.scale.set(r, last ? 26 : 16, r);
    this.gate.material.color.set(last ? '#ffffff' : '#ffd02e');
  }
  /** Where is the player, how long is left from here, and which way do the directions point? */
  locate() {
    const { race, player: pl } = this, leg = race.legs[this.leg], c = cornerNear(pl.pos.x, pl.pos.y, pl.pos.z);
    if (c < 0 || leg.quick.cost[c] > 1e8) return;
    const v = verts[c], off = Math.hypot(v[0] - pl.pos.x, v[1] - pl.pos.z);
    this.left = leg.extra + leg.quick.cost[c] + off / 12;
    this.metres = leg.metres + leg.safe.metres[c];
    if (c === this.corner) return;
    this.corner = c;
    this.path = [c];
    for (let q = c, n = 0; q !== leg.to && n < 4000; n++) { q = leg.safe.next[q]; if (q < 0) break; this.path.push(q); }
  }
  /** Kick the closest rival. Returns their name, or null. */
  kick() {
    const { pos, yaw } = this.player;
    let best = null, bd = 2.6;
    for (const r of this.crew) if (this.race && !r.down && !r.done) { const q = r.m.root.position, d = Math.hypot(q.x - pos.x, q.z - pos.z); if (d < bd && Math.abs(q.y - pos.y) < 1.8) { bd = d; best = r; } }
    const side = best ? Math.sign((best.m.root.position.x - pos.x) * Math.cos(yaw) - (best.m.root.position.z - pos.z) * Math.sin(yaw)) || 1 : 1;
    this.player.kicking = side;
    if (!best) return null;
    best.down = 2.6;
    return best.name;
  }
  get progress() { return this.race ? THREE.MathUtils.clamp(1 - this.left / this.race.total, 0, 1) : 0; }

  /** Moves the race on. Returns events: count, go, gate, cut, shoved, lost, finish. */
  update(dt, time) {
    this.gate.material.opacity = 0.6 + Math.sin(time * 5) * 0.15;
    for (const s of this.starts) s.m.material.opacity = 0.5 + Math.sin(time * 3) * 0.12;
    const { race, player: pl } = this, out = [];
    if (!race) return out;
    if (this.count > 0) {
      const was = Math.ceil(this.count);
      this.count -= dt;
      if (this.count <= 0) { pl.held = false; out.push({ go: true }); } else if (Math.ceil(this.count) !== was || was === 4) out.push({ count: Math.ceil(this.count) });
    } else if (!this.over) this.time += dt;

    if (!this.over && this.count <= 0) {
      this.rode += pl.speed * dt;
      this.locate();
      // A short cut is ground covered faster than the directions would have managed
      const sum = this.metres + this.rode;
      if (this.trip === null || sum > this.trip) this.trip = sum;
      const saved = this.trip - sum;
      this.calm = saved > 45 && !pl.airborne && pl.way && pl.way.k !== 'trail' ? (this.calm ?? 0) + dt : 0;
      if (this.calm > 0.35) { this.cuts++; this.trip = sum; this.calm = 0; out.push({ cut: Math.round(saved) }); }
      const leg = race.legs[this.leg], g = verts[leg.to], reach = Math.max(6, g[3] / 2 + 3);
      if (Math.hypot(g[0] - pl.pos.x, g[1] - pl.pos.z) < reach && Math.abs(g[2] - pl.pos.y) < 6) {
        if (++this.leg === race.legs.length) {
          this.place = 1 + this.crew.filter((r) => r.done).length;
          this.over = { place: this.place, time: this.time, cuts: this.cuts }; this.left = 0;
          this.gate.visible = this.arrows.visible = false;
          out.push({ finish: this.over });
        } else { this.corner = -1; this.trip = null; this.aimGate(); this.locate(); out.push({ gate: this.leg }); }
      }
      // Lost? Offer a way back, then help.
      // Getting closer by the quick way or by the yellow line both count as progress
      if (this.left < this.best - 0.5 || this.metres < this.near - 2) { this.best = Math.min(this.best, this.left); this.near = Math.min(this.near, this.metres); this.lost = 0; } else this.lost += dt;
      if (this.lost > 9 && this.lost - dt <= 9) out.push({ lost: true });
      if (this.lost > 18 && pl.speed < 4) {
        const p = nearestStreet(pl.pos.x, pl.pos.z, pl.pos.y), n = race.legs[Math.min(this.leg, race.legs.length - 1)].safe.next[p.i];
        if (n >= 0) p.yaw = Math.atan2(verts[n][0] - p.x, verts[n][1] - p.z);
        this.lost = 0; this.best = this.near = 1e9; pl.place(p, 3); out.push({ back: true });
      }
    }

    for (const r of this.crew) {
      const pts = r.pts, i = Math.min(pts.length - 2, (r.s / STEP) | 0), a = pts[i], b = pts[i + 1], t = r.s / STEP - i;
      if (this.count <= 0 && !r.done) {
        if (r.down > 0) { r.down -= dt; r.v *= Math.exp(-3.5 * dt); }
        else {
          // Same hills, same gravity; they ease off a little when far ahead and push when behind
          const gap = THREE.MathUtils.clamp((r.left - this.left) / 22, -0.2, 0.17) * (this.over ? 0 : 1), slope = Math.max(a.fall, 0);
          const want = Math.min(Math.sqrt(105 + (G * slope) / 0.0095), a.limit) * r.skill * (1 + gap) * (a.fall < -0.03 ? 0.62 : 1);
          r.v += THREE.MathUtils.clamp(want - r.v, -8 * dt, (3.6 + G * slope * 0.6) * dt);
        }
        r.s += r.v * dt;
        if (r.s >= (pts.length - 1.5) * STEP) { r.done = ++this.finished; r.v = 0; }
      }
      r.left = a.left + (b.left - a.left) * Math.min(1, t);
      const room = Math.max(0.2, Math.min(1.7, a.half - 0.5)), wide = r.lane * room + r.shove;
      r.shove *= Math.exp(-2 * dt);
      const yaw = a.yaw + Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw)) * t, x = a.x + (b.x - a.x) * t + Math.cos(yaw) * wide, z = a.z + (b.z - a.z) * t - Math.sin(yaw) * wide, y = a.y + (b.y - a.y) * t;
      r.y ??= y;
      // They catch air off drops as well
      const falls = r.v * a.fall;
      if (r.air) { r.vy -= 14 * dt; r.y += r.vy * dt; if (r.y <= y) { r.y = y; r.air = false; } } else if (falls - (r.was ?? 0) > 1.6 && r.v > 7) { r.air = true; r.vy = 1; } else r.y = y;
      r.was = THREE.MathUtils.damp(r.was ?? 0, falls, 6, dt);
      const turn = Math.atan2(Math.sin(yaw - r.yaw), Math.cos(yaw - r.yaw));
      r.yaw += turn * (1 - Math.exp(-9 * dt));
      r.lean = THREE.MathUtils.damp(r.lean, THREE.MathUtils.clamp(-turn * 1.6, -0.5, 0.5), 6, dt);
      r.pitch = THREE.MathUtils.damp(r.pitch, r.air ? 0.1 : Math.atan(a.fall), 8, dt);
      if (r.v < 13 && a.fall < 0.12) r.crank += dt * Math.min(11, r.v * 1.1);
      r.m.root.position.set(x, r.y + 0.055, z);
      r.m.root.rotation.set(r.pitch, r.yaw, 0, 'YXZ');
      r.m.pose({ spin: (r.v / r.m.radius) * dt, steer: turn, lean: r.lean, crank: r.crank, crouch: a.fall > 0.1 || r.air ? 1 : 0.3, trick: null, down: r.down > 1.1 ? Math.min(1.5, r.down) : r.down > 0 ? r.down * 0.9 : 0 });
      // Shoulder to shoulder
      if (r.done || r.down || this.count > 0) continue;
      const dx = pl.pos.x - x, dz = pl.pos.z - z, d = Math.hypot(dx, dz);
      if (d < 0.95 && d > 0.01 && Math.abs(pl.pos.y - r.y) < 1.4) {
        const k = 0.95 - d, sx = dx * Math.cos(yaw) - dz * Math.sin(yaw);
        pl.pos.x += (dx / d) * k * 0.6; pl.pos.z += (dz / d) * k * 0.6;
        r.shove -= Math.sign(sx) * k * 0.6;
        if ((r.rest ?? 0) < time) { r.rest = time + 3; pl.vel.x += Math.cos(yaw) * Math.sign(sx) * 2; pl.vel.z -= Math.sin(yaw) * Math.sign(sx) * 2; out.push({ shoved: r.name }); }
      }
    }
    if (!this.over) this.place = 1 + this.crew.filter((r) => r.done || r.left < this.left).length;

    this.arrows.visible = !this.over;
    if (!this.over) {
      const o = new THREE.Object3D(); o.rotation.order = 'YXZ';
      let k = 0, run = -7;
      for (let i = 1; i < this.path.length && k < 10; i++) {
        const p = verts[this.path[i - 1]], q = verts[this.path[i]], d = Math.hypot(q[0] - p[0], q[1] - p[1]);
        if ((run += d) < 9 || d < 0.3) continue;
        run = 0;
        const way = Math.atan2(q[0] - p[0], q[1] - p[1]), out = split.has(this.path[i]) ? LEFT : 0;
        o.position.set(q[0] + Math.cos(way) * out, q[2] + 0.42, q[1] - Math.sin(way) * out); o.rotation.set(Math.atan((p[2] - q[2]) / d), way, 0);
        o.scale.setScalar(Math.min(1.2, q[3] * 0.33)); o.updateMatrix(); this.arrows.setMatrixAt(k++, o.matrix);
      }
      this.arrows.count = k;
      this.arrows.instanceMatrix.needsUpdate = true;
    }
    return out;
  }
}
