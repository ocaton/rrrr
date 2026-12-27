// Low-poly vehicles, people and street furniture, all built from simple solids.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function part(geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.deleteAttribute('uv');
  if (rx) g.rotateX(rx);
  if (ry) g.rotateY(ry);
  if (rz) g.rotateZ(rz);
  g.translate(x, y, z);
  const c = new THREE.Color(color), a = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < a.length; i += 3) c.toArray(a, i);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
export const merge = (parts) => mergeGeometries(parts);
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (r, h, n = 10, r2 = r) => new THREE.CylinderGeometry(r2, r, h, n);

/** A box whose top is narrower than its base: cabins, bonnets, planters. */
function taper(w, h, d, tw, front, back) {
  const g = box(w, h, d), p = g.attributes.position;
  for (let i = 0; i < p.count; i++)
    if (p.getY(i) > 0) {
      p.setX(i, p.getX(i) * tw);
      p.setZ(i, p.getZ(i) > 0 ? d / 2 - front : -d / 2 + back);
    }
  g.computeVertexNormals();
  return g;
}
const GLASS = '#22313a', BLACK = '#1d1e20', CHROME = '#b9bec2', LAMP = '#fff3c9', TAIL = '#c8201a';

const wheel = (r, w, x, y, z) => [
  part(cyl(r, w, 14), BLACK, x, y, z, 0, 0, Math.PI / 2),
  part(cyl(r * 0.55, w + 0.03, 8), CHROME, x, y, z, 0, 0, Math.PI / 2),
];

function carBody(paint, roof = paint, { len = 3.7, wid = 1.62, lift = 0, tall = 0.62, rack = false } = {}) {
  const y = 0.34 + lift, l = len;
  return [
    part(taper(wid, 0.5, l, 0.97, 0.06, 0.05), paint, 0, y + 0.25, 0),
    part(taper(wid * 0.98, 0.14, l * 0.97, 0.92, 0.35, 0.1), paint, 0, y + 0.56, 0),
    part(taper(wid * 0.93, tall, l * 0.66, 0.82, 0.62, 0.22), GLASS, 0, y + 0.6 + tall / 2, -l * 0.1),
    part(taper(wid * 0.8, 0.1, l * 0.44, 0.92, 0.08, 0.08), roof, 0, y + 0.63 + tall, -l * 0.155),
    ...[-1, 1].flatMap((s) => [
      part(taper(0.05, tall, 0.12, 1, 0.02, 0.02), roof, s * wid * 0.42, y + 0.6 + tall / 2, -l * 0.12, 0, 0, s * 0.13),
      part(box(0.34, 0.16, 0.08), LAMP, s * wid * 0.34, y + 0.36, l / 2 - 0.02),
      part(box(0.2, 0.26, 0.08), TAIL, s * wid * 0.4, y + 0.38, -l / 2 + 0.02),
      part(box(0.16, 0.12, 0.1), paint, s * (wid / 2 + 0.06), y + 0.68, l * 0.17),
    ]),
    part(box(wid * 0.5, 0.14, 0.06), BLACK, 0, y + 0.28, l / 2),
    part(box(wid * 1.01, 0.16, l * 0.98), BLACK, 0, y + 0.02, 0),
    part(box(0.5, 0.12, 0.04), '#f4f4ee', 0, y + 0.12, l / 2 + 0.03),
    part(box(0.5, 0.12, 0.04), '#f4f4ee', 0, y + 0.2, -l / 2 - 0.02),
    ...(rack ? [part(box(wid * 0.72, 0.05, l * 0.4), BLACK, 0, y + 0.76 + tall, -l * 0.16),
      part(box(wid * 0.55, 0.3, 0.7), '#3f6f9e', 0, y + 0.92 + tall, -l * 0.2), part(box(0.5, 0.24, 0.5), '#a8442f', 0.1, y + 0.9 + tall, 0)] : []),
  ];
}
const wheels4 = (r, x, z) => [-1, 1].flatMap((a) => [-1, 1].flatMap((b) => wheel(r, 0.22, a * x, r, b * z)));

