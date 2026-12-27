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

const tube = (a, b, r, color, n = 6) => { // a straight tube between two points
  const A = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(A), g = cyl(r, d.length(), n);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()));
  const m = A.addScaledVector(d, 0.5);
  return part(g, color, m.x, m.y, m.z);
};
/** A mountain bike and its rider, with legs that pedal and a body that can do tricks. */
export function cyclist({ frame = '#d6281e', shirt = '#f6c21c', helmet = '#f4f1e6', shorts = '#26313f' } = {}) {
  const root = new THREE.Group(), flip = new THREE.Group(), lean = new THREE.Group(), bike = new THREE.Group(), fork = new THREE.Group(), rider = new THREE.Group(), R = 0.35, SKIN = '#b98360';
  root.add(flip); flip.position.y = 0.75; flip.add(lean); lean.position.y = -0.75; lean.add(bike, rider);
  const bb = [0, 0.33, -0.06], seat = [0, 0.8, -0.26], head = [0, 0.86, 0.32];
  bike.add(mesh([
    tube(bb, seat, 0.028, frame), tube(bb, head, 0.036, frame), tube(seat, head, 0.026, frame),
    ...[-1, 1].flatMap((s) => [tube([s * 0.05, 0.33, -0.06], [s * 0.07, R, -0.5], 0.018, frame), tube([s * 0.03, 0.78, -0.25], [s * 0.07, R, -0.5], 0.016, frame)]),
    part(box(0.15, 0.05, 0.28), BLACK, 0, 0.88, -0.29), tube(seat, [0, 0.88, -0.28], 0.018, CHROME), part(cyl(0.1, 0.02, 12), CHROME, 0.05, 0.33, -0.06, 0, 0, Math.PI / 2), part(box(0.05, 0.05, 0.04), TAIL, 0, 0.76, -0.34),
  ]), fork);
  fork.position.set(0, 0.62, 0.42);
  fork.add(mesh([...[-1, 1].map((s) => tube([s * 0.07, -0.27, 0.16], [s * 0.05, 0.3, -0.11], 0.024, BLACK)), tube([-0.36, 0.42, -0.06], [0.36, 0.42, -0.06], 0.02, BLACK), tube([0, 0.2, -0.1], [0, 0.42, -0.08], 0.03, frame), part(box(0.1, 0.07, 0.06), LAMP, 0, 0.36, 0)]));
  const tyre = () => mesh([part(new THREE.TorusGeometry(R - 0.035, 0.04, 6, 20), BLACK, 0, 0, 0, 0, Math.PI / 2), part(cyl(0.05, 0.12, 8), CHROME, 0, 0, 0, 0, 0, Math.PI / 2),
    ...[0, 1, 2, 3].map((i) => part(box(0.012, (R - 0.05) * 2, 0.014), CHROME, 0, 0, 0, (i * Math.PI) / 4))]);
  const front = tyre(), rear = tyre();
  front.position.set(0, R - 0.62, 0.16); rear.position.set(0, R, -0.5);
  fork.add(front); bike.add(rear);
  const torso = new THREE.Group();
  torso.add(mesh([part(taper(0.36, 0.52, 0.22, 1.15, 0.02, 0.02), shirt, 0, 0.27, 0), part(box(0.3, 0.16, 0.24), shorts, 0, 0, 0)]));
  const skull = mesh([part(new THREE.IcosahedronGeometry(0.115, 1), SKIN, 0, 0, 0.02), part(new THREE.SphereGeometry(0.15, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.56), helmet, 0, 0.02, 0), part(box(0.2, 0.025, 0.12), helmet, 0, 0.05, 0.16)]);
  rider.add(torso, skull);
  // Limbs are unit-length pieces, stretched between joints every frame.
  const limb = (r, color) => { const m = mesh([part(cyl(r, 1, 6, r * 0.85), color)]); rider.add(m); return m; };
  const side = [-1, 1].map((s) => ({ s, thigh: limb(0.082, shorts), shin: limb(0.052, SKIN), shoe: mesh([part(box(0.1, 0.08, 0.27), '#f0efe8', 0, 0, 0.04)]), arm: limb(0.055, shirt), fore: limb(0.042, SKIN), pedal: mesh([part(box(0.1, 0.02, 0.09), BLACK)]) }));
  for (const l of side) { rider.add(l.shoe); bike.add(l.pedal); }
  const A = new THREE.Vector3(), B = new THREE.Vector3(), K = new THREE.Vector3(), D = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), bend = new THREE.Vector3();
  const stretch = (m, a, b) => { D.subVectors(b, a); const l = D.length() || 0.001; m.position.copy(a).addScaledVector(D, 0.5); m.quaternion.setFromUnitVectors(UP, D.divideScalar(l)); m.scale.y = l; };
  const joint = (a, b, l1, l2, way) => { // where the knee or elbow goes
    const d = Math.min(l1 + l2 - 0.005, a.distanceTo(b)), t = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - t * t));
    D.subVectors(b, a).normalize(); bend.copy(way).addScaledVector(D, -way.dot(D)).normalize();
    return K.copy(a).addScaledVector(D, t).addScaledVector(bend, h);
  };
  const knee = new THREE.Vector3(0, 0.3, 1), elbow = new THREE.Vector3(0.6, -0.4, -0.3), ease = (t) => t * t * (3 - 2 * t);
  let spin = 0;
  return {
    root, radius: R, lamp: 0.98,
    pose({ spin: ds, steer, lean: roll, crank, crouch, trick, down = 0, kick = 0 }) {
      spin += ds; front.rotation.x = rear.rotation.x = spin;
      fork.rotation.y = steer * 0.5;
      const t = trick ? Math.min(1, trick.t) : 0, show = trick ? Math.sin(Math.min(1, t) * Math.PI) ** 0.6 : 0, hands = trick?.kind === 'hands' ? show : 0, sup = trick?.kind === 'superman' ? show : 0;
      flip.rotation.set(trick?.kind === 'flip' ? -ease(t) * Math.PI * 2 : 0, trick?.kind === 'spin' ? trick.dir * ease(t) * Math.PI * 2 : 0, 0);
      const fall = down ? Math.min(1, (1.5 - down) * 4) : 0;
      lean.rotation.z = roll + fall * 1.35;
      rider.rotation.x = fall * 1.1;
      rider.position.set(0, fall ? 0.35 * Math.sin(Math.min(1, fall) * Math.PI) - fall * 0.25 : 0, fall * 0.9);
      const px = 0, py = 0.99 + crouch * 0.06 - (crouch > 1.05 ? (crouch - 1) * 0.35 : 0) + sup * 0.35, pz = -0.27 - crouch * 0.1 - sup * 0.45, tilt = 0.62 + crouch * 0.28 + sup * 0.6 - hands * 0.5;
      torso.position.set(px, py, pz); torso.rotation.x = tilt;
      const sy = py + Math.cos(tilt) * 0.48, sz = pz + Math.sin(tilt) * 0.48;
      skull.position.set(0, sy + 0.2 - crouch * 0.03, sz + 0.13);
      for (const l of side) {
        const a = crank + (l.s > 0 ? Math.PI : 0), fy = 0.33 + Math.cos(a) * 0.165, fz = -0.06 + Math.sin(a) * 0.165;
        l.pedal.position.set(l.s * 0.15, fy, fz);
        const out = kick && Math.sign(kick) === l.s ? Math.sin(Math.min(1, Math.abs(kick)) * Math.PI) : 0;
        A.set(l.s * 0.1, py - 0.02, pz); B.set(l.s * (0.15 + out * 0.65), fy + 0.09 + sup * 0.75 + out * 0.4, fz - sup * 1.15);
        joint(A, B, 0.45, 0.46, knee);
        stretch(l.thigh, A, K); stretch(l.shin, K, B);
        l.shoe.position.copy(B).y -= 0.04;
        A.set(l.s * 0.2, sy, sz);
        const c = Math.cos(steer * 0.5), q = Math.sin(steer * 0.5);
        B.set(l.s * 0.33 * c - 0.06 * q, 1.06, 0.36 - l.s * 0.33 * q);
        if (hands) B.lerp(new THREE.Vector3(l.s * 0.62, sy + 0.42, sz), hands);
        elbow.x = l.s * 0.8;
        joint(A, B, 0.3, 0.3, elbow);
        stretch(l.arm, A, K); stretch(l.fore, K, B);
      }
    },
  };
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
  stall: (awning = '#d9482f', goods = 0) => merge([part(box(2.1, 0.8, 0.95), ['#8a5a34', '#3d7fa6', '#7a4a34', '#e9e4d6'][goods], 0, 0.45, 0), part(box(2.2, 0.06, 1.1), '#d8c39a', 0, 0.88, 0),
    ...[-1, 1].flatMap((s) => [0, 1, 2, 3, 4].map((i) => part(box(0.52, 0.05, 0.98), i % 2 ? '#f7f4ea' : awning, -1.04 + i * 0.52, 2.28, s * 0.44, s * 0.32))), // striped awning
    ...[-1, 1].flatMap((a) => [-1, 1].map((b) => part(cyl(0.03, 2.2, 4), CHROME, a * 1.02, 1.1, b * 0.7))),
    ...Array.from({ length: 10 }, (_, i) => part(new THREE.IcosahedronGeometry(0.15, 0), [['#e2473b', '#f0a62b', '#6da544'], ['#e87ca6', '#f3c02e', '#8e5bb5'], ['#c9803a', '#f1e7cf', '#a8442f'], ['#d6281e', '#2f62ad', '#f6c21c']][goods][i % 3], -0.85 + (i % 5) * 0.42, 1, i < 5 ? 0.25 : -0.25))]),
  pole: () => merge([part(cyl(0.07, 5.2, 6), '#3a4a45', 0, 2.6, 0), part(box(0.06, 0.06, 1.3), '#3a4a45', 0, 5.15, 0.6)]),
  tank: () => part(new THREE.CylinderGeometry(0.42, 0.62, 1.3, 7, 1, false), '#26282a', 0, 0.65, 0),
  pine: () => merge([part(cyl(0.22, 1.6, 5), '#5a4232', 0, 0.6, 0), ...[[2.1, 3.4, 2.6], [1.6, 3, 4.5], [1, 2.6, 6.4]].map(([r, h, y], i) => part(new THREE.ConeGeometry(r, h, 7), ['#2c5a41', '#33664a', '#3b7252'][i], 0, y, 0, 0, i))]),
  leafy: () => merge([part(cyl(0.24, 2.6, 5, 0.16), '#6a5140', 0, 1.1, 0), part(new THREE.IcosahedronGeometry(1.9, 0), '#5c8c3e', 0, 3.7, 0), part(new THREE.IcosahedronGeometry(1.35, 0), '#6d9c48', 1.05, 3.1, 0.4), part(new THREE.IcosahedronGeometry(1.2, 0), '#4f7d38', -0.95, 3.2, -0.5)]),
  darchog: () => merge([part(cyl(0.05, 6.5, 5), '#7a5a3c', 0, 3.25, 0), ...['#2f62ad', '#f5f3ea', '#c8352b', '#3c8a4a', '#edbd2d'].map((c, i) => part(box(0.02, 1.08, 0.5), c, 0, 5.8 - i * 1.1, 0.28))]),
  gondola: () => merge([part(taper(1.9, 1.1, 3, 0.95, 0.1, 0.1), '#d23b2c', 0, -2.9, 0), part(taper(1.84, 0.9, 2.9, 0.92, 0.12, 0.12), GLASS, 0, -1.95, 0), part(box(1.7, 0.14, 2.7), '#f7f4ea', 0, -1.45, 0), part(box(0.12, 1.5, 0.12), BLACK, 0, -0.7, 0)]),
};
