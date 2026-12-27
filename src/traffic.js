// Other road users: cars that keep left and follow the streets, and people who get out of the way.
import * as THREE from 'three';
import { FOOT, dice, trafficLinks, verts, ways } from './map.js';
import { paintwork, personParts, walking, traffic as KINDS } from './models.js';
import { glowMaterial } from './town.js';

const rnd = dice(42), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), V = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1);
const turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

const SEEN = matchMedia('(pointer: coarse)').matches ? 260 : 420; // metres

export class Traffic {
  constructor(scene, count = 84) {
    this.cars = []; this.meshes = [];
    const starts = trafficLinks.map((l, i) => (l.length ? i : -1)).filter((i) => i >= 0);
    this.glow = glowMaterial('#ffe2a8');
    this.beams = new THREE.InstancedMesh(new THREE.PlaneGeometry(5, 11).rotateX(-Math.PI / 2).translate(0, 0.16, 7), this.glow, count);
    this.beams.frustumCulled = false;
    scene.add(this.beams);
    for (const [name, k] of Object.entries(KINDS)) {
      const n = Math.round(count * k.share), mesh = new THREE.InstancedMesh(k.geo(), paintwork, n);
      mesh.castShadow = true;
      mesh.frustumCulled = false;
      scene.add(mesh); this.meshes.push(mesh);
      for (let i = 0; i < n && this.cars.length < count; i++) {
        const tint = k.tint && new THREE.Color(k.tint[(rnd() * k.tint.length) | 0]);
        if (tint) mesh.setColorAt(i, tint);
        const a = starts[(rnd() * starts.length) | 0], b = trafficLinks[a][(rnd() * trafficLinks[a].length) | 0], p = verts[a];
        this.cars.push({ name, mesh, tint, a, b, t: 0, r: k.r, v: 5, cruise: 5.5 + rnd() * 4 + (name === 'bike' ? 2 : 0), x: p[0], y: p[2], z: p[1], yaw: Math.atan2(verts[b][0] - p[0], verts[b][1] - p[1]), pitch: 0, kx: 0, kz: 0, wait: 0, stun: 0 });
      }
    }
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
    const px = player.pos.x, pz = player.pos.z, py = player.pos.y, pr = 0.55;
    for (const m of this.meshes) m.count = 0;
    this.beams.count = 0;
    this.cars.forEach((c) => {
      let A = verts[c.a], B = verts[c.b], len = Math.hypot(B[0] - A[0], B[1] - A[1]) || 0.1;
      const hx = Math.sin(c.yaw), hz = Math.cos(c.yaw);
      let want = c.cruise * (B[3] < 5.5 ? 0.7 : 1);
      if (Math.hypot(c.x - px, c.z - pz) < 260) for (const o of this.cars) {
        if (o === c) continue;
        const dx = o.x - c.x, dz = o.z - c.z, ahead = dx * hx + dz * hz;
        if (ahead > 0 && ahead < 5 + c.r + o.r && Math.abs(dx * hz - dz * hx) < 1.5 && Math.abs(o.y - c.y) < 2.5 && Math.cos(o.yaw - c.yaw) > -0.3) want = Math.min(want, Math.max(0, (ahead - c.r - o.r - 0.6) * 1.4));
      }
      const dx = px - c.x, dz = pz - c.z, ahead = dx * hx + dz * hz, near = Math.abs(py - c.y) < 2.5;
      const blocked = near && ahead > 0 && ahead < 11 && Math.abs(dx * hz - dz * hx) < 1.9;
      if (blocked) want = Math.min(want, Math.max(0, (ahead - 4.5) * 1.2));
      if (c.stun > 0) { c.stun -= dt; want = 0; }
      c.wait = want < 0.5 && c.v < 0.6 ? c.wait + dt : 0;
      if (blocked && c.wait > 1.6 && c.wait - dt <= 1.6) onHonk(c);
      if (c.wait > 5 && !blocked) want = 3; // squeeze past rather than sit in a jam for ever
      c.v += THREE.MathUtils.clamp(want - c.v, -14 * dt, 4 * dt);

      c.t += c.v * dt;
      while (c.t > len) { c.t -= len; this.next(c); A = verts[c.a]; B = verts[c.b]; len = Math.hypot(B[0] - A[0], B[1] - A[1]) || 0.1; }
      const k = c.t / len, ux = (B[0] - A[0]) / len, uz = (B[1] - A[1]) / len, lane = (A[3] + (B[3] - A[3]) * k) * 0.235;
      const tx = A[0] + (B[0] - A[0]) * k + uz * lane, tz = A[1] + (B[1] - A[1]) * k - ux * lane, ty = A[2] + (B[2] - A[2]) * k;
      c.kx *= Math.exp(-1.1 * dt); c.kz *= Math.exp(-1.1 * dt);
      const f = 1 - Math.exp(-6 * dt), ox = c.x, oz = c.z;
      c.x += (tx + c.kx - c.x) * f; c.z += (tz + c.kz - c.z) * f; c.y += (ty - c.y) * (1 - Math.exp(-12 * dt));
      if (c.v > 0.4) c.yaw += turn(c.yaw, Math.atan2(ux, uz)) * (1 - Math.exp(-5 * dt));
      const run = Math.hypot(c.x - ox, c.z - oz) || 1;
      c.pitch += (-Math.atan((B[2] - A[2]) / len) - c.pitch) * f;

      // Against the player: a couple of circles along each body
      if (near && Math.hypot(dx, dz) < 6) for (const e of [c.r * 0.55, -c.r * 0.55]) {
        const qx = px - (c.x + hx * e), qz = pz - (c.z + hz * e), d = Math.hypot(qx, qz), min = pr + c.r * 0.52;
        if (d >= min || !d) continue;
        const nx = qx / d, nz = qz / d, into = -(player.vel.x * nx + player.vel.z * nz) + c.v * (hx * nx + hz * nz);
        player.pos.x += nx * (min - d); player.pos.z += nz * (min - d);
        if (into > 0) {
          player.vel.x += nx * into * 0.9; player.vel.z += nz * into * 0.9;
          c.kx -= nx * Math.min(into * 0.3, 3); c.kz -= nz * Math.min(into * 0.3, 3);
          c.v = 0;
          if (into > 2) { if (c.stun <= 0) onHonk(c); c.stun = 2.2; }
          bump = Math.max(bump ?? 0, into);
        }
      }
      const lean = c.name === 'bike' ? THREE.MathUtils.clamp(-turn(c.yaw, Math.atan2(ux, uz)) * 1.2, -0.4, 0.4) : 0;
      M.compose(V.set(c.x, c.y + 0.03, c.z), Q.setFromEuler(E.set(c.pitch, c.yaw, lean)), ONE);
      if (Math.hypot(c.x - px, c.z - pz) > SEEN) return;
      const slot = c.mesh.count++; // only cars near enough to see are drawn
      c.mesh.setMatrixAt(slot, M); if (c.tint) c.mesh.setColorAt(slot, c.tint);
      this.beams.setMatrixAt(this.beams.count++, M);
      void run;
    });
    for (const m of this.meshes) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
    this.beams.instanceMatrix.needsUpdate = true;
    return bump;
  }
  night(n) { this.glow.opacity = n * 0.5; this.beams.visible = n > 0.02; }
}

