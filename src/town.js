// Turns the map into meshes: ground, streets, houses, signs, trees and street furniture.
import * as THREE from 'three';
import { FLOOR, FOOT, RAMP, Squares, addBox, addSolid, buildings, buildingsAt, cable, dice, eachStreet, flats, grid, ground, insideBuilding, nearestWall, parks, places, ramps, surface, trunks, verts, ways, planks } from './map.js';
import { paintwork, part, props, traffic as CARS } from './models.js';
import { onPlank, runs } from './roofs.js';
import { Loose, setOut } from './smash.js';
import { EVERYDAY, SEEN_IN_PHOTOS, UPRIGHT } from './names.js';
import { SKIN, SWAP, dress } from './skins.js';
import { distantMat, distantTree, grassMat, leafyTree, pineTree, treeMat, tuft } from './plants.js';
import { buildBoards, buildLandmarks } from './landmarks.js';

const rnd = dice(1975), touch = matchMedia('(pointer: coarse)').matches;
const pick = (a) => a[(rnd() * a.length) | 0];
const col = (c) => new THREE.Color(c);
const lambert = (o = {}) => dress(new THREE.MeshLambertMaterial({ vertexColors: true, ...o }));
const flat = (o = {}) => new THREE.MeshLambertMaterial({ vertexColors: true, ...o });

/** Collects triangles, then becomes one mesh. */
class Soup {
  constructor(skin = 0) { this.p = []; this.c = []; this.u = []; this.s = []; this.skin = skin; }
  tri(a, b, c, color, ua, ub, uc) {
    this.p.push(...a, ...b, ...c);
    for (let i = 0; i < 3; i++) { this.c.push(color.r, color.g, color.b); this.s.push(this.skin); }
    if (ua) this.u.push(...ua, ...ub, ...uc);
  }
  quad(a, b, c, d, color, ua, ub, uc, ud) { this.tri(a, b, c, color, ua, ub, uc); this.tri(a, c, d, color, ua, uc, ud); }
  mesh(mat, shadow = true) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('skin', new THREE.BufferAttribute(Uint8Array.from(this.s), 1));
    if (this.u.length) g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat);
    m.castShadow = shadow;
    m.receiveShadow = true;
    m.matrixAutoUpdate = false;
    return m;
  }
}
/** One soup per square of town, so that what is behind you is never drawn. */
class Soups {
  constructor(size, skin) { this.size = size; this.skin = skin; this.map = new Map(); }
  at(x, z) {
    const k = `${Math.floor(x / this.size)},${Math.floor(z / this.size)}`;
    if (!this.map.has(k)) this.map.set(k, new Soup());
    const s = this.map.get(k); s.skin = this.skin; return s;
  }
  add(group, mat, shadow, reach) {
    for (const [k, s] of this.map) if (s.p.length) { const m = s.mesh(mat, shadow); if (reach) nearby(group, m, k.split(',').map((v) => (+v + 0.5) * this.size), reach); else group.add(m); }
  }
}
// How built up it is: 0 in the forest, 1 among houses. Woods, ground colour and crowds all follow it.
const TOWNY = { cell: 20, nx: Math.ceil(((grid.nx - 1) * grid.cell) / 20) + 1, nz: Math.ceil(((grid.nz - 1) * grid.cell) / 20) + 1 };
TOWNY.v = new Float32Array(TOWNY.nx * TOWNY.nz);
for (const b of buildings) {
  const i = Math.round((b.cx - grid.x0) / 20), j = Math.round((b.cz - grid.z0) / 20);
  for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) if (i + di >= 0 && j + dj >= 0 && i + di < TOWNY.nx && j + dj < TOWNY.nz) TOWNY.v[(j + dj) * TOWNY.nx + i + di] += Math.max(0, 0.34 - Math.hypot(di, dj) * 0.11);
}
export const builtUp = (x, z) => Math.min(1, TOWNY.v[Math.min(TOWNY.nz - 1, Math.max(0, Math.round((z - grid.z0) / 20))) * TOWNY.nx + Math.min(TOWNY.nx - 1, Math.max(0, Math.round((x - grid.x0) / 20)))]);
const canvas = (w, h, draw) => {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
};

// ---------- Ground ----------
const slabs = [];
function buildGround(group) {
  const { nx, nz, cell, x0, z0, h } = grid, N = 50;
  const urban = new Float32Array(nx * nz);
  for (const b of buildings) {
    const i = Math.round((b.cx - x0) / cell), j = Math.round((b.cz - z0) / cell);
    for (let dj = -3; dj <= 3; dj++) for (let di = -3; di <= 3; di++)
      if (i + di >= 0 && j + dj >= 0 && i + di < nx && j + dj < nz) urban[(j + dj) * nx + i + di] += Math.max(0, 0.42 - Math.hypot(di, dj) * 0.1);
  }
  // Paving runs from the shopping streets up to the shop doors
  for (const w of ways) if (w.k === 'pedestrian' || w.k === 'living_street') for (const id of w.v) {
    const i = Math.round((verts[id][0] - x0) / cell), j = Math.round((verts[id][1] - z0) / cell);
    for (let dj = -3; dj <= 3; dj++) for (let di = -3; di <= 3; di++)
      if (i + di >= 0 && j + dj >= 0 && i + di < nx && j + dj < nz) urban[(j + dj) * nx + i + di] += Math.max(0, 1 - Math.hypot(di, dj) * 0.22);
  }
  const grass = [col('#64803f'), col('#52723a'), col('#7d8c4a')], earth = col('#8a7152'), paved = col('#a39b8b'), rock = col('#7f7a6c'), floor = col('#465330'), c = new THREE.Color(), up = new THREE.Vector3();
  const mat = dress(new THREE.MeshLambertMaterial({ vertexColors: true }), 'ground');
  const last = (i, n) => Math.min(i, n - 1);
  for (let cj = 0; cj < nz - 1; cj += N) for (let ci = 0; ci < nx - 1; ci += N) {
    const w = last(ci + N, nx) - ci + 1, d = last(cj + N, nz) - cj + 1, pos = [], color = [], blend = [], normal = [];
    for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) {
      const gi = ci + i, gj = cj + j, k = gj * nx + gi;
      pos.push(x0 + gi * cell, h[k], z0 + gj * cell);
      const sx = h[gj * nx + last(gi + 1, nx)] - h[gj * nx + Math.max(0, gi - 1)], sz = h[last(gj + 1, nz) * nx + gi] - h[Math.max(0, gj - 1) * nx + gi];
      const steep = Math.hypot(sx, sz) / (2 * cell), patch = Math.sin(gi * 0.31 + Math.sin(gj * 0.17) * 2) + Math.sin(gj * 0.23 + gi * 0.07);
      c.copy(grass[1]).lerp(patch > 0 ? grass[0] : grass[2], Math.min(1, Math.abs(patch) * 0.6));
      const wood = 1 - THREE.MathUtils.smoothstep(builtUp(x0 + gi * cell, z0 + gj * cell), 0.05, 0.5);
      c.lerp(floor, wood * 0.75).lerp(earth, THREE.MathUtils.smoothstep(steep, 0.75, 1.3) * (0.7 - wood * 0.45)).lerp(rock, THREE.MathUtils.smoothstep(steep, 1.4, 2.2)).lerp(paved, Math.min(0.85, urban[k]));
      c.offsetHSL(0, 0, (rnd() - 0.5) * 0.035);
      color.push(c.r, c.g, c.b);
      blend.push(THREE.MathUtils.smoothstep(steep, 0.6, 1.25), Math.min(1, urban[k]), THREE.MathUtils.smoothstep(steep, 1.3, 2.1));
      normal.push(...up.set(-sx / (2 * cell), 1, -sz / (2 * cell)).normalize().toArray());
    }
    // A skirt hangs from the rim of each square, so squares drawn coarsely in the distance never show a gap.
    const rim = [], edge = [];
    for (let i = 0; i < w; i++) edge.push([i, 0], [i, d - 1]);
    for (let j = 0; j < d; j++) edge.push([0, j], [w - 1, j]);
    const under = new Map();
    for (const [i, j] of edge) { const a = j * w + i; if (under.has(a)) continue; under.set(a, w * d + rim.length); rim.push(a); }
    for (const a of rim) { pos.push(pos[a * 3], pos[a * 3 + 1] - 14, pos[a * 3 + 2]); color.push(color[a * 3], color[a * 3 + 1], color[a * 3 + 2]); blend.push(blend[a * 3], blend[a * 3 + 1], blend[a * 3 + 2]); normal.push(normal[a * 3], normal[a * 3 + 1], normal[a * 3 + 2]); }
    const A = { position: new THREE.Float32BufferAttribute(pos, 3), color: new THREE.Float32BufferAttribute(color, 3), blend: new THREE.Float32BufferAttribute(blend, 3), normal: new THREE.Float32BufferAttribute(normal, 3) };
    const stops = (n, step) => { const o = []; for (let i = 0; i < n - 1; i += step) o.push(i); o.push(n - 1); return o; };
    const levels = [1, 2, 5].map((step) => {
      const xs = stops(w, step), zs = stops(d, step), idx = [], g = new THREE.BufferGeometry();
      for (let j = 0; j < zs.length - 1; j++) for (let i = 0; i < xs.length - 1; i++) { const a = zs[j] * w + xs[i], b = zs[j] * w + xs[i + 1], e = zs[j + 1] * w + xs[i], f = zs[j + 1] * w + xs[i + 1]; idx.push(a, e, b, b, e, f); }
      const hang = (a, b) => { const p = under.get(a), q = under.get(b); idx.push(a, b, p, b, q, p, a, p, b, b, p, q); };
      for (let i = 0; i < xs.length - 1; i++) { hang(xs[i], xs[i + 1]); hang((d - 1) * w + xs[i], (d - 1) * w + xs[i + 1]); }
      for (let j = 0; j < zs.length - 1; j++) { hang(zs[j] * w, zs[j + 1] * w); hang(zs[j] * w + w - 1, zs[j + 1] * w + w - 1); }
      for (const k in A) g.setAttribute(k, A[k]);
      g.setIndex(idx);
      return g;
    });
    const m = new THREE.Mesh(levels[0], mat);
    levels[0].computeBoundingSphere();
    for (const g of levels) g.boundingSphere = levels[0].boundingSphere;
    m.receiveShadow = true;
    group.add(m);
    slabs.push({ m, levels, x: x0 + (ci + w / 2) * cell, z: z0 + (cj + d / 2) * cell });
  }
  // A curtain round the edge hides the join with the distant hills.
  const s = new Soup(), edge = col('#5b8a44');
  const wall = (i0, j0, i1, j1) => {
    const a = [x0 + i0 * cell, h[j0 * nx + i0], z0 + j0 * cell], b = [x0 + i1 * cell, h[j1 * nx + i1], z0 + j1 * cell];
    s.quad(a, b, [b[0], b[1] - 160, b[2]], [a[0], a[1] - 160, a[2]], edge);
  };
  for (let i = 0; i < nx - 1; i++) { wall(i, 0, i + 1, 0); wall(i, nz - 1, i + 1, nz - 1); }
  for (let j = 0; j < nz - 1; j++) { wall(0, j, 0, j + 1); wall(nx - 1, j, nx - 1, j + 1); }
  group.add(s.mesh(lambert({ side: THREE.DoubleSide }), false));

  const lawn = new Soup(SKIN.grass);
  const cover = (p, y, color) => {
    const pts = [];
    for (let i = 0; i < p.length - 2; i += 2) pts.push(new THREE.Vector2(p[i], p[i + 1]));
    for (const t of THREE.ShapeUtils.triangulateShape(pts, []))
      lawn.tri(...[t[0], t[2], t[1]].map((i) => [pts[i].x, y(pts[i].x, pts[i].y), pts[i].y]), color);
  };
  for (const f of flats) cover(f.p, () => f.h + 0.12, col('#7fb04c'));
  group.add(lawn.mesh(lambert({ side: THREE.DoubleSide }), false));
}

