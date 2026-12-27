// Trees and grass made of leafy cards, the way console games of the 2000s did it.
import * as THREE from 'three';
import { dice } from './map.js';
import { cutout, foliage } from './skins.js';

const rnd = dice(77);
// One picture for every tree: leaves on the left, a pine bough on the right, bark along the bottom right
const leaves = () => cutout(512, 256, [62, 88, 44], (g) => {
  const leaf = (x, y, r, a, c) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = c; g.beginPath(); g.ellipse(0, 0, r, r * 0.46, 0, 0, 7); g.fill(); g.restore(); };
  g.strokeStyle = '#4b3b2a'; g.lineWidth = 3;
  for (let i = 0; i < 9; i++) { const a = rnd() * 6.3; g.beginPath(); g.moveTo(128, 128); g.lineTo(128 + Math.cos(a) * 80, 128 + Math.sin(a) * 80); g.stroke(); }
  for (let i = 0; i < 520; i++) {
    const a = rnd() * 6.3, d = Math.sqrt(rnd()) * (96 + Math.sin(a * 5) * 16), t = i / 520;
    leaf(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 8 + rnd() * 6, rnd() * 6.3, `hsl(${82 + rnd() * 26} ${34 + rnd() * 16}% ${17 + t * 22 + rnd() * 8}%)`);
  }
  for (let i = 0; i < 1700; i++) { // needles hang from the top edge
    const x = 262 + rnd() * 244, y = Math.pow(rnd(), 0.75) * 178, k = y / 178;
    g.strokeStyle = `hsl(${120 + rnd() * 30} ${24 + rnd() * 14}% ${13 + k * 14 + rnd() * 9}%)`; g.lineWidth = 2.4; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 16, y + 14 + rnd() * 20 * (0.6 + Math.abs(Math.sin(x * 0.13)))); g.stroke();
  }
  g.fillStyle = '#5a4736'; g.fillRect(256, 222, 256, 34);
  for (let i = 0; i < 260; i++) { g.fillStyle = rnd() < 0.5 ? '#46372a' : '#6d5844'; g.fillRect(256 + rnd() * 254, 222 + rnd() * 26, 2, 4 + rnd() * 10); }
});
const blades = () => cutout(256, 128, [92, 112, 56], (g) => {
  for (let i = 0; i < 150; i++) {
    const x = 14 + rnd() * 228, h = (40 + rnd() * 76) * (1 - Math.abs(x - 128) / 190), l = (rnd() - 0.5) * 44;
    g.fillStyle = `hsl(${68 + rnd() * 36} ${30 + rnd() * 18}% ${24 + rnd() * 24}%)`; g.beginPath(); g.moveTo(x - 2.4, 128); g.quadraticCurveTo(x, 128 - h * 0.6, x + l, 128 - h); g.quadraticCurveTo(x + 3, 128 - h * 0.5, x + 2.8, 128); g.fill();
  }
  for (let i = 0; i < 7; i++) { g.fillStyle = ['#e9e2c8', '#d8b84a', '#c98fb2'][i % 3]; g.beginPath(); g.arc(40 + rnd() * 176, 50 + rnd() * 40, 2.6, 0, 7); g.fill(); }
});
// Whole trees as a picture, for the forest in the distance: a broad-leaved one on the left, a conifer on the right
const portraits = () => cutout(256, 256, [38, 56, 32], (g) => {
  const dab = (x, y, r, h, s, l) => { g.fillStyle = `hsl(${h} ${s}% ${l}%)`; g.beginPath(); g.ellipse(x, y, r, r * 0.7, rnd() * 3, 0, 7); g.fill(); };
  g.fillStyle = '#4a3a2b'; g.fillRect(60, 170, 8, 86); g.fillRect(189, 200, 6, 56);
  for (let i = 0; i < 620; i++) { const a = rnd() * 6.3, d = Math.sqrt(rnd()), y = 98 + Math.sin(a) * d * 84; dab(64 + Math.cos(a) * d * 56, y, 5 + rnd() * 6, 84 + rnd() * 24, 32 + rnd() * 14, 13 + (1 - y / 182) * 20 + rnd() * 9); }
  for (let i = 0; i < 900; i++) { const t = Math.pow(rnd(), 0.62), side = rnd() * 2 - 1, y = 8 + t * 214 + Math.abs(side) * 10; dab(192 + side * (3 + t * 50 * (0.75 + 0.25 * Math.abs(Math.sin(t * 19)))), y, 3 + rnd() * 5, 104 + rnd() * 34, 20 + rnd() * 14, 9 + (1 - Math.abs(side)) * 5 + rnd() * 11); }
});
export const treeMat = foliage(leaves(), 'near'), grassMat = foliage(blades()), distantMat = foliage(portraits(), 'far');