const SHIRTS = ['#c0392b', '#2f6f8f', '#e0b23a', '#3f7f56', '#efeadd', '#7a4a78', '#d9703a', '#4a5a6a', '#b94f7a'];
export class People {
  constructor(scene, count = 150) {
    // Mostly on MG Marg, the rest on footpaths and quiet lanes
    const paths = ways.filter((w) => w.v.length > 5 && ((FOOT.has(w.k) && w.k !== 'trail') || w.k === 'pedestrian' || w.k === 'living_street'));
    const mall = paths.filter((w) => w.n === 'Mahatma Gandhi Marg'), all = mall.length ? mall : paths;
    const { body, rest } = personParts();
    this.body = new THREE.InstancedMesh(body, walking, count);
    this.rest = new THREE.InstancedMesh(rest, walking, count);
    this.stride = new THREE.InstancedBufferAttribute(new Float32Array(count), 1);
    body.setAttribute('stride', this.stride); rest.setAttribute('stride', this.stride);
    this.list = Array.from({ length: count }, (_, i) => {
      const w = i < count * 0.55 ? all[i % all.length] : paths[(rnd() * paths.length) | 0];
      const shirt = new THREE.Color(SHIRTS[(rnd() * SHIRTS.length) | 0]);
      this.body.setColorAt(i, shirt);
      return { w, shirt, s: rnd() * (w.v.length - 1.01), dir: rnd() < 0.5 ? 1 : -1, v: 0.7 + rnd() * 0.7, off: (rnd() < 0.5 ? -1 : 1) * (0.08 + rnd() * 0.31), dodge: 0, hop: 0, phase: rnd() * 6, size: 0.9 + rnd() * 0.2 };
    });
    for (const m of [this.body, this.rest]) { m.castShadow = true; m.frustumCulled = false; scene.add(m); }
  }
  update(dt, time, player) {
    let shown = 0;
    this.list.forEach((p) => {
      const n = p.w.v.length - 1;
      let k = Math.min(n - 1, p.s | 0);
      const A = verts[p.w.v[k]], B = verts[p.w.v[k + 1]], len = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1, t = p.s - k;
      p.s += (p.dir * p.v * (p.dodge ? 0.2 : 1) * dt) / len;
      if (p.s <= 0.01 || p.s >= n - 0.01) { p.s = THREE.MathUtils.clamp(p.s, 0.02, n - 0.02); p.dir *= -1; }
      const ux = (B[0] - A[0]) / len, uz = (B[1] - A[1]) / len, w = A[3] + (B[3] - A[3]) * t;
      let x = A[0] + (B[0] - A[0]) * t + uz * w * p.off, z = A[1] + (B[1] - A[1]) * t - ux * w * p.off, y = A[2] + (B[2] - A[2]) * t;
      // Hop clear of anything coming at speed; nobody ever gets hit.
      const ex = x + (p.ox ?? 0) - player.pos.x, ez = z + (p.oz ?? 0) - player.pos.z, d = Math.hypot(ex, ez) || 1, safe = 2.4 + player.speed * 0.13 + (player.bell > 0 ? 7 : 0);
      if (d < 1.7 && player.speed > 7) player.close = p; // a near miss is worth something
      if (d < safe && Math.abs(y - player.pos.y) < 3) {
        const push = Math.min((safe - d) * 9, 16) * dt;
        p.ox = (p.ox ?? 0) + (ex / d) * push; p.oz = (p.oz ?? 0) + (ez / d) * push;
        p.dodge = 0.7;
        if (!p.hop && player.speed > 3) p.hop = 0.001;
      } else if (p.dodge) p.dodge = Math.max(0, p.dodge - dt);
      else { p.ox = (p.ox ?? 0) * Math.exp(-0.8 * dt); p.oz = (p.oz ?? 0) * Math.exp(-0.8 * dt); }
      if (p.hop) { p.hop += dt * 2.6; if (p.hop > 1) p.hop = 0; }
      x += p.ox ?? 0; z += p.oz ?? 0;
      y += Math.sin(p.hop * Math.PI) * 0.7 + Math.abs(Math.cos(p.step ?? 0)) * 0.03 - 0.01;
      const yaw = p.dodge ? Math.atan2(-ex, -ez) : Math.atan2(ux * p.dir, uz * p.dir);
      M.compose(V.set(x, y, z), Q.setFromEuler(E.set(0, yaw, Math.sin(p.step ?? 0) * 0.02)), ONE.setScalar(p.size));
      if (Math.hypot(x - player.pos.x, z - player.pos.z) > SEEN * 0.5) return;
      const i = shown++;
      this.stride.setX(i, (p.step = (p.step ?? p.phase) + dt * p.v * (p.dodge ? 9 : 5.6)));
      this.body.setMatrixAt(i, M); this.rest.setMatrixAt(i, M); this.body.setColorAt(i, p.shirt);
    });
    this.body.count = this.rest.count = shown; this.body.instanceColor.needsUpdate = true;
    ONE.setScalar(1);
    this.stride.needsUpdate = true;
    this.body.instanceMatrix.needsUpdate = this.rest.instanceMatrix.needsUpdate = true;
  }
}
