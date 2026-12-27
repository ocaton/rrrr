// Turns the map into meshes: ground, streets, houses, signs, trees and street furniture.
import * as THREE from 'three';
import { FLOOR, FOOT, RAMP, Squares, buildings, buildingsAt, cable, dice, eachStreet, flats, grid, ground, insideBuilding, nearestWall, parks, places, ramps, surface, verts, ways } from './map.js';
import { part, props } from './models.js';
import { SKIN, dress } from './skins.js';
import { grassMat, leafyTree, pineTree, treeMat, tuft } from './plants.js';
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
  const grass = [col('#64803f'), col('#52723a'), col('#7d8c4a')], earth = col('#8a7152'), paved = col('#a39b8b'), rock = col('#7f7a6c'), c = new THREE.Color();
  const mat = dress(new THREE.MeshLambertMaterial({ vertexColors: true }), 'ground');
  const last = (i, n) => Math.min(i, n - 1);
  for (let cj = 0; cj < nz - 1; cj += N) for (let ci = 0; ci < nx - 1; ci += N) {
    const w = last(ci + N, nx) - ci + 1, d = last(cj + N, nz) - cj + 1, pos = [], color = [], blend = [], idx = [];
    for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) {
      const gi = ci + i, gj = cj + j, k = gj * nx + gi;
      pos.push(x0 + gi * cell, h[k], z0 + gj * cell);
      const sx = h[gj * nx + last(gi + 1, nx)] - h[gj * nx + Math.max(0, gi - 1)], sz = h[last(gj + 1, nz) * nx + gi] - h[Math.max(0, gj - 1) * nx + gi];
      const steep = Math.hypot(sx, sz) / (2 * cell), patch = Math.sin(gi * 0.31 + Math.sin(gj * 0.17) * 2) + Math.sin(gj * 0.23 + gi * 0.07);
      c.copy(grass[1]).lerp(patch > 0 ? grass[0] : grass[2], Math.min(1, Math.abs(patch) * 0.6));
      c.lerp(earth, THREE.MathUtils.smoothstep(steep, 0.75, 1.3) * 0.7).lerp(rock, THREE.MathUtils.smoothstep(steep, 1.4, 2.2)).lerp(paved, Math.min(0.85, urban[k]));
      c.offsetHSL(0, 0, (rnd() - 0.5) * 0.035);
      color.push(c.r, c.g, c.b);
      blend.push(THREE.MathUtils.smoothstep(steep, 0.6, 1.25), Math.min(1, urban[k]), THREE.MathUtils.smoothstep(steep, 1.3, 2.1));
      if (i < w - 1 && j < d - 1) { const a = j * w + i; idx.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
    g.setAttribute('blend', new THREE.Float32BufferAttribute(blend, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat);
    m.receiveShadow = true;
    group.add(m);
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
  const top = new Soup(), sides = new Soup(SKIN.stone), paint = new Soup(), flights = new Map();
  const flight = (p) => { const k = `${Math.floor(p[0] / 200)},${Math.floor(p[1] / 200)}`; if (!flights.has(k)) flights.set(k, new Soup()); return flights.get(k); };
  const stone = col('#9c9384'), white = col('#f2efe2'), done = new Set();
  const TILE = ['#b89a80', '#a98870', '#cfc4b0'].map(col);
  const FLAG = ['#2f62ad', '#f5f3ea', '#c8352b', '#3c8a4a', '#edbd2d'].map(col), riser = col('#857d70');
  ways.forEach((w, wi) => {
    top.skin = SKIN[COVER[w.k] ?? 'asphalt'];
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
      const a = edge[i - 1], b = edge[i], len = Math.hypot(b.p[0] - a.p[0], b.p[1] - a.p[1]);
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
        if (w.n === 'Mahatma Gandhi Marg') { // laid in squares of tile, with a paler border
          const l0 = mix(a.L, b.L, t0), r0 = mix(a.R, b.R, t0), l1 = mix(a.L, b.L, t1), r1 = mix(a.R, b.R, t1), N = 11;
          for (let c = 0; c < N; c++) top.quad(mix(l0, r0, c / N), mix(l0, r0, (c + 1) / N), mix(l1, r1, (c + 1) / N), mix(l1, r1, c / N), c === 0 || c === N - 1 ? TILE[2] : TILE[(k + i + c) % 2]);
          continue;
        }
        top.quad(mix(a.L, b.L, t0), mix(a.R, b.R, t0), mix(a.R, b.R, t1), mix(a.L, b.L, t1), (bands > 1 ? k : i) % 2 ? base : alt);
      }
      const drop = (p) => [p[0], p[1] - 3.2, p[2]];
      sides.quad(a.L, b.L, drop(b.L), drop(a.L), stone);
      sides.quad(b.R, a.R, drop(a.R), drop(b.R), stone);
      if (['trunk', 'primary', 'secondary', 'tertiary'].includes(w.k) && Math.floor((run += len) / 5) % 2 && len > 2) {
        const o = 0.07, up = 0.025, q = (e, s) => [e.p[0] + e.dz * o * s, e.p[2] + lift + up, e.p[1] - e.dx * o * s];
        paint.quad(q(a, 1), q(a, -1), q(b, -1), q(b, 1), white);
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
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2, b = ((k + 1) / 12) * Math.PI * 2, r = wd / 2;
        top.tri([x, y + lift, z], [x + Math.cos(b) * r, y + lift, z + Math.sin(b) * r], [x + Math.cos(a) * r, y + lift, z + Math.sin(a) * r], base);
      }
    }
  });
  const both = lambert({ side: THREE.DoubleSide });
  for (const f of flights.values()) group.add(f.mesh(both, false));
  group.add(top.mesh(lambert({ side: THREE.DoubleSide }), false), sides.mesh(lambert({ side: THREE.DoubleSide }), false), paint.mesh(lambert({ side: THREE.DoubleSide }), false));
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
      g.fillStyle = i === 5 ? '#33302b' : '#f4eeda'; for (let k = 0, q = x + 46; q < x + 200; k++) { const w = 8 + r() * 16; g.fillRect(q, 30, w, 22); q += w + 5; if (k % 5 === 4) q += 10; } // lettering too far off to read
      const f = g.createLinearGradient(0, 80, 0, 256); f.addColorStop(0, open ? '#1a1512' : '#7d8280'); f.addColorStop(1, open ? '#5b4a3a' : '#9a9e9b');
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
const GREENS = ['#98bd9f', '#b4ccb0', '#7fae8c', '#cbd8c2'];
const STYLE = { 'Lal Bazaar': { wall: '#d2553f', roof: '#2f7f57' }, 'Sikkim Legislative Assembly': { wall: '#f3ead2', roof: '#a63f2f' }, Secretariat: { wall: '#f3ead2', roof: '#2f7f57' }, 'Flower Exhibition Centre': { wall: '#e4f1ec', roof: '#a8d8cf' } };

function buildHouses(group) {
  const wallMat = lambert({ map: facade(false), emissiveMap: facade(true), emissive: '#ffffff', emissiveIntensity: 0 });
  const shopMat = lambert({ map: shopfront(false), emissiveMap: shopfront(true), emissive: '#ffffff', emissiveIntensity: 0 });
  for (const m of [wallMat, shopMat]) for (const t of [m.map, m.emissiveMap]) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  const plainMat = lambert({ side: THREE.DoubleSide });
  const chunks = new Map(), tanks = [], flags = [], concrete = col('#d8d2c4');

  for (const b of buildings) {
    if (b.terrace) continue;
    const key = `${Math.floor(b.cx / 260)},${Math.floor(b.cz / 260)}`;
    if (!chunks.has(key)) chunks.set(key, [new Soup(SKIN.plaster), new Soup(), new Soup(SKIN.plaster), new Soup(SKIN.concrete)]);
    const [walls, shops, plain, detail] = chunks.get(key), p = b.p, n = b.cnt;
    const look = STYLE[b.n], green = b.mall && rnd() < 0.7;
    const paint = col(b.holy ? '#f7f1e2' : look?.wall ?? (green ? pick(GREENS) : pick(WALLS))).offsetHSL(0, 0, (rnd() - 0.5) * 0.04), white = col('#ffffff');
    const buried = Math.ceil((b.hi - b.lo) / FLOOR + 0.05), low = b.hi - buried * FLOOR, du = (rnd() * 4) | 0, dv = (rnd() * 4) | 0;
    const gable = n === 4 && b.area < 260 && !b.holy && !b.mall && rnd() < 0.5, rim = gable || b.holy || look ? 0 : 0.85;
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
      if (len > 3 && onStreet(p, i * 2)) strip(shops, b.hi, b.hi + FLOOR, 0, 1, bays / 8, white, (du + i) / 8);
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
      const c = [0, 1, 2, 3].map((k) => out(s + k)), rise = Math.min(L(s + 1 > 3 ? 0 : s + 1) * 0.32, 3), tin = col(pick(TIN));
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
      } else if (b.area > 45) {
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
  const tank = props.tank(), roofs = new Map();
  for (const t of tanks) { const k = `${Math.floor(t[0] / 300)},${Math.floor(t[2] / 300)}`; if (!roofs.has(k)) roofs.set(k, []); roofs.get(k).push(t); }
  for (const [k, l] of roofs) nearby(group, scatter(tank, l, { shadow: false }), k.split(',').map((v) => (+v + 0.5) * 300), touch ? 420 : 750);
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
function nearby(group, mesh, [x, z], reach) { group.add(mesh); close.push({ mesh, x, z, reach }); }
const showNearby = (eye) => { for (const c of close) c.mesh.visible = Math.hypot(c.x - eye.x, c.z - eye.z) < c.reach; };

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
  const CW = 512, CH = 96, COLS = 4, ROWS = 21, schemes = [['#1f4e79', '#fff'], ['#b3271e', '#fff'], ['#f4f1e6', '#1e2a2a'], ['#f0b323', '#2a1c06'], ['#1f6b45', '#fff'], ['#6b2350', '#fde9c9']];
  const list = places.slice(0, COLS * ROWS - 0).map((p) => ({ p })).filter(({ p }) => p[1] !== 'attraction').slice(0, COLS * ROWS);
  const tex = canvas(CW * COLS, CH * ROWS, (g) => {
    g.textAlign = 'center'; g.textBaseline = 'middle';
    list.forEach(({ p }, i) => {
      const x = (i % COLS) * CW, y = ((i / COLS) | 0) * CH, [bg, fg] = schemes[(i * 7) % schemes.length];
      g.fillStyle = bg; g.fillRect(x, y, CW, CH);
      g.strokeStyle = fg; g.lineWidth = 4; g.strokeRect(x + 6, y + 6, CW - 12, CH - 12);
      g.fillStyle = fg; g.font = '800 54px "Overpass Variable", sans-serif'; g.fillText(p[0], x + CW / 2, y + CH / 2 + 5, CW - 44);
    });
  });
  const s = new Soup(), white = col('#ffffff'), used = new Set();
  list.forEach(({ p }, i) => {
    let best = null;
    for (let dx = -24; dx <= 24; dx += 12) for (let dz = -24; dz <= 24; dz += 12)
      for (const b of buildingsAt(p[2] + dx, p[3] + dz)) {
        const w = nearestWall(b, p[2], p[3]);
        const j = (w[3] + 2) % b.p.length, ex = b.p[j] - b.p[w[3]], ez = b.p[j + 1] - b.p[w[3] + 1], len = Math.hypot(ex, ez);
        if (len < 4.5 || used.has(b.cx + ':' + w[3]) || w[0] > 26) continue;
        // Prefer walls that look onto a street
        const nx = -ez / len, nz = ex / len, mx = b.p[w[3]] + ex / 2, mz = b.p[w[3] + 1] + ez / 2;
        let faces = 9;
        eachStreet(mx + nx * 3.5, mz + nz * 3.5, 0.9, () => (faces = -8));
        if (!best || w[0] + faces < best.d) best = { d: w[0] + faces, b, k: w[3], nx, nz, mx, mz, ex: ex / len, ez: ez / len, len };
      }
    if (!best) return;
    used.add(best.b.cx + ':' + best.k);
    const { b, nx, nz, mx, mz, ex, ez, len } = best, hw = Math.min(3.2, len / 2 - 0.3), hh = hw * 0.1875 * 1.05, y = b.hi + FLOOR + 0.25, o = 0.22;
    const q = (a, h) => [mx + ex * a + nx * o, h, mz + ez * a + nz * o];
    const u0 = (i % COLS) / COLS, v1 = 1 - ((i / COLS) | 0) / ROWS, u1 = u0 + 1 / COLS, v0 = v1 - 1 / ROWS;
    s.quad(q(-hw, y), q(hw, y), q(hw, y + hh * 2), q(-hw, y + hh * 2), white, [u0, v0], [u1, v0], [u1, v1], [u0, v1]);
  });
  const mat = lambert({ map: tex, emissiveMap: tex, emissive: '#ffffff', emissiveIntensity: 0, side: THREE.DoubleSide });
  group.add(s.mesh(mat, false));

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
  return [mat, board];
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
  const chunks = new Map(), w = (grid.nx - 1) * grid.cell, d = (grid.nz - 1) * grid.cell;
  for (let k = 0, made = 0; k < 16000 && made < 3400; k++) {
    const x = grid.x0 + rnd() * w, z = grid.z0 + rnd() * d;
    let ok = !flats.some((f) => insideBuilding(f, x, z));
    if (ok) eachStreet(x, z, 0.9, () => (ok = false));
    if (!ok) continue;
    for (const b of buildingsAt(x, z)) if (insideBuilding(b, x, z) || nearestWall(b, x, z)[0] < 1.9) { ok = false; break; }
    if (!ok) continue;
    // Woods come in clumps, thicker on the steep eastern side; parks stay leafy.
    const park = parks.some((p) => insideBuilding({ p }, x, z)), clump = Math.sin(x * 0.021 + 2) + Math.sin(z * 0.017 + x * 0.008);
    if (!park && rnd() > 0.35 + clump * 0.32 + (x > 250 ? 0.35 : 0)) continue;
    const key = `${Math.floor(x / 300)},${Math.floor(z / 300)},${clump + rnd() * 1.4 > 0.8 && !park ? 1 : 0}`;
    if (!chunks.has(key)) chunks.set(key, []);
    chunks.get(key).push([x, ground(x, z) - 0.3, z, rnd() * 6.3]);
    made++;
  }
  const pine = pineTree(), leafy = leafyTree(touch ? 16 : 24), c = new THREE.Color();
  for (const [key, list] of chunks)
    nearby(group, scatter(key.endsWith('1') ? pine : leafy, list, { mat: treeMat, scale: () => 0.8 + rnd() * 0.95, colors: () => c.setHSL(0.1 + rnd() * 0.12, 0.3, 0.8 + rnd() * 0.2) }), key.split(',').slice(0, 2).map((v) => (+v + 0.5) * 300), 1100);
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
class Loose {
  constructor(group) { this.group = group; this.squares = new Squares(6); this.flying = []; }
  add(geo, list, radius, weight, colors) {
    const mesh = scatter(geo, list, { colors });
    mesh.frustumCulled = false;
    this.group.add(mesh);
    list.forEach(([x, y, z, r], i) => this.squares.add({ mesh, i, x, y, z, r, radius, weight, gone: false }, x, z));
  }
  /** Launch anything touching the vehicle. Returns the total weight hit. */
  hit(x, y, z, r, vx, vz) {
    let weight = 0;
    for (const o of this.squares.near(x, z, r + 1.5)) {
      if (o.gone || Math.abs(o.y - y) > 1.8 || Math.hypot(o.x - x, o.z - z) > r + o.radius) continue;
      const sp = Math.hypot(vx, vz);
      if (sp < 1.5) continue;
      o.gone = true;
      o.t = 0;
      o.p = new THREE.Vector3(o.x, o.y, o.z);
      o.vel = new THREE.Vector3(vx * 0.85 + (o.x - x) * 1.5, 2.5 + sp * 0.2, vz * 0.85 + (o.z - z) * 1.5);
      o.axis = new THREE.Vector3(vz, 0.4, -vx).normalize();
      o.turn = 3 + sp * 0.4;
      this.flying.push(o);
      weight += o.weight;
    }
    return weight;
  }
  update(dt, px, pz) {
    this.flying = this.flying.filter((o) => {
      o.t += dt;
      if (o.t < 6) {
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

function buildFurniture(group) {
  const loose = new Loose(group), rails = [], lamps = [], pools = [], planters = [], benches = [], stalls = [], awnings = [[], [], [], []];
  const free = (x, z, r) => !buildingsAt(x, z).some((b) => insideBuilding(b, x, z) || nearestWall(b, x, z)[0] < r);
  for (const w of ways) {
    if (FOOT.has(w.k)) continue;
    const mall = w.n === 'Mahatma Gandhi Marg', lit = w.k !== 'service' && w.k !== 'residential';
    let lamp = 14, rail = 0, planter = 0, side = 1, market = 0;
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
      if (lit && (lamp += len) > (mall ? 19 : 30)) {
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
          planter = 0;
          const [x, y, z] = [b[0], b[2] + 0.06, b[1]];
          if (!landmark(x, z, 4.5) && !inTheWay(x, z)) {
            if (side > 0) planters.push([x, y, z, yaw]);
            else for (const s of [-1, 1]) benches.push([x + dz * 0.5 * s, y, z - dx * 0.5 * s, Math.atan2(dz * s, -dx * s)]);
          }
          side = -side;
        }
        if ((market += len) > 4.4) {
          market = 0;
          for (const s of [-1, 1]) {
            const o = Math.min(6.3, b[3] / 2 - 2.2), x = b[0] + dz * o * s, z = b[1] - dx * o * s;
            if (rnd() < 0.72 && !landmark(x, z, 5) && !inTheWay(x, z) && free(x, z, 1.3)) awnings[(rnd() * awnings.length) | 0].push([x, b[2] + 0.06, z, Math.atan2(-dz * s, dx * s)]);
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
  loose.add(props.parapet(), rails, 0.55, 0.12, (i) => stripe[i % 2]);
  loose.add(props.planter(), planters, 0.6, 0.3);
  loose.add(props.bench(), benches, 0.6, 0.12);
  loose.add(props.stall(), stalls, 0.9, 0.2);
  ['#d9482f', '#2f7f57', '#e0a526', '#2f62ad'].forEach((c, i) => loose.add(props.stall(c, i), awnings[i], 0.95, 0.2));
  group.add(scatter(props.pole(), lamps));

  // Lamps at night: a bright head and a soft pool on the street, no real lights needed.
  const bulbs = new THREE.MeshBasicMaterial({ color: '#8b8f88' });
  group.add(scatter(new THREE.BoxGeometry(0.28, 0.1, 0.55).translate(0, 5.08, 1.2), lamps, { mat: bulbs, shadow: false }));
  const glow = glowMaterial('#ffb866');
  group.add(scatter(new THREE.PlaneGeometry(13, 13).rotateX(-Math.PI / 2), pools.map((p) => [...p, 0]), { mat: glow, shadow: false }));
  return { loose, bulbs, glow };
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
      group.add(m);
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
function buildMist(group) {
  const map = canvas(256, 128, (g) => {
    for (let i = 0; i < 16; i++) {
      const x = 50 + rnd() * 156, y = 50 + rnd() * 30, r = 22 + rnd() * 26, f = g.createRadialGradient(x, y, 0, x, y, r);
      f.addColorStop(0, 'rgba(255,255,255,.3)'); f.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = f; g.fillRect(0, 0, 256, 128);
    }
  });
  const mat = new THREE.SpriteMaterial({ map, transparent: true, opacity: 0.55, depthWrite: false }), list = [];
  for (let i = 0; i < 22; i++) { // low in the valley to the west and south, never across the streets you ride
    const m = new THREE.Sprite(mat), x = grid.x0 - 80 - rnd() * 420, z = grid.z0 + rnd() * (grid.nz * grid.cell + 200), y = 200 + rnd() * 190;
    m.scale.set(330 + rnd() * 260, 70 + rnd() * 50, 1); group.add(m); list.push([m, x, y, z, rnd() * 6]);
  }
  return (t) => { for (const [m, x, y, z, k] of list) m.position.set(x + Math.sin(t * 0.02 + k) * 70, y, z + Math.sin(t * 0.013 + k * 2) * 90); };
}

export function buildTown(scene) {
  const group = new THREE.Group(), clock = { value: 0 };
  scene.add(group);
  buildGround(group);
  buildStreets(group);
  buildLandmarks(group);
  const [walls, shops] = buildHouses(group);
  buildBoards(group);
  const [signs, boards] = buildSigns(group);
  buildFlags(group, clock);
  buildTrees(group);
  buildGrass(group);
  const { loose, bulbs, glow } = buildFurniture(group);
  const gondolas = buildRopeway(group);
  buildRails(group);
  buildRamps(group);
  const drift = buildMist(group);

  const day = col('#8b8f88'), lit = col('#ffe3ad');
  return {
    loose,
    night(n) {
      walls.emissiveIntensity = n * 0.95; shops.emissiveIntensity = n * 0.9;
      signs.emissiveIntensity = n * 0.45; boards.emissiveIntensity = n * 0.12;
      bulbs.color.lerpColors(day, lit, n);
      glow.opacity = n * 0.55; glow.visible = n > 0.02;
    },
    update(time, eye) { if (eye) showNearby(eye); clock.value = time; for (const g of gondolas) g(time); drift(time); },
  };
}
