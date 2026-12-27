// The town as data: heights, streets and buildings, plus the questions the game asks of them.
import raw from './map.json';

const bytes = (s) => {
  const b = Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  return new Int16Array(b.buffer);
};

export const FOOT = new Set(['footway', 'path', 'steps']);
export const grid = { ...raw.grid, h: Float32Array.from(bytes(raw.grid.h), (v) => v / 20) };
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
    if (!twin) found.push({ w, h, d, hw });
    else if (d < twin.d) Object.assign(twin, { h, d, hw });
  }
  for (const f of found) fn(f.w, f.h, f.d, f.hw);
}

// Buildings
const rnd = dice(7);
export const FLOOR = 3.1;
const SPECIAL = { Tsuklakhang: 2, 'Sikkim Legislative Assembly': 2, Secretariat: 4 };
export const buildings = raw.buildings.map((b) => {
  const n = b.p.length / 2;
  let area = 0, cx = 0, cz = 0;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    area += b.p[i * 2] * b.p[j * 2 + 1] - b.p[j * 2] * b.p[i * 2 + 1];
    cx += b.p[i * 2] / n; cz += b.p[i * 2 + 1] / n;
  }
  area = Math.abs(area) / 2;
  const holy = b.n === 'Tsuklakhang' || ['monastery', 'temple', 'church', 'religious'].includes(b.t);
  const floors = SPECIAL[b.n] ?? (holy ? 2 : b.t === 'stadium' || b.t === 'grandstand' ? 2 : area < 45 ? 1 + ((rnd() * 2) | 0) : area > 900 ? 2 + ((rnd() * 2) | 0) : 2 + ((rnd() * 3.6) | 0));
  return { ...b, n: b.n, cnt: n, area, cx, cz, floors, holy, top: b.hi + floors * FLOOR };
});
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

/**
 * What a wheel at this spot would rest on. Streets stack up on these slopes, so take
 * the highest surface that isn't above `y`; roofs count too.
 */
const STEP = 1.1;
export function surface(x, z, y) {
  const g = ground(x, z);
  let h = g, way = null, best = null;
  eachStreet(x, z, 0.35, (w, sh, d) => {
    if (sh > y + STEP || sh < g - 1) return;
    // The upper street wins; where streets join, the one whose centre is closest.
    if (!best || sh > best.sh + 1.6 || (sh > best.sh - 1.6 && d < best.d)) best = { sh, d, w };
  });
  if (best) { h = best.sh; way = best.w; }
  for (const b of buildingsAt(x, z)) if (b.top <= y + 0.8 && b.top > h && insideBuilding(b, x, z)) { h = b.top; way = null; }
  return { h, way, low: g };
}

/** Push a circle out of any walls. Returns the push, or null. */
export function pushFromWalls(x, z, y, r) {
  let ox = 0, oz = 0, hit = false;
  for (const b of buildingsAt(x, z)) {
    if (y > b.top - 0.8) continue;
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
const driveIndex = [...new Set(ways.filter((w) => !FOOT.has(w.k)).flatMap((w) => w.v))];

export function nearestStreet(x, z) {
  let best = 0, bd = 1e9;
  for (const i of driveIndex) {
    const d = (verts[i][0] - x) ** 2 + (verts[i][1] - z) ** 2;
    if (d < bd) { bd = d; best = i; }
  }
  const w = ways.find((q) => !FOOT.has(q.k) && q.v.includes(best));
  const k = w.v.indexOf(best), a = verts[w.v[Math.max(0, k - 1)]], b = verts[w.v[Math.min(w.v.length - 1, k + 1)]];
  return { x: verts[best][0], z: verts[best][1], y: verts[best][2], yaw: Math.atan2(b[0] - a[0], b[1] - a[1]) };
}