function rider(shirt, helmet) {
  return [
    part(taper(0.44, 0.62, 0.28, 1.1, 0.02, 0.02), shirt, 0, 1.18, -0.2, 0.2),
    part(new THREE.IcosahedronGeometry(0.19, 1), helmet, 0, 1.68, -0.1),
    part(box(0.26, 0.09, 0.05), GLASS, 0, 1.69, 0.07),
    ...[-1, 1].flatMap((s) => [
      part(box(0.12, 0.12, 0.62), shirt, s * 0.3, 1.26, 0.14, 0.35),
      part(box(0.17, 0.17, 0.56), '#2d3b52', s * 0.2, 0.86, 0.06, 0.15),
      part(box(0.14, 0.5, 0.16), '#2d3b52', s * 0.22, 0.6, 0.26, -0.15),
      part(box(0.13, 0.1, 0.28), BLACK, s * 0.22, 0.34, 0.26),
    ]),
  ];
}
const bikeBody = (paint) => [
  part(taper(0.3, 0.28, 0.62, 0.7, 0.12, 0.05), paint, 0, 0.98, 0.18),
  part(box(0.3, 0.11, 0.78), '#4a2f22', 0, 0.86, -0.42),
  part(box(0.24, 0.34, 0.46), CHROME, 0, 0.52, 0.06),
  part(box(0.08, 0.08, 1.0), BLACK, 0, 0.72, -0.1, -0.12),
  part(box(0.2, 0.05, 0.6), paint, 0, 0.75, -0.72, 0.3),
  part(cyl(0.05, 0.95, 8), CHROME, 0.2, 0.36, -0.5, Math.PI / 2),
  part(box(0.1, 0.16, 0.05), TAIL, 0, 0.82, -1.0),
];
const bikeFork = (paint) => [
  ...[-1, 1].map((s) => part(cyl(0.03, 0.85, 6), CHROME, s * 0.1, 0.68, 0.72, -0.36)),
  part(box(0.72, 0.05, 0.05), BLACK, 0, 1.12, 0.5),
  part(cyl(0.13, 0.12, 12), LAMP, 0, 0.98, 0.7, Math.PI / 2),
  part(box(0.14, 0.04, 0.5), paint, 0, 0.68, 0.86),
];

export const paintwork = new THREE.MeshLambertMaterial({ vertexColors: true });
const mesh = (parts, mat = paintwork) => {
  const m = new THREE.Mesh(merge(parts), mat);
  m.castShadow = true;
  return m;
};

/** The two vehicles you can drive. `wheels` spin; `front` also steers. */
export function playerCar() {
  const root = new THREE.Group(), body = new THREE.Group();
  body.add(mesh(carBody('#f2b21b', '#f7f4ea', { rack: true })));
  root.add(body);
  const wheels = [], front = [];
  for (const [x, z] of [[-0.74, 1.18], [0.74, 1.18], [-0.74, -1.2], [0.74, -1.2]]) {
    const pivot = new THREE.Group(), w = mesh(wheel(0.32, 0.22, 0, 0, 0));
    pivot.position.set(x, 0.32, z);
    pivot.add(w);
    root.add(pivot);
    wheels.push(w);
    if (z > 0) front.push(pivot);
  }
  return { root, body, wheels, front, radius: 0.32, lamp: 0.7 };
}
export function playerBike() {
  const root = new THREE.Group(), body = new THREE.Group(), fork = new THREE.Group();
  root.add(body);
  body.add(mesh([...bikeBody('#a3271c'), ...rider('#e8e0cf', '#f2b21b')]), fork);
  fork.add(mesh(bikeFork('#a3271c')));
  const wheels = [0.86, -0.72].map((z) => {
    const w = mesh(wheel(0.36, 0.13, 0, 0, 0));
    w.position.set(0, 0.36, z);
    (z > 0 ? fork : body).add(w);
    return w;
  });
  return { root, body, wheels, front: [fork], radius: 0.36, lamp: 0.98, leans: true };
}

export const traffic = {
  taxi: { geo: () => merge([...carBody('#eef0ec', '#eef0ec', { rack: true }), part(box(1.66, 0.12, 3.3), '#2f7f57', 0, 0.72, 0), ...wheels4(0.31, 0.72, 1.16)]), r: 1.75, share: 0.4 },
  hatch: { geo: () => merge([...carBody('#ffffff'), ...wheels4(0.31, 0.72, 1.16)]), r: 1.75, share: 0.22, tint: ['#b7382c', '#5a86a8', '#d9d4c5', '#6f7a6a', '#c98a2b'] },
  jeep: { geo: () => merge([...carBody('#ffffff', '#ffffff', { len: 4.3, wid: 1.8, lift: 0.18, tall: 0.75, rack: true }), ...wheels4(0.4, 0.8, 1.35), part(cyl(0.38, 0.2, 14), BLACK, 0, 0.95, -2.2, Math.PI / 2)]), r: 2.05, share: 0.16, tint: ['#f0efe8', '#8d9a8e', '#3f5a4b', '#a9a69c'] },
  bike: { geo: () => merge([...bikeBody('#33424f'), ...bikeFork('#33424f'), ...rider('#c9584a', '#f0efe8'), ...wheel(0.36, 0.13, 0, 0.36, 0.86), ...wheel(0.36, 0.13, 0, 0.36, -0.72)]), r: 0.95, share: 0.22 },
};

export const personParts = () => ({
  body: merge([part(taper(0.46, 0.66, 0.28, 0.85, 0.02, 0.02), '#ffffff', 0, 1.05, 0), part(box(0.12, 0.55, 0.14), '#e8e8e8', 0.28, 1.05, 0, 0, 0, 0.1), part(box(0.12, 0.55, 0.14), '#e8e8e8', -0.28, 1.05, 0, 0, 0, -0.1)]),
  rest: merge([part(new THREE.IcosahedronGeometry(0.16, 1), '#b98360', 0, 1.56, 0), part(new THREE.IcosahedronGeometry(0.165, 1), '#1c1917', 0, 1.62, -0.04), part(box(0.17, 0.74, 0.2), '#30343d', 0.11, 0.37, 0.07), part(box(0.17, 0.74, 0.2), '#30343d', -0.11, 0.37, -0.07)]),
});

