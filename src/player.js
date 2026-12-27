// The rider: pedalling, gravity, hops, tricks and crashes.
import * as THREE from 'three';
import { RIDE } from './bikes.js';
import { FOOT, bounds, nearestStreet, pushFromWalls, surface, trunks } from './map.js';

const { clamp, damp } = THREE.MathUtils, G = 14;
/** How well a tyre holds on each kind of ground. Leaning, braking and landing all share this. */
const HOLD = { plank: 0.95, roof: 0.92, trail: 0.7, path: 0.74, steps: 0.84, pedestrian: 0.88, living_street: 0.9, footway: 0.93, service: 0.96, residential: 0.97 };
/** How bumpy it is: this shakes the suspension, not the steering. */
const BUMPS = { plank: 0.3, roof: 0.06, trail: 0.85, path: 0.6, steps: 1, footway: 0.16, pedestrian: 0.14, service: 0.16 };
/** Tricks run on a timer: land before one is mostly done and you come off. */
export const TRICKS = {
  hands: { name: 'No-hander', time: 0.5, gain: 0.16, points: 100 },
  superman: { name: 'Superman', time: 0.62, gain: 0.24, points: 150 },
  spin: { name: '360 spin', time: 0.7, gain: 0.26, points: 180 },
  flip: { name: 'Backflip', time: 0.78, gain: 0.34, points: 250 },
  // With sprint held: harder, longer, worth more
  whip: { name: 'Tailwhip', time: 0.66, gain: 0.3, points: 220 },
  front: { name: 'Front flip', time: 0.86, gain: 0.4, points: 320 },
  spin2: { name: '720 spin', time: 1.02, gain: 0.5, points: 420 },
};

export class Player {
  constructor(model, ride = {}) {
    this.model = model; this.ride = { ...RIDE, ...ride };
    this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3();
    Object.assign(this, { yaw: 0, pitch: 0, roll: 0, lean: 0, steer: 0, slope: 0, climb: 0, crank: 0, crouch: 0, charge: 0, energy: 0.6, airborne: false, airTime: 0, slide: 0, impact: 0, landed: 0, edge: false, down: 0, held: false, trick: null, news: [], safe: null, safeAge: 0, time: 0, tip: 0, tipping: 0, load: 1, nose: 0, nosing: 0, fork: 0, forking: 0, shock: 0, shocking: 0, bob: 0, bobbing: 0, wasClimb: 0, fling: null, tiltBack: 0 });
  }
  place({ x, y, z, yaw }, speed = 0) {
    this.pos.set(x, y, z);
    this.vel.set(Math.sin(yaw) * speed, 0, Math.cos(yaw) * speed);
    Object.assign(this, { yaw, airborne: false, airTime: 0, climb: 0, down: 0, trick: null, charge: 0, slope: 0, pitch: 0, steer: 0, tip: 0, tipping: 0, nose: 0, nosing: 0, load: 1, wasClimb: 0, fling: null, safe: { x, y, z, yaw }, wheelie: 0, holding: 0, tricksUp: 0, apex: y, flow: 0 });
  }
  /** Back to the last bit of street under the wheels, or the nearest one. */
  reset(speed = 0) {
    const p = this.rescue?.() ?? (this.safe && Math.hypot(this.safe.x - this.pos.x, this.safe.z - this.pos.z) < 60 ? this.safe : nearestStreet(this.pos.x, this.pos.z, this.pos.y));
    this.place(p, speed);
  }
  get speed() { return Math.hypot(this.vel.x, this.vel.z); }

