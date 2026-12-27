// Everything along the way that breaks: what it looks like, what it breaks into, and where it stands.
import * as THREE from 'three';
import { FOOT, RAMP, Squares, dice, eachStreet, ground, ramps, surface, verts, ways } from './map.js';
import { SKIN, dress } from './skins.js';
import { merge, part, props } from './models.js';
import { onPlank, runs } from './roofs.js';

const touch = matchMedia('(pointer: coarse)').matches, box = (w, h, d) => new THREE.BoxGeometry(w, h, d), cyl = (r, h, n = 8, r2 = r) => new THREE.CylinderGeometry(r2, r, h, n), ball = (r) => new THREE.IcosahedronGeometry(r, 1);
const skin = (k, ...parts) => parts.map((g) => { g.attributes.skin.array.fill(k); return g; });
const crate = (x, y, z, ry, fruit) => [...skin(SKIN.wood, part(box(0.62, 0.3, 0.44), '#a9804c', x, y + 0.16, z, 0, ry), part(box(0.66, 0.05, 0.48), '#8a6436', x, y + 0.08, z, 0, ry), part(box(0.66, 0.05, 0.48), '#8a6436', x, y + 0.27, z, 0, ry)),
  ...(fruit ? Array.from({ length: 8 }, (_, i) => part(ball(0.075), fruit, x + ((i % 4) - 1.5) * 0.13, y + 0.34, z + ((i >> 2) - 0.5) * 0.18)) : [])];
const cloth = ['#c8352b', '#f3efe2', '#2f62ad', '#e0a526', '#3c8a4a', '#d9729a'];

/**
 * r: how near you have to be. w: how much it slows you. pts: what it is worth. how: what it sounds like.
 * bits: [colours, how many, size]. round: colours of anything that rolls. whole: it flies off in one piece as well. spray: water.
 */
