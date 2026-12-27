import * as THREE from 'three';
import { bounds, nearestStreet, pushFromWalls, surface } from './map.js';

const SPEC = {
  car: { power: 9.5, top: 27, reverse: 8, turn: 2.1, grip: 7, width: 0.78, ends: [1.05, -1.05], base: 1.18 },
  bike: { power: 12, top: 32, reverse: 4, turn: 2.35, grip: 8.5, width: 0.42, ends: [0.55, -0.5], base: 0.8 },
};
const clamp = THREE.MathUtils.clamp, damp = THREE.MathUtils.damp;

export class Player {
  constructor(models) {
    this.models = models;
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.yaw = 0; this.pitch = 0; this.roll = 0; this.lean = 0; this.steer = 0; this.spin = 0;
    this.airborne = false; this.airTime = 0; this.slide = 0; this.impact = 0; this.landed = 0; this.edge = false;
    this.choose('car');
  }
  choose(kind) {
    this.kind = kind;
    this.spec = SPEC[kind];
    for (const [k, m] of Object.entries(this.models)) m.root.visible = k === kind;
    this.model = this.models[kind];
  }
  place({ x, y, z, yaw }) {
    this.pos.set(x, y, z);
    this.vel.set(0, 0, 0);
    this.yaw = yaw;
    this.airborne = false;
  }
  reset() { this.place(nearestStreet(this.pos.x, this.pos.z)); }
  get speed() { return Math.hypot(this.vel.x, this.vel.z); }

  update(dt, input) {
    this.impact = 0; this.landed = 0; this.edge = false;
    const n = Math.ceil(dt / (1 / 120));
    for (let i = 0; i < n; i++) this.step(dt / n, input);
    this.pose(dt, input);
  }
  step(dt, { gas, brake, steer, slide }) {
    const { spec: s, pos: p, vel: v } = this;
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    let f = v.x * fx + v.z * fz, side = v.x * fz - v.z * fx; // forward and sideways (left) speed
    this.steer = damp(this.steer, steer, 9, dt);

    const road = surface(p.x, p.z, p.y);
    this.way = road.way;
    const rough = road.way || p.y > road.low + 1.5 ? 1 : 0.55; // grass is slow
    if (!this.airborne) {
      const top = s.top * (0.35 + 0.65 * rough);
      if (gas) f += s.power * gas * dt * Math.max(0, 1 - f / top) * (f < 0 ? 2 : 1);
      if (brake) f -= (f > 0.4 ? 19 : s.power * 0.6 * Math.max(0, 1 + f / s.reverse)) * brake * dt;
      f -= f * (gas || brake ? 0.05 : 0.45) * dt;
      if (f > top) f = damp(f, top, 1.2, dt);
      if (slide) f -= Math.sign(f) * Math.min(Math.abs(f), 5 * dt);
      f -= clamp(this.slope ?? 0, -0.6, 0.6) * 6 * dt; // hills pull
      if (!gas && !brake && Math.abs(f) < 0.7) f *= 1 - 8 * dt;
      const turn = this.steer * s.turn * clamp(f / 7, -1, 1) / (1 + Math.max(0, Math.abs(f) - 8) * 0.055) * (slide ? 1.45 : 1);
      this.yaw += turn * dt;
      side *= Math.exp(-(slide ? 1.6 : s.grip * (0.5 + 0.5 * rough)) * dt);
    } else this.yaw += this.steer * 0.5 * dt;
    const c = Math.cos(this.yaw), q = Math.sin(this.yaw);
    // Turning leaves some of the old direction behind, which is what makes it slide.
    if (!this.airborne) {
      const nf = f, keep = v.x * fx + v.z * fz ? 1 : 0, ox = fx * nf + fz * side, oz = fz * nf - fx * side;
      const f2 = ox * q + oz * c, s2 = ox * c - oz * q;
      v.x = q * (f2 + (Math.abs(nf) - Math.abs(f2)) * 0.8 * Math.sign(nf) * keep) + c * s2;
      v.z = c * (f2 + (Math.abs(nf) - Math.abs(f2)) * 0.8 * Math.sign(nf) * keep) - q * s2;
      this.slide = Math.abs(s2);
    } else this.slide = 0;

    // Look ahead for banks too steep to climb
    const sp = Math.hypot(v.x, v.z);
    if (sp > 0.05) {
      const reach = 1.5, ax = p.x + (v.x / sp) * reach, az = p.z + (v.z / sp) * reach, ahead = surface(ax, az, p.y);
      if (!ahead.way && surface(ax, az, p.y + 0.9).h > p.y + 1.55) {
        this.why = 'bank';
        this.impact = Math.max(this.impact, sp);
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
        v.x += nx * into * 1.25; v.z += nz * into * 1.25;
        v.x *= 0.985; v.z *= 0.985;
        this.impact = Math.max(this.impact, into);
        this.why = 'wall';
        // A glancing hit turns the nose along the wall
        this.yaw += clamp((nx * c - nz * q) * Math.sign(e) * into * 0.012, -0.05, 0.05);
      }
    }

    // Up and down
    const h = surface(p.x, p.z, p.y).h;
    if (this.airborne) {
      v.y -= 21 * dt;
      p.y += v.y * dt;
      this.airTime += dt;
      if (p.y <= h) { this.landed = Math.max(this.landed, -v.y); p.y = h; v.y = 0; this.airborne = false; }
    } else {
      const rise = (h - p.y) / dt;
      if (h < p.y - 0.24 - sp * 0.014) { this.airborne = true; this.airTime = 0; v.y = clamp(this.climb ?? 0, -6, 7); }
      else { p.y = damp(p.y, h, 42, dt); this.climb = damp(this.climb ?? 0, clamp(rise, -9, 9), 10, dt); }
    }
  }
  /** Tilt the visible model to match the ground, and spin the wheels. */
  pose(dt, { brake }) {
    const { pos: p, spec: s, model: m } = this, q = Math.sin(this.yaw), c = Math.cos(this.yaw);
    const f = this.vel.x * q + this.vel.z * c;
    let pitch = this.pitch, roll = 0;
    if (!this.airborne) {
      const at = (a, b) => { const y = surface(p.x + q * a + c * b, p.z + c * a - q * b, p.y + 0.5).h; return clamp(y, p.y - 1.1, p.y + 1.1); };
      this.slope = (at(s.base, 0) - at(-s.base, 0)) / (2 * s.base);
      pitch = -Math.atan(this.slope);
      roll = m.leans ? 0 : Math.atan((at(0, 0.8) - at(0, -0.8)) / 1.6);
    } else pitch = clamp(this.pitch + dt * 0.25, -0.6, 0.6);
    this.pitch = damp(this.pitch, pitch, 11, dt);
    this.roll = damp(this.roll, roll, 11, dt);
    this.lean = damp(this.lean, m.leans ? -this.steer * clamp(f / 13, 0, 1) * 0.62 : this.steer * clamp(f / 20, 0, 1) * 0.07, 9, dt);
    m.root.position.copy(p);
    m.root.rotation.set(this.pitch, this.yaw, this.roll, 'YXZ');
    m.body.rotation.z = this.lean;
    this.dive = damp(this.dive ?? 0, brake && f > 2 ? 0.035 : 0, 8, dt);
    m.body.rotation.x = this.dive;
    this.spin += (f / m.radius) * dt;
    for (const w of m.wheels) w.rotation.x = this.spin;
    for (const w of m.front) w.rotation.y = this.steer * 0.42;
  }
}