// ---------- Streets ----------
const ASPHALT = { trunk: '#5c5f63', primary: '#5c5f63', secondary: '#606367', tertiary: '#66686a', unclassified: '#6e6e6c', residential: '#777571', living_street: '#8b8378', service: '#7d7a74', pedestrian: '#c9a98a', footway: '#b5aa97', path: '#a08b6b', trail: '#94754f', steps: '#b9b1a2' };
const COVER = { service: 'concrete', residential: 'concrete', living_street: 'paver', pedestrian: 'paver', footway: 'slab', path: 'dirt', trail: 'dirt' };
const RANK = ['trail', 'path', 'steps', 'footway', 'service', 'living_street', 'residential', 'unclassified', 'tertiary', 'secondary', 'primary', 'trunk', 'pedestrian'];

function buildStreets(group) {
  const tops = new Soups(320, 0), sideSoups = new Soups(320, SKIN.stone), paints = new Soups(320, 0), flights = new Soups(200, 0), flight = (p) => flights.at(p[0], p[1]);
  const stone = col('#9c9384'), white = col('#f2efe2'), done = new Set();
  // MG Marg: wet slate down the middle, a drain either side, then red tile up to the shop doors
  const MALL = [[0, 0.17, '#a4675a', 'slab'], [0.17, 0.185, '#2f3230', 'metal'], [0.185, 0.23, '#8d8f8c', 'slab'], [0.23, 0.77, '#5a6066', 'slate'], [0.77, 0.815, '#8d8f8c', 'slab'], [0.815, 0.83, '#2f3230', 'metal'], [0.83, 1, '#a4675a', 'slab']].map(([a, b, c, k]) => [a, b, col(c), col(c).offsetHSL(0, 0, -0.022), SKIN[k]]);
  const FLAG = ['#2f62ad', '#f5f3ea', '#c8352b', '#3c8a4a', '#edbd2d'].map(col), riser = col('#857d70');
  ways.forEach((w, wi) => {
    tops.skin = SKIN[COVER[w.k] ?? 'asphalt'];
    const painted = wi % 3 === 0, tone = col('#c6bead');
    const lift = 0.02 + RANK.indexOf(w.k) * 0.006, n = w.v.length, base = col(ASPHALT[w.k]), alt = base.clone().offsetHSL(0, 0, w.k === 'steps' ? -0.13 : w.k === 'pedestrian' ? -0.05 : 0.012);
    const edge = w.v.map((id, i) => {
      const p = verts[id], a = verts[w.v[Math.max(0, i - 1)]], b = verts[w.v[Math.min(n - 1, i + 1)]];
      let dx = b[0] - a[0], dz = b[1] - a[1];
      const l = Math.hypot(dx, dz) || 1, r = p[3] / 2;
      dx /= l; dz /= l;
      const at = (x, z) => { // Paths duck under the streets they join
        let sink = 0;
        if (FOOT.has(w.k)) eachStreet(x, z, 0.1, (o, h) => { if (!FOOT.has(o.k) && Math.abs(h - p[2]) < 1.5) sink = Math.max(sink, p[2] - h + 0.2); });
        return [x, p[2] + lift - sink, z];
      };
      return { L: at(p[0] + dz * r, p[1] - dx * r), R: at(p[0] - dz * r, p[1] + dx * r), p, dx, dz };
    });
    const mix = (a, b, t) => a.map((v, k) => v + (b[k] - v) * t);
    let run = 0;
    for (let i = 1; i < n; i++) {
      const a = edge[i - 1], b = edge[i], len = Math.hypot(b.p[0] - a.p[0], b.p[1] - a.p[1]), top = tops.at(a.p[0], a.p[1]), sides = sideSoups.at(a.p[0], a.p[1]);
      const bands = w.k === 'steps' ? Math.max(2, Math.round(len / 0.45)) : w.k === 'pedestrian' ? Math.max(1, Math.round(len / 1.6)) : 1;
      if (w.k === 'steps' && len > 0.05) {
        const stair = flight(a.p); // proper treads, with painted risers on some flights
        for (let k = 0; k < bands; k++) {
          const t0 = k / bands, t1 = (k + 1) / bands, tread = (e0, e1) => (mix(e0, e1, t0)[1] + mix(e0, e1, t1)[1]) / 2, set = (v, y) => [v[0], y, v[2]];
          const yL = tread(a.L, b.L), yR = tread(a.R, b.R), l0 = mix(a.L, b.L, t0), r0 = mix(a.R, b.R, t0), l1 = mix(a.L, b.L, t1), r1 = mix(a.R, b.R, t1);
          stair.skin = SKIN.concrete;
          stair.quad(set(l0, yL), set(r0, yR), set(r1, yR), set(l1, yL), k % 2 ? base : tone);
          const nl = yL + (b.L[1] - a.L[1]) / bands, nr = yR + (b.R[1] - a.R[1]) / bands;
          stair.skin = painted ? SKIN.plaster : SKIN.stone;
          stair.quad(set(l1, yL), set(r1, yR), set(r1, nr), set(l1, nl), painted ? FLAG[(k + i) % 5] : riser);
        }
      } else for (let k = 0; k < bands; k++) {
        const t0 = k / bands, t1 = (k + 1) / bands;
        if (w.n === 'Mahatma Gandhi Marg') {
          const l0 = mix(a.L, b.L, t0), r0 = mix(a.R, b.R, t0), l1 = mix(a.L, b.L, t1), r1 = mix(a.R, b.R, t1);
          for (const [u, v, c, d, skin] of MALL) { top.skin = skin; top.quad(mix(l0, r0, u), mix(l0, r0, v), mix(l1, r1, v), mix(l1, r1, u), (k + i) % 2 ? c : d); }
          continue;
        }
        top.quad(mix(a.L, b.L, t0), mix(a.R, b.R, t0), mix(a.R, b.R, t1), mix(a.L, b.L, t1), (bands > 1 ? k : i) % 2 ? base : alt);
      }
      const drop = (p) => [p[0], p[1] - 3.2, p[2]];
      sides.quad(a.L, b.L, drop(b.L), drop(a.L), stone);
      sides.quad(b.R, a.R, drop(a.R), drop(b.R), stone);
      if (['trunk', 'primary', 'secondary', 'tertiary'].includes(w.k) && Math.floor((run += len) / 5) % 2 && len > 2) {
        const o = 0.07, up = 0.025, q = (e, s) => [e.p[0] + e.dz * o * s, e.p[2] + lift + up, e.p[1] - e.dx * o * s];
        paints.at(a.p[0], a.p[1]).quad(q(a, 1), q(a, -1), q(b, -1), q(b, 1), white);
      }
    }
    // Round off ends and junctions
    for (const id of [w.v[0], w.v[n - 1]]) {
      if (done.has(id + w.k)) continue;
      done.add(id + w.k);
      const [x, z, y, wd] = verts[id];
      let onStreet = false;
      if (FOOT.has(w.k)) eachStreet(x, z, 1, (o) => { if (!FOOT.has(o.k)) onStreet = true; });
      if (onStreet) continue;
      const top = tops.at(x, z);
      if (w.n === 'Mahatma Gandhi Marg') { top.skin = SKIN.slate; base.set('#5a6066'); }
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2, b = ((k + 1) / 12) * Math.PI * 2, r = wd / 2;
        top.tri([x, y + lift, z], [x + Math.cos(b) * r, y + lift, z + Math.sin(b) * r], [x + Math.cos(a) * r, y + lift, z + Math.sin(a) * r], base);
      }
    }
  });
  const both = lambert({ side: THREE.DoubleSide });
  tops.add(group, both, false); sideSoups.add(group, both, false); paints.add(group, both, false, 700); flights.add(group, both, false, 900);
}

