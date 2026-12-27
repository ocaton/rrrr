// The town as data: heights, streets and buildings, plus the questions the game asks of them.
import { data } from './load.js';

const { raw } = data; // fetched by src/boot.js before any of this runs

const bytes = (s) => {
  const b = Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  return new Int16Array(b.buffer);
};

/** Undo packed() in tools/build_map.py: each height is stored as the difference from what its neighbours suggest. */
function unpack(s, nx, nz) {
  const b = Uint8Array.from(atob(s), (c) => c.charCodeAt(0)), out = new Float32Array(nx * nz), W = nx + 1, row = new Int32Array(W * 2);
  let p = 0;
  for (let j = 0; j < nz; j++) {
    const now = (j & 1) * W, was = W - now;
    if (!j) row.fill(0);
    row[now] = 0;
    for (let i = 1; i <= nx; i++) {
      let v = b[p++];
      if (v === 255) { v = b[p] | (b[p + 1] << 8) | (b[p + 2] << 16); p += 3; }
      row[now + i] = (v & 1 ? -(v + 1) / 2 : v / 2) + row[was + i] + row[now + i - 1] - row[was + i - 1];
      out[j * nx + i - 1] = row[now + i] / 20;
    }
  }
  return out;
}

export const FOOT = new Set(['footway', 'path', 'steps', 'trail']);
export const grid = { ...raw.grid, h: unpack(raw.grid.h, raw.grid.nx, raw.grid.nz) };
export const hills = { ...raw.hills, h: bytes(raw.hills.h) };
export const { v: verts, ways, places, cable, flats, parks } = raw;
export const bounds = {
  x0: grid.x0, z0: grid.z0,
  x1: grid.x0 + (grid.nx - 1) * grid.cell, z1: grid.z0 + (grid.nz - 1) * grid.cell,
};

/** Small repeatable random generator, so the town looks the same every visit. */
export function dice(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Things filed by square, so lookups only touch what is nearby. */
export class Squares {
  constructor(size) { this.size = size; this.map = new Map(); }
  key(i, j) { return i * 4096 + j; }
  add(item, x0, z0, x1 = x0, z1 = z0) {
    const s = this.size;
    for (let i = Math.floor(x0 / s) + 2048; i <= Math.floor(x1 / s) + 2048; i++)
      for (let j = Math.floor(z0 / s) + 2048; j <= Math.floor(z1 / s) + 2048; j++) {
        const k = this.key(i, j);
        if (this.map.has(k)) this.map.get(k).push(item);
        else this.map.set(k, [item]);
      }
  }
  at(x, z) { return this.map.get(this.key(Math.floor(x / this.size) + 2048, Math.floor(z / this.size) + 2048)) ?? []; }
  *near(x, z, r) {
    const s = this.size;
    for (let i = Math.floor((x - r) / s); i <= Math.floor((x + r) / s); i++)
      for (let j = Math.floor((z - r) / s); j <= Math.floor((z + r) / s); j++) yield* this.map.get(this.key(i + 2048, j + 2048)) ?? [];
  }
}

export function ground(x, z) {
  const u = Math.min(grid.nx - 1.001, Math.max(0, (x - grid.x0) / grid.cell));
  const v = Math.min(grid.nz - 1.001, Math.max(0, (z - grid.z0) / grid.cell));
  const i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * grid.nx + i, h = grid.h;
  // Same two triangles as the drawn mesh.
  return a + b < 1
    ? h[k] + (h[k + 1] - h[k]) * a + (h[k + grid.nx] - h[k]) * b
    : h[k + grid.nx + 1] + (h[k + grid.nx] - h[k + grid.nx + 1]) * (1 - a) + (h[k + 1] - h[k + grid.nx + 1]) * (1 - b);
}

// Streets
const streets = new Squares(14);
for (const w of ways)
  for (let i = 1; i < w.v.length; i++) {
    const a = verts[w.v[i - 1]], b = verts[w.v[i]], r = Math.max(a[3], b[3]) / 2 + 1;
    streets.add({ a, b, w }, Math.min(a[0], b[0]) - r, Math.min(a[1], b[1]) - r, Math.max(a[0], b[0]) + r, Math.max(a[1], b[1]) + r);
  }

/** Calls fn(way, height, distance from centre line, half width) once for each street under a point. */
export function eachStreet(x, z, margin, fn) {
  const found = [];
  for (const { a, b, w } of streets.at(x, z)) {
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
    const d = Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t), hw = (a[3] + (b[3] - a[3]) * t) / 2;
    if (d > hw + margin) continue;
    // Neighbouring pieces of one street overlap at the joints: the nearest piece decides.
    // (Hairpins pass over themselves, so only pieces at a similar height compete.)
    const h = a[2] + (b[2] - a[2]) * t, twin = found.find((f) => f.w === w && Math.abs(f.h - h) < 2);
    const l = Math.hypot(dx, dz) || 1, now = { w, h, d, hw, cx: a[0] + dx * t, cz: a[1] + dz * t, ux: dx / l, uz: dz / l };
    if (!twin) found.push(now);
    else if (d < twin.d) Object.assign(twin, now);
  }
  for (const f of found) fn(f.w, f.h, f.d, f.hw, f);
}