export const KINDS = {
  crates: { name: 'Fruit crates', r: 0.75, w: 0.05, pts: 60, how: 'wood', bits: [['#a9804c', '#8a6436', '#bd9360'], 9, [0.5, 0.03, 0.1]], round: ['#d6452c', '#e58a25'], geo: () => merge([...crate(0, 0, 0, 0), ...crate(0.05, 0.33, 0.02, 0.12, '#d6452c'), ...crate(-0.7, 0, 0.05, -0.1, '#e58a25')]) },
  boxes: { name: 'Boxes', r: 0.7, w: 0.03, pts: 40, how: 'card', bits: [['#b98d5a', '#c9a06c', '#a87c4b'], 8, [0.4, 0.02, 0.32]], geo: () => merge([part(box(0.62, 0.48, 0.5), '#b98d5a', -0.25, 0.24, 0), part(box(0.5, 0.42, 0.46), '#c9a06c', 0.36, 0.21, 0.04, 0, 0.3), part(box(0.5, 0.4, 0.44), '#a87c4b', -0.02, 0.68, 0, 0, -0.2), part(box(0.1, 0.005, 0.5), '#e9dcc0', -0.25, 0.484, 0)]) },
  drum: { name: 'Water drum', r: 0.55, w: 0.08, pts: 50, how: 'plastic', whole: true, spray: 10, geo: () => merge([part(cyl(0.29, 0.86, 12), '#2467a8', 0, 0.43, 0), part(cyl(0.305, 0.05, 12), '#1d568f', 0, 0.28, 0), part(cyl(0.305, 0.05, 12), '#1d568f', 0, 0.6, 0), part(cyl(0.27, 0.04, 12), '#17324c', 0, 0.86, 0)]) },
  pots: { name: 'Flower pots', r: 0.8, w: 0.04, pts: 50, how: 'pot', bits: [['#b5593a', '#a34e32', '#5c4630', '#5d8340'], 11, [0.16, 0.04, 0.13]], geo: () => merge([-0.55, 0, 0.55].flatMap((x, i) => [part(cyl(0.13, 0.27, 9, 0.18), '#b5593a', x, 0.14, 0), ...skin(SKIN.leaf, part(ball(0.23), ['#5d8340', '#50753a', '#668c44'][i], x, 0.47, 0)), ...[0, 1, 2, 3].map((k) => part(ball(0.055), ['#e0557d', '#f0c33a', '#f3efe2'][i], x + Math.cos(k * 1.7) * 0.18, 0.56 + (k % 2) * 0.08, Math.sin(k * 1.7) * 0.18))])) },
  chairs: { name: 'Plastic chairs', r: 0.6, w: 0.03, pts: 40, how: 'plastic', whole: true, bits: [['#c2342c'], 3, [0.36, 0.03, 0.36]], geo: () => merge([0, 0.09, 0.18].flatMap((y) => [part(box(0.44, 0.035, 0.42), '#c2342c', 0, 0.42 + y, 0), part(box(0.44, 0.4, 0.03), '#d14238', 0, 0.64 + y, -0.21, -0.14)]).concat([-1, 1].flatMap((a) => [-1, 1].map((b) => part(box(0.045, 0.43, 0.045), '#a82a23', a * 0.2, 0.21, b * 0.19))))) },
  board: { name: 'Shop board', r: 0.5, w: 0.02, pts: 40, how: 'wood', bits: [['#1f4e79', '#f4f1e6', '#7d5434'], 6, [0.4, 0.03, 0.22]], geo: () => merge([-1, 1].flatMap((s) => [...skin(SKIN.wood, part(box(0.6, 0.95, 0.035), '#7d5434', 0, 0.48, s * 0.17, s * -0.3)), part(box(0.5, 0.72, 0.02), s > 0 ? '#1f4e79' : '#b3271e', 0, 0.52, s * 0.182, s * -0.3), ...[0.7, 0.56, 0.42].map((y, i) => part(box(0.36 - i * 0.07, 0.05, 0.02), '#f4f1e6', 0, y, s * (0.257 - y * 0.12), s * -0.3))])) },
  cans: { name: 'Milk cans', r: 0.65, w: 0.06, pts: 50, how: 'metal', whole: true, bits: [['#b9bec2', '#9ba1a6'], 3, [0.22, 0.05, 0.22]], geo: () => merge(skin(SKIN.metal, ...[[-0.22, 0], [0.22, 0.02], [0, 0.34]].flatMap(([x, z]) => [part(cyl(0.18, 0.44, 10), '#aeb4b8', x, 0.22, z), part(cyl(0.18, 0.12, 10, 0.1), '#b9bec2', x, 0.5, z), part(cyl(0.12, 0.07, 10), '#8f959a', x, 0.59, z)]))) },
  bamboo: { name: 'Bamboo barrier', r: 1.15, w: 0.05, pts: 80, how: 'wood', bits: [['#c9a95c', '#b8964a', '#d8bd76'], 10, [0.75, 0.05, 0.05]], geo: () => merge([...[-1, 1].flatMap((s) => [part(cyl(0.035, 1.15, 6), '#b8964a', s * 0.95, 0.5, 0.18, -0.32), part(cyl(0.035, 1.15, 6), '#b8964a', s * 0.95, 0.5, -0.18, 0.32)]), ...[0.42, 0.72, 0.98].map((y, i) => part(cyl(0.035, 2.3, 6), ['#c9a95c', '#d8bd76', '#c9a95c'][i], 0, y, 0, 0, 0, Math.PI / 2 + (i - 1) * 0.03)), ...[-0.7, 0, 0.7].map((x, i) => part(box(0.3, 0.2, 0.012), cloth[(i * 2) % 5], x, 0.86, 0.045))]) },
  glass: { name: 'Sheet of glass', r: 0.95, w: 0.02, pts: 150, how: 'glass', bits: [['#cfe6ea', '#e8f5f6', '#a9cdd4'], 20, [0.2, 0.012, 0.16]], geo: () => merge([part(box(1.7, 1.25, 0.02), '#a9cdd4', 0, 0.85, 0), part(box(0.34, 1.25, 0.024), '#e3f3f5', -0.3, 0.85, 0), ...skin(SKIN.wood, part(box(1.76, 0.05, 0.06), '#7d5434', 0, 1.49, 0), part(box(1.76, 0.06, 0.08), '#7d5434', 0, 0.21, 0), ...[-1, 1].flatMap((s) => [part(box(0.05, 1.3, 0.06), '#7d5434', s * 0.86, 0.85, 0), part(box(0.07, 0.1, 0.7), '#6d4630', s * 0.7, 0.1, 0)]))]) },
  washing: { name: 'Washing line', r: 1.25, w: 0.02, pts: 80, how: 'cloth', bits: [cloth, 7, [0.6, 0.012, 0.7], 0.12], geo: () => merge([...[-1, 1].map((s) => part(cyl(0.03, 1.9, 5), '#8f8b82', s * 1.25, 0.95, 0)), part(box(2.5, 0.014, 0.014), '#e8e4d8', 0, 1.82, 0), ...[-0.86, -0.3, 0.3, 0.87].map((x, i) => part(box(0.46, [0.95, 0.7, 1.05, 0.8][i], 0.015), cloth[(i * 2 + 1) % 6], x, 1.82 - [0.95, 0.7, 1.05, 0.8][i] / 2, 0))]) },
  tank: { name: 'Water tank', r: 0.75, w: 0.12, pts: 90, how: 'plastic', whole: true, spray: 34, bits: [['#26282a', '#3a3d40'], 5, [0.4, 0.04, 0.3]], geo: () => props.tank() },
  // These were here before; now they break up as well
  parapet: { name: 'Road barrier', r: 0.55, w: 0.12, pts: 40, how: 'pot', whole: true, bits: [['#c9c5ba', '#f2bd1d', '#26272a'], 6, [0.2, 0.14, 0.16]], geo: () => props.parapet() },
  planter: { name: 'Planter', r: 0.6, w: 0.24, pts: 60, how: 'pot', whole: true, bits: [['#d9d3c4', '#5c4630', '#5d8340', '#c9402f'], 14, [0.2, 0.09, 0.17]], geo: () => props.planter() },
  bench: { name: 'Bench', r: 0.6, w: 0.1, pts: 50, how: 'wood', bits: [['#7d5434', '#8f6440'], 9, [0.8, 0.04, 0.12]], geo: () => props.bench() },
};
['#d9482f', '#2f7f57', '#e0a526', '#2f62ad'].forEach((c, i) => { KINDS[`stall${i}`] = { name: 'Market stall', r: 0.95, w: 0.14, pts: 100, how: 'wood', bits: [['#7d5434', '#f7f4ea', c, '#bda983'], 20, [0.6, 0.03, 0.2]], round: [['#b83a2c', '#cf8d2c', '#7f9c45'], ['#cc6d92', '#dba92a'], ['#a86b36', '#d9cdb0'], ['#ae2c22', '#d0a62a']][i], geo: () => props.stall(c, i) }; });

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), V = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), C = new THREE.Color(), rand = (a, b = 0) => b + Math.random() * (a - b);
/** Pieces in the air and on the ground. The oldest make way for new ones. */
class Bits {
  constructor(group, geo, most) {
    this.list = Array.from({ length: most }, () => ({ t: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), axis: new THREE.Vector3(0, 1, 0), size: new THREE.Vector3(), turn: 0, spin: 0, floor: 0, drag: 0, look: 0 })); this.at = 0; this.busy = 0;
    this.mesh = new THREE.InstancedMesh(geo, dress(new THREE.MeshLambertMaterial({ vertexColors: true }), 'model'), most);
    this.mesh.frustumCulled = false; this.mesh.castShadow = true; this.mesh.receiveShadow = true;
    M.makeScale(0, 0, 0); for (let i = 0; i < most; i++) { this.mesh.setMatrixAt(i, M); this.mesh.setColorAt(i, C.set('#ffffff')); }
    group.add(this.mesh);
  }
  throw(x, y, z, vx, vy, vz, color, size, drag = 0) {
    const i = this.at = (this.at + 1) % this.list.length, b = this.list[i];
    if (b.t <= 0) this.busy++;
    b.t = rand(4.5, 3); b.p.set(x, y, z); b.v.set(vx, vy, vz); b.axis.set(rand(1, -1), rand(1, -1), rand(1, -1)).normalize(); b.size.set(...size); b.turn = rand(6); b.spin = rand(14, 5); b.floor = -1e9; b.drag = drag; b.look = 0;
    this.mesh.setColorAt(i, C.set(color)); this.mesh.instanceColor.needsUpdate = true;
  }
  update(dt) {
    if (!this.busy) return;
    this.list.forEach((b, i) => {
      if (b.t <= 0) return;
      b.t -= dt;
      if (b.t <= 0) { this.busy--; this.mesh.setMatrixAt(i, M.makeScale(0, 0, 0)); return; }
      if (b.spin) {
        if (--b.look < 0) { b.look = 5; b.floor = surface(b.p.x, b.p.z, b.p.y + 0.2).h + 0.04; }
        b.v.y -= (b.drag ? 5 : 15) * dt; if (b.drag) b.v.multiplyScalar(Math.exp(-b.drag * 12 * dt));
        b.p.addScaledVector(b.v, dt); b.turn += b.spin * dt;
        if (b.p.y < b.floor) { b.p.y = b.floor; if (b.v.y > -1.2) { b.spin = 0; b.v.set(0, 0, 0); } else { b.v.y *= -0.38; b.v.x *= 0.6; b.v.z *= 0.6; b.spin *= 0.55; } }
      }
      const k = Math.min(1, b.t * 2.5);
      this.mesh.setMatrixAt(i, M.compose(b.p, Q.setFromAxisAngle(b.axis, b.turn), S.copy(b.size).multiplyScalar(k)));
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/** Everything breakable, filed by where it stands. `scatter` and `nearby` come from town.js. */
export class Loose {
  constructor(group, scatter, nearby) {
    Object.assign(this, { group, scatter, nearby }); this.squares = new Squares(6); this.flying = [];
    const plain = (g) => part(g, '#ffffff');
    this.bits = new Bits(group, plain(box(1, 1, 1)), touch ? 110 : 220); this.balls = new Bits(group, plain(ball(0.08)), touch ? 40 : 90);
  }
  add(kind, list, { colors, tile = 300, reach = touch ? 480 : 900, shadow = true } = {}) {
    if (!list.length) return;
    const spec = KINDS[kind], tiles = new Map(), geo = spec.geo();
    list.forEach((p, i) => { const k = `${Math.floor(p[0] / tile)},${Math.floor(p[2] / tile)}`; if (!tiles.has(k)) tiles.set(k, []); tiles.get(k).push([...p, i]); });
    for (const [k, l] of tiles) {
      const mesh = this.scatter(geo, l, { shadow, colors: colors && ((i) => colors(l[i][4])) });
      mesh.boundingSphere.radius += 25;
      this.nearby(this.group, mesh, k.split(',').map((v) => (+v + 0.5) * tile), reach);
      l.forEach(([x, y, z, r], i) => this.squares.add({ mesh, i, x, y, z, r, spec, kind, radius: spec.r, weight: spec.w, gone: false }, x, z));
    }
  }
  /** Break anything this touches. Returns what was hit. */
  hit(x, y, z, r, vx, vz) {
    const out = [], sp = Math.hypot(vx, vz);
    if (sp < 1.5) return out;
    for (const o of this.squares.near(x, z, r + 1.5)) {
      if (o.gone || y - o.y > 1.7 || o.y - y > 1.8 || Math.hypot(o.x - x, o.z - z) > r + o.radius) continue;
      const { bits, round, whole, spray = 0 } = o.spec;
      o.gone = true; o.t = 0; o.whole = whole;
      o.p = new THREE.Vector3(o.x, o.y, o.z);
      if (whole) {
        o.vel = new THREE.Vector3(vx * 0.85 + (o.x - x) * 1.5, 2.5 + sp * 0.2, vz * 0.85 + (o.z - z) * 1.5);
        o.axis = new THREE.Vector3(vz, 0.4, -vx).normalize();
        o.turn = 3 + sp * 0.4;
      } else { o.mesh.setMatrixAt(o.i, M.makeScale(0, 0, 0)); o.mesh.instanceMatrix.needsUpdate = true; }
      const fling = (bag, color, size, drag) => bag.throw(o.x + rand(0.6, -0.6), o.y + rand(1.1, 0.15), o.z + rand(0.6, -0.6), vx * rand(1.05, 0.3) + rand(2.4, -2.4), rand(2.5 + sp * 0.3, 1), vz * rand(1.05, 0.3) + rand(2.4, -2.4), color, size, drag);
      if (bits) for (let i = 0; i < bits[1] * (touch ? 0.6 : 1); i++) fling(this.bits, bits[0][i % bits[0].length], bits[2].map((v, k) => v * (k === 1 && v < 0.06 ? 1 : rand(1.15, 0.45))), bits[3]);
      if (round) for (let i = 0; i < (touch ? 8 : 16); i++) fling(this.balls, round[i % round.length], [1, 1, 1].map(() => rand(1.1, 0.8)));
      this.flying.push(o);
      out.push({ x: o.x, y: o.y, z: o.z, spray, kind: o.kind, ...o.spec });
    }
    return out;
  }
  update(dt, px, pz) {
    this.bits.update(dt); this.balls.update(dt);
    this.flying = this.flying.filter((o) => {
      o.t += dt;
      if (o.t < 6) {
        if (!o.whole) return true;
        o.vel.y -= 16 * dt;
        o.p.addScaledVector(o.vel, dt);
        const g = ground(o.p.x, o.p.z) + 0.3;
        if (o.p.y < g) { o.p.y = g; o.vel.multiplyScalar(0.55); o.vel.y = Math.abs(o.vel.y) * 0.5; o.turn *= 0.6; }
        Q.setFromAxisAngle(o.axis, o.t * o.turn);
        o.mesh.setMatrixAt(o.i, M.compose(o.p, Q, S.setScalar(1)));
        o.mesh.instanceMatrix.needsUpdate = true;
      } else if (Math.hypot(o.x - px, o.z - pz) > 90) { // Tidied up once you're out of sight
        o.gone = false;
        o.mesh.setMatrixAt(o.i, M.compose(V.set(o.x, o.y, o.z), Q.setFromAxisAngle(UP, o.r), S.setScalar(1)));
        o.mesh.instanceMatrix.needsUpdate = true;
        return false;
      }
      return true;
    });
  }
}

// What stands beside each kind of street: [metres between, how often, kinds]
const EDGE = {
  pedestrian: [11, 0.75, ['pots', 'board', 'boxes', 'chairs']], living_street: [10, 0.85, ['crates', 'boxes', 'chairs', 'cans', 'board', 'pots', 'drum']], residential: [17, 0.7, ['drum', 'crates', 'pots', 'boxes', 'cans']],
  service: [18, 0.7, ['crates', 'drum', 'boxes', 'chairs']], tertiary: [20, 0.7, ['board', 'crates', 'boxes', 'chairs', 'drum']], secondary: [22, 0.65, ['board', 'crates', 'drum', 'boxes']], primary: [22, 0.65, ['board', 'crates', 'drum', 'cans', 'boxes']], trunk: [30, 0.5, ['drum', 'crates', 'board']], unclassified: [26, 0.5, ['drum', 'crates', 'boxes']],
  footway: [15, 0.75, ['pots', 'crates', 'drum', 'boxes', 'cans']], steps: [13, 0.7, ['pots', 'boxes', 'crates', 'drum']],
};
// And what stands right in the way, to be ridden through
const MIDDLE = { footway: [58, ['boxes', 'glass', 'washing', 'crates']], steps: [46, ['washing', 'boxes', 'bamboo']], path: [70, ['bamboo', 'boxes']], trail: [75, ['bamboo']], service: [75, ['boxes', 'crates', 'glass']], living_street: [80, ['boxes', 'glass', 'crates']], pedestrian: [60, ['glass', 'boxes', 'crates']] };

/** Decide where everything goes. `free(x, z, r)` says whether a spot is clear of walls; `town(x, z)` how built-up it is. */
export function setOut(loose, free, town) {
  const rnd = dice(404), pick = (a) => a[(rnd() * a.length) | 0], lists = {}, put = (kind, x, y, z, yaw) => (lists[kind] ??= []).push([x, y, z, yaw]);
  const onRamp = (x, z) => ramps.some((r) => Math.abs(r.x - x) < 6 && Math.abs(r.z - z) < 6 && Math.hypot(r.x + r.dx * RAMP.long * 0.5 - x, r.z + r.dz * RAMP.long * 0.5 - z) < RAMP.long);
  const others = (x, z, w, m) => { let n = 0; eachStreet(x, z, m, (o) => { if (o !== w && !(o.n && o.n === w.n)) n++; }); return n; };
  for (const w of ways) {
    const E = EDGE[w.k], I = MIDDLE[w.k], foot = FOOT.has(w.k);
    let edge = 6, mid = 30, side = 1;
    for (let i = 1; i < w.v.length; i++) {
      const a = verts[w.v[i - 1]], b = verts[w.v[i]], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < 0.5) continue;
      const dx = (b[0] - a[0]) / len, dz = (b[1] - a[1]) / len, yaw = Math.atan2(dx, dz), spot = (s, off) => { const t = s / len; return [a[0] + dx * s + dz * off, a[2] + (b[2] - a[2]) * t + 0.03, a[1] + dz * s - dx * off, (a[3] + (b[3] - a[3]) * t) / 2]; };
      for (let s = 0; s < len; s += 1) {
        if (E && (edge += 1) > E[0]) {
          edge = rnd() * E[0] * 0.5; side = rnd() < 0.7 ? -side : side;
          const [cx, , cz, half] = spot(s, 0), built = town(cx, cz);
          if (rnd() > E[1] * (0.25 + built * 1.1)) continue;
          const kind = pick(E[2]), row = foot ? 1 : 1 + ((rnd() * 3.4) | 0), off = Math.max(foot ? 0.35 : 0.9, half - (foot ? 0.45 : 0.6)) * side;
          for (let k = 0; k < row; k++) { // a few in a row, for running through
            const at = s + k * 1.7; if (at > len) break;
            const [x, y, z] = spot(at, off);
            if (free(x, z, 0.55) && !onPlank(x, z) && !onRamp(x, z) && !others(x, z, w, 0.4)) put(kind, x, y, z, yaw + (side > 0 ? -1 : 1) * Math.PI / 2 + (rnd() - 0.5) * 0.4);
          }
        }
        if (I && (mid += 1) > I[0]) {
          mid = rnd() * I[0] * 0.4;
          const [x, y, z, half] = spot(s, 0); let kind = pick(I[1]);
          if (half > 2.6 && kind === 'washing') kind = 'boxes';
          const off = half > 2.2 ? (rnd() - 0.5) * half : 0, [X, Y, Z] = spot(s, off);
          if (!foot && town(x, z) < 0.15) continue;
          if (free(X, Z, 0.9) && !onPlank(X, Z) && !onRamp(X, Z) && !others(X, Z, w, 0.6)) put(kind, X, Y, Z, yaw);
        }
      }
    }
  }
  // Rooftops: washing across the line, tanks and chairs beside it
  for (const r of runs) r.roofs.forEach((b, i) => {
    const c = r.line[1 + i * 3], next = r.line[Math.min(r.line.length - 1, 2 + i * 3)], yaw = Math.atan2(next.x - c.x, next.z - c.z), q = Math.sin(yaw), k = Math.cos(yaw), size = Math.sqrt(b.area);
    if ((i + r.id) % 2 === 0 && size > 7) put(pick(['washing', 'washing', 'boxes', 'pots', 'glass']), c.x, b.top + 0.03, c.z, yaw);
    if (size > 8) { const s = rnd() < 0.5 ? 1 : -1, o = Math.min(3.4, size * 0.3); put(pick(['tank', 'tank', 'chairs', 'drum']), c.x + k * o * s, b.top + 0.03, c.z - q * o * s, yaw); }
  });
  let n = 0;
  for (const [kind, list] of Object.entries(lists)) { n += list.length; loose.add(kind, list, { tile: 130, reach: touch ? 190 : 270, shadow: !touch }); }
  return n;
}