// ---------- Houses ----------
function facade(night) {
  const lights = dice(3), r = dice(9);
  return canvas(1024, 1024, (g) => {
    g.fillStyle = night ? '#000' : '#fff';
    g.fillRect(0, 0, 1024, 1024);
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
      const x = i * 256, y = j * 256, on = lights() < 0.45, wide = (i + j * 2) % 3 === 0, w = wide ? 172 : 116, l = x + (256 - w) / 2, t = y + 56, h = 130;
      if (night) {
        if (on) { g.fillStyle = ['#ffca6b', '#ffe0a0', '#ffb85a', '#cfe4ff'][(lights() * 4) | 0]; g.fillRect(l + 5, t + 5, w - 10, h - 10); g.fillStyle = 'rgba(60,30,10,.45)'; g.fillRect(l + 5, t + 5, w * 0.22, h - 10); g.fillStyle = '#000'; g.fillRect(l + w / 2 - 4, t, 8, h); }
        continue;
      }
      const shade = (x0, y0, x1, y1, a, b) => { const f = g.createLinearGradient(x0, y0, x1, y1); f.addColorStop(0, a); f.addColorStop(1, b); return f; };
      g.fillStyle = shade(0, y, 0, y + 46, 'rgba(50,46,42,.42)', 'rgba(50,46,42,0)'); g.fillRect(x, y, 256, 46); // under the slab above
      g.fillStyle = '#c3beb4'; g.fillRect(x, y + 234, 256, 22); g.fillStyle = 'rgba(40,36,32,.45)'; g.fillRect(x, y + 252, 256, 4); g.fillStyle = '#e8e4db'; g.fillRect(x, y + 232, 256, 4);
      for (let k = 0; k < 7; k++) { const sx = x + r() * 250, sh = 30 + r() * 90; g.fillStyle = shade(0, y, 0, y + sh, 'rgba(70,62,50,.26)', 'rgba(70,62,50,0)'); g.fillRect(sx, y, 3 + r() * 9, sh); } // rain marks
      g.fillStyle = 'rgba(35,32,30,.4)'; g.fillRect(l - 6, t - 4, w + 20, h + 22);
      g.fillStyle = ['#efebe0', '#7a4e34', '#efebe0', '#5b7d6b'][(i + j) % 4]; g.fillRect(l - 11, t - 11, w + 22, h + 20);
      const curtain = ['#a8523f', '#c9b98f', '#5e7f8a', '#d8d2c2'][(i * 3 + j) % 4];
      g.fillStyle = shade(0, t, 0, t + h, '#7f98a6', '#1f2a30'); g.fillRect(l, t, w, h);
      g.globalAlpha = 0.5; g.fillStyle = curtain; g.fillRect(l, t, w * 0.2, h); g.fillRect(l + w * 0.8, t, w * 0.2, h); g.globalAlpha = 0.18;
      g.fillStyle = '#fff'; g.beginPath(); g.moveTo(l + w * 0.3, t); g.lineTo(l + w * 0.52, t); g.lineTo(l + w * 0.24, t + h); g.lineTo(l + w * 0.02, t + h); g.fill(); g.globalAlpha = 1;
      g.fillStyle = 'rgba(12,14,16,.5)'; g.fillRect(l, t, w, 9); g.fillRect(l, t, 6, h);
      g.fillStyle = '#e4dfd3'; for (let k = 1; k < (wide ? 3 : 2); k++) g.fillRect(l + (w * k) / (wide ? 3 : 2) - 4, t, 8, h); g.fillRect(l, t + 36, w, 6);
      g.fillStyle = '#d2cdc2'; g.fillRect(l - 18, t + h + 8, w + 36, 12); g.fillStyle = shade(0, t + h + 20, 0, t + h + 44, 'rgba(35,32,30,.45)', 'rgba(35,32,30,0)'); g.fillRect(l - 14, t + h + 20, w + 32, 22);
      if (wide) { g.fillStyle = '#3f4644'; for (let k = 0; k < 15; k++) g.fillRect(l + 4 + k * 11.5, t + 66, 3, 62); g.fillRect(l - 2, t + 62, w + 4, 5); g.fillRect(l - 2, t + 124, w + 4, 5); }
      if ((i * 5 + j * 3) % 7 === 1) { g.fillStyle = 'rgba(30,30,30,.35)'; g.fillRect(x + 6, y + 178, 52, 42); g.fillStyle = '#d5d5cf'; g.fillRect(x + 2, y + 172, 50, 38); g.fillStyle = '#8c908e'; g.beginPath(); g.arc(x + 22, y + 191, 14, 0, 7); g.fill(); } // air conditioner
      if ((i + j * 3) % 5 === 2) { g.fillStyle = '#8f9290'; g.fillRect(x + 243, y, 7, 256); g.fillStyle = 'rgba(40,40,40,.35)'; g.fillRect(x + 250, y, 4, 256); } // drainpipe
    }
  });
}
function shopfront(night) {
  const cols = ['#a33d2e', '#2f627c', '#c08a2b', '#3a724e', '#6b4469', '#b5b0a3', '#b95f32', '#52616a'], r = dice(21);
  return canvas(2048, 256, (g) => {
    g.fillStyle = night ? '#000' : '#cfc8ba';
    g.fillRect(0, 0, 2048, 256);
    cols.forEach((c, i) => {
      const x = i * 256, open = i % 3 !== 1;
      if (night) { if (open) { const f = g.createLinearGradient(0, 80, 0, 250); f.addColorStop(0, '#fff0c4'); f.addColorStop(1, '#a8742c'); g.fillStyle = f; g.fillRect(x + 20, 88, 216, 152); } return; }
      g.fillStyle = c; g.fillRect(x + 6, 12, 244, 58); g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(x + 6, 12, 244, 10); g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(x + 6, 62, 244, 8);
      const f = g.createLinearGradient(0, 80, 0, 256); f.addColorStop(0, open ? '#1a1512' : ['#4b2f6e', '#7d8280', '#7a3038'][(i / 3) | 0]); f.addColorStop(1, open ? '#5b4a3a' : ['#5d3f85', '#9a9e9b', '#93434b'][(i / 3) | 0]);
      g.fillStyle = f; g.fillRect(x + 20, 80, 216, 176);
      if (open) for (let s = 0; s < 4; s++) { // shelves of goods
        for (let q = x + 26; q < x + 222;) { const w = 8 + r() * 12, h = 14 + r() * 16; g.fillStyle = `hsl(${(r() * 360) | 0} ${32 + r() * 28}% ${32 + r() * 28}%)`; g.fillRect(q, 122 + s * 38 - h, w, h); g.fillStyle = 'rgba(255,255,255,.2)'; g.fillRect(q, 122 + s * 38 - h, 2, h); q += w + 1 + r() * 3; }
        g.fillStyle = '#6f563c'; g.fillRect(x + 22, 122 + s * 38, 212, 4);
      } else for (let k = 0; k < 22; k++) { g.fillStyle = 'rgba(40,44,44,.35)'; g.fillRect(x + 20, 82 + k * 8, 216, 3); g.fillStyle = 'rgba(255,255,255,.16)'; g.fillRect(x + 20, 86 + k * 8, 216, 2); }
      const d = g.createLinearGradient(0, 78, 0, 130); d.addColorStop(0, 'rgba(0,0,0,.6)'); d.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = d; g.fillRect(x + 20, 78, 216, 52);
      g.fillStyle = '#a39c8e'; g.fillRect(x, 76, 14, 180); g.fillRect(x + 242, 76, 14, 180); g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(x + 14, 76, 6, 180);
    });
  });
}

const WALLS = ['#ded3bb', '#dcc296', '#cfa389', '#aec2b2', '#9db7c0', '#cdb1b7', '#e0dccf', '#bfc49c', '#c98d6c', '#b3adc0', '#d2b566', '#90b09f', '#b9b2a5', '#c7bfae'];
const TIN = ['#3b7355', '#2f7f57', '#4a8a63', '#a63f2f', '#34688f', '#3b7355'];
const GREENS = ['#a6d3b2', '#bfe0c4', '#8fcbb0', '#cbe5d0', '#7fc2ae', '#b2cf74', '#dcebdc'];
const STYLE = { 'Lal Bazaar': { wall: '#d2553f', roof: '#2f7f57' }, 'Sikkim Legislative Assembly': { wall: '#f3ead2', roof: '#a63f2f' }, Secretariat: { wall: '#f3ead2', roof: '#2f7f57' }, 'Flower Exhibition Centre': { wall: '#e4f1ec', roof: '#a8d8cf' }, 'Hanuman Tok': { wall: '#f6efe0', roof: '#c8452f' }, 'Ganesh Tok hall': { wall: '#f2cf62', roof: '#3f8f72' } };
/** Walls with a shop in them, waiting for a name over the door. */
const fronts = [];