// Buildings
const rnd = dice(7);
export const FLOOR = 3.1;
const SPECIAL = { Tsuklakhang: 3, 'Enchey Monastery': 2, 'Lal Bazaar': 4, 'Sikkim Legislative Assembly': 2, Secretariat: 4, 'Flower Exhibition Centre': 1, 'Ganesh Tok': 1, 'Ganesh Tok hall': 2, 'Hanuman Tok': 1 };
// Two landmarks have an outline on the map but no name, so name them by where they stand.
const NAMED = [['Enchey Monastery', 478, -829], ['Lal Bazaar', -316, 283], ['Ganesh Tok hall', 690, -1445, 60], ['Ganesh Tok hall', 681, -1433, 60]];
const mallWays = ways.filter((w) => w.n === 'Mahatma Gandhi Marg').flatMap((w) => w.v.map((i) => verts[i]));
const HIPPED = new Set(['Lal Bazaar', 'Sikkim Legislative Assembly', 'Secretariat', 'Flower Exhibition Centre', 'Hanuman Tok', 'Ganesh Tok hall']), tops = dice(29);
const seen = new Set();
export const buildings = raw.buildings.filter((b) => { const k = b.p.slice(0, 4).join(); return !seen.has(k) && seen.add(k); }).map((b) => {
  const n = b.p.length / 2;
  let area = 0, cx = 0, cz = 0;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    area += b.p[i * 2] * b.p[j * 2 + 1] - b.p[j * 2] * b.p[i * 2 + 1];
    cx += b.p[i * 2] / n; cz += b.p[i * 2 + 1] / n;
  }
  area = Math.abs(area) / 2;
  let name = NAMED.find(([, x, z, least = 300]) => area > least && Math.hypot(cx - x, cz - z) < 12)?.[0] ?? b.n;
  if (name === 'Tsuklakhang' && area < 500) name = undefined; // the chapel's outbuildings share its name
  const mall = !name && mallWays.some((v) => Math.hypot(v[0] - cx, v[1] - cz) < 25);
  const holy = name === 'Tsuklakhang' || name === 'Enchey Monastery' || ['monastery', 'temple', 'church', 'religious'].includes(b.t);
  const floors = SPECIAL[name] ?? (holy ? 2 : b.t === 'stadium' || b.t === 'grandstand' ? 2 : mall ? 4 + ((rnd() * 2.2) | 0) : area < 45 ? 1 + ((rnd() * 2) | 0) : area > 900 ? 2 + ((rnd() * 2) | 0) : 2 + ((rnd() * 4.8) | 0));
  const o = { ...b, n: name, cnt: n, area, cx, cz, floors, holy, mall, top: b.hi + floors * FLOOR };
  // What is on top, because you can ride up there: a tin gable, an open terrace under tin, or a plain flat roof
  if (holy) o.wall = o.top + 6; // nobody rides on a monastery
  o.roof = holy ? 'holy' : HIPPED.has(name) ? 'hip' : n === 4 && area < 260 && !mall && tops() < 0.34 ? 'gable' : n === 4 && area < 420 && tops() < 0.22 ? 'shed' : 'flat';
  if (o.roof === 'gable') { // the ridge runs along the longer side
    const L = (i) => Math.hypot(b.p[((i + 1) % 4) * 2] - b.p[i * 2], b.p[((i + 1) % 4) * 2 + 1] - b.p[i * 2 + 1]), s = L(0) >= L(1) ? 0 : 1, l = L(s) || 1;
    o.ridge = { s, rise: Math.min(L(s + 1) * 0.32, 3), half: L(s + 1) / 2 || 1, nx: (b.p[((s + 1) % 4) * 2 + 1] - b.p[s * 2 + 1]) / l, nz: -(b.p[((s + 1) % 4) * 2] - b.p[s * 2]) / l };
  }
  return o;
});
/** The height of a roof at a point, for wheels: `y` tells a terrace from the tin above it. */
export function roofAt(b, x, z, y) {
  if (b.roof === 'gable') return b.top + b.ridge.rise * Math.max(0, 1 - Math.abs((x - b.cx) * b.ridge.nx + (z - b.cz) * b.ridge.nz) / b.ridge.half);
  if (b.roof === 'hip') { const d = nearestWall(b, x, z)[0], c = Math.hypot(x - b.cx, z - b.cz); return b.top + 3.4 * Math.min(1, d / (d + c || 1)); }
  if (b.roof === 'shed') { const d = nearestWall(b, x, z)[0], c = Math.hypot(x - b.cx, z - b.cz), tin = b.top + 2.3 + 1.2 * Math.min(1, (d / (d + c || 1)) * 1.4); if (y > tin - 0.8) return tin; }
  return b.top;
}
/** Solid things that are modelled by hand (statues, the stupa, stations) but still need walls to bump into. */
export function addSolid(x, z, r, base, top, sides = 8, yaw = 0) {
  const p = [];
  for (let i = 0; i < sides; i++) { const a = yaw + ((i + 0.5) / sides) * Math.PI * 2; p.push(x + Math.cos(a) * r, z + Math.sin(a) * r); }
  blocks.add({ p, cnt: sides, cx: x, cz: z, lo: base, hi: base, top, solid: true }, x - r - 2, z - r - 2, x + r + 2, z + r + 2);
}
/** A box-shaped solid: a parked car, a tree box. */
export function addBox(x, z, hw, hl, yaw, base, top) {
  const c = Math.cos(yaw), s = Math.sin(yaw), p = [[hw, hl], [hw, -hl], [-hw, -hl], [-hw, hl]].flatMap(([u, v]) => [x + c * u + s * v, z - s * u + c * v]), r = Math.hypot(hw, hl);
  blocks.add({ p, cnt: 4, cx: x, cz: z, lo: base, hi: base, top, solid: true }, x - r - 2, z - r - 2, x + r + 2, z + r + 2);
}
/** Tree trunks near the streets, as [x, z, radius, foot]. */
export const trunks = new Squares(8);
const blocks = new Squares(24);
for (const b of buildings) {
  let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
  for (let i = 0; i < b.p.length; i += 2) {
    x0 = Math.min(x0, b.p[i]); x1 = Math.max(x1, b.p[i]);
    z0 = Math.min(z0, b.p[i + 1]); z1 = Math.max(z1, b.p[i + 1]);
  }
  blocks.add(b, x0 - 2, z0 - 2, x1 + 2, z1 + 2);
}
export const buildingsAt = (x, z) => blocks.at(x, z);

