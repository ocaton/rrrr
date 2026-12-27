// The rider: pedalling, gravity, hops, tricks and crashes.
import * as THREE from 'three';
import { FOOT, bounds, nearestStreet, pushFromWalls, surface } from './map.js';

const { clamp, damp } = THREE.MathUtils, G = 14;
export const RIDE = { pedal: 10.5, sprint: 15, power: 7.5, drag: 0.0088, turn: 2.6, grip: 9, width: 0.38, ends: [0.55, -0.45], base: 0.55, wallCrash: 8.5, fallCrash: 19 };
/** Tricks run on a timer: land before one is mostly done and you come off. */
export const TRICKS = {
  hands: { name: 'No-hander', time: 0.5, gain: 0.16 },
  spin: { name: '360 spin', time: 0.7, gain: 0.26 },
  flip: { name: 'Backflip', time: 0.78, gain: 0.34 },
  superman: { name: 'Superman', time: 0.62, gain: 0.24 },
};

export class Player {
  constructor(model) {
    this.model = model;
    this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3();
    Object.assign(this, { yaw: 0, pitch: 0, roll: 0, lean: 0, steer: 0, slope: 0, climb: 0, crank: 0, crouch: 0, charge: 0, energy: 0.6, airborne: false, airTime: 0, slide: 0, impact: 0, landed: 0, edge: false, down: 0, held: false, trick: null, news: [], safe: null, safeAge: 0, time: 0 });
  }
  place({ x, y, z, yaw }, speed = 0) {
    this.pos.set(x, y, z);
    this.vel.set(Math.sin(yaw) * speed, 0, Math.cos(yaw) * speed);
    Object.assign(this, { yaw, airborne: false, airTime: 0, climb: 0, down: 0, trick: null, charge: 0, slope: 0, pitch: 0, steer: 0, safe: { x, y, z, yaw } });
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
    this.vel.multiplyScalar(0.45);
    this.energy = Math.max(0, this.energy - 0.1);
  }
  /** E in the air does a trick, chosen by the direction held. */
  startTrick({ gas, brake, steer }) {
    if (!this.airborne || this.trick || this.down) return false;
    const kind = Math.abs(steer) > 0.4 ? 'spin' : brake ? 'flip' : gas ? 'superman' : 'hands';
    this.trick = { kind, t: 0, dir: Math.sign(steer) || 1, ...TRICKS[kind] };
    return true;
  }

  update(dt, input) {
    this.impact = 0; this.landed = 0; this.edge = false; this.time += dt;
    if (this.down) {
      this.down -= dt;
      input = { gas: 0, brake: 0, steer: 0, hop: false, sprint: false };
      if (this.down <= 0) { this.down = 0; this.reset(3); this.news.push({ up: true }); }
    }
    if (this.held) { this.vel.set(0, 0, 0); input = { ...input, gas: 0, brake: 0, steer: 0, hop: false, sprint: false }; }
    // Hold to crouch, let go to jump
    if (input.hop && !this.airborne) this.charge = Math.min(1, this.charge + dt / 0.35);
    else if (this.charge && !this.airborne && !this.down) {
      this.airborne = true; this.airTime = 0;
      this.vel.y = 3.4 + 2.9 * this.charge + clamp(this.climb, -4, 4);
      this.charge = 0;
      this.news.push({ hop: true });
    } else this.charge = 0;
    this.sprinting = !!input.sprint && !!input.gas && this.energy > 0.01 && !this.airborne;
    this.energy = clamp(this.energy + (this.sprinting ? -0.2 : 0.035) * dt, 0, 1);
    if (this.trick) {
      this.trick.t += dt / this.trick.time;
      if (this.trick.t >= 1) { this.energy = Math.min(1, this.energy + this.trick.gain); this.news.push({ trick: this.trick.name, kind: this.trick.kind }); this.trick = null; }
    }
    const n = Math.ceil(dt / (1 / 120));
    for (let i = 0; i < n; i++) this.step(dt / n, input);
    this.safeAge += dt;
    if (!this.airborne && !this.down && this.way && this.safeAge > 0.4 && this.speed > 1) { this.safeAge = 0; this.safe = { x: this.pos.x, y: this.pos.y, z: this.pos.z, yaw: this.yaw }; }
    this.pose(dt, input);
  }