  crash(why) {
    if (this.down) return;
    this.down = 1.5; this.trick = null; this.charge = 0;
    this.news.push({ crash: why });
    // Rider and bike part company: the rider keeps most of the speed and tumbles on ahead
    const q = Math.sin(this.yaw), c = Math.cos(this.yaw), v = this.vel, bounce = why === 'wall' || why === 'bank' ? 0.35 : 0.8, side = Math.random() < 0.5 ? -1 : 1;
    this.fling = { x: this.pos.x, y: this.pos.y + 0.5, z: this.pos.z, vx: v.x * bounce + c * side * 1.2, vy: 2.4 + this.speed * 0.16, vz: v.z * bounce - q * side * 1.2, turn: 0, spin: 3 + this.speed * 0.55, roll: 0, rolling: side * (1 + Math.random() * 3), yaw: this.yaw };
    this.whirl = side * Math.min(5, 1 + this.speed * 0.3); this.justFell = true;
    this.vel.multiplyScalar(0.45);
    this.energy = Math.max(0, this.energy - 0.1);
  }
  /** E in the air does a trick, chosen by the direction held. */
  startTrick({ gas, brake, steer, sprint }) {
    if (!this.airborne || this.trick || this.down) return false;
    const kind = sprint ? (Math.abs(steer) > 0.4 ? 'spin2' : brake ? 'front' : 'whip') : Math.abs(steer) > 0.4 ? 'spin' : brake ? 'flip' : gas ? 'superman' : 'hands';
    this.trick = { kind, t: 0, dir: Math.sign(steer) || 1, ...TRICKS[kind] };
    return true;
  }

  update(dt, input) {
    this.impact = 0; this.landed = 0; this.edge = false; this.time += dt;
    if (this.down) {
      this.down -= dt;
      this.yaw += this.whirl * dt; this.whirl *= Math.exp(-2.6 * dt);
      const b = this.fling;
      if (b) {
        b.vy -= G * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.turn += b.spin * dt; b.roll += b.rolling * dt;
        const wall = pushFromWalls(b.x, b.z, b.y, 0.35);
        if (wall) { b.x += wall[0]; b.z += wall[1]; b.vx *= 0.3; b.vz *= 0.3; }
        const g = surface(b.x, b.z, b.y + 0.4).h + 0.22;
        if (b.y < g) { b.y = g; if (b.vy < -2) b.vy *= -0.32; else b.vy = 0; const f = Math.exp(-5 * dt); b.vx *= f; b.vz *= f; b.spin *= Math.exp(-4.5 * dt); b.rolling *= Math.exp(-4 * dt); }
      }
      input = { gas: 0, brake: 0, steer: 0, hop: false, sprint: false, trick: false };
      if (this.down <= 0) { this.down = 0; this.reset(3); this.news.push({ up: true }); }
    }
    if (this.held) { this.vel.set(0, 0, 0); input = { ...input, gas: 0, brake: 0, steer: 0, hop: false, sprint: false, trick: false }; }
    // Hold to crouch, let go to jump
    if (input.hop && !this.airborne) this.charge = Math.min(1, this.charge + dt / 0.35);
    else if (this.charge && !this.airborne && !this.down) {
      this.airborne = true; this.airTime = 0;
      this.vel.y = (3.4 + 2.9 * this.charge) * this.ride.pop + clamp(this.climb, -4, 4);
      this.charge = 0;
      this.news.push({ hop: true });
    } else this.charge = 0;
    // Hold the trick key on the ground for a wheelie, as long as the energy lasts
    this.holding = input.trick && !this.airborne && !input.brake && !this.charge && this.speed > 2.5 && this.energy > 0.01 ? this.holding + dt : 0;
    if (this.holding > 0.22) { this.wheelie += dt; this.energy = Math.max(0, this.energy - 0.13 * dt); if (!input.gas) input = { ...input, gas: 0.5 }; } else { if (this.wheelie > 0.5 && !this.down) this.news.push({ wheelie: this.wheelie }); this.wheelie = 0; }
    this.sprinting = !!input.sprint && !!input.gas && this.energy > 0.01 && !this.airborne;
    this.energy = clamp(this.energy + (this.sprinting ? -0.2 : 0.035 * this.ride.refill) * dt, 0, 1);
    if (this.trick) {
      this.trick.t += (dt * this.ride.flick) / this.trick.time;
      if (this.trick.t >= 1) { this.energy = Math.min(1, this.energy + this.trick.gain); this.news.push({ trick: this.trick.name, kind: this.trick.kind, points: this.trick.points, nth: ++this.tricksUp }); this.trick = null; }
    }
    const n = Math.ceil(dt / (1 / 120));
    for (let i = 0; i < n; i++) this.step(dt / n, input);
    this.safeAge += dt;
    if (!this.airborne && !this.down && this.way && this.safeAge > 0.4 && this.speed > 1) { this.safeAge = 0; this.safe = { x: this.pos.x, y: this.pos.y, z: this.pos.z, yaw: this.yaw }; }
    this.pose(dt, input);
  }