export function insideBuilding(b, x, z) {
  let hit = false;
  const p = b.p;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2)
    if (p[i + 1] > z !== p[j + 1] > z && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) hit = !hit;
  return hit;
}

/** Nearest point on a building's walls: [distance, x, z, corner index]. */
export function nearestWall(b, x, z) {
  const p = b.p;
  let best = [1e9, 0, 0, 0];
  for (let i = 0; i < p.length; i += 2) {
    const j = (i + 2) % p.length, dx = p[j] - p[i], dz = p[j + 1] - p[i + 1];
    const t = Math.min(1, Math.max(0, ((x - p[i]) * dx + (z - p[i + 1]) * dz) / (dx * dx + dz * dz || 1)));
    const qx = p[i] + dx * t, qz = p[i + 1] + dz * t, d = Math.hypot(x - qx, z - qz);
    if (d < best[0]) best = [d, qx, qz, i];
  }
  return best;
}

// Wooden kickers on the paths, stairs and lanes that cars don't use. They always point downhill.
export const RAMP = { long: 3.4, wide: 2.1, high: 0.85 };
export const ramps = [];
const rampSquares = new Squares(8);
{
  let run = 60;
  for (const w of ways) {
    if (!FOOT.has(w.k) && w.k !== 'service') continue;
    const n = w.v.length;
    for (let i = 2; i < n - 3; i++) {
      const p = [verts[w.v[i - 2]], verts[w.v[i]], verts[w.v[i + 3]]], at = (a, b) => Math.atan2(b[0] - a[0], b[1] - a[1]), bend = at(p[0], p[1]) - at(p[1], p[2]);
      run += Math.hypot(verts[w.v[i]][0] - verts[w.v[i - 1]][0], verts[w.v[i]][1] - verts[w.v[i - 1]][1]);
      const len = Math.hypot(p[2][0] - p[1][0], p[2][1] - p[1][1]), fall = p[0][2] - p[2][2];
      if (run < 95 || Math.cos(bend) < 0.95 || len < 6 || Math.abs(fall) < 0.8) continue;
      const s = fall > 0 ? 1 : -1, yaw = at(p[1], fall > 0 ? p[2] : p[0]);
      const ramp = { x: p[1][0], y: p[1][2], z: p[1][1], yaw, dx: Math.sin(yaw), dz: Math.cos(yaw), w, s };
      ramps.push(ramp);
      rampSquares.add(ramp, ramp.x - 4.5, ramp.z - 4.5, ramp.x + 4.5, ramp.z + 4.5);
      run = 0;
    }
  }
}