export const props = {
  parapet: () => part(taper(1.5, 0.95, 0.34, 0.96, 0.05, 0.05), '#ffffff', 0, 0.27, 0),
  planter: () => merge([part(taper(1.3, 0.6, 1.3, 1.15, -0.08, -0.08), '#e9e4d6', 0, 0.3, 0), part(new THREE.IcosahedronGeometry(0.62, 1), '#4f8a45', 0, 0.85, 0),
    ...[[0.35, 0.2], [-0.3, 0.3], [0.05, -0.42], [-0.35, -0.2]].map(([x, z], i) => part(new THREE.IcosahedronGeometry(0.15, 0), ['#e2473b', '#f3c02e', '#e87ca6', '#ffffff'][i], x, 1.3, z))]),
  bench: () => merge([part(box(1.7, 0.08, 0.5), '#8a5a34', 0, 0.46, 0), part(box(1.7, 0.45, 0.07), '#8a5a34', 0, 0.78, -0.24, -0.12), part(box(0.08, 0.46, 0.45), BLACK, 0.7, 0.23, 0), part(box(0.08, 0.46, 0.45), BLACK, -0.7, 0.23, 0)]),
  stall: () => merge([part(box(1.8, 0.85, 0.9), '#3d7fa6', 0, 0.55, 0), part(box(2.2, 0.08, 1.5), '#d9482f', 0, 2.05, 0.1, 0.12), part(cyl(0.035, 2, 5), CHROME, 0.95, 1, 0.5), part(cyl(0.035, 2, 5), CHROME, -0.95, 1, 0.5),
    part(cyl(0.035, 2, 5), CHROME, 0.95, 1, -0.5), part(cyl(0.035, 2, 5), CHROME, -0.95, 1, -0.5), part(cyl(0.28, 0.3, 10), CHROME, 0.4, 1.12, 0), part(cyl(0.28, 0.2, 10), CHROME, -0.35, 1.07, 0)]),
  pole: () => merge([part(cyl(0.07, 5.2, 6), '#3a4a45', 0, 2.6, 0), part(box(0.06, 0.06, 1.3), '#3a4a45', 0, 5.15, 0.6)]),
  tank: () => merge([part(cyl(0.62, 1.15, 10), '#26282a', 0, 0.6, 0), part(cyl(0.6, 0.2, 10, 0.25), '#26282a', 0, 1.27, 0)]),
  pine: () => merge([part(cyl(0.22, 1.6, 5), '#5a4232', 0, 0.6, 0), ...[[2.1, 3.4, 2.6], [1.6, 3, 4.5], [1, 2.6, 6.4]].map(([r, h, y], i) => part(new THREE.ConeGeometry(r, h, 7), ['#2c5a41', '#33664a', '#3b7252'][i], 0, y, 0, 0, i))]),
  leafy: () => merge([part(cyl(0.24, 2.6, 5, 0.16), '#6a5140', 0, 1.1, 0), part(new THREE.IcosahedronGeometry(1.9, 0), '#5c8c3e', 0, 3.7, 0), part(new THREE.IcosahedronGeometry(1.35, 0), '#6d9c48', 1.05, 3.1, 0.4), part(new THREE.IcosahedronGeometry(1.2, 0), '#4f7d38', -0.95, 3.2, -0.5)]),
  darchog: () => merge([part(cyl(0.05, 6.5, 5), '#7a5a3c', 0, 3.25, 0), ...['#2f62ad', '#f5f3ea', '#c8352b', '#3c8a4a', '#edbd2d'].map((c, i) => part(box(0.02, 1.08, 0.5), c, 0, 5.8 - i * 1.1, 0.28))]),
  gondola: () => merge([part(taper(1.9, 1.1, 3, 0.95, 0.1, 0.1), '#d23b2c', 0, -2.9, 0), part(taper(1.84, 0.9, 2.9, 0.92, 0.12, 0.12), GLASS, 0, -1.95, 0), part(box(1.7, 0.14, 2.7), '#f7f4ea', 0, -1.45, 0), part(box(0.12, 1.5, 0.12), BLACK, 0, -0.7, 0)]),
  statue: () => merge([part(box(2.6, 0.5, 2.6), '#cfc9ba', 0, 0.25, 0), part(taper(1.5, 1.9, 1.5, 0.85, 0.1, 0.1), '#ded8c8', 0, 1.4, 0), part(taper(0.62, 1.5, 0.42, 0.7, 0.05, 0.05), '#8a6a3c', 0, 3.1, 0), part(new THREE.IcosahedronGeometry(0.22, 1), '#8a6a3c', 0, 4.05, 0.05), part(cyl(0.03, 2, 5), '#5d4526', 0.42, 3.3, 0.25)]),
};