/** Water tanks on the roofs, set down with the other breakable things. */
const tanks = [];
function buildHouses(group) {
  const wallMat = lambert({ map: facade(false), emissiveMap: facade(true), emissive: '#ffffff', emissiveIntensity: 0 });
  const shopMat = lambert({ map: shopfront(false), emissiveMap: shopfront(true), emissive: '#ffffff', emissiveIntensity: 0 });
  for (const m of [wallMat, shopMat]) for (const t of [m.map, m.emissiveMap]) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  const plainMat = lambert({ side: THREE.DoubleSide });
  const chunks = new Map(), flags = [], concrete = col('#d8d2c4');

  for (const b of buildings) {
    if (b.terrace || b.hand) continue;
    const key = `${Math.floor(b.cx / 260)},${Math.floor(b.cz / 260)}`;
    if (!chunks.has(key)) chunks.set(key, [new Soup(SKIN.plaster), new Soup(), new Soup(SKIN.plaster), new Soup(SKIN.concrete)]);
    const [walls, shops, plain, detail] = chunks.get(key), p = b.p, n = b.cnt;
    const look = STYLE[b.n], green = b.mall && rnd() < 0.86;
    const paint = col(b.holy ? '#f7f1e2' : look?.wall ?? (green ? pick(GREENS) : pick(WALLS))).offsetHSL(0, 0, (rnd() - 0.5) * 0.04), white = col('#ffffff');
    const buried = Math.ceil((b.hi - b.lo) / FLOOR + 0.05), low = b.hi - buried * FLOOR, du = (rnd() * 4) | 0, dv = (rnd() * 4) | 0;
    const gable = b.roof === 'gable', shed = b.roof === 'shed', rim = gable || b.holy || look ? 0 : b.run ? 0.14 : 0.4; // low enough to ride over
    const pt = (i, y) => [p[(i % n) * 2], y, p[(i % n) * 2 + 1]];
    for (let i = 0; i < n; i++) {
      const len = Math.hypot(p[((i + 1) % n) * 2] - p[i * 2], p[((i + 1) % n) * 2 + 1] - p[i * 2 + 1]), bays = Math.max(1, Math.round(len / 3));
      const strip = (soup, y0, y1, v0, v1, us, c, u0 = 0) => soup.quad(pt(i, y0), pt(i + 1, y0), pt(i + 1, y1), pt(i, y1), c, [u0, v0], [u0 + us, v0], [u0 + us, v1], [u0, v1]);
      const u = du / 4 + i / 4;
      if (b.holy) { // Whitewashed walls, red window frames, a gold lintel over each
        const A = pt(i, 0), B = pt(i + 1, 0), ex = (B[0] - A[0]) / (len || 1), ez = (B[2] - A[2]) / (len || 1), q = (s, y, o) => [A[0] + ex * s - ez * o, y, A[2] + ez * s + ex * o];
        const pane = (s, y, w, h, o, c) => plain.quad(q(s - w, y, o), q(s + w, y, o), q(s + w * 0.9, y + h, o), q(s - w * 0.9, y + h, o), c);
        plain.quad(pt(i, low - 1), pt(i + 1, low - 1), pt(i + 1, b.hi), pt(i, b.hi), col('#cbc3b2'));
        plain.quad(pt(i, b.hi), pt(i + 1, b.hi), pt(i + 1, b.top), pt(i, b.top), paint);
        const count = Math.floor(len / 3.2);
        for (let f = 0; f < b.floors; f++) for (let k = 0; k < count; k++) {
          const s = ((k + 0.5) / count) * len, y = b.hi + f * FLOOR + 0.6;
          pane(s, y - 0.1, 0.92, 1.85, 0.05, col('#8f2a20')); pane(s, y + 0.1, 0.68, 1.4, 0.09, col('#26313a'));
          pane(s, y + 0.1, 0.05, 1.4, 0.12, col('#dda92f')); pane(s, y + 1.72, 1.12, 0.22, 0.14, col('#dda92f')); pane(s, y + 1.55, 1.0, 0.18, 0.12, col('#2f62ad'));
        }
        plain.quad(q(0, b.top - 1.15, 0.06), q(len, b.top - 1.15, 0.06), q(len, b.top - 0.95, 0.06), q(0, b.top - 0.95, 0.06), col('#dda92f'));
      } else {
      if (buried) strip(walls, low, b.hi, (dv - buried) / 4, dv / 4, bays / 4, paint, u);
      if (len > 3 && onStreet(p, i * 2)) { strip(shops, b.hi, b.hi + FLOOR, 0, 1, bays / 8, white, (du + i) / 8); fronts.push({ b, len, A: pt(i, b.hi), B: pt(i + 1, b.hi) }); }
      else strip(walls, b.hi, b.hi + FLOOR, dv / 4, (dv + 1) / 4, bays / 4, paint, u);
      if (b.floors > 1) strip(walls, b.hi + FLOOR, b.top, (dv + 1) / 4, (dv + b.floors) / 4, bays / 4, paint, u);
      }
      if (rim) plain.quad(pt(i, b.top), pt(i + 1, b.top), pt(i + 1, b.top + rim), pt(i, b.top + rim), paint);
      if (green) for (let f = 1; f <= b.floors; f++) plain.quad(...[[i, 0], [i + 1, 0], [i + 1, 0.28], [i, 0.28]].map(([j, up]) => { const q = pt(j, b.hi + f * FLOOR - 0.14 + up), d = Math.hypot(q[0] - b.cx, q[2] - b.cz) || 1; return [q[0] + ((q[0] - b.cx) / d) * 0.16, q[1], q[2] + ((q[2] - b.cz) / d) * 0.16]; }), white);
      // Balconies stacked up the front, the way houses here are built
      if (len > 5 && !b.holy && !look && b.floors > 1 && (onStreet(p, i * 2) || (b.area > 60 && rnd() < 0.3))) {
        const A = pt(i, 0), B = pt(i + 1, 0), ex = (B[0] - A[0]) / len, ez = (B[2] - A[2]) / len, out = b.mall ? 0.7 : 1, rail = col(pick(['#f7f4ea', '#2f7f57', '#f7f4ea', '#a63f2f', '#34688f']));
        const q = (s, o, y) => [A[0] + ex * s - ez * o, y, A[2] + ez * s + ex * o], e = 0.35, l = len - 0.35;
        for (let f = 1; f < b.floors; f++) {
          const y = b.hi + f * FLOOR + 0.05;
          detail.quad(q(e, 0, y), q(l, 0, y), q(l, out, y), q(e, out, y), concrete);
          detail.quad(q(e, out, y - 0.18), q(l, out, y - 0.18), q(l, out, y), q(e, out, y), concrete);
          detail.quad(q(e, out, y + 0.32), q(l, out, y + 0.32), q(l, out, y + 0.95), q(e, out, y + 0.95), rail);
          detail.quad(q(e, 0, y + 0.32), q(e, out, y + 0.32), q(e, out, y + 0.95), q(e, 0, y + 0.95), rail);
          detail.quad(q(l, 0, y + 0.32), q(l, out, y + 0.32), q(l, out, y + 0.95), q(l, 0, y + 0.95), rail);
        }
      }
      if (b.holy) plain.quad(pt(i, b.top - 0.9), pt(i + 1, b.top - 0.9), pt(i + 1, b.top + 0.1), pt(i, b.top + 0.1), col('#9c2f24'));
    }
    const pts = Array.from({ length: n }, (_, i) => new THREE.Vector2(p[i * 2], p[i * 2 + 1]));
    if (gable) {
      // Tin roof: ridge along the longer side, with eaves
      const L = (i) => Math.hypot(p[((i + 1) % 4) * 2] - p[i * 2], p[((i + 1) % 4) * 2 + 1] - p[i * 2 + 1]), s = L(0) >= L(1) ? 0 : 1;
      const out = (i) => { const q = pt(i, b.top - 0.15), d = Math.hypot(q[0] - b.cx, q[2] - b.cz) || 1; return [q[0] + ((q[0] - b.cx) / d) * 0.8, q[1], q[2] + ((q[2] - b.cz) / d) * 0.8]; };
      const c = [0, 1, 2, 3].map((k) => out(s + k)), rise = b.ridge.rise, tin = col(pick(TIN));
      const mid = (a, q) => [(a[0] + q[0]) / 2, b.top + rise, (a[2] + q[2]) / 2], r0 = mid(c[0], c[3]), r1 = mid(c[1], c[2]);
      plain.skin = SKIN.tin;
      plain.quad(c[0], c[1], r1, r0, tin); plain.quad(c[2], c[3], r0, r1, tin.clone().offsetHSL(0, 0, -0.03));
      plain.skin = SKIN.plaster;
      plain.tri(c[3], c[0], r0, paint); plain.tri(c[1], c[2], r1, paint);
    } else {
      const roof = col(b.holy ? '#c9952b' : look?.roof ?? pick(['#b9b2a4', '#a8a297', '#c2b8a6', '#8f9c90']));
      plain.skin = look ? SKIN.tin : b.holy ? SKIN.plaster : SKIN.concrete;
      for (const t of THREE.ShapeUtils.triangulateShape(pts, [])) plain.tri(...[t[0], t[2], t[1]].map((i) => [pts[i].x, b.top + 0.02, pts[i].y]), roof);
      if (look) { // A broad hipped roof with eaves
        const ring = (k, y) => pts.map((q) => [b.cx + (q.x - b.cx) * k, y, b.cz + (q.y - b.cz) * k]), lv = [ring(1.07, b.top - 0.1), ring(0.45, b.top + 2.6), ring(0.02, b.top + 3.4)];
        lv.forEach((r, k) => k && r.forEach((q, i) => plain.quad(lv[k - 1][i], lv[k - 1][(i + 1) % n], r[(i + 1) % n], q, roof)));
      } else if (b.holy) { // A golden, stepped roof
        const ring = (k, y) => pts.map((q) => [b.cx + (q.x - b.cx) * k, y, b.cz + (q.y - b.cz) * k]);
        const lv = [ring(1.12, b.top + 0.1), ring(0.55, b.top + 2.4), ring(0.5, b.top + 3.6), ring(0.62, b.top + 3.7), ring(0.06, b.top + 6)];
        lv.forEach((r, k) => k && r.forEach((q, i) => plain.quad(lv[k - 1][i], lv[k - 1][(i + 1) % n], r[(i + 1) % n], q, k === 2 ? col('#9c2f24') : col('#dda92f'))));
      } else if (shed) { // the top floor is often an open terrace under a tin roof
        const ring = (k, y) => pts.map((q) => [b.cx + (q.x - b.cx) * k, y, b.cz + (q.y - b.cz) * k]), lo = ring(1.08, b.top + 2.25), hi = ring(0.3, b.top + 3.5), tin = col(pick(TIN)), post = col('#8f8b82');
        plain.skin = SKIN.tin; lo.forEach((q, i) => plain.quad(q, lo[(i + 1) % n], hi[(i + 1) % n], hi[i], tin)); plain.quad(hi[0], hi[1], hi[2], hi[3], tin);
        plain.skin = SKIN.concrete; ring(0.96, 0).forEach((q) => plain.quad([q[0] - 0.12, b.top, q[2]], [q[0] + 0.12, b.top, q[2] + 0.1], [q[0] + 0.12, b.top + 2.4, q[2] + 0.1], [q[0] - 0.12, b.top + 2.4, q[2]], post));
      } else if (b.area > 45 && !b.run) {
        if (insideBuilding(b, b.cx + 1.5, b.cz)) tanks.push([b.cx + 1.5, b.top, b.cz, rnd() * 6]);
        if (rnd() < 0.4 && insideBuilding(b, b.cx, b.cz + 2)) tanks.push([b.cx, b.top, b.cz + 2, 0]);
        if (rnd() < 0.16 && insideBuilding(b, b.cx - 1.5, b.cz)) flags.push([b.cx - 1.5, b.top, b.cz, rnd() * 6]);
      }
    }
  }
  for (const [key, [walls, shops, plain, detail]] of chunks) {
    if (detail.p.length) nearby(group, detail.mesh(plainMat, false), key.split(',').map((v) => (+v + 0.5) * 260), touch ? 260 : 420);
    group.add(walls.mesh(wallMat), plain.mesh(plainMat));
    if (shops.p.length) group.add(shops.mesh(shopMat));
  }
  group.add(scatter(props.darchog(), flags));
  return [wallMat, shopMat];
}
const SHOPPING = new Set(['pedestrian', 'tertiary', 'primary', 'trunk', 'living_street', 'secondary']);
/** Does the wall from corner i look straight onto a busy street? */
function onStreet(p, i) {
  const j = (i + 2) % p.length, ex = p[j] - p[i], ez = p[j + 1] - p[i + 1], len = Math.hypot(ex, ez) || 1;
  let yes = false;
  eachStreet((p[i] + p[j]) / 2 - (ez / len) * 3.4, (p[i + 1] + p[j + 1]) / 2 + (ex / len) * 3.4, 0.8, (w) => { if (SHOPPING.has(w.k)) yes = true; });
  return yes;
}

// Fine detail is only drawn close by
const close = [];
function nearby(group, mesh, [x, z], reach, from = 0) { group.add(mesh); close.push({ mesh, x, z, reach, from }); }
let beat = 0;
const showNearby = (eye) => {
  if (beat++ % 6) return;
  for (const c of close) { const d = Math.hypot(c.x - eye.x, c.z - eye.z); c.mesh.visible = d < c.reach && d >= c.from; }
  for (const s of slabs) { // far hillsides are drawn with fewer triangles, sunk a little so streets stay on top
    const d = Math.hypot(s.x - eye.x, s.z - eye.z), k = d < (touch ? 380 : 620) ? 0 : d < 1500 ? 1 : 2;
    if (s.k === k) continue;
    s.k = k; s.m.geometry = s.levels[k]; s.m.position.y = [0, -0.9, -3][k]; s.m.updateMatrix(); s.m.matrixWorld.copy(s.m.matrix);
  }
};

const furniture = dress(new THREE.MeshLambertMaterial({ vertexColors: true }), 'model');
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), V = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
function scatter(geo, list, { colors, scale, mat = furniture, shadow = true } = {}) {
  const m = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length));
  m.count = list.length;
  list.forEach(([x, y, z, r], i) => {
    m.setMatrixAt(i, M.compose(V.set(x, y, z), Q.setFromAxisAngle(UP, r), S.setScalar(scale ? scale(i) : 1)));
    if (colors) m.setColorAt(i, colors(i));
  });
  m.castShadow = shadow;
  m.receiveShadow = true;
  if (list.length) m.computeBoundingSphere();
  return m;
}