// Planks laid from street to roof and from roof to roof (src/roofs.js decides where)
export const planks = [];
const plankSquares = new Squares(8);
export function addPlank(p, q, y0, y1, w, kind) {
  const len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, k = { x: p[0], z: p[1], y: y0, y1, len, w, kind, ux: (q[0] - p[0]) / len, uz: (q[1] - p[1]) / len, way: { k: 'plank' } };
  planks.push(k); plankSquares.add(k, Math.min(p[0], q[0]) - w, Math.min(p[1], q[1]) - w, Math.max(p[0], q[0]) + w, Math.max(p[1], q[1]) + w);
  return k;
}
export const ROOF = { k: 'roof' };

/**
 * What a wheel at this spot would rest on. Streets stack up on these slopes, so take
 * the highest surface that isn't above `y`; roofs count too.
 */
const STEP = 1.1;
export function surface(x, z, y) {
  const g = ground(x, z);
  let h = g, way = null, best = null;
  eachStreet(x, z, 0.35, (w, sh, d, hw, line) => {
    if (sh > y + STEP || sh < g - 1) return;
    // The upper street wins; where streets join, the one whose centre is closest.
    // Out in the road itself, the road wins: stairs that set off alongside it are drawn tucked underneath.
    const now = { sh, d: d + (FOOT.has(w.k) ? 0 : d < hw * 0.7 ? -9 : 0), w, line };
    if (!best || sh > best.sh + 1.45 || (sh > best.sh - 1.45 && now.d < best.d)) best = now;
  });
  if (best) { h = best.sh; way = best.w; }
  if (way) for (const r of rampSquares.at(x, z)) {
    const dx = x - r.x, dz = z - r.z, u = dx * r.dx + dz * r.dz, v = dx * r.dz - dz * r.dx;
    if (u >= 0 && u <= RAMP.long && Math.abs(v) <= RAMP.wide / 2 && Math.abs(h - r.y) < 2.5) { h += (RAMP.high * u) / RAMP.long; break; }
  }
  let line = way && best.line;
  for (const b of buildingsAt(x, z)) if (b.top <= y + 0.8 && b.top + 3.5 > h && !(b.top <= h && b.roof === 'flat') && insideBuilding(b, x, z)) { const t = b.roof ? roofAt(b, x, z, y) : b.top; if (t > h && t <= y + 0.9) { h = t; way = b.roof ? ROOF : null; line = null; } }
  for (const k of plankSquares.at(x, z)) {
    const dx = x - k.x, dz = z - k.z, u = dx * k.ux + dz * k.uz, v = dx * k.uz - dz * k.ux;
    if (u < 0 || u > k.len || Math.abs(v) > k.w / 2) continue;
    const t = k.y + ((k.y1 - k.y) * u) / k.len;
    if (t > h - 0.3 && t <= y + 0.9) { h = Math.max(h, t); way = k.way; line = { cx: k.x + k.ux * u, cz: k.z + k.uz * u, ux: k.ux, uz: k.uz, d: Math.abs(v), hw: k.w / 2, high: t - g > 1.5 }; }
  }
  return { h, way, low: g, line };
}

/** Push a circle out of any walls. Returns the push, or null. */
export function pushFromWalls(x, z, y, r) {
  let ox = 0, oz = 0, hit = false;
  for (const b of buildingsAt(x, z)) {
    if (y > (b.wall ?? b.top) - 0.8) continue;
    const [d, qx, qz] = nearestWall(b, x + ox, z + oz);
    const within = insideBuilding(b, x + ox, z + oz);
    if (!within && d >= r) continue;
    const k = (within ? -(d + r) : r - d) / (d || 1);
    ox += (x + ox - qx) * k; oz += (z + oz - qz) * k;
    hit = true;
  }
  return hit ? [ox, oz] : null;
}