  step(dt, { gas, brake, steer }) {
    const s = this.ride, { pos: p, vel: v } = this, fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    let f = v.x * fx + v.z * fz, side = v.x * fz - v.z * fx; // forward and sideways (left) speed
    this.steer = damp(this.steer, steer, 10, dt);
    const road = surface(p.x, p.z, p.y);
    this.way = road.way;
    const rough = road.way || p.y > road.low + 1.5 ? 1 : 0.62;
    // Grip depends on the ground and on how hard the tyres are pressed into it: light over a crest, heavy in a dip
    const hold = (road.way ? HOLD[road.way.k] ?? 1 : 0.66) ** s.loose * clamp(this.load, 0.35, 1.25), skid = brake && Math.abs(steer) > 0.3 && f > 4.5;
    if (!this.airborne) {
      const top = (this.sprinting ? s.sprint : s.pedal) * rough * (1 + 0.2 * this.flow);
      if (gas) f += s.power * (1 + 0.25 * this.flow) * (this.sprinting ? 1.35 : 1) * gas * dt * Math.max(0, 1 - f / top) * (f < 0 ? 2 : 1);
      if (brake) f -= (f > 0.3 ? (skid ? 5 : 12.5 * Math.min(1, hold + 0.08)) : 4 * Math.max(0, 1 + f / 2.5)) * brake * dt;
      const a = Math.atan(clamp(this.slope, -1, 1));
      let pull = 9.4 * Math.sin(a);
      if (pull > 0 && gas) pull = Math.min(pull * 0.7, 2.6); // everyone rides up these hills, so help a little
      f -= pull * dt;
      f -= f * Math.abs(f) * s.drag * (1 - 0.18 * this.flow) * (rough < 1 ? 3.5 : 1) * dt + Math.sign(f) * Math.min(Math.abs(f), (rough < 1 ? 1.4 : 0.3) * dt);
      if (!gas && Math.abs(f) < 0.8 && (Math.abs(this.slope) < 0.07 || brake)) f *= 1 - 8 * dt;
      if (this.down) f *= 1 - 2.2 * dt;
      // You steer by leaning. The bike takes a moment to tip in and swings through a little when you flick it back,
      // slower to answer the faster you go, and it is the lean that brings the front wheel round.
      const quick = 15.5 - clamp(Math.abs(f) - 6, 0, 12) * 0.32, goal = steer * (0.72 + 0.28 * Math.min(1, hold));
      this.tipping += ((goal - this.tip) * quick * quick - 2 * 0.74 * quick * this.tipping) * dt; this.tip += this.tipping * dt;
      this.yaw += this.tip * s.turn * clamp(f / 4.5, -1, 1) / (1 + Math.max(0, Math.abs(f) - 6) * 0.06) * (skid ? 1.5 : 1) * dt;
      if (brake && !skid && hold < 0.8 && f > 7) this.yaw += Math.sin(this.time * 11) * (0.8 - hold) * 0.9 * dt; // the back wheel wanders under braking on loose ground
      side *= Math.exp(-(skid ? 2 : s.grip * hold * hold) * dt);
    } else {
      this.yaw += this.steer * 1.1 * dt;
      this.tipping += ((steer * 0.8 - this.tip) * 60 - 11 * this.tipping) * dt; this.tip += this.tipping * dt;
      this.tiltBack = damp(this.tiltBack, (brake ? 0.42 : 0) - (this.trick ? 0 : gas * 0.1), 5, dt); // brake lifts the front, pedalling drops it
    }
    const c = Math.cos(this.yaw), q = Math.sin(this.yaw);
    if (!this.airborne) { // Turning leaves some of the old direction behind, which is what makes it slide
      const ox = fx * f + fz * side, oz = fz * f - fx * side, f2 = ox * q + oz * c, s2 = ox * c - oz * q, keep = f2 + (Math.abs(f) - Math.abs(f2)) * 0.85 * Math.sign(f);
      v.x = q * keep + c * s2; v.z = c * keep - q * s2;
      this.slide = Math.abs(s2);
    } else this.slide = 0;

    // Paths, stairs and high planks are narrow, so they hold your line the way a handrail would. Hop to leave them.
    if (!this.airborne && !this.down && road.line && (FOOT.has(road.way.k) || road.line.high)) {
      const l = road.line, along = Math.sign(v.x * l.ux + v.z * l.uz) || 1, off = Math.atan2(l.ux * along, l.uz * along) - this.yaw, e = Math.atan2(Math.sin(off), Math.cos(off));
      if (f > 2.5 && Math.abs(e) < 0.9) this.yaw += e * 2.6 * (1 - Math.abs(steer) * 0.55) * dt;
      const nx = l.uz, nz = -l.ux, lat = (p.x - l.cx) * nx + (p.z - l.cz) * nz, out = Math.sign(lat), going = (v.x * nx + v.z * nz) * out;
      if (Math.abs(lat) > l.hw - 0.55) { const k = 1 - Math.exp(-22 * dt); if (going > 0) { v.x -= nx * out * going * k; v.z -= nz * out * going * k; } p.x -= nx * out * dt * 1.2; p.z -= nz * out * dt * 1.2; }
    }

    // Banks too steep to climb
    const sp = Math.hypot(v.x, v.z);
    if (sp > 0.05) {
      const ax = p.x + (v.x / sp) * 1.2, az = p.z + (v.z / sp) * 1.2, ahead = surface(ax, az, p.y);
      if (!ahead.way && surface(ax, az, p.y + 0.9).h > p.y + 1.5) {
        this.impact = Math.max(this.impact, sp); this.why = 'bank';
        v.x *= -0.25; v.z *= -0.25;
      }
    }
    p.x += v.x * dt; p.z += v.z * dt;
    const m = 7;
    if (p.x < bounds.x0 + m || p.x > bounds.x1 - m || p.z < bounds.z0 + m || p.z > bounds.z1 - m) {
      p.x = clamp(p.x, bounds.x0 + m, bounds.x1 - m); p.z = clamp(p.z, bounds.z0 + m, bounds.z1 - m);
      v.x *= 0.9; v.z *= 0.9;
      this.edge = true;
    }
    for (const e of s.ends) {
      const push = pushFromWalls(p.x + q * e, p.z + c * e, p.y, s.width);
      if (!push) continue;
      const [ox, oz] = push, l = Math.hypot(ox, oz) || 1, nx = ox / l, nz = oz / l, into = -(v.x * nx + v.z * nz);
      p.x += Math.min(l, 1) * nx; p.z += Math.min(l, 1) * nz;
      if (into > 0) {
        v.x += nx * into * 1.2; v.z += nz * into * 1.2;
        this.impact = Math.max(this.impact, into); this.why = 'wall';
        this.yaw += clamp((nx * c - nz * q) * Math.sign(e) * into * 0.02, -0.08, 0.08); // glance along the wall
      }
    }
    // Tree trunks
    if (!road.way || road.line?.d > road.line?.hw - 1) for (const [tx, tz, tr, ty] of trunks.near(p.x, p.z, 1)) {
      const ox = p.x - tx, oz = p.z - tz, d = Math.hypot(ox, oz), reach = tr + s.width;
      if (d >= reach || d < 0.001 || Math.abs(p.y - ty) > 3.5) continue;
      const nx = ox / d, nz = oz / d, into = -(v.x * nx + v.z * nz);
      p.x += nx * (reach - d); p.z += nz * (reach - d);
      if (into > 0) { v.x += nx * into * 1.15; v.z += nz * into * 1.15; this.impact = Math.max(this.impact, into); this.why = 'tree'; }
    }
    if (this.impact > s.wallCrash) this.crash(this.why === 'tree' ? 'tree' : 'wall');

    // Up and down
    const h = surface(p.x, p.z, p.y).h;
    if (this.airborne) {
      if (this.airTime === 0) { this.apex = p.y; this.tricksUp = 0; }
      v.y -= G * dt; p.y += v.y * dt; this.airTime += dt; this.apex = Math.max(this.apex, p.y);
      if (p.y <= h && (v.y < 0 || p.y < h - 0.35)) {
        this.landed = Math.max(this.landed, -v.y);
        this.airborne = false; p.y = h;
        const t = this.trick;
        // How the wheels meet the ground matters. Match the slope and you keep your speed; get it wrong and you lose some.
        const fx2 = Math.sin(this.yaw), fz2 = Math.cos(this.yaw), rise2 = (surface(p.x + fx2 * 0.7, p.z + fz2 * 0.7, p.y + 0.6).h - surface(p.x - fx2 * 0.7, p.z - fz2 * 0.7, p.y + 0.6).h) / 1.4, off = Math.abs(-Math.atan(clamp(rise2, -1.2, 1.2)) - this.pitch);
        this.forking += this.landed * (0.12 + Math.max(0, this.pitch) * 0.1); this.shocking += this.landed * (0.12 + Math.max(0, -this.pitch) * 0.1); this.bobbing += this.landed * 0.16;
        if (this.airTime > 0.4 && this.landed > 3) {
          if (off < 0.16) { v.x *= 1.03; v.z *= 1.03; this.smooth = true; }
          else if (off > 0.42) { const k = 1 - clamp((off - 0.42) * 0.55, 0, 0.3); v.x *= k; v.z *= k; }
        }
        this.climb = clamp(v.y, -6, 0); v.y = 0; this.wasClimb = this.climb; this.load = 1;
        if (t && t.t < 0.72) this.crash('trick');
        else if (this.landed > s.fallCrash) this.crash('fall');
        else if (off > 1.05 && this.landed > 6) this.crash('nose');
        else {
          if (t) { this.energy = Math.min(1, this.energy + t.gain); this.news.push({ trick: t.name, kind: t.kind, points: t.points, nth: ++this.tricksUp }); }
          if (this.airTime > 0.45) this.news.push({ air: this.airTime, smooth: this.smooth, fell: this.apex - p.y });
          this.smooth = false;
        }
        this.trick = null;
      }
    } else {
      // Leave the ground when it falls away faster than you do: stair tops, kerbs, kickers.
      const next = sp > 5.5 ? surface(p.x + v.x * 0.12, p.z + v.z * 0.12, p.y).h : h, falls = (next - h) / 0.12;
      if (h < p.y - 0.22 - sp * 0.014 || (sp > 5.5 && Math.abs(this.steer) < 0.55 && this.climb - falls > 3.1)) { this.airborne = true; this.airTime = 0; v.y = clamp(this.climb, -6, 7); }
      else { const rise = (h - p.y) / dt; p.y = damp(p.y, h, 42, dt); this.climb = damp(this.climb, clamp(rise, -11, 9), 16, dt); }
      this.load = damp(this.load, clamp(1 + (this.climb - this.wasClimb) / dt / G, 0.2, 1.8), 14, dt); this.wasClimb = this.climb;
    }
  }