// ---------- Signs ----------
const ROADSIDE = [
  ['Slow down.', 'The view is free.'], ['Hairpin ahead.', 'So is home.'], ['Honk gently.', 'The hills are asleep.'], ['Momos wait.', 'Ride like it.'],
  ['Stairs ahead.', 'Knees soft.'], ['Clouds have', 'right of way.'], ['Brakes first.', 'Selfies later.'], ['Easy on the bends,', 'champion.'],
];
function buildSigns(group) {
  const K = touch ? 0.5 : 1, CW = 512 * K, CH = 64 * K, COLS = 4, ROWS = 64, white = col('#ffffff');
  const schemes = [['#1f4e79', '#fff'], ['#b3271e', '#fff'], ['#f4f1e6', '#1e2a2a'], ['#f0b323', '#2a1c06'], ['#1f6b45', '#fff'], ['#4b2a72', '#fff'], ['#17181a', '#f3c64a'], ['#e8752a', '#fff8e8'], ['#fff', '#b3271e'], ['#0f5f78', '#ffe08a'], ['#7c1f2c', '#fbe7c6'], ['#eef3d8', '#2c5a30']];
  const faces = ['800 %px "Overpass Variable", sans-serif', '700 %px Georgia, serif', '800 %px "Overpass Variable", sans-serif', 'italic 700 %px Georgia, serif'];
  const real = places.map((p) => ({ name: p[0], x: p[2], z: p[3] })), names = [...real.map((p) => p.name), ...SEEN_IN_PHOTOS, ...EVERYDAY].slice(0, COLS * ROWS);
  const tex = canvas(CW * COLS, CH * ROWS, (g) => {
    g.textAlign = 'center'; g.textBaseline = 'middle';
    names.forEach((name, i) => {
      const x = (i % COLS) * CW, y = ((i / COLS) | 0) * CH, [bg, fg] = schemes[(i * 7 + ((i / 12) | 0)) % schemes.length];
      g.fillStyle = bg; g.fillRect(x, y, CW, CH);
      if (i % 3 === 0) { g.strokeStyle = fg; g.lineWidth = 3 * K; g.strokeRect(x + 5 * K, y + 5 * K, CW - 10 * K, CH - 10 * K); }
      if (i % 5 === 1) { g.fillStyle = fg; g.globalAlpha = 0.9; g.beginPath(); g.arc(x + 34 * K, y + CH / 2, 17 * K, 0, 7); g.fill(); g.globalAlpha = 1; }
      g.fillStyle = fg; g.font = faces[i % 4].replace('%', Math.round(42 * K)); g.fillText(i % 4 === 2 ? name.toUpperCase() : name, x + CW / 2 + (i % 5 === 1 ? 22 * K : 0), y + CH / 2 + 3 * K, CW - 84 * K);
    });
  });
  const boardsAt = new Soups(280, 0), uv = (i) => { const u = (i % COLS) / COLS, v = 1 - ((i / COLS) | 0) / ROWS; return [[u, v - 1 / ROWS], [u + 1 / COLS, v - 1 / ROWS], [u + 1 / COLS, v], [u, v]]; };
  /** A board flat on a wall: `s` metres along it, `o` metres out. */
  const put = (f, s, y, w, h, o, i) => {
    const ex = (f.B[0] - f.A[0]) / f.len, ez = (f.B[2] - f.A[2]) / f.len, q = (a, up) => [f.A[0] + ex * a - ez * o, y + up, f.A[2] + ez * a + ex * o];
    boardsAt.at(f.A[0], f.A[2]).quad(q(s - w / 2, 0), q(s + w / 2, 0), q(s + w / 2, h), q(s - w / 2, h), white, ...uv(i));
  };
  // Every shop door is a slot. Real names go to the slot nearest their place on the map.
  const slots = [];
  for (const f of fronts) { const n = Math.max(1, Math.round(f.len / 5)), w = f.len / n; for (let k = 0; k < n; k++) { const s = (k + 0.5) * w, t = s / f.len; slots.push({ f, s, w: Math.min(5.4, w - 0.25), x: f.A[0] + (f.B[0] - f.A[0]) * t, z: f.A[2] + (f.B[2] - f.A[2]) * t, i: -1 }); } }
  const lost = [];
  real.forEach((p, i) => { let best = null, bd = 34; for (const q of slots) if (q.i < 0) { const d = Math.hypot(q.x - p.x, q.z - p.z); if (d < bd) { bd = d; best = q; } } if (best) best.i = i; else lost.push([p, i]); });
  const extra = names.length - real.length, photo = SEEN_IN_PHOTOS.length;
  let seen = 0;
  for (const q of slots) {
    const mall = q.f.b.mall;
    if (q.i < 0 && mall && seen < photo && rnd() < 0.3) q.i = real.length + seen++;
    if (q.i < 0) { if (rnd() > (mall ? 0.97 : 0.82)) continue; q.i = real.length + photo + ((rnd() * (extra - photo)) | 0); }
    put(q.f, q.s, q.f.b.hi + 2.3, q.w, 0.72, 0.12, q.i);
    if (mall && q.f.b.floors > 2 && rnd() < 0.4) put(q.f, q.s, q.f.b.hi + FLOOR * 2 - 0.62, q.w * 0.8, 0.6, 0.78, real.length + photo + ((rnd() * (extra - photo)) | 0));
  }
  // Places up a lane with no shop wall nearby hang their board on the nearest house
  for (const [p, i] of lost) {
    let best = null;
    for (let dx = -24; dx <= 24; dx += 12) for (let dz = -24; dz <= 24; dz += 12) for (const b of buildingsAt(p.x + dx, p.z + dz)) {
      if (!b.floors) continue;
      const w = nearestWall(b, p.x, p.z), j = (w[3] + 2) % b.p.length, len = Math.hypot(b.p[j] - b.p[w[3]], b.p[j + 1] - b.p[w[3] + 1]);
      if (len > 4 && w[0] < 28 && (!best || w[0] < best.d)) best = { d: w[0], b, len, A: [b.p[w[3]], 0, b.p[w[3] + 1]], B: [b.p[j], 0, b.p[j + 1]] };
    }
    if (best) put(best, best.len / 2, best.b.hi + FLOOR + 0.1, Math.min(5.4, best.len - 0.4), 0.72, 0.2, i);
  }
  const mat = lambert({ map: tex, emissiveMap: tex, emissive: '#ffffff', emissiveIntensity: 0, side: THREE.DoubleSide });
  boardsAt.add(group, mat, false, touch ? 260 : 460);

  // Tall signs that stick out over the street
  const upright = canvas(1024 * K, 1024 * K, (g) => {
    g.textAlign = 'center'; g.textBaseline = 'middle';
    UPRIGHT.forEach((t, i) => {
      const x = (i % 8) * 128 * K, y = ((i / 8) | 0) * 512 * K, [bg, fg] = schemes[(i * 5 + 1) % schemes.length], step = Math.min(70, 470 / t.length) * K;
      g.fillStyle = bg; g.fillRect(x, y, 128 * K, 512 * K); g.strokeStyle = fg; g.lineWidth = 4 * K; g.strokeRect(x + 7 * K, y + 7 * K, 114 * K, 498 * K);
      g.fillStyle = fg; g.font = `800 ${Math.round(Math.min(64, step / K) * K)}px "Overpass Variable", sans-serif`;
      [...t].forEach((c, k) => g.fillText(c, x + 64 * K, y + 256 * K + (k - (t.length - 1) / 2) * step + 4 * K));
    });
  });
  const tall = new Soups(280, 0);
  for (const f of fronts) {
    if (f.len < 4.5 || f.b.floors < 3 || rnd() > (f.b.mall ? 0.75 : 0.14)) continue;
    const ex = (f.B[0] - f.A[0]) / f.len, ez = (f.B[2] - f.A[2]) / f.len, s = rnd() < 0.5 ? 0.3 : f.len - 0.3, y = f.b.hi + FLOOR + 0.5, i = (rnd() * 16) | 0, u = (i % 8) / 8, v = 1 - ((i / 8) | 0) / 2;
    const h = Math.min(4.2, (f.b.floors - 1) * FLOOR - 0.8), q = (o, up) => [f.A[0] + ex * s - ez * o, y + up, f.A[2] + ez * s + ex * o], T = tall.at(f.A[0], f.A[2]);
    // two faces, so the letters read the right way round from both ends of the street
    const inn = 0.8, out = 1.75;
    T.quad(q(inn, 0), q(out, 0), q(out, h), q(inn, h), white, [u, v - 0.5], [u + 0.125, v - 0.5], [u + 0.125, v], [u, v]);
    T.quad(q(out, 0), q(inn, 0), q(inn, h), q(out, h), white, [u, v - 0.5], [u + 0.125, v - 0.5], [u + 0.125, v], [u, v]);
  }
  const tallMat = lambert({ map: upright, emissiveMap: upright, emissive: '#ffffff', emissiveIntensity: 0 });
  tall.add(group, tallMat, true, touch ? 260 : 460);

  const slogans = canvas(1024, 1024, (g) => {
    g.textAlign = 'center'; g.textBaseline = 'middle';
    ROADSIDE.forEach((t, i) => {
      const x = (i % 2) * 512, y = ((i / 2) | 0) * 256;
      g.fillStyle = '#f6c21c'; g.fillRect(x, y, 512, 256);
      g.strokeStyle = '#1a1a18'; g.lineWidth = 8; g.strokeRect(x + 14, y + 14, 484, 228);
      g.fillStyle = '#1a1a18'; g.font = '800 54px "Overpass Variable", sans-serif';
      g.fillText(t[0], x + 256, y + 98, 450); g.fillText(t[1], x + 256, y + 166, 450);
    });
  });
  const boards = new Soup(), legs = new Soup();
  let run = 120, k = 0;
  for (const w of ways) {
    if (!['trunk', 'primary', 'tertiary', 'secondary'].includes(w.k)) continue;
    for (let i = 1; i < w.v.length - 1; i++) {
      const a = verts[w.v[i - 1]], b = verts[w.v[i]], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if ((run += len) < 230) continue;
      const dx = (b[0] - a[0]) / len, dz = (b[1] - a[1]) / len, off = b[3] / 2 + 1.5, x = b[0] + dz * off, z = b[1] - dx * off;
      if (buildingsAt(x, z).some((h) => insideBuilding(h, x, z) || nearestWall(h, x, z)[0] < 1.4)) continue;
      run = 0;
      const y = Math.max(ground(x, z), b[2] - 0.5) + 1.5, u = (k % 2) / 2, v = 1 - ((k >> 1) % 4) / 4, e = [dz * 0.92 - dx * 0.35, -dx * 0.92 - dz * 0.35];
      // Faces traffic keeping left, which comes from behind along the street.
      const q = (s2, h) => [x + e[0] * s2, h, z + e[1] * s2];
      boards.quad(q(1.2, y), q(-1.2, y), q(-1.2, y + 1.2), q(1.2, y + 1.2), white, [u, v - 0.25], [u + 0.5, v - 0.25], [u + 0.5, v], [u, v]);
      const back = (s2, h) => { const p = q(s2, h); return [p[0] + dx * 0.05, h, p[2] + dz * 0.05]; };
      legs.quad(back(-1.2, y), back(1.2, y), back(1.2, y + 1.2), back(-1.2, y + 1.2), col('#6f736f'));
      for (const s2 of [-0.9, 0.9]) legs.quad(q(s2 - 0.05, y - 4), q(s2 + 0.05, y - 4), q(s2 + 0.05, y), q(s2 - 0.05, y), col('#4a4d4b'));
      k++;
    }
  }
  const board = lambert({ map: slogans, emissiveMap: slogans, emissive: '#ffffff', emissiveIntensity: 0 });
  group.add(boards.mesh(board), legs.mesh(lambert({ side: THREE.DoubleSide })));
  return [mat, board, tallMat];
}