class Cards {
  p = []; n = []; u = []; c = [];
  tri(a, b, c, ua, ub, uc, na, nb, nc, s) { this.p.push(...a, ...b, ...c); this.u.push(...ua, ...ub, ...uc); this.n.push(...na, ...nb, ...nc); for (const v of s.length ? s : [s, s, s]) this.c.push(v, v, v); }
  quad(q, uv, n, s) { const S = s.length ? s : [s, s, s, s], M = n[0].length ? n : [n, n, n, n]; this.tri(q[0], q[1], q[2], uv[0], uv[1], uv[2], M[0], M[1], M[2], [S[0], S[1], S[2]]); this.tri(q[0], q[2], q[3], uv[0], uv[2], uv[3], M[0], M[2], M[3], [S[0], S[2], S[3]]); }
  trunk(r0, r1, h, n = 6) {
    for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832, b = ((i + 1) / n) * 6.2832, P = (t, r, y) => [Math.cos(t) * r, y, Math.sin(t) * r], N = (t) => [Math.cos(t), 0, Math.sin(t)]; this.quad([P(b, r0, -0.5), P(a, r0, -0.5), P(a, r1, h), P(b, r1, h)], [[0.55, 0.02], [0.75, 0.02], [0.75, 0.1], [0.55, 0.1]], [N(b), N(a), N(a), N(b)], 0.8); }
  }
  done() { const g = new THREE.BufferGeometry(), f = (a, k) => new THREE.Float32BufferAttribute(a, k); g.setAttribute('position', f(this.p, 3)); g.setAttribute('normal', f(this.n, 3)); g.setAttribute('uv', f(this.u, 2)); g.setAttribute('color', f(this.c, 3)); return g; }
}
export function leafyTree(count = 24) {
  const k = new Cards(), V = (...a) => new THREE.Vector3(...a);
  k.trunk(0.26, 0.13, 3.2);
  for (let i = 0; i < count; i++) {
    const y = 1 - (2 * (i + 0.5)) / count, a = i * 2.4, r = Math.sqrt(1 - y * y), out = V(Math.cos(a) * r, y, Math.sin(a) * r), s = 1.25 + rnd() * 0.45;
    const c = V(out.x * 1.35, 3.9 + out.y * 1.25, out.z * 1.35), face = out.clone().add(V(rnd() - 0.5, rnd() - 0.2, rnd() - 0.5)).normalize(), R = V(0, 1, 0).cross(face).normalize(), U = face.clone().cross(R);
    const at = (x, z) => c.clone().addScaledVector(R, x * s).addScaledVector(U, z * s).toArray(), n = out.clone().add(V(0, 0.45, 0)).normalize().toArray(), sh = 0.62 + 0.38 * (y * 0.5 + 0.5);
    k.quad([at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)], [[0.01, 0.02], [0.49, 0.02], [0.49, 0.98], [0.01, 0.98]], n, [sh * 0.85, sh * 0.85, sh * 1.1, sh * 1.1]);
  }
  return k.done();
}
export function pineTree() {
  const k = new Cards(); k.trunk(0.24, 0.06, 7);
  for (let l = 0; l < 6; l++) {
    const y = 1.5 + l * 1.02, r = 2.35 * (1 - l / 6.6), h = 1.75 - l * 0.12, n = 8;
    for (let i = 0; i < n; i++) {
      const a = ((i + l * 0.5) / n) * 6.2832, b = ((i + 1 + l * 0.5) / n) * 6.2832, P = (t, q, u) => [Math.cos(t) * q, u, Math.sin(t) * q], N = (t) => new THREE.Vector3(Math.cos(t), 0.75, Math.sin(t)).normalize().toArray(), u0 = 0.52 + ((i * 3) % 4) * 0.115;
      k.quad([P(b, r, y), P(a, r, y), P(a, 0.05, y + h), P(b, 0.05, y + h)], [[u0, 0.16], [u0 + 0.115, 0.16], [u0 + 0.115, 0.99], [u0, 0.99]], [N(b), N(a), N(a), N(b)], [1.15, 1.15, 0.6, 0.6]);
    }
  }
  return k.done();
}
/** Two crossed pictures of a tree. */
export function distantTree(pine) {
  const k = new Cards(), w = pine ? 2.7 : 3.1, h = pine ? 9.2 : 6.6, u = pine ? 0.5 : 0;
  for (const a of [0.4, 1.97]) { const x = Math.cos(a) * w, z = Math.sin(a) * w; k.quad([[-x, -0.3, -z], [x, -0.3, z], [x, h, z], [-x, h, -z]], [[u + 0.01, 0.01], [u + 0.49, 0.01], [u + 0.49, 0.99], [u + 0.01, 0.99]], [0, 1, 0], [0.75, 0.75, 1.1, 1.1]); }
  return k.done();
}
export function tuft() {
  const k = new Cards();
  for (let i = 0; i < 2; i++) { const a = i * 1.57, x = Math.cos(a) * 0.62, z = Math.sin(a) * 0.62; k.quad([[-x, -0.08, -z], [x, -0.08, z], [x, 0.52, z], [-x, 0.52, -z]], [[0, 0.01], [1, 0.01], [1, 0.99], [0, 0.99]], [0, 1, 0], [0.75, 0.75, 1.1, 1.1]); }
  return k.done();
}