  /** Fork, shock and the rider's own arms and legs: three sprung weights that take up what the ground does. */
  springs(dt, gas, brake) {
    const sp = this.speed, f = this.vel.x * Math.sin(this.yaw) + this.vel.z * Math.cos(this.yaw), bump = this.airborne || this.down ? 0 : (BUMPS[this.way?.k] ?? (this.way ? 0.05 : 0.7)) * clamp(sp / 9, 0, 1.2) * this.ride.soft;
    const n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n;
    const slowing = brake && f > 1 && !this.airborne ? 1 : 0, heave = clamp((this.load - 1) * 9, -8, 8);
    const lift = this.airborne || this.down ? 0 : this.wheelie ? -0.62 : slowing && f > 5 ? 0.09 + clamp(-this.slope, 0, 0.5) * 0.3 : gas && this.sprinting && f < 7 ? -0.15 : 0; // hard on the brakes the back wheel lifts; a hard start lifts the front
    for (let i = 0; i < n; i++) {
      const t = this.time + i * h, shake = bump * 22;
      this.forking += (-420 * this.fork - 21 * this.forking + slowing * 17 + heave + shake * Math.sin(t * 47 + 1.3 * Math.sin(t * 13)) - (this.airborne ? 12 : 0)) * h; this.fork = clamp(this.fork + this.forking * h, -0.05, 0.13);
      this.shocking += (-420 * this.shock - 21 * this.shocking - slowing * 10 + (gas ? 5 : 0) + heave + shake * Math.sin(t * 43 + 2 + 1.1 * Math.sin(t * 11)) - (this.airborne ? 12 : 0)) * h; this.shock = clamp(this.shock + this.shocking * h, -0.05, 0.13);
      this.bobbing += (-120 * this.bob - 13 * this.bobbing + heave * 1.4 + bump * 6 * Math.sin(t * 23) - (this.airborne ? 4 : 0)) * h; this.bob = clamp(this.bob + this.bobbing * h, -0.1, 0.24);
      this.nosing += ((lift - this.nose) * 70 - 11 * this.nosing) * h; this.nose += this.nosing * h;
    }
  }
  /** The tumbling rider, as seen from the bike. */
  local(b) {
    const dx = b.x - this.pos.x, dz = b.z - this.pos.z, c = Math.cos(this.yaw), q = Math.sin(this.yaw);
    return { x: dx * c - dz * q, y: b.y - this.pos.y, z: dx * q + dz * c, turn: b.turn, roll: b.roll, yaw: b.yaw - this.yaw };
  }