// ---------- Prayer flags ----------
function buildFlags(group, clock) {
  const s = new Soup(), colors = ['#2f62ad', '#f5f3ea', '#c8352b', '#3c8a4a', '#edbd2d'].map(col), rope = col('#5a5046');
  const string = (a, b) => {
    const len = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(4, Math.round(len / 0.75)), sag = len * 0.09;
    const at = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t];
    for (let i = 0; i < n; i++) {
      const p = at(i / n), q = at((i + 0.82) / n), e = at((i + 1) / n), d = (v) => [v[0], v[1] - 0.62, v[2]];
      s.quad(p, e, [e[0], e[1] - 0.03, e[2]], [p[0], p[1] - 0.03, p[2]], rope, [0, 0], [0, 0], [0, 0], [0, 0]);
      s.quad(p, q, d(q), d(p), colors[i % 5], [0, i], [0, i], [1, i], [1, i]);
    }
  };
  for (const w of ways) {
    const every = w.k === 'pedestrian' ? 34 : w.k === 'steps' || w.k === 'footway' ? 40 : 170;
    let run = every * 0.6;
    for (let i = 1; i < w.v.length - 1; i++) {
      const a = verts[w.v[i - 1]], b = verts[w.v[i]], len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      if ((run += len) < every) continue;
      run = 0;
      const dx = (b[0] - a[0]) / len, dz = (b[1] - a[1]) / len, r = b[3] / 2 + 2, y = b[2] + 7.2;
      string([b[0] + dz * r + dx * 4, y, b[1] - dx * r + dz * 4], [b[0] - dz * r - dx * 4, y + 0.6, b[1] + dx * r - dz * 4]);
    }
  }
  const mat = flat({ side: THREE.DoubleSide });
  mat.defines = { USE_UV: '' };
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = clock;
    sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>',
      `#include <begin_vertex>
       transformed.xz += uv.x * vec2(.24, .16) * sin(uTime * 3.1 + uv.y * .8 + position.x * .4);
       transformed.y += uv.x * .1 * (1. + sin(uTime * 4.3 + uv.y));`);
  };
  group.add(s.mesh(mat, false));
}

// ---------- Trees ----------
function buildTrees(group) {
  // How far each 10 m square is from a street, so the woods can be thick where you ride and thin where nobody looks
  const C = 10, nx = Math.ceil(((grid.nx - 1) * grid.cell) / C), nz = Math.ceil(((grid.nz - 1) * grid.cell) / C), near = new Uint8Array(nx * nz);
  for (const w of ways) for (const id of w.v) {
    const i = ((verts[id][0] - grid.x0) / C) | 0, j = ((verts[id][1] - grid.z0) / C) | 0;
    for (let dj = -5; dj <= 5; dj++) for (let di = -5; di <= 5; di++) if (i + di >= 0 && j + dj >= 0 && i + di < nx && j + dj < nz && di * di + dj * dj < 27) near[(j + dj) * nx + i + di] = 1;
  }
  const chunks = new Map(), wide = new Map(), S = 110;
  const few = touch ? 0.55 : 1;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const cx = grid.x0 + (i + 0.5) * C, cz = grid.z0 + (j + 0.5) * C, town = builtUp(cx, cz), clump = Math.sin(cx * 0.021 + 2) + Math.sin(cz * 0.017 + cx * 0.008), close = near[j * nx + i];
    const chance = (close ? 0.86 : 0.24) * few * (1 - town * 0.86) * (0.8 + clump * 0.17);
    for (let k = 0; k < (close && town < 0.15 ? 2 : 1); k++) {
      if (rnd() > chance) continue;
      const x = cx + (rnd() - 0.5) * C, z = cz + (rnd() - 0.5) * C;
      if (x < 215 && x > -20 && z < -4672 && z > -4880) continue; // kept open for the view from Tashi View Point
      let ok = !onPlank(x, z, 2) && !flats.some((f) => insideBuilding(f, x, z));
      if (ok) eachStreet(x, z, 1.1, () => (ok = false));
      if (ok) for (const b of buildingsAt(x, z)) if (insideBuilding(b, x, z) || nearestWall(b, x, z)[0] < 1.9) { ok = false; break; }
      if (!ok) continue;
      // Dark conifers up towards Ganesh Tok, broad leaves lower down in the town
      const pine = rnd() < 0.24 + clump * 0.12 + THREE.MathUtils.smoothstep(-z, 500, 1300) * 0.42, size = (close ? 0.85 : 1.15) + rnd() * (pine ? 1.05 : 0.85), y = ground(x, z) - 0.3;
      const tree = [x, y, z, rnd() * 6.3, size, 0.1 + rnd() * 0.12, 0.8 + rnd() * 0.2];
      for (const [set, s] of [[chunks, S], [wide, S * 4]]) { const key = `${Math.floor(x / s)},${Math.floor(z / s)},${pine ? 1 : 0}`; if (!set.has(key)) set.set(key, []); set.get(key).push(tree); }
      if (close) trunks.add([x, z, 0.16 + size * 0.13, y], x, z);
    }
  }
  const pine = pineTree(), leafy = leafyTree(touch ? 14 : 20), far = [distantTree(0), distantTree(1)], c = new THREE.Color(), o = (list) => ({ scale: (n) => list[n][4], colors: (n) => c.setHSL(list[n][5], 0.3, list[n][6]) });
  for (const [key, list] of chunks) {
    const [i, j, k] = key.split(',').map(Number);
    nearby(group, scatter(k ? pine : leafy, list, { mat: treeMat, ...o(list) }), [(i + 0.5) * S, (j + 0.5) * S], SWAP + S * 0.75);
  }
  for (const [key, list] of wide) {
    const [i, j, k] = key.split(',').map(Number);
    nearby(group, scatter(far[k], list, { mat: distantMat, shadow: false, ...o(list) }), [(i + 0.5) * S * 4, (j + 0.5) * S * 4], touch ? 1500 : 3600);
  }
}

/** Long grass beside the trails, paths and lanes, drawn only when you are near it. */
function buildGrass(group) {
  const chunks = new Map(), geo = tuft(), c = new THREE.Color();
  for (const w of ways) {
    if (w.k === 'pedestrian' || w.k === 'living_street') continue;
    const wild = w.k === 'trail' || w.k === 'path', tries = wild ? 7 : 3;
    for (let i = 1; i < w.v.length; i++) {
      const a = verts[w.v[i - 1]], b = verts[w.v[i]], len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      for (let k = 0; k < tries * (len / 4); k++) {
        const t = rnd(), s = rnd() < 0.5 ? 1 : -1, o = (a[3] + (b[3] - a[3]) * t) / 2 + 0.25 + rnd() * rnd() * (wild ? 6 : 4), x = a[0] + (b[0] - a[0]) * t + ((b[1] - a[1]) / len) * o * s, z = a[1] + (b[1] - a[1]) * t - ((b[0] - a[0]) / len) * o * s;
        let ok = true; eachStreet(x, z, 0.3, () => (ok = false));
        if (!ok || buildingsAt(x, z).some((h) => insideBuilding(h, x, z) || nearestWall(h, x, z)[0] < 0.4)) continue;
        const key = `${Math.floor(x / 60)},${Math.floor(z / 60)}`;
        if (!chunks.has(key)) chunks.set(key, []);
        chunks.get(key).push([x, ground(x, z), z, rnd() * 6.3]);
      }
    }
  }
  for (const [key, list] of chunks) nearby(group, scatter(geo, list, { mat: grassMat, shadow: false, scale: () => 0.75 + rnd() * 0.9, colors: () => c.setHSL(0.13 + rnd() * 0.08, 0.3, 0.75 + rnd() * 0.25) }), key.split(',').map((v) => (+v + 0.5) * 60), touch ? 75 : 130);
}