/** How far along a->b (0..1) until a wall gets in the way. Used by the camera. */
export function sightline(ax, az, bx, bz, y) {
  const n = 14;
  for (let i = 2; i <= n; i++) {
    const x = ax + ((bx - ax) * i) / n, z = az + ((bz - az) * i) / n;
    for (const b of buildingsAt(x, z)) if (y < b.top && insideBuilding(b, x, z)) return (i - 1.2) / n;
  }
  return 1;
}

// Which corners join which, for traffic and for putting the player back on a street
function links(ok) {
  const out = verts.map(() => []);
  for (const w of ways)
    if (ok(w)) for (let i = 1; i < w.v.length; i++) {
      out[w.v[i - 1]].push(w.v[i]);
      if (!w.one) out[w.v[i]].push(w.v[i - 1]);
    }
  return out;
}
export const trafficLinks = links((w) => !FOOT.has(w.k) && w.k !== 'pedestrian' && w.k !== 'service');
const wayAt = new Map();
for (const w of ways) w.v.forEach((v, k) => { if (!wayAt.has(v)) wayAt.set(v, [w, k]); });

/** Closest corner of any street, path or stairway, facing downhill along it. */
export function nearestStreet(x, z, y) {
  let best = 0, bd = 1e9;
  for (const i of wayAt.keys()) {
    const d = (verts[i][0] - x) ** 2 + (verts[i][1] - z) ** 2 + (y === undefined ? 0 : ((verts[i][2] - y) * 2) ** 2);
    if (d < bd) { bd = d; best = i; }
  }
  const [w, k] = wayAt.get(best), a = verts[w.v[Math.max(0, k - 1)]], b = verts[w.v[Math.min(w.v.length - 1, k + 1)]], down = a[2] >= b[2] ? 1 : -1;
  return { x: verts[best][0], z: verts[best][1], y: verts[best][2], yaw: Math.atan2((b[0] - a[0]) * down, (b[1] - a[1]) * down), i: best };
}

// Finding a way through town, for the races
const joins = verts.map(() => []);
for (const w of ways) for (let i = 1; i < w.v.length; i++) {
  const a = w.v[i - 1], b = w.v[i], d = Math.hypot(verts[a][0] - verts[b][0], verts[a][1] - verts[b][1]);
  joins[a].push([b, d, w]); joins[b].push([a, d, w]);
}
/** Seconds or so to ride one piece of street from a to b, given how keen you are on each kind. */
const effort = (a, b, d, w, taste) => {
  const fall = (verts[a][2] - verts[b][2]) / Math.max(d, 0.5), v = fall > 0 ? 9 + Math.min(8, fall * 18) : Math.max(2.5, 9 + fall * 32);
  return (d / v) * (w.k === 'trail' ? taste.trail : FOOT.has(w.k) ? taste.foot : 1);
};
/** From everywhere at once: the time left to `to`, the next corner to head for, and the metres left that way. */
export function waysTo(to, taste) {
  const cost = new Float32Array(verts.length).fill(1e9), next = new Int32Array(verts.length).fill(-1), metres = new Float32Array(verts.length).fill(1e9), heap = [[0, to]], done = new Uint8Array(verts.length);
  cost[to] = metres[to] = 0;
  const push = (e) => { let i = heap.push(e) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => {
    const top = heap[0], last = heap.pop();
    if (heap.length) { heap[0] = last; for (let i = 0; ;) { let c = i * 2 + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[i][0] <= heap[c][0]) break; [heap[c], heap[i]] = [heap[i], heap[c]]; i = c; } }
    return top;
  };
  while (heap.length) {
    const [, u] = pop();
    if (done[u]) continue;
    done[u] = 1;
    for (const [v, d, w] of joins[u]) {
      const c = cost[u] + effort(v, u, d, w, taste);
      if (c < cost[v]) { cost[v] = c; next[v] = u; metres[v] = metres[u] + d; push([c, v]); }
    }
  }
  return { cost, next, metres };
}
const corners = new Squares(12);
verts.forEach((v, i) => { if (joins[i].length) corners.add(i, v[0], v[1]); });
/** The street corner a rider is at, or -1 when well away from any street. */
export function cornerNear(x, y, z, reach = 16) {
  let best = -1, bd = 1e9;
  for (const i of corners.near(x, z, reach)) { const v = verts[i], d = (v[0] - x) ** 2 + (v[1] - z) ** 2 + ((v[2] - y) * 1.6) ** 2; if (d < bd) { bd = d; best = i; } }
  return best;
}
