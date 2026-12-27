// Downhill races: routes through real stairs and lanes, rivals, gates and results.
import * as THREE from 'three';
import { findRoute, nearestStreet, verts } from './map.js';
import { cyclist } from './models.js';

export const RACES = [
  { id: 'steps', name: 'Palace Steps', from: [40, 240], to: [-275, 250], foot: 0.3, about: 'Tsuklakhang to Lal Bazaar', pace: 0.86 },
  { id: 'ridge', name: 'Ridge Rush', from: [209, -345], to: [-275, 235], foot: 0.3, about: 'The Flower Centre to Lal Bazaar', pace: 0.9 },
  { id: 'enchey', name: 'Enchey Drop', from: [500, -883], to: [-142, -215], foot: 0.3, about: 'The monastery to MG Marg', pace: 0.94 },
  { id: 'ropeway', name: 'Beat the Ropeway', from: [-71, 528], to: [-750, 1177], foot: 0.3, about: 'Tashiling to Deorali', pace: 0.97 },
  { id: 'bottom', name: 'Top to Bottom', from: [500, -883], to: [-884, 1386], foot: 0.3, about: 'Enchey to Do Drul Chorten', pace: 1 },
];
const STEP = 3, G = 9.4;
for (const r of RACES) {
  const ids = findRoute(nearestStreet(...r.from).i, nearestStreet(...r.to).i, r.foot), raw = ids.map((i) => verts[i]);
  // Even steps along the route, then the bend and slope at each one
  const pts = [];
  let carry = 0;
  for (let i = 1; i < raw.length; i++) {
    const a = raw[i - 1], b = raw[i], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let d = carry;
    for (; d < len; d += STEP) { const t = d / len; pts.push({ x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, y: a[2] + (b[2] - a[2]) * t, half: (a[3] + (b[3] - a[3]) * t) / 2 }); }
    carry = d - len;
  }
  const at = (i) => pts[Math.max(0, Math.min(pts.length - 1, i))];
  pts.forEach((p, i) => {
    const a = at(i - 2), b = at(i + 2), d = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    p.yaw = Math.atan2(b.x - a.x, b.z - a.z); p.fall = (a.y - b.y) / d; p.s = i * STEP;
  });
  pts.forEach((p, i) => {
    const a = at(i - 2).yaw, b = at(i + 2).yaw, k = Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a))) / (4 * STEP);
    p.limit = Math.min(19, Math.sqrt(13 / Math.max(k, 0.02)));
  });
  for (let i = pts.length - 2; i >= 0; i--) pts[i].limit = Math.min(pts[i].limit, Math.sqrt(pts[i + 1].limit ** 2 + 2 * 7 * STEP)); // brake in time
  r.pts = pts; r.length = pts.length * STEP; r.drop = Math.round(pts[0].y - pts.at(-1).y);
  const n = Math.max(4, Math.round(r.length / 120));
  r.gates = Array.from({ length: n }, (_, i) => Math.round(((i + 1) / n) * (pts.length - 1)));
}