// ---------- Things you can knock over ----------
function buildFurniture(group) {
  const loose = new Loose(group, scatter, nearby), rails = [], lamps = [], pools = [], lanterns = [], boxes = [], planters = [], benches = [], stalls = [], awnings = [[], [], [], []];
  const free = (x, z, r) => !onPlank(x, z, 0.6) && !buildingsAt(x, z).some((b) => insideBuilding(b, x, z) || nearestWall(b, x, z)[0] < r);
  for (const w of ways) {
    if (FOOT.has(w.k)) continue;
    const mall = w.n === 'Mahatma Gandhi Marg', lit = w.k !== 'service' && w.k !== 'residential';
    let lamp = 14, rail = 0, planter = 0, side = 1, market = 0, middle = 0;
    for (let i = 1; i < w.v.length; i++) {
      const a = verts[w.v[i - 1]], b = verts[w.v[i]], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < 0.5) continue;
      const dx = (b[0] - a[0]) / len, dz = (b[1] - a[1]) / len, yaw = Math.atan2(dx, dz);
      const at = (t, off) => { const r = (a[3] + (b[3] - a[3]) * t) / 2 + off; return (s) => [a[0] + dx * len * t + dz * r * s, a[2] + (b[2] - a[2]) * t, a[1] + dz * len * t - dx * r * s]; };
      if (!mall) for (rail += len; rail > 2.4; rail -= 2.4) {
        const t = Math.max(0, 1 - rail / len);
        for (const s of [-1, 1]) {
          const [x, y, z] = at(t, 0.28)(s), [fx, , fz] = at(t, 4.5)(s);
          let clear = ground(fx, fz) < y - 1.7 && free(fx, fz, 0.5) && free(x, z, 0.4), on = 0;
          if (clear) eachStreet(x, z, -0.12, () => on++);
          if (clear && !on) rails.push([x, y, z, yaw + Math.PI / 2]);
        }
      }
      if (lit && !mall && (lamp += len) > 30) {
        const [x, y, z] = at(1, 0.35)(side);
        let on = 0;
        eachStreet(x, z, -0.2, () => on++);
        if (!on && free(x, z, 0.25)) {
          lamps.push([x, y - 0.1, z, Math.atan2(-dz * side, dx * side)]);
          pools.push([b[0] + dz * (b[3] / 2 - 1.2) * side, b[2] + 0.14, b[1] - dx * (b[3] / 2 - 1.2) * side]);
          lamp = 0;
        }
        side = -side;
      }
      // Down the middle: planters and benches back to back. Either side: a row of stalls facing the walkers.
      if (mall && b[3] > 11) {
        const landmark = (x, z, r) => [[-181, -154], [-193, -29], [-177, -178], [-243, 328]].some((q) => Math.hypot(q[0] - x, q[1] - z) < r);
        const inTheWay = (x, z) => { let n = 0; eachStreet(x, z, 1.2, (o) => { if (o !== w && o.n !== w.n) n++; }); return n > 0; };
        if ((planter += len) > 6.5) {
          planter = 0; middle++;
          const [x, y, z] = [b[0], b[2] + 0.06, b[1]];
          if (!landmark(x, z, 4.5) && !inTheWay(x, z)) {
            if (middle % 4 === 0) { lanterns.push([x, y, z, yaw]); pools.push([x, y + 0.08, z]); addSolid(x, z, 0.4, y - 1, y + 4, 6); }
            else if (middle % 4 === 2) { boxes.push([x, y, z, yaw]); addBox(x, z, 1.05, 1.05, yaw, y - 1, y + 0.75); }
            else if (side > 0) planters.push([x, y, z, yaw]);
            else for (const s of [-1, 1]) benches.push([x + dz * 0.5 * s, y, z - dx * 0.5 * s, Math.atan2(dz * s, -dx * s)]);
          }
          side = -side;
        }
        if ((market += len) > 4.4) {
          market = 0;
          for (const s of [-1, 1]) {
            const o = Math.min(6.3, b[3] / 2 - 2.2), x = b[0] + dz * o * s, z = b[1] - dx * o * s;
            if (rnd() < 0.5 && !landmark(x, z, 5) && !inTheWay(x, z) && free(x, z, 1.3)) awnings[(rnd() * awnings.length) | 0].push([x, b[2] + 0.06, z, Math.atan2(-dz * s, dx * s)]);
          }
        }
      } else if (mall && (planter += len) > 11) {
        planter = 0;
        planters.push([b[0], b[2] + 0.05, b[1], 0]);
        const [x, y, z] = at(1, -1.2)(side);
        (rnd() < 0.7 ? benches : stalls).push([x, y + 0.08, z, Math.atan2(-dz * side, dx * side)]);
        side = -side;
      }
      if (w.n === 'Lal Bazaar Road' && rnd() < 0.3) { const [x, y, z] = at(0.5, -0.6)(side); stalls.push([x, y + 0.08, z, Math.atan2(-dz * side, dx * side)]); side = -side; }
    }
  }
  const stripe = [col('#f2bd1d'), col('#26272a')];
  loose.add('parapet', rails, { colors: (i) => stripe[i % 2] });
  loose.add('planter', planters);
  loose.add('bench', benches);
  loose.add('stall0', stalls);
  loose.add('tank', tanks, { reach: touch ? 420 : 750, shadow: false });
  awnings.forEach((l, i) => loose.add(`stall${i}`, l));
  group.add(scatter(props.pole(), lamps));
  if (lanterns.length) group.add(scatter(props.lantern(), lanterns), scatter(props.treebox(), boxes), scatter(leafyTree(18), boxes.map(([x, y, z, r]) => [x, y - 0.6, z, r]), { mat: treeMat, scale: (i) => 0.62 + (i % 3) * 0.08 }));

  // Lamps at night: a bright head and a soft pool on the street, no real lights needed.
  const bulbs = new THREE.MeshBasicMaterial({ color: '#8b8f88' });
  group.add(scatter(new THREE.BoxGeometry(0.28, 0.1, 0.55).translate(0, 5.08, 1.2), lamps, { mat: bulbs, shadow: false }));
  if (lanterns.length) for (const s of [-1, 1]) group.add(scatter(new THREE.SphereGeometry(0.15, 8, 6).translate(s * 0.78, 4.0, 0), lanterns, { mat: bulbs, shadow: false }));
  const glow = glowMaterial('#ffb866');
  group.add(scatter(new THREE.PlaneGeometry(13, 13).rotateX(-Math.PI / 2), pools.map((p) => [...p, 0]), { mat: glow, shadow: false }));
  parkCars(group, free);
  setOut(loose, free, builtUp);
  return { loose, bulbs, glow };
}

/** Cars left at the side of the road, wherever there is a flat enough verge. */
function parkCars(group, free) {
  const sets = new Map(), kinds = ['hatch', 'taxi', 'jeep', 'hatch', 'jeep', 'bike'], tint = {};
  for (const k of new Set(kinds)) tint[k] = CARS[k].tint?.map(col);
  let gap = 60;
  for (const w of ways) {
    if (!['primary', 'secondary', 'tertiary', 'trunk', 'residential', 'unclassified'].includes(w.k)) continue;
    let row = 0, side = 1;
    for (let i = 1; i < w.v.length; i++) {
      const a = verts[w.v[i - 1]], b = verts[w.v[i]], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < 0.5) continue;
      for (let s = 0; s < len; s += 5.3) {
        if (row <= 0 && (gap -= 5.3) > 0) continue;
        if (row <= 0) { row = 1 + ((rnd() * 5) | 0); gap = 25 + rnd() * 70; side = rnd() < 0.7 ? 1 : -1; }
        row--;
        const t = s / len, dx = (b[0] - a[0]) / len, dz = (b[1] - a[1]) / len, off = ((a[3] + (b[3] - a[3]) * t) / 2 + 0.95) * side, x = a[0] + dx * s + dz * off, z = a[1] + dz * s - dx * off, y = a[2] + (b[2] - a[2]) * t;
        if (builtUp(x, z) < 0.12 && rnd() < 0.8) continue;
        const flatEnough = [-1.8, 0, 1.8].every((u) => [-0.8, 0.8].every((v) => { const g = ground(x + dx * u + dz * v, z + dz * u - dx * v) - y; return g < 0.35 && g > -1.1; }));
        let on = 0; for (const u of [-1.7, 0, 1.7]) eachStreet(x + dx * u, z + dz * u, 0.6, () => on++); // clear of every street, and of this one where it bends
        if (!flatEnough || on || ![-1.7, 0, 1.7].every((u) => free(x + dx * u, z + dz * u, 1.05))) continue;
        const kind = pick(kinds), key = `${Math.floor(x / 260)},${Math.floor(z / 260)},${kind}`, yaw = Math.atan2(dx * side, dz * side), hl = CARS[kind].r + 0.05, hw = kind === 'bike' ? 0.35 : kind === 'jeep' ? 0.9 : 0.8;
        if (!sets.has(key)) sets.set(key, []);
        sets.get(key).push([x, y - 0.02, z, yaw]);
        addBox(x, z, hw, hl, yaw, y - 1, y + 1.45);
      }
    }
  }
  const geo = {};
  for (const [key, list] of sets) { const [i, j, kind] = key.split(','); nearby(group, scatter((geo[kind] ??= CARS[kind].geo()), list, { mat: paintwork, colors: tint[kind] && (() => pick(tint[kind])) }), [(+i + 0.5) * 260, (+j + 0.5) * 260], touch ? 190 : 330); }
}
export function glowMaterial(color) {
  const map = canvas(128, 128, (g) => {
    const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, 'rgba(255,255,255,.75)'); r.addColorStop(0.4, 'rgba(255,255,255,.28)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  });
  return new THREE.MeshBasicMaterial({ map, color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
}

// ---------- Ropeway ----------
function buildRopeway(group) {
  const cars = [], line = new Soup(), dark = col('#2c3033');
  for (const c of cable) {
    const station = (x, z) => [[-750, 1177], [-230, 671], [-71, 528]].some((q) => Math.hypot(q[0] - x, q[1] - z) < 25);
    const pts = c.map(([x, z]) => new THREE.Vector3(x, ground(x, z) + (station(x, z) ? 11 : 16), z));
    for (let i = 1; i < pts.length; i++) pts[i].y = Math.max(pts[i].y, pts[i - 1].y - 200);
    const dir = pts[pts.length - 1].clone().sub(pts[0]).setY(0).normalize(), off = new THREE.Vector3(dir.z, 0, -dir.x).multiplyScalar(2.6);
    const path = (t, s) => {
      const f = t * (pts.length - 1), i = Math.min(pts.length - 2, f | 0), k = f - i;
      const p = pts[i].clone().lerp(pts[i + 1], k).addScaledVector(off, s);
      p.y -= 4 * k * (1 - k) * pts[i].distanceTo(pts[i + 1]) * 0.03;
      return p;
    };
    for (const s of [-1, 1]) for (let i = 0; i < 80; i++) {
      const a = path(i / 80, s), b = path((i + 1) / 80, s);
      line.quad([a.x, a.y + 0.05, a.z], [b.x, b.y + 0.05, b.z], [b.x, b.y - 0.05, b.z], [a.x, a.y - 0.05, a.z], dark);
    }
    for (const p of pts) {
      if (station(p.x, p.z)) continue; // the station holds the cable up
      const t = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 1.1, 18, 6), new THREE.MeshLambertMaterial({ color: '#8d9693' }));
      t.position.set(p.x, p.y - 9, p.z);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 6.4), t.material);
      bar.position.copy(p).y += 0.25;
      bar.rotation.y = Math.atan2(off.x, off.z);
      t.castShadow = true;
      group.add(t, bar);
    }
    for (const s of [-1, 1]) {
      const m = new THREE.Mesh(props.gondola(), furniture);
      m.rotation.y = Math.atan2(dir.x, dir.z);
      m.castShadow = true;
      group.parent.add(m);
      cars.push((time) => m.position.copy(path(0.5 - 0.5 * s * Math.cos(time * 0.05), s)));
    }
  }
  group.add(line.mesh(lambert({ side: THREE.DoubleSide }), false));
  return cars;
}