  step(dt, { gas, brake, steer }) {
    const s = RIDE, { pos: p, vel: v } = this, fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    let f = v.x * fx + v.z * fz, side = v.x * fz - v.z * fx; // forward and sideways (left) speed
    this.steer = damp(this.steer, steer, 10, dt);
    const road = surface(p.x, p.z, p.y);
    this.way = road.way;
    const rough = road.way || p.y > road.low + 1.5 ? 1 : 0.62, skid = brake && Math.abs(steer) > 0.3 && f > 4.5;
    if (!this.airborne) {
      const top = (this.sprinting ? s.sprint : s.pedal) * rough;
      if (gas) f += s.power * (this.sprinting ? 1.35 : 1) * gas * dt * Math.max(0, 1 - f / top) * (f < 0 ? 2 : 1);
      if (brake) f -= (f > 0.3 ? (skid ? 5 : 12) : 4 * Math.max(0, 1 + f / 2.5)) * brake * dt;
      const a = Math.atan(clamp(this.slope, -1, 1));
      let pull = 9.4 * Math.sin(a);
      if (pull > 0 && gas) pull = Math.min(pull * 0.7, 2.6); // everyone rides up these hills, so help a little
      f -= pull * dt;
      f -= f * Math.abs(f) * s.drag * (rough < 1 ? 3.5 : 1) * dt + Math.sign(f) * Math.min(Math.abs(f), (rough < 1 ? 1.4 : 0.3) * dt);
      if (!gas && Math.abs(f) < 0.8 && (Math.abs(this.slope) < 0.07 || brake)) f *= 1 - 8 * dt;
      if (this.down) f *= 1 - 2.2 * dt;
      this.yaw += this.steer * s.turn * clamp(f / 4.5, -1, 1) / (1 + Math.max(0, Math.abs(f) - 6) * 0.06) * (skid ? 1.5 : 1) * dt;
      side *= Math.exp(-(skid ? 2 : s.grip * (0.5 + 0.5 * rough)) * dt);
    } else this.yaw += this.steer * 1.1 * dt;
    const c = Math.cos(this.yaw), q = Math.sin(this.yaw);
    if (!this.airborne) { // Turning leaves some of the old direction behind, which is what makes it slide
      const ox = fx * f + fz * side, oz = fz * f - fx * side, f2 = ox * q + oz * c, s2 = ox * c - oz * q, keep = f2 + (Math.abs(f) - Math.abs(f2)) * 0.85 * Math.sign(f);
      v.x = q * keep + c * s2; v.z = c * keep - q * s2;
      this.slide = Math.abs(s2);
    } else this.slide = 0;

    // Paths and stairs are narrow, so they hold your line the way a handrail would. Hop to leave them.
    if (!this.airborne && !this.down && road.line && FOOT.has(road.way.k)) {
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
    if (this.impact > s.wallCrash) this.crash('wall');

    // Up and down
    const h = surface(p.x, p.z, p.y).h;
    if (this.airborne) {
      v.y -= G * dt; p.y += v.y * dt; this.airTime += dt;
      if (p.y <= h && (v.y < 0 || p.y < h - 0.35)) {
        this.landed = Math.max(this.landed, -v.y);
        this.airborne = false; p.y = h;
        const t = this.trick;
        this.climb = clamp(v.y, -6, 0); v.y = 0;
        if (t && t.t < 0.72) this.crash('trick');
        else if (this.landed > s.fallCrash) this.crash('fall');
        else {
          if (t) { this.energy = Math.min(1, this.energy + t.gain); this.news.push({ trick: t.name, kind: t.kind }); }
          if (this.airTime > 0.45) this.news.push({ air: this.airTime });
        }
        this.trick = null;
      }
    } else {
      // Leave the ground when it falls away faster than you do: stair tops, kerbs, kickers.
      const next = sp > 5.5 ? surface(p.x + v.x * 0.12, p.z + v.z * 0.12, p.y).h : h, falls = (next - h) / 0.12;
      if (h < p.y - 0.22 - sp * 0.014 || (sp > 5.5 && Math.abs(this.steer) < 0.55 && this.climb - falls > 3.1)) { this.airborne = true; this.airTime = 0; v.y = clamp(this.climb, -6, 7); }
      else { const rise = (h - p.y) / dt; p.y = damp(p.y, h, 42, dt); this.climb = damp(this.climb, clamp(rise, -11, 9), 16, dt); }
    }
  }

  /** Tilt the visible model to match the ground, and move the rider. */
  pose(dt, { gas, brake }) {
    const { pos: p, model: m } = this, q = Math.sin(this.yaw), c = Math.cos(this.yaw), f = this.vel.x * q + this.vel.z * c;
    let pitch;
    if (!this.airborne) {
      const at = (a) => clamp(surface(p.x + q * a, p.z + c * a, p.y + 0.5).h, p.y - 0.9, p.y + 0.9);
      this.slope = (at(RIDE.base) - at(-RIDE.base)) / (2 * RIDE.base);
      pitch = -Math.atan(this.slope);
    } else pitch = clamp(-Math.atan2(this.vel.y, Math.max(6, this.speed)) * 0.7, -0.5, 0.6);
    this.pitch = damp(this.pitch, pitch, this.airborne ? 4 : 13, dt);
    this.lean = damp(this.lean, -this.steer * clamp(f / 12, 0, 1) * 0.6, 9, dt);
    const chatter = !this.airborne && this.way?.k === 'steps' ? clamp(this.speed / 9, 0, 1) : 0;
    this.chatter = chatter;
    m.root.position.set(p.x, p.y + Math.abs(Math.sin(this.time * 42)) * 0.035 * chatter, p.z);
    m.root.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    if (gas && !this.airborne && this.speed < RIDE.sprint) this.crank += dt * clamp(f * 1.1, 2.5, this.sprinting ? 16 : 11);
    this.crouch = damp(this.crouch, this.charge ? 1.5 : this.airborne ? 0.8 : this.slope < -0.1 || this.sprinting || brake ? 1 : 0.15, 9, dt);
    m.pose({ spin: (f / m.radius) * dt, steer: this.steer * clamp(1.2 - f / 22, 0.25, 1), lean: this.lean, crank: this.crank, crouch: this.crouch, trick: this.trick, down: this.down, kick: this.kicking ?? 0 });
    if (this.kicking) this.kicking = Math.abs(this.kicking) - dt * 3 <= 0 ? 0 : Math.sign(this.kicking) * (Math.abs(this.kicking) - dt * 3);
  }
}