const CREW = [['Pema', '#2f6f8f'], ['Karma', '#7a4a78'], ['Tshering', '#3f7f56'], ['Diki', '#e87c3a'], ['Nima', '#f0efe8']];
export const ordinal = (n) => n + (['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] ?? 'th');
export const clock = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;

export class Racing {
  constructor(scene, player) {
    this.player = player; this.race = null; this.over = null;
    this.crew = CREW.map(([name, shirt]) => { const m = cyclist({ frame: shirt, shirt, helmet: '#e9e4d6' }); m.root.visible = false; scene.add(m.root); return { name, m }; });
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
      s.position.set(p.x, p.y + 5 + (r.id === 'bottom' ? 1.5 : 0), p.z); scene.add(s); // two races share a start line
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
    Object.assign(this, { race, time: 0, count: 3.4, next: 0, index: 0, best: 0, lost: 0, over: null, place: 6, finished: 0 });
    this.showStarts(false);
    const p = race.pts[0], pl = this.player, ang = race.pts[1].yaw;
    pl.place({ x: p.x, y: p.y, z: p.z, yaw: ang });
    pl.held = true; pl.energy = 0.6;
    pl.rescue = () => { const q = race.pts[Math.min(race.pts.length - 2, this.index)]; return { x: q.x, y: q.y, z: q.z, yaw: q.yaw }; };
    this.crew.forEach((r, i) => {
      Object.assign(r, { s: 5 + Math.floor(i / 2) * 3.2 + (i % 2), side: i % 2 ? 0.55 : -0.55, lane: (i % 2 ? 1 : -1) * 0.8, v: 0, down: 0, y: null, vy: 0, air: false, crank: i, done: 0, skill: race.pace * (0.9 + i * 0.045), shove: 0, yaw: ang, pitch: 0, lean: 0 });
      r.m.root.visible = true;
    });
    this.aimGate();
  }
  quit() {
    if (!this.race) return;
    this.race = null; this.player.held = false; this.player.rescue = null;
    this.gate.visible = this.arrows.visible = false;
    for (const r of this.crew) r.m.root.visible = false;
    this.showStarts(true);
  }
  aimGate() {
    const p = this.race.pts[this.race.gates[this.next]], last = this.next === this.race.gates.length - 1;
    this.gate.visible = true; this.gate.position.set(p.x, p.y - 0.5, p.z);
    this.gate.scale.set(Math.max(3.2, p.half + 1), last ? 14 : 7, Math.max(3.2, p.half + 1));
    this.gate.material.color.set(last ? '#ffffff' : '#ffd02e');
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
  get progress() { return this.race ? this.index * STEP : 0; }

  /** Moves the race on. Returns events: count, go, gate, shoved, finish. */
  update(dt, time) {
    this.gate.material.opacity = 0.6 + Math.sin(time * 5) * 0.15;
    for (const s of this.starts) s.m.material.opacity = 0.5 + Math.sin(time * 3) * 0.12;
    const { race, player: pl } = this, out = [];
    if (!race) return out;
    const { pts, gates } = race;
    if (this.count > 0) {
      const was = Math.ceil(this.count);
      this.count -= dt;
      if (this.count <= 0) { pl.held = false; out.push({ go: true }); } else if (Math.ceil(this.count) !== was || was === 4) out.push({ count: Math.ceil(this.count) });
    } else if (!this.over) this.time += dt;

    // Where along the route is the player? Shortcuts are fine as long as every gate is touched.
    if (!this.over) {
      const from = this.next ? gates[this.next - 1] : 0, to = gates[this.next];
      let bd = 1e9;
      for (let i = from; i <= to; i++) { const p = pts[i], d = (p.x - pl.pos.x) ** 2 + (p.z - pl.pos.z) ** 2 + (p.y - pl.pos.y) ** 2 * 2; if (d < bd) { bd = d; this.index = i; } }
      this.off = Math.sqrt(bd);
      const g = pts[to], reach = Math.max(5, g.half + 2.5);
      if (Math.hypot(g.x - pl.pos.x, g.z - pl.pos.z) < reach && Math.abs(g.y - pl.pos.y) < 6) {
        this.next++; this.index = to; this.best = to; this.lost = 0;
        if (this.next === gates.length) {
          this.place = 1 + this.crew.filter((r) => r.done).length;
          this.over = { place: this.place, time: this.time };
          this.gate.visible = this.arrows.visible = false;
          pl.rescue = null;
          out.push({ finish: this.over });
        } else { this.aimGate(); out.push({ gate: this.next, of: gates.length }); }
      }
    }

    // Lost? Offer a way back, then help.
    if (!this.over && this.count <= 0) {
      if (this.index > this.best) { this.best = this.index; this.lost = 0; } else this.lost += dt;
      if (this.lost > 5 && this.lost - dt <= 5) out.push({ lost: true });
      if (this.lost > 10) { this.lost = 0; pl.reset(3); out.push({ back: true }); }
    }

    const mine = this.index * STEP;
    for (const r of this.crew) {
      const i = Math.min(pts.length - 2, (r.s / STEP) | 0), a = pts[i], b = pts[i + 1], t = r.s / STEP - i;
      if (this.count <= 0 && !r.done) {
        if (r.down > 0) { r.down -= dt; r.v *= Math.exp(-3.5 * dt); }
        else {
          // Same hills, same gravity; they ease off a little when far ahead and push when behind
          const gap = THREE.MathUtils.clamp((mine - r.s) / 130, -0.2, 0.16) * (this.over ? 0 : 1), slope = Math.max(a.fall, 0);
          const want = Math.min(Math.sqrt(105 + (G * slope) / 0.0095), a.limit) * r.skill * (1 + gap) * (a.fall < -0.03 ? 0.62 : 1);
          r.v += THREE.MathUtils.clamp(want - r.v, -8 * dt, (3.6 + G * slope * 0.6) * dt);
        }
        r.s += r.v * dt;
        if (r.s >= race.length - STEP * 1.5) { r.done = ++this.finished; r.v = 0; }
      }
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
      r.m.root.position.set(x, r.y, z);
      r.m.root.rotation.set(r.pitch, r.yaw, 0, 'YXZ');
      r.m.pose({ spin: (r.v / 0.35) * dt, steer: turn, lean: r.lean, crank: r.crank, crouch: a.fall > 0.1 || r.air ? 1 : 0.3, trick: null, down: r.down > 1.1 ? Math.min(1.5, r.down) : r.down > 0 ? r.down * 0.9 : 0 });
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
    if (!this.over) this.place = 1 + this.crew.filter((r) => r.done || r.s > mine).length;

    this.arrows.visible = !this.over;
    if (!this.over) {
      const o = new THREE.Object3D(); o.rotation.order = 'YXZ';
      for (let k = 0; k < 10; k++) {
        const p = pts[Math.min(gates.at(-1), Math.ceil((this.index + 2) / 3) * 3 + k * 3)];
        o.position.set(p.x, p.y + 0.42, p.z); o.rotation.set(Math.atan(p.fall), p.yaw, 0);
        o.scale.setScalar(Math.min(1.2, p.half * 0.65)); o.updateMatrix(); this.arrows.setMatrixAt(k, o.matrix);
      }
      this.arrows.instanceMatrix.needsUpdate = true;
    }
    return out;
  }
}