// ---------- Handrails, kickers and valley mist ----------
function buildRails(group) {
  const s = new Soup(), posts = [], green = col('#2f8f5f');
  for (const w of ways) {
    if (w.k !== 'steps') continue;
    let run = 0;
    for (let i = 1; i < w.v.length; i++) {
      const a = verts[w.v[i - 1]], b = verts[w.v[i]], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < 0.3) continue;
      const nx = (b[1] - a[1]) / len, nz = -(b[0] - a[0]) / len, e = (p, up) => [p[0] + nx * (p[3] / 2 + 0.08), p[2] + up, p[1] + nz * (p[3] / 2 + 0.08)];
      let clash = false;
      for (const p of [a, b]) { const q = e(p, 0); eachStreet(q[0], q[2], 0.15, (o, h) => { if (o !== w && Math.abs(h - p[2]) < 2) clash = true; }); }
      if (clash) continue;
      for (const up of [0.55, 0.95]) s.quad(e(a, up), e(b, up), e(b, up + 0.07), e(a, up + 0.07), green);
      if ((run += len) > 2.2) { run = 0; const q = e(b, 0.4); posts.push([...q, 0]); }
    }
  }
  group.add(s.mesh(lambert({ side: THREE.DoubleSide }), false), scatter(part(new THREE.BoxGeometry(0.07, 1.2, 0.07), '#2f8f5f'), posts, { shadow: false }));
}
function buildRamps(group) {
  const s = new Soup(SKIN.wood), wood = [col('#b98a4e'), col('#a87a40')], edge = col('#f6c21c'), dark = col('#6d4f2a');
  for (const r of ramps) {
    const at = (u, v, up) => { const x = r.x + r.dx * u + r.dz * v, z = r.z + r.dz * u - r.dx * v; return [x, surface(x, z, r.y + 0.6).h + up, z]; }, W = RAMP.wide / 2, N = 7;
    // Ask for the bare street under the ramp, since surface() already includes it
    const bare = (u, v) => { const p = at(u, v, 0); let best = null; eachStreet(p[0], p[2], 0.4, (w, h, d) => { if (Math.abs(h - r.y) < 2.5 && (!best || d < best.d)) best = { h, d }; }); p[1] = (best?.h ?? r.y) + 0.07; return p; };
    const up = (u, v) => { const p = bare(u, v); p[1] += (RAMP.high * u) / RAMP.long; return p; };
    for (let k = 0; k < N; k++) {
      const a = (k / N) * RAMP.long, b = ((k + 1) / N) * RAMP.long, c = k === N - 1 ? edge : wood[k % 2];
      s.quad(up(a, W), up(a, -W), up(b, -W), up(b, W), c);
      for (const v of [W, -W]) s.quad(bare(a, v), bare(b, v), up(b, v), up(a, v), dark);
    }
    s.quad(bare(RAMP.long, W), bare(RAMP.long, -W), up(RAMP.long, -W), up(RAMP.long, W), dark);
  }
  group.add(s.mesh(lambert({ side: THREE.DoubleSide })));
}
/** Planks up to the rooftops and across them, with a banner at the foot of each line and arrows along the way. */
function buildRuns(group) {
  const soups = new Soups(260, SKIN.wood), paint = new Soups(260, 0), gates = [], wood = ['#c39a5f', '#b58a4e', '#a97f47', '#bd9256'].map(col), dark = col('#6d4f2a'), yellow = col('#f6c21c'), pole = col('#b8964a');
  for (const k of planks) {
    const s = soups.at(k.x, k.z), W = k.w / 2, at = (u, v, up = 0) => [k.x + k.ux * u + k.uz * v, k.y + ((k.y1 - k.y) * u) / k.len + up, k.z + k.uz * u - k.ux * v], n = Math.max(2, Math.round(k.len / 0.55)), lip = 0.02;
    for (let i = 0; i < n; i++) { // boards, each a little different
      const a = (i / n) * k.len, b = ((i + 0.93) / n) * k.len, c = k.kind === 'kick' && i === n - 1 ? yellow : wood[(i * 7 + (k.x | 0)) & 3];
      s.quad(at(a, W, lip), at(a, -W, lip), at(b, -W, lip), at(b, W, lip), c);
    }
    for (const v of [W, -W]) { s.quad(at(0, v, -0.16), at(k.len, v, -0.16), at(k.len, v, lip), at(0, v, lip), dark); s.quad(at(0, v * 0.99, lip), at(k.len, v * 0.99, lip), at(k.len, v * 0.93, lip + 0.012), at(0, v * 0.93, lip + 0.012), yellow); }
    s.quad(at(0, W, -0.16), at(0, -W, -0.16), at(k.len, -W, -0.16), at(k.len, W, -0.16), dark);
    if (k.kind === 'kick') { s.quad(at(k.len, W, -0.73), at(k.len, -W, -0.73), at(k.len, -W, lip), at(k.len, W, lip), dark); for (const v of [W, -W]) s.tri(at(0, v), [at(k.len, v)[0], k.y, at(k.len, v)[2]], at(k.len, v), dark); }
    else for (let u = 2.5; u < k.len - 1; u += 3.4) for (const v of [W * 0.85, -W * 0.85]) { // bamboo legs, kept off the roads
      const p = at(u, v, -0.1), g = ground(p[0], p[2]); let road = p[1] - g < 0.5 || p[1] - g > 11 || buildingsAt(p[0], p[2]).some((b) => insideBuilding(b, p[0], p[2]));
      if (!road) eachStreet(p[0], p[2], 0.3, () => (road = true));
      if (!road) for (const [ax, az] of [[0.05, 0], [0, 0.05]]) s.quad([p[0] - ax, g - 0.2, p[2] - az], [p[0] + ax, g - 0.2, p[2] + az], [p[0] + ax, p[1], p[2] + az], [p[0] - ax, p[1], p[2] - az], pole);
    }
    if (k.kind === 'on') {
      const u = Math.min(2.6, k.len * 0.5), W2 = W + 0.22;
      for (const v of [W2, -W2]) { const p = at(u, v); for (const [ax, az] of [[0.045, 0], [0, 0.045]]) s.quad([p[0] - ax, p[1] - 1.6, p[2] - az], [p[0] + ax, p[1] - 1.6, p[2] + az], [p[0] + ax, p[1] + 3.5, p[2] + az], [p[0] - ax, p[1] + 3.5, p[2] - az], pole); }
      const m = at(u, 0, 3.05); gates.push([m[0], m[1], m[2], Math.atan2(k.ux, k.uz)]);
    }
  }
  for (const r of runs) for (let i = 1; i < r.line.length - 1; i += 3) { // an arrow on every roof
    const a = r.line[i], b = r.line[i + 1], yaw = Math.atan2(b.x - a.x, b.z - a.z), q = Math.sin(yaw), c = Math.cos(yaw), s = paint.at(a.x, a.z), at = (f, v) => [a.x + q * f + c * v, a.y + 0.075, a.z + c * f - q * v];
    for (const o of [-0.9, 0.3]) for (const v of [1, -1]) s.quad(at(o + 0.9, 0), at(o, v * 0.95), at(o - 0.45, v * 0.95), at(o + 0.45, 0), yellow);
  }
  const mat = lambert({ side: THREE.DoubleSide });
  soups.add(group, mat, true, touch ? 420 : 900); paint.add(group, mat, false, touch ? 300 : 600);
  const map = canvas(512, 112, (g) => { g.fillStyle = '#f6c21c'; g.fillRect(0, 0, 512, 112); g.strokeStyle = '#1a1a18'; g.lineWidth = 7; g.strokeRect(9, 9, 494, 94); g.fillStyle = '#1a1a18'; g.font = '850 62px "Overpass Variable", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('Rooftops', 256, 62); });
  const face = new THREE.PlaneGeometry(2.7, 0.6), banner = new THREE.MeshLambertMaterial({ map, emissive: '#f6c21c', emissiveIntensity: 0.16 });
  // Read it from either side
  for (const turn of [Math.PI, 0]) group.add(scatter(face, gates.map(([x, y, z, a]) => [x + Math.sin(a + turn) * 0.02, y, z + Math.cos(a + turn) * 0.02, a + turn]), { mat: banner }));
}
function buildMist(group) {
  const map = canvas(256, 128, (g) => {
    for (let i = 0; i < 16; i++) {
      const x = 50 + rnd() * 156, y = 50 + rnd() * 30, r = 22 + rnd() * 26, f = g.createRadialGradient(x, y, 0, x, y, r);
      f.addColorStop(0, 'rgba(255,255,255,.3)'); f.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = f; g.fillRect(0, 0, 256, 128);
    }
  });
  const mat = new THREE.SpriteMaterial({ map, transparent: true, opacity: 0.55, depthWrite: false }), list = [];
  for (let i = 0; i < 34; i++) { // low in the valley to the west and south, never across the streets you ride
    const m = new THREE.Sprite(mat), x = grid.x0 - 80 - rnd() * 420, z = grid.z0 + rnd() * (grid.nz * grid.cell + 200), y = 200 + rnd() * 190;
    m.scale.set(330 + rnd() * 260, 70 + rnd() * 50, 1); group.add(m); list.push([m, x, y, z, rnd() * 6]);
  }
  return (t) => { for (const [m, x, y, z, k] of list) m.position.set(x + Math.sin(t * 0.02 + k) * 70, y, z + Math.sin(t * 0.013 + k * 2) * 90); };
}

/** Builds everything that stands still. `stage` is told how far along it is, and gives the page a chance to draw. */
export async function buildTown(scene, stage) {
  const group = new THREE.Group(), clock = { value: 0 };
  scene.add(group);
  await stage('Raising the hills', 0.58);
  buildGround(group);
  await stage('Laying streets and stairways', 0.66);
  buildStreets(group);
  buildLandmarks(group);
  await stage('Building houses', 0.72);
  const [walls, shops] = buildHouses(group);
  buildBoards(group);
  await stage('Hanging shop signs', 0.78);
  const [signs, boards, uprights] = buildSigns(group);
  buildFlags(group, clock);
  await stage('Planting the forest', 0.82);
  buildTrees(group);
  buildGrass(group);
  await stage('Setting out the stalls', 0.88);
  const { loose, bulbs, glow } = buildFurniture(group);
  const gondolas = buildRopeway(group);
  buildRails(group);
  buildRamps(group);
  buildRuns(group);
  const drift = buildMist(scene);
  // Nothing in here moves, so there is no need to go through all of it every frame
  group.updateMatrixWorld(true);
  group.updateMatrixWorld = () => {};

  const day = col('#8b8f88'), lit = col('#ffe3ad');
  return {
    loose,
    night(n) {
      walls.emissiveIntensity = n * 0.95; shops.emissiveIntensity = n * 0.9;
      signs.emissiveIntensity = uprights.emissiveIntensity = n * 0.6; boards.emissiveIntensity = n * 0.12;
      bulbs.color.lerpColors(day, lit, n);
      glow.opacity = n * 0.55; glow.visible = n > 0.02;
    },
    update(time, eye) { if (eye) showNearby(eye); clock.value = time; for (const g of gondolas) g(time); drift(time); },
  };
}