  /** Tilt the visible model to match the ground, and move the rider. */
  pose(dt, { gas, brake }) {
    this.springs(dt, gas, brake);
    const { pos: p, model: m } = this, q = Math.sin(this.yaw), c = Math.cos(this.yaw), f = this.vel.x * q + this.vel.z * c;
    let pitch;
    if (!this.airborne) {
      const at = (a) => clamp(surface(p.x + q * a, p.z + c * a, p.y + 0.5).h, p.y - 0.9, p.y + 0.9);
      this.slope = (at(RIDE.base) - at(-RIDE.base)) / (2 * RIDE.base);
      pitch = -Math.atan(this.slope);
    } else pitch = clamp(-Math.atan2(this.vel.y, Math.max(6, this.speed)) * 0.8 - this.tiltBack, -0.9, 0.75);
    this.pitch = damp(this.pitch, pitch, this.airborne ? 4 : 13, dt);
    this.lean = -this.tip * clamp(Math.abs(f) / 11, 0, 1) * (this.airborne ? 0.4 : 0.66);
    const chatter = !this.airborne && this.way?.k === 'steps' ? clamp(this.speed / 9, 0, 1) : 0;
    this.chatter = chatter;
    m.root.position.set(p.x, p.y + 0.055 + Math.abs(Math.sin(this.time * 42)) * 0.03 * chatter + Math.abs(Math.sin(this.nose)) * 0.5, p.z);
    m.root.rotation.set(this.pitch + this.nose, this.yaw, 0, 'YXZ');
    if (gas && !this.airborne && this.speed < this.ride.sprint) this.crank += dt * clamp(f * 1.1, 2.5, this.sprinting ? 16 : 11);
    const push = gas && !this.airborne && !this.down && this.speed < this.ride.sprint ? Math.sin(this.crank) * (this.sprinting ? 0.13 : 0.035) : 0; // the bike rocks from side to side under hard pedalling
    this.rock = damp(this.rock ?? 0, push, 14, dt);
    this.crouch = damp(this.crouch, this.charge ? 1.5 : this.airborne ? 0.8 : this.slope < -0.1 || this.sprinting || brake ? 1 : 0.15, 9, dt);
    m.pose({ spin: (f / m.radius) * dt, steer: this.steer * clamp(1.2 - f / 22, 0.25, 1), lean: this.lean, rock: this.rock, fork: this.fork, shock: this.shock, bob: this.bob, shift: this.tip * clamp(f / 14, 0, 1), fling: this.fling && this.local(this.fling), crank: this.crank, crouch: this.crouch, trick: this.trick, down: this.down, kick: this.kicking ?? 0 });
    if (this.kicking) this.kicking = Math.abs(this.kicking) - dt * 3 <= 0 ? 0 : Math.sign(this.kicking) * (Math.abs(this.kicking) - dt * 3);
  }
}
