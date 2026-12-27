// Vehicles, people and street furniture, all built from simple solids and dressed with the textures in skins.js.
import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { SKIN, dress } from './skins.js';

const GLASS = '#22313a', BLACK = '#1d1e20', CHROME = '#b9bec2', LAMP = '#fff3c9', TAIL = '#c8201a';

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
  g.setAttribute('skin', new THREE.BufferAttribute(new Uint8Array(g.attributes.position.count).fill(color === GLASS ? SKIN.glass : color === CHROME ? SKIN.metal : 0), 1));
  return g;
}
/** Give parts a texture; the ones that already have one keep it. */
const as = (skin, ...parts) => parts.flat().map((g) => { const a = g.attributes.skin.array; for (let i = 0; i < a.length; i++) a[i] ||= skin; return g; });
const smooth = (geo, crease = 0.9) => toCreasedNormals(geo.index ? geo.toNonIndexed() : geo, crease);
const pill = (r, l, n = 8) => new THREE.CapsuleGeometry(r, l, 3, n);
/** A solid turned on a lathe, squashed front to back: torsos, heads. */
const turned = (pts, n = 12, flat = 1) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), n).scale(1, 1, flat);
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
const wheel = (r, w, x, y, z) => [
  part(new THREE.LatheGeometry([[r * 0.6, -w / 2], [r * 0.92, -w / 2], [r, -w * 0.3], [r, w * 0.3], [r * 0.92, w / 2], [r * 0.6, w / 2]].map(([a, b]) => new THREE.Vector2(a, b)), 16), BLACK, x, y, z, 0, 0, Math.PI / 2),
  part(cyl(r * 0.6, w * 0.8, 12), CHROME, x, y, z, 0, 0, Math.PI / 2), part(cyl(r * 0.18, w * 0.95, 8), BLACK, x, y, z, 0, 0, Math.PI / 2),
];

/** A side view given thickness: outline points are [forward, up]. */
function slab(points, wide, bevel, arches) {
  const sh = new THREE.Shape();
  points.forEach(([z, y], i) => (i ? sh.lineTo(z, y) : sh.moveTo(z, y)));
  if (arches) for (const z of [arches.z, -arches.z]) { sh.lineTo(z + arches.r, arches.y); sh.absarc(z, arches.y, arches.r, 0, Math.PI, false); }
  const g = new THREE.ExtrudeGeometry(sh, { depth: wide - bevel * 2, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1, curveSegments: 5 });
  return g.rotateY(-Math.PI / 2).translate(wide / 2 - bevel, 0, 0);
}
function carBody(paint, roof = paint, { len = 3.7, wid = 1.62, lift = 0, tall = 0.62, rack = false, axle = 1.16, r = 0.31 } = {}) {
  const l = len / 2, b = 0.26 + lift, belt = 0.9 + lift, top = belt + tall;
  const lower = slab([[-l + 0.1, b], [-l + 0.02, b + 0.3], [-l + 0.06, belt - 0.02], [l * 0.36, belt], [l - 0.24, belt - 0.13], [l - 0.06, belt - 0.27], [l, b + 0.22], [l - 0.07, b]], wid, 0.07, { z: axle, y: b, r: r + 0.07 });
  const narrow = (g) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * (1 - Math.max(0, p.getY(i) - belt) * 0.26)); return g; };
  const back = -l + (lift ? 0.1 : 0.16), cabin = [[back, belt - 0.05], [back + 0.16, top - 0.05], [back + 0.36, top], [l * 0.02, top], [l * 0.16, top - 0.05], [l * 0.46, belt - 0.05]];
  const pane = (z0, z1, z2, z3) => part(narrow(slab([[z0, belt + 0.05], [z1, top - 0.13], [z2, top - 0.13], [z3, belt + 0.05]], wid * 0.955, 0.005)), GLASS);
  const mid = -l * 0.2, screen = (z0, y0, z1, y1, w) => { const n = Math.hypot(z1 - z0, y1 - y0); return part(taper(w, n * 0.8, 0.03, 0.88, 0, 0), GLASS, 0, 0, 0, Math.atan2(z1 - z0, y1 - y0)).translate(0, (y0 + y1) / 2, (z0 + z1) / 2); };
  return as(SKIN.paint, [
    part(smooth(lower), paint), part(smooth(narrow(slab(cabin, wid * 0.94, 0.05))), roof),
    pane(back + 0.24, back + 0.32, mid - 0.06, mid - 0.06), pane(mid + 0.04, mid + 0.04, l * 0.06, l * 0.32),
    screen(l * 0.5, belt - 0.02, l * 0.175, top - 0.04, wid * 0.8), screen(back - 0.055, belt, back + 0.1, top - 0.04, wid * 0.78),
  ]).concat([-1, 1].flatMap((s) => [
    part(new THREE.SphereGeometry(0.14, 10, 6).scale(1.25, 0.8, 0.5), LAMP, s * wid * 0.36, b + 0.36, l - 0.05), part(box(0.16, 0.28, 0.08), TAIL, s * wid * 0.42, b + 0.42, -l + 0.03),
    ...as(SKIN.paint, part(new THREE.SphereGeometry(0.1, 8, 6).scale(1.1, 0.8, 0.6), paint, s * (wid / 2 + 0.07), belt + 0.06, l * 0.34)),
    part(box(0.02, 0.03, 0.14), CHROME, s * (wid / 2 + 0.005), belt - 0.14, mid - 0.12), part(box(0.012, belt - b - 0.1, 0.012), BLACK, s * wid * 0.5, (belt + b) / 2, mid),
  ]), [
    part(box(wid * 0.52, 0.15, 0.06), BLACK, 0, b + 0.32, l - 0.01), part(box(wid * 0.96, 0.16, 0.14), '#3a3c3e', 0, b + 0.08, l - 0.04), part(box(wid * 0.96, 0.18, 0.14), '#3a3c3e', 0, b + 0.1, -l + 0.06),
    part(box(wid * 0.8, 0.1, len * 0.86), BLACK, 0, b - 0.02, 0),
    part(box(0.5, 0.12, 0.04), '#f4f4ee', 0, b + 0.13, l + 0.04), part(box(0.5, 0.12, 0.04), '#f4f4ee', 0, b + 0.24, -l + 0.0),
    ...(rack ? [...[-1, 1].flatMap((s) => [part(box(0.04, 0.05, len * 0.42), CHROME, s * wid * 0.32, top + 0.1, -l * 0.3)]), ...[-2, -1, 0, 1, 2].map((k) => part(box(wid * 0.66, 0.03, 0.05), CHROME, 0, top + 0.1, -l * 0.3 + k * len * 0.1)),
      ...as(SKIN.dirt, part(new THREE.SphereGeometry(0.4, 10, 6).scale(1.1, 0.5, 0.9), '#3f6f9e', -0.05, top + 0.28, -l * 0.42), part(new THREE.SphereGeometry(0.3, 10, 6).scale(1, 0.6, 1), '#a8442f', 0.15, top + 0.27, -l * 0.05))] : []),
  ]);
}
const wheels4 = (r, x, z) => [-1, 1].flatMap((a) => [-1, 1].flatMap((b) => wheel(r, 0.22, a * x, r, b * z)));

function rider(shirt, helmet) {
  return [
    part(turned([[0.001, -0.33], [0.16, -0.32], [0.18, -0.1], [0.22, 0.16], [0.17, 0.27], [0.06, 0.33], [0.001, 0.34]], 12, 0.72), shirt, 0, 1.18, -0.2, 0.2),
    ...as(SKIN.paint, part(new THREE.SphereGeometry(0.18, 14, 10), helmet, 0, 1.68, -0.1)),
    part(new THREE.SphereGeometry(0.15, 12, 8).scale(1, 0.5, 1), GLASS, 0, 1.69, -0.05),
    ...[-1, 1].flatMap((s) => [
      part(pill(0.06, 0.5).rotateX(Math.PI / 2), shirt, s * 0.3, 1.26, 0.14, 0.35),
      part(pill(0.09, 0.4).rotateX(Math.PI / 2), '#2d3b52', s * 0.2, 0.86, 0.06, 0.15),
      part(pill(0.075, 0.38), '#2d3b52', s * 0.22, 0.6, 0.26, -0.15),
      part(box(0.13, 0.1, 0.28), BLACK, s * 0.22, 0.34, 0.26),
    ]),
  ];
}
const bikeBody = (paint) => [
  ...as(SKIN.paint, part(new THREE.SphereGeometry(0.2, 14, 8).scale(0.8, 0.72, 1.7), paint, 0, 0.98, 0.18)),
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

export const paintwork = dress(new THREE.MeshLambertMaterial({ vertexColors: true }), 'model');
const mesh = (parts, mat = paintwork) => {
  const m = new THREE.Mesh(merge(parts), mat);
  m.castShadow = true;
  return m;
};

const tube = (a, b, r, color, n = 9) => { // a straight tube between two points
  const A = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(A), g = cyl(r, d.length(), n);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()));
  const m = A.addScaledVector(d, 0.5);
  return part(g, color, m.x, m.y, m.z);
};
/** Where everything sits on each bike: wheels, frame joints, and the rider's hips and hands. */
const FIT = {
  trail: { R: 0.35, fat: 0.04, front: 0.58, rear: -0.5, bb: [0, 0.33, -0.06], seat: [0, 0.8, -0.26], head: [0, 0.86, 0.32], saddle: 0.88, hand: [0.33, 1.06, 0.36], hip: [0.99, -0.27], tilt: 0.62 },
  downhill: { R: 0.36, fat: 0.056, front: 0.66, rear: -0.53, bb: [0, 0.34, -0.05], seat: [0, 0.68, -0.24], head: [0, 0.86, 0.33], saddle: 0.79, hand: [0.39, 1.06, 0.35], hip: [0.97, -0.3], tilt: 0.7 },
  bmx: { R: 0.265, fat: 0.036, front: 0.52, rear: -0.42, bb: [0, 0.29, -0.05], seat: [0, 0.55, -0.2], head: [0, 0.7, 0.3], saddle: 0.65, hand: [0.34, 1.03, 0.31], hip: [0.95, -0.25], tilt: 0.56 },
  racer: { R: 0.36, fat: 0.019, front: 0.57, rear: -0.48, bb: [0, 0.33, -0.05], seat: [0, 0.83, -0.24], head: [0, 0.83, 0.33], saddle: 0.94, hand: [0.21, 0.9, 0.5], hip: [1.02, -0.26], tilt: 0.95 },
  roadster: { R: 0.37, fat: 0.026, front: 0.63, rear: -0.55, bb: [0, 0.33, -0.05], seat: [0, 0.82, -0.27], head: [0, 0.88, 0.32], saddle: 0.94, hand: [0.28, 1.08, 0.2], hip: [1.03, -0.29], tilt: 0.28 },
};
const shade = (c, by) => `#${new THREE.Color(c).offsetHSL(0, 0, by).getHexString()}`;
const arc = (r, thick, from, sweep) => new THREE.TorusGeometry(r, thick, 5, 14, sweep).rotateZ(from).rotateY(-Math.PI / 2); // a mudguard, in the plane of the wheel

/** The frame, the turning front end, the wheels and the cranks of one kind of bike. */
function bicycle(kind, frame, fit) {
  const { R, fat, front: zf, rear: zr, bb, seat, head, saddle, hand } = fit, dark = '#26282b', wood = '#6d4630', x = 0.045;
  const thin = kind === 'racer' ? 0.82 : kind === 'downhill' ? 1.35 : 1, big = kind === 'downhill';
  const stays = [-1, 1].flatMap((s) => [tube([s * 0.05, bb[1], bb[2]], [s * (0.05 + fat), R, zr], 0.016 * thin, frame), tube([s * 0.03, seat[1] - 0.02, seat[2]], [s * (0.05 + fat), R, zr], 0.013 * thin, frame)]);
  const main = [
    ...as(SKIN.paint, [tube(bb, seat, 0.025 * thin, frame), tube(bb, [0, head[1] - 0.06, head[2] + 0.015], 0.034 * thin, frame), tube(big ? [0, seat[1] - 0.12, seat[2] + 0.05] : seat, head, 0.024 * thin, frame), tube([0, head[1] - 0.13, head[2] + 0.04], [0, head[1] + 0.05, head[2] - 0.02], 0.036 * thin, frame), ...stays]),
    // saddle, chain and gears
    part(taper(0.15, 0.05, 0.27, 0.7, 0.1, 0), kind === 'roadster' ? wood : dark, 0, saddle, seat[2] - 0.03), tube(seat, [0, saddle - 0.02, seat[2] - 0.02], 0.014, CHROME),
    tube([x, bb[1] + 0.085, bb[2]], [x, R + 0.035, zr], 0.006, dark, 4), tube([x, bb[1] - 0.085, bb[2]], [x, R - 0.035, zr], 0.006, dark, 4), part(cyl(0.042, 0.03, 10), CHROME, x, R, zr, 0, 0, Math.PI / 2),
    part(box(0.05, 0.05, 0.03), TAIL, 0, saddle - 0.12, seat[2] - 0.05),
  ];
  if (big) for (let i = 0; i < 6; i++) main.push(part(new THREE.TorusGeometry(0.034, 0.009, 4, 10).rotateX(Math.PI / 2), '#d6281e', 0, 0.47 + i * 0.03, -0.03 + i * 0.012)); // the coil spring
  if (kind === 'racer' || kind === 'trail') main.push(part(cyl(0.034, 0.17, 10), '#e9e6dc', 0, 0.52, 0.09, 0.72), part(cyl(0.02, 0.03, 8), dark, 0, 0.6, 0.15, 0.72)); // water bottle
  if (kind === 'roadster') main.push(part(arc(R + 0.045, 0.02, 0.35, 2.5), frame, 0, R, zr), part(box(0.02, 0.13, 0.52), frame, 0.065, (R + bb[1]) / 2, (zr + bb[2]) / 2), // mudguard, chain case, carrier and stand
    ...[-0.07, 0, 0.07].map((k) => tube([k, R + 0.46, zr - 0.2], [k, R + 0.46, zr + 0.24], 0.008, CHROME, 5)), ...[-1, 1].flatMap((s) => [tube([s * 0.075, R, zr], [s * 0.075, R + 0.46, zr - 0.12], 0.008, CHROME, 5)]), part(box(0.16, 0.01, 0.02), CHROME, 0, R + 0.46, zr + 0.2));

  // Everything that turns with the bars. The steering turns about (0, 0.62, 0.42).
  const Y = 0.62, Z = 0.42, hy = hand[1] - Y - 0.02, hz = hand[2] - Z, axle = [R - Y, zf - Z], crown = [head[1] - 0.17 - Y, head[2] + 0.06 - Z], w = 0.055 + fat;
  const legs = [-1, 1].flatMap((s) => big || kind === 'trail'
    ? [tube([s * w, axle[0], axle[1]], [s * w, (axle[0] + crown[0]) / 2 + 0.05, (axle[1] + crown[1]) / 2 - 0.02], 0.028 * thin ** 0.5, dark), tube([s * w, (axle[0] + crown[0]) / 2, (axle[1] + crown[1]) / 2], [s * w, crown[0] + (big ? 0.24 : 0), crown[1] - (big ? 0.06 : 0)], 0.018 * thin ** 0.5, big ? '#c9a24a' : CHROME)]
    : [tube([s * w, axle[0], axle[1]], [s * w * 0.8, crown[0], crown[1]], kind === 'racer' ? 0.014 : 0.017, frame)]);
  const bars = {
    trail: () => [tube([-0.36, hy + 0.01, hz - 0.02], [0.36, hy + 0.01, hz - 0.02], 0.014, dark)],
    downhill: () => [tube([-0.42, hy + 0.01, hz - 0.02], [0.42, hy + 0.01, hz - 0.02], 0.017, dark), as(SKIN.paint, part(box(0.17, 0.17, 0.015), frame, 0, hy - 0.09, hz + 0.08, -0.35))[0]],
    bmx: () => [-1, 1].flatMap((s) => [tube([s * 0.05, crown[0] + 0.24, hz + 0.01], [s * 0.19, hy, hz], 0.013, CHROME), tube([s * 0.19, hy, hz], [s * 0.37, hy + 0.01, hz - 0.03], 0.013, CHROME)]).concat(tube([-0.13, hy - 0.11, hz], [0.13, hy - 0.11, hz], 0.01, CHROME)),
    racer: () => [tube([-0.2, 0.36, hz - 0.13], [0.2, 0.36, hz - 0.13], 0.013, dark), ...[-1, 1].flatMap((s) => [tube([s * 0.2, 0.36, hz - 0.13], [s * 0.21, hy + 0.05, hz], 0.015, dark), tube([s * 0.21, hy + 0.05, hz], [s * 0.21, hy - 0.08, hz - 0.03], 0.015, dark), tube([s * 0.21, hy - 0.08, hz - 0.03], [s * 0.21, hy - 0.1, hz - 0.14], 0.015, dark), part(box(0.022, 0.08, 0.03), dark, s * 0.21, hy + 0.1, hz + 0.02, 0.4)])],
    roadster: () => [tube([-0.1, hy - 0.02, 0], [0.1, hy - 0.02, 0], 0.012, CHROME), ...[-1, 1].flatMap((s) => [tube([s * 0.1, hy - 0.02, 0], [s * 0.27, hy + 0.01, hz + 0.08], 0.012, CHROME), tube([s * 0.27, hy + 0.01, hz + 0.08], [s * 0.28, hy, hz - 0.08], 0.018, wood)]), part(new THREE.SphereGeometry(0.032, 10, 6), CHROME, 0.13, hy + 0.03, 0.03), part(arc(R + 0.045, 0.02, 0.2, 2.1), frame, 0, axle[0], axle[1])],
  }[kind]();
  const stem = tube([0, crown[0], crown[1]], [0, Math.min(hy, kind === 'racer' ? 0.36 : hy), kind === 'roadster' ? 0 : kind === 'racer' ? hz - 0.13 : hz - 0.02], 0.018 * thin, dark);
  const grips = kind === 'racer' || kind === 'roadster' ? [] : [-1, 1].map((s) => tube([s * (hand[0] - 0.05), hy + 0.01, hz - 0.02], [s * (hand[0] + 0.06), hy + 0.01, hz - 0.03], 0.021, '#17181a'));
  const lamp = part(cyl(kind === 'roadster' ? 0.055 : 0.035, 0.05, 10), LAMP, 0, (kind === 'racer' ? 0.36 : hy) - 0.05, (kind === 'roadster' ? 0.06 : kind === 'racer' ? hz - 0.08 : hz + 0.05), Math.PI / 2);

  const wheel = (rear) => {
    const g = R - fat, knobs = big || kind === 'trail' ? Array.from({ length: big ? 30 : 34 }, (_, i) => { const a = (i / (big ? 30 : 34)) * Math.PI * 2; return part(box(i % 2 ? fat * 1.5 : fat * 0.8, 0.012, 0.024), '#141516', 0, Math.cos(a) * R, Math.sin(a) * R, a); }) : [];
    const n = kind === 'racer' ? 9 : 14;
    return mesh([part(new THREE.TorusGeometry(g, fat, 8, 32), kind === 'roadster' ? '#2b2724' : BLACK, 0, 0, 0, 0, Math.PI / 2), part(cyl(0.028, 0.11, 8), CHROME, 0, 0, 0, 0, 0, Math.PI / 2),
      part(new THREE.TorusGeometry(g - fat * 0.9, kind === 'racer' ? 0.026 : 0.013, 5, 28), kind === 'racer' ? '#1f2124' : CHROME, 0, 0, 0, 0, Math.PI / 2), ...knobs,
      ...(kind === 'roadster' || kind === 'bmx' ? [] : [part(cyl(rear ? 0.075 : 0.09, 0.006, 16), CHROME, -0.045, 0, 0, 0, 0, Math.PI / 2)]), // disc brakes
      ...Array.from({ length: n }, (_, i) => part(box(0.004, (g - 0.01) * 2, 0.004), CHROME, (i % 2 ? 1 : -1) * 0.012, 0, 0, (i * Math.PI) / n))]);
  };
  const cranks = mesh([part(new THREE.TorusGeometry(0.085, 0.01, 4, 20).rotateY(Math.PI / 2), CHROME, x, 0, 0), ...[0, 1.26, 2.51, 3.77, 5.03].map((a) => part(box(0.008, 0.085, 0.014).translate(0, 0.042, 0), CHROME, x, 0, 0, a)), part(cyl(0.022, 0.16, 8), dark, 0, 0, 0, 0, 0, Math.PI / 2), part(box(0.016, 0.175, 0.026), CHROME, -0.085, 0.082, 0), part(box(0.016, 0.175, 0.026), CHROME, 0.085, -0.082, 0)]);
  cranks.position.set(...bb);
  return { main: mesh(main), fork: mesh([...as(SKIN.paint, legs), ...bars, stem, ...grips, lamp, part(box(w * 2.3, 0.04, 0.05), big ? dark : frame, 0, crown[0], crown[1])]), front: wheel(false), rear: wheel(true), cranks };
}

/** A bicycle and its rider, with legs that pedal and a body that can do tricks. */
export function cyclist({ bike: kind = 'trail', body = 'man', frame = '#d6281e', shirt = '#f6c21c', helmet = '#f4f1e6', shorts = '#26313f', skin = '#b07a58' } = {}) {
  const fit = FIT[kind] ?? FIT.trail, { R, bb, hand, hip } = fit, she = body === 'woman', SKIN_TONE = skin, BACK = fit.front - 0.42;
  const root = new THREE.Group(), flip = new THREE.Group(), lean = new THREE.Group(), bike = new THREE.Group(), fork = new THREE.Group(), rider = new THREE.Group();
  root.add(flip); flip.position.y = 0.75; flip.add(lean); lean.position.y = -0.75; lean.add(bike, rider);
  const b = bicycle(kind, frame, fit), { front, rear, cranks } = b;
  bike.add(b.main, fork, cranks, rear); fork.position.set(0, 0.62, 0.42); fork.add(b.fork, front);
  front.position.set(0, R - 0.62, BACK); rear.position.set(0, R, fit.rear);

  // Jersey with a contrast yoke and side stripes. Shoulders, waist and hips differ between the two builds.
  const trim = new THREE.Color(shirt).getHSL({}).l > 0.6 ? shade(shirt, -0.42) : '#f4f1e6', deep = shade(shirt, -0.09), hair = '#1f1a17';
  const line = she ? [[0.001, -0.02], [0.155, 0], [0.142, 0.1], [0.132, 0.17], [0.15, 0.29], [0.178, 0.41], [0.15, 0.49], [0.06, 0.55], [0.001, 0.56]] : [[0.001, -0.02], [0.145, 0], [0.15, 0.12], [0.175, 0.3], [0.205, 0.42], [0.17, 0.5], [0.07, 0.55], [0.001, 0.56]];
  const at = (y) => { for (let i = 1; i < line.length; i++) if (line[i][1] >= y) { const [r0, y0] = line[i - 1], [r1, y1] = line[i]; return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0 || 1); } return 0.06; };
  const hoop = (y0, y1, color, flat = 0.665) => part(turned([[at(y0) + 0.004, y0], [at((y0 + y1) / 2) + 0.004, (y0 + y1) / 2], [at(y1) + 0.004, y1]], 18, flat), color);
  const torso = new THREE.Group();
  torso.add(mesh([part(turned(line, 18, 0.66), shirt), hoop(0.27, 0.31, trim), hoop(0.325, 0.34, trim), hoop(0.002, 0.05, deep), part(new THREE.TorusGeometry(0.068, 0.013, 6, 14).rotateX(Math.PI / 2).scale(1, 1, 0.85), trim, 0, 0.535, 0.005),
    part(new THREE.SphereGeometry(she ? 0.172 : 0.165, 14, 9).scale(1, 0.72, she ? 0.9 : 0.85), shorts, 0, 0, she ? -0.01 : 0), part(pill(0.048, 0.08), SKIN_TONE, 0, 0.57, 0.02),
    ...(she ? [-1, 1].map((s) => part(new THREE.SphereGeometry(0.07, 10, 7).scale(1, 0.9, 0.62), shirt, s * 0.068, 0.345, 0.075)) : []),
    part(box(0.2, 0.09, 0.02), deep, 0, 0.1, she ? -0.098 : -0.105), part(box(0.004, 0.09, 0.024), shorts, -0.033, 0.1, she ? -0.099 : -0.106), part(box(0.004, 0.09, 0.024), shorts, 0.033, 0.1, she ? -0.099 : -0.106)])); // back pockets
  const skull = mesh([part(new THREE.SphereGeometry(0.108, 16, 12).scale(she ? 0.86 : 0.9, 1.15, 1), SKIN_TONE, 0, -0.01, 0.02), part(new THREE.SphereGeometry(0.02, 7, 5).scale(0.8, 1.2, 1), SKIN_TONE, 0, -0.03, 0.125), part(new THREE.SphereGeometry(0.03, 8, 5).scale(1, 0.26, 0.4), she ? '#a3483f' : shade(SKIN_TONE, -0.13), 0, -0.068, 0.113),
    ...[-1, 1].map((s) => part(new THREE.SphereGeometry(0.022, 6, 5).scale(0.5, 1.2, 0.8), SKIN_TONE, s * 0.095, -0.02, 0.01)),
    part(new THREE.SphereGeometry(0.1, 14, 6, 0, Math.PI, Math.PI * 0.36, Math.PI * 0.2).scale(1.02, 1, 1.12), GLASS, 0, 0.0, 0.03),
    part(new THREE.SphereGeometry(0.112, 12, 8, 0, Math.PI * 2, 0, 1.95).scale(0.92, 1.1, 1), hair, 0, 0, -0.012, -0.55), // hair below the helmet
    ...(she ? [part(turned([[0.001, -0.3], [0.022, -0.26], [0.036, -0.14], [0.032, -0.03], [0.012, 0.02]], 8), hair, 0, -0.05, -0.12, 0.35), part(new THREE.TorusGeometry(0.026, 0.01, 5, 9).rotateX(Math.PI / 2), shirt, 0, -0.045, -0.125)] : []),
    ...as(SKIN.paint, part(new THREE.SphereGeometry(0.142, 20, 11, 0, Math.PI * 2, 0, Math.PI * 0.54).scale(0.9, 1, 1.12), helmet, 0, 0.025, -0.005)), part(new THREE.TorusGeometry(0.13, 0.009, 5, 20).rotateX(Math.PI / 2).scale(0.9, 1, 1.12), shirt, 0, 0.022, -0.005),
    ...[-1, 0, 1].map((k) => part(new THREE.SphereGeometry(0.05, 8, 5).scale(0.34, 0.3, 1.9), BLACK, k * 0.058, 0.155 - Math.abs(k) * 0.02, -0.005)), part(new THREE.SphereGeometry(0.1, 10, 4, 0, Math.PI * 2, 0, 1.2).scale(0.95, 0.22, 0.9), BLACK, 0, 0.04, 0.12)]);
  rider.add(torso, skull);
  // Limbs are unit-length pieces, stretched between joints every frame.
  const slim = she ? 0.88 : 1, reach = she ? 0.17 : 0.2;
  const limb = (r0, color, tip = color, cuff) => { const r = r0 * slim, m = mesh([part(turned([[r * 0.7, -0.5], [r * 0.98, -0.4], [r * 1.08, -0.15], [r * 0.95, 0.15], [r * 0.78, 0.42], [r * 0.74, 0.5]], 12), color), part(new THREE.SphereGeometry(r * 0.84, 8, 6).scale(1, 0.18, 1), color, 0, -0.5, 0), part(new THREE.SphereGeometry(r * 0.95, 8, 6).scale(1, 0.18, 1), tip, 0, 0.5, 0), ...(cuff ? [part(cyl(r * 0.88, 0.12, 12, r * 0.82), cuff, 0, 0.4, 0)] : [])]); rider.add(m); return m; };
  const side = [-1, 1].map((s) => ({ s, thigh: limb(0.082, shorts, SKIN_TONE), shin: limb(0.056, SKIN_TONE, '#e9e6dc', '#e9e6dc'), shoe: mesh([part(pill(0.05, 0.16).rotateX(Math.PI / 2).scale(0.95, 0.9, 1), '#e4e1d8', 0, 0.01, 0.04), part(box(0.095, 0.03, 0.26), BLACK, 0, -0.03, 0.04), part(box(0.1, 0.02, 0.05), shirt, 0, 0.045, 0.05)]), arm: limb(0.055, shirt, SKIN_TONE, trim), fore: limb(0.044, SKIN_TONE, '#262a2e'), hand: mesh([part(pill(0.032, 0.05).rotateZ(Math.PI / 2), '#262a2e')]), pedal: mesh([part(box(0.1, 0.02, 0.09), BLACK)]) }));
  for (const l of side) { rider.add(l.shoe, l.hand); bike.add(l.pedal); }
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
    root, radius: R,
    /** Free its shapes when the rider changes bike or clothes. */
    dispose() { root.removeFromParent(); root.traverse((o) => o.geometry?.dispose()); },
    pose({ spin: ds, steer, lean: roll, crank, crouch, trick, down = 0, kick = 0, rock = 0, fork: dive = 0, shock = 0, bob = 0, shift = 0, fling = null }) {
      spin += ds; front.rotation.x = rear.rotation.x = spin;
      fork.rotation.y = steer * 0.5;
      // The frame sinks on its springs while the wheels stay on the ground
      const sag = (dive * 0.55 + shock * 0.45), dip = (dive - shock) * 0.9;
      bike.position.y = -sag; bike.rotation.set(dip, 0, rock);
      front.position.y = R - 0.62 + dive; rear.position.y = R + shock;
      const t = trick ? Math.min(1, trick.t) : 0, show = trick ? Math.sin(Math.min(1, t) * Math.PI) ** 0.6 : 0, hands = trick?.kind === 'hands' ? show : 0, sup = trick?.kind === 'superman' ? show : 0;
      flip.rotation.set(trick?.kind === 'flip' ? -ease(t) * Math.PI * 2 : trick?.kind === 'front' ? ease(t) * Math.PI * 2 : 0, trick?.kind === 'spin' ? trick.dir * ease(t) * Math.PI * 2 : trick?.kind === 'spin2' ? trick.dir * ease(t) * Math.PI * 4 : 0, 0);
      const whip = trick?.kind === 'whip' ? show : 0;
      bike.position.x = bike.position.z = 0;
      if (whip) { const a = ease(t) * Math.PI * 2; bike.rotation.y = a; bike.position.x = -Math.sin(a) * 0.42; bike.position.z = 0.42 - Math.cos(a) * 0.42; fork.rotation.y -= a; } // the frame swings round under the rider, who keeps hold of the bars
      const fall = down ? Math.min(1, (1.5 - down) * 4) : 0;
      lean.rotation.z = roll + fall * 1.35;
      rider.rotation.set(fall * 1.1, 0, rock * -0.35);
      rider.position.set(0, fall ? 0.35 * Math.sin(Math.min(1, fall) * Math.PI) - fall * 0.25 : 0, fall * 0.9);
      if (!fall) { rider.position.x = -shift * 0.07; rider.position.y = -sag * 0.6; } // hang off towards the inside of the bend
      if (fling && fall) { // thrown clear: turn about the hips, and undo the lean of the fallen bike the rider hangs from
        lean.rotation.z = roll + fall * 1.35;
        const undo = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, -lean.rotation.z));
        rider.quaternion.setFromEuler(new THREE.Euler(fling.turn, fling.yaw, fling.roll, 'YXZ')).premultiply(undo);
        rider.position.set(fling.x, fling.y, fling.z).applyQuaternion(undo).sub(new THREE.Vector3(0, 1.05, -0.2).applyQuaternion(rider.quaternion));
      }
      const px = 0, py = hip[0] - bob * 0.7 + crouch * 0.06 - (crouch > 1.05 ? (crouch - 1) * 0.35 : 0) + sup * 0.35, pz = hip[1] - crouch * 0.1 - sup * 0.45, tilt = fit.tilt + bob * 1.1 + crouch * 0.28 + sup * 0.6 - hands * 0.5;
      torso.position.set(px, py, pz); torso.rotation.x = tilt;
      const sy = py + Math.cos(tilt) * 0.48, sz = pz + Math.sin(tilt) * 0.48;
      skull.position.set(0, sy + 0.2 - crouch * 0.03, sz + 0.13);
      cranks.rotation.x = crank;
      for (const l of side) {
        const a = crank + (l.s > 0 ? Math.PI : 0), fy = bb[1] + Math.cos(a) * 0.165, fz = bb[2] + Math.sin(a) * 0.165;
        l.pedal.position.set(l.s * 0.15, fy, fz);
        const out = kick && Math.sign(kick) === l.s ? Math.sin(Math.min(1, Math.abs(kick)) * Math.PI) : 0;
        A.set(l.s * 0.1, py - 0.02, pz); B.set(l.s * (0.15 + out * 0.65), fy + 0.09 + sup * 0.75 + whip * 0.3 + out * 0.4, fz - sup * 1.15);
        joint(A, B, 0.45, 0.46, knee);
        stretch(l.thigh, A, K); stretch(l.shin, K, B);
        l.shoe.position.copy(B).y -= 0.04;
        A.set(l.s * reach, sy, sz);
        const c = Math.cos(steer * 0.5), q = Math.sin(steer * 0.5);
        B.set(l.s * hand[0] * c + (hand[2] - 0.42) * q, hand[1], 0.42 + (hand[2] - 0.42) * c - l.s * hand[0] * q);
        if (hands) B.lerp(new THREE.Vector3(l.s * 0.62, sy + 0.42, sz), hands);
        elbow.x = l.s * 0.8;
        joint(A, B, 0.3, 0.3, elbow);
        stretch(l.arm, A, K); stretch(l.fore, K, B); l.hand.position.copy(B);
      }
    },
  };
}

export const traffic = {
  taxi: { geo: () => merge([...carBody('#eef0ec', '#eef0ec', { rack: true }), ...as(SKIN.paint, part(box(1.63, 0.1, 2.9), '#2f7f57', 0, 0.74, -0.1)), ...wheels4(0.31, 0.72, 1.16)]), r: 1.75, share: 0.4 },
  hatch: { geo: () => merge([...carBody('#ffffff'), ...wheels4(0.31, 0.72, 1.16)]), r: 1.75, share: 0.22, tint: ['#b7382c', '#5a86a8', '#d9d4c5', '#6f7a6a', '#c98a2b'] },
  jeep: { geo: () => merge([...carBody('#ffffff', '#ffffff', { len: 4.3, wid: 1.8, lift: 0.18, tall: 0.75, rack: true, axle: 1.35, r: 0.4 }), ...wheels4(0.4, 0.8, 1.35), part(cyl(0.38, 0.2, 14), BLACK, 0, 0.95, -2.2, Math.PI / 2)]), r: 2.05, share: 0.16, tint: ['#f0efe8', '#8d9a8e', '#3f5a4b', '#a9a69c'] },
  bike: { geo: () => merge([...bikeBody('#33424f'), ...bikeFork('#33424f'), ...rider('#c9584a', '#f0efe8'), ...wheel(0.36, 0.13, 0, 0.36, 0.86), ...wheel(0.36, 0.13, 0, 0.36, -0.72)]), r: 0.95, share: 0.22 },
};

const limbs = (v, ...parts) => parts.flat().map((g) => { const a = g.attributes.limb.array; a.fill(v); return g; });
/** People move in the vertex shader. `limb` says what a point belongs to: legs 1 and -1, arms 2 and -2, head 3. */
export const personParts = () => {
  const still = (g) => { g.setAttribute('limb', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count), 1)); return g; }, P = (...a) => still(part(...a));
  const hair = '#1c1917', face = '#b27c58', TAU = Math.PI * 2;
  /** A strip of cloth round the body, from angle `a` through `b` (0 is the front). */
  const wrap = (pts, a, b, color, flat = 0.74, n = 8) => P(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), n, a, b).scale(1, 1, flat), color);
  const at = (pts, y) => { for (let i = 1; i < pts.length; i++) if (y <= pts[i][1]) { const [r0, y0] = pts[i - 1], [r1, y1] = pts[i]; return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0); } return pts.at(-1)[0]; };
  const robe = [[0.262, 0.1], [0.245, 0.4], [0.222, 0.7], [0.2, 0.95], [0.2, 1.1], [0.222, 1.27], [0.19, 1.37], [0.11, 1.415]], coat = [[0.25, 0.5], [0.232, 0.72], [0.212, 0.92], [0.212, 1.02], [0.224, 1.27], [0.192, 1.37], [0.11, 1.415]], tunic = [[0.236, 0.56], [0.216, 0.78], [0.196, 0.98], [0.2, 1.12], [0.219, 1.28], [0.188, 1.37], [0.1, 1.42]];
  const out = (pts, by) => pts.map(([x, y]) => [x + by, y]), lapel = (color, w = 0.05) => [P(box(w, 0.44, 0.02), color, 0.045, 1.2, 0.158, 0.05, 0, 0.42), P(box(w, 0.2, 0.02), color, -0.07, 1.32, 0.135, 0.1, 0, -0.5)];
  const knit = ['#8d2f2a', '#e0b13a', '#2d6a4a', '#d8d2c0', '#33568f'];
  return {
    body: merge([P(turned([[0.001, 0.74], [0.172, 0.76], [0.176, 0.92], [0.18, 1.12], [0.208, 1.28], [0.175, 1.37], [0.075, 1.42], [0.001, 1.43]], 10, 0.66), '#ffffff'), P(new THREE.TorusGeometry(0.085, 0.03, 5, 10).rotateX(Math.PI / 2), '#dcdcdc', 0, 1.4, 0), P(box(0.012, 0.6, 0.02), '#9a9a9a', 0, 1.06, 0.122), P(box(0.36, 0.04, 0.25), '#b5b5b5', 0, 0.77, 0),
      ...[-1, 1].flatMap((s) => limbs(s * 2, P(pill(0.06, 0.42, 7), '#ececec', s * 0.228, 1.1, 0, 0, 0, s * 0.07)))]),
    legs: merge([-1, 1].flatMap((s) => limbs(s, P(turned([[0.06, -0.4], [0.075, -0.1], [0.092, 0.22], [0.09, 0.36], [0.001, 0.4]], 8), '#ffffff', s * 0.09, 0.45, 0)))),
    rest: merge([P(pill(0.05, 0.08, 7), face, 0, 1.43, 0), ...limbs(3, P(new THREE.SphereGeometry(0.105, 10, 8).scale(0.92, 1.18, 1), face, 0, 1.565, 0.01), P(new THREE.SphereGeometry(0.02, 5, 4), face, 0, 1.55, 0.115), ...[-1, 1].map((s) => P(new THREE.SphereGeometry(0.014, 5, 4), '#151312', s * 0.037, 1.585, 0.105))),
      ...[-1, 1].flatMap((s) => [...limbs(s, P(pill(0.05, 0.14, 6).rotateX(Math.PI / 2), '#e9e6dc', s * 0.09, 0.05, 0.05)), ...limbs(s * 2, P(new THREE.SphereGeometry(0.05, 7, 5).scale(0.8, 1.3, 1), face, s * 0.25, 0.82, 0))])]),
    skirt: merge([P(turned([[0.25, 0.16], [0.235, 0.4], [0.2, 0.7], [0.185, 0.95], [0.19, 1.12], [0.15, 1.13]], 12, 0.78), '#ffffff'), P(turned([[0.253, 0.16], [0.25, 0.22]], 12, 0.78), '#e8c04a')]),
    bag: merge([P(box(0.24, 0.26, 0.1), '#ffffff', 0.3, 0.56, 0), P(box(0.02, 0.2, 0.03), '#dddddd', 0.27, 0.76, 0)]),
    // Hair and hats turn with the head
    crop: merge(limbs(3, P(new THREE.SphereGeometry(0.118, 12, 7, 0, TAU, 0, 1.75).scale(0.96, 1.08, 1.02), hair, 0, 1.59, -0.022, -0.35))),
    long: merge(limbs(3, P(new THREE.SphereGeometry(0.12, 12, 7, 0, TAU, 0, 1.8).scale(0.98, 1.08, 1.04), hair, 0, 1.59, -0.022, -0.4), P(turned([[0.02, -0.34], [0.075, -0.28], [0.1, -0.1], [0.095, 0.04], [0.001, 0.06]], 9, 0.55), hair, 0, 1.56, -0.075, 0.08))),
    bun: merge(limbs(3, P(new THREE.SphereGeometry(0.118, 12, 7, 0, TAU, 0, 1.75).scale(0.96, 1.05, 1.02), hair, 0, 1.59, -0.022, -0.45), P(new THREE.SphereGeometry(0.056, 9, 7), hair, 0, 1.6, -0.145), P(new THREE.TorusGeometry(0.036, 0.011, 5, 10), '#c8352b', 0, 1.6, -0.115))),
    // Bhutia: the kho, a robe crossed at the front and tied at the waist. Ankle length for women, knee length for men
    kho: merge([P(turned(robe, 14, 0.74), '#ffffff'), P(turned([[0.266, 0.1], [0.262, 0.17]], 14, 0.74), '#cfcfcf'), ...lapel('#d2d2d2'), P(box(0.012, 0.8, 0.02), '#b9b9b9', 0.1, 0.55, 0.166, -0.05)]),
    coat: merge([P(turned(coat, 14, 0.74), '#ffffff'), P(turned([[0.254, 0.5], [0.25, 0.56]], 14, 0.74), '#c4c4c4'), ...lapel('#cdcdcd', 0.06), P(turned([[0.236, 0.84], [0.247, 0.93], [0.226, 1.0]], 14, 0.76), '#e8e8e8')]), // bloused over the belt
    sash: merge([P(turned([[0.209, 0.93], [0.216, 0.96], [0.216, 1.03], [0.207, 1.06]], 14, 0.77), '#ffffff'), P(box(0.05, 0.3, 0.014), '#e4e4e4', -0.12, 0.84, 0.155, -0.06)]),
    // The pangden, the striped apron of married women
    pangden: merge(Array.from({ length: 15 }, (_, k) => { const y = 0.3 + k * 0.045, pts = out(robe, 0.012); return wrap([[at(pts, y), y], [at(pts, y + 0.043), y + 0.043]], -0.72, 1.44, ['#b5302c', '#e6b437', '#2f7d54', '#f0ead8', '#2f5fa3', '#d9702c', '#7d3f86'][(k * 3) % 7], 0.76, 6); })),
    // Nepali: daura suruwal with a waistcoat and a patterned dhaka topi; for women a pharia and cholo with a shawl
    daura: merge([P(turned(tunic, 14, 0.73), '#ffffff'), P(box(0.018, 0.62, 0.02), '#cccccc', 0.05, 1.05, 0.152, 0, 0, 0.12), ...[1.24, 0.98].map((y) => P(box(0.05, 0.012, 0.012), '#aaaaaa', 0.07, y, 0.162))]),
    waistcoat: merge([wrap(out(tunic, 0.012).filter(([, y]) => y > 0.75), 0.34, TAU - 0.68, '#ffffff', 0.75, 14), ...[-1, 1].map((k) => P(box(0.022, 0.5, 0.02), '#dcdcdc', k * 0.073, 1.06, 0.152, 0, 0, k * -0.05))]),
    topi: merge(limbs(3, P(cyl(0.112, 0.1, 14, 0.098).scale(0.95, 1, 1.06), '#efe6d2', 0, 1.685, -0.012, -0.1), P(cyl(0.114, 0.022, 14).scale(0.95, 1, 1.06), '#23211f', 0, 1.645, -0.008, -0.1), ...Array.from({ length: 11 }, (_, k) => { const a = (k / 11) * TAU; return P(box(0.03, 0.03, 0.01).rotateZ(0.785), k % 2 ? '#b5302c' : '#23211f', Math.sin(a) * 0.103, 1.69, Math.cos(a) * 0.115 - 0.012, 0, a); }))),
    shawl: merge([...[-1, 1].map((k) => wrap([[0.236, 1.1], [0.246, 1.24], [0.214, 1.36], [0.12, 1.42]], k > 0 ? 0.5 : TAU - 2.1, 1.6, '#ffffff', 0.78, 7)), wrap([[0.236, 1.02], [0.246, 1.24], [0.214, 1.36], [0.12, 1.42]], 2.0, 2.3, '#e9e9e9', 0.8, 7), P(box(0.13, 0.42, 0.025), '#f4f4f4', 0.15, 1.16, 0.15, -0.05), P(box(0.13, 0.03, 0.028), '#d9a93a', 0.15, 0.97, 0.16, -0.05)]),
    // Lepcha: the dumpra, a striped cloth pinned at one shoulder, and a small woven cap
    dumpra: merge([...Array.from({ length: 24 }, (_, k) => wrap(out(coat, -0.004).filter(([, y]) => y < 1.03), (k / 24) * TAU, TAU / 24 + 0.01, ['#efe8d6', '#efe8d6', '#a63a30', '#efe8d6', '#2c2a2a', '#d9a93a'][k % 6], 0.75, 1)), ...Array.from({ length: 6 }, (_, k) => P(box(0.034, 0.52, 0.022), ['#efe8d6', '#a63a30', '#efe8d6', '#2c2a2a', '#efe8d6', '#d9a93a'][k], -0.04 + k * 0.034, 1.2, 0.166 - Math.abs(k - 2.5) * 0.004, 0.06, 0, -0.32)), ...Array.from({ length: 6 }, (_, k) => P(box(0.034, 0.52, 0.022), ['#efe8d6', '#a63a30', '#efe8d6', '#2c2a2a', '#efe8d6', '#d9a93a'][k], -0.04 + k * 0.034, 1.2, -0.166 + Math.abs(k - 2.5) * 0.004, -0.06, 0, -0.32))]),
    cap: merge(limbs(3, ...knit.map((c, k) => P(cyl(0.113 - k * 0.003, 0.021, 14).scale(0.96, 1, 1.05), c, 0, 1.64 + k * 0.021, -0.012, -0.06)), P(cyl(0.1, 0.01, 14).scale(0.96, 1, 1.05), '#8d2f2a', 0, 1.75, -0.018, -0.06), P(new THREE.SphereGeometry(0.02, 6, 5), '#c8352b', 0, 1.765, -0.018))),
    // Warm things for a hill town
    beanie: merge(limbs(3, P(new THREE.SphereGeometry(0.123, 12, 7, 0, TAU, 0, 1.45).scale(0.96, 1.08, 1.02), '#ffffff', 0, 1.6, -0.016, -0.25), P(new THREE.SphereGeometry(0.026, 7, 5), '#eeeeee', 0, 1.735, -0.05))),
    jacket: merge([P(turned([[0.19, 0.74], [0.198, 0.78], [0.2, 1.1], [0.226, 1.28], [0.192, 1.38], [0.12, 1.43]], 14, 0.74), '#ffffff'), P(box(0.014, 0.62, 0.02), '#555555', 0, 1.08, 0.155), P(new THREE.TorusGeometry(0.105, 0.04, 6, 12).rotateX(Math.PI / 2 - 0.35), '#d8d8d8', 0, 1.4, -0.03), P(turned([[0.194, 0.74], [0.2, 0.8]], 14, 0.75), '#7d7d7d'), ...[0.88, 1.0, 1.12].map((y) => P(turned([[0.2, y - 0.006], [0.204, y], [0.2, y + 0.006]], 14, 0.745), '#bdbdbd'))]),
  };
};
export const walking = dress(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), 'model', (sh) => {
  // aPose: which way the head turns, right arm, left arm, how big the steps are
  sh.vertexShader = 'attribute float limb, stride; attribute vec4 aPose;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    if (limb > 2.5) { float s = sin(aPose.x), c = cos(aPose.x); transformed.xz = vec2(position.x * c + position.z * s, position.z * c - position.x * s); }
    else if (abs(limb) > .5) { bool leg = abs(limb) < 1.5; float hip = leg ? .82 : 1.33, raise = leg ? 0. : limb > 0. ? aPose.y : aPose.z, y = position.y - hip;
      float a = sin(stride) * sign(limb) * aPose.w * (leg ? .5 : -.42 * (1. - min(1., abs(raise)))) + raise;
      transformed.y = hip + y * cos(a) - position.z * sin(a); transformed.z = y * sin(a) + position.z * cos(a); }`);
});

export const props = {
  parapet: () => as(SKIN.concrete, part(taper(1.5, 0.95, 0.34, 0.96, 0.05, 0.05), '#ffffff', 0, 0.27, 0))[0],
  planter: () => merge([...as(SKIN.concrete, part(taper(1.3, 0.6, 1.3, 1.15, -0.08, -0.08), '#d9d3c4', 0, 0.3, 0)), ...as(SKIN.leaf, ...[[0, 0.82, 0, 0.55], [0.34, 0.78, 0.26, 0.36], [-0.33, 0.8, 0.22, 0.38], [0.2, 0.8, -0.34, 0.37], [-0.28, 0.76, -0.3, 0.36]].map(([x, y, z, q], i) => part(new THREE.SphereGeometry(q, 12, 8), ['#50753a', '#5d8340', '#486a35'][i % 3], x, y, z))),
    ...[[0.35, 0.2], [-0.3, 0.3], [0.05, -0.32], [-0.35, -0.2], [0.05, 0.3], [0.3, -0.12], [-0.05, 0.05], [0.18, 0.42]].slice(0, 8).map(([x, z], i) => part(new THREE.SphereGeometry(0.085, 7, 5), ['#c9402f', '#dba92a', '#cc6d92', '#eeeae0'][i % 4], x * 1.1, 1.36 - Math.hypot(x, z) * 0.62, z * 1.1))]),
  bench: () => merge([...as(SKIN.wood, ...[-0.17, 0, 0.17].map((z) => part(box(1.7, 0.05, 0.14), '#7d5434', 0, 0.46, z)), ...[0, 1, 2].map((k) => part(box(1.7, 0.12, 0.04), '#7d5434', 0, 0.62 + k * 0.16, -0.235 - k * 0.02, -0.12))), part(box(0.08, 0.46, 0.45), BLACK, 0.7, 0.23, 0), part(box(0.08, 0.46, 0.45), BLACK, -0.7, 0.23, 0)]),
  stall: (awning = '#d9482f', goods = 0) => merge([...as(SKIN.wood, part(box(2.1, 0.8, 0.95), ['#7d5434', '#41708a', '#6d4630', '#cfc8b6'][goods], 0, 0.45, 0), part(box(2.2, 0.06, 1.1), '#bda983', 0, 0.88, 0)),
    ...[-1, 1].flatMap((s) => [0, 1, 2, 3, 4].map((i) => part(box(0.52, 0.05, 0.98), i % 2 ? '#f7f4ea' : awning, -1.04 + i * 0.52, 2.28, s * 0.44, s * 0.32))), // striped awning
    ...[-1, 1].flatMap((a) => [-1, 1].map((b) => part(cyl(0.03, 2.2, 4), CHROME, a * 1.02, 1.1, b * 0.7))),
    ...[0, 1, 2, 3].flatMap((k) => [...as(SKIN.wood, part(box(0.48, 0.1, 0.8), '#a58a62', -0.78 + k * 0.52, 0.95, 0.02, 0.12)), ...Array.from({ length: 9 }, (_, i) => part(new THREE.SphereGeometry(0.085, 5, 3), [['#b83a2c', '#cf8d2c', '#7f9c45', '#c7b03a'], ['#cc6d92', '#dba92a', '#80549f', '#eeeae0'], ['#a86b36', '#d9cdb0', '#8f3f2c', '#b98f4a'], ['#ae2c22', '#31578f', '#d0a62a', '#3f7f56']][goods][k], -0.93 + k * 0.52 + (i % 3) * 0.15, 1.03, -0.24 + ((i / 3) | 0) * 0.25))])]),
  pole: () => merge([part(cyl(0.07, 5.2, 6), '#3a4a45', 0, 2.6, 0), part(box(0.06, 0.06, 1.3), '#3a4a45', 0, 5.15, 0.6)]),
  // The ornate double lamps down the middle of MG Marg
  lantern: () => merge([part(cyl(0.3, 0.5, 8, 0.2), '#1d2320', 0, 0.25, 0), part(cyl(0.075, 4.4, 8, 0.055), '#1d2320', 0, 2.4, 0), ...[1.1, 3.2, 4.4].map((y) => part(new THREE.SphereGeometry(0.11, 8, 6), '#b8923a', 0, y, 0)), ...[-1, 1].flatMap((s) => [part(new THREE.TorusGeometry(0.36, 0.028, 5, 12, Math.PI), '#1d2320', s * 0.42, 4.42, 0), part(new THREE.TorusGeometry(0.16, 0.02, 5, 10), '#b8923a', s * 0.3, 4.36, 0), part(cyl(0.3, 0.24, 10, 0.1), '#1d2320', s * 0.78, 4.24, 0), part(cyl(0.32, 0.05, 10), '#b8923a', s * 0.78, 4.12, 0)]), part(new THREE.ConeGeometry(0.09, 0.4, 8), '#b8923a', 0, 4.75, 0)]),
  treebox: () => merge([...as(SKIN.slab, part(box(2.1, 0.75, 2.1), '#8c8a84', 0, 0.36, 0), part(box(2.3, 0.1, 2.3), '#6d6a64', 0, 0.76, 0)), ...as(SKIN.leaf, ...Array.from({ length: 10 }, (_, i) => part(new THREE.SphereGeometry(0.24, 7, 5), i % 2 ? '#4f7a3a' : '#668c44', Math.cos(i * 0.63) * 0.78, 0.92, Math.sin(i * 0.63) * 0.78)))]),
  /** A folding table under a big beach umbrella. */
  umbrella: (a = '#d23b34', b = '#f4f1e8') => merge([part(cyl(0.03, 2.3, 5), CHROME, 0, 1.15, 0), ...Array.from({ length: 8 }, (_, i) => part(new THREE.ConeGeometry(1.35, 0.55, 1, 1, true, (i * Math.PI) / 4, Math.PI / 4), i % 2 ? b : a, 0, 2.3, 0)), ...as(SKIN.wood, part(box(1.5, 0.06, 0.8), '#8d6a45', 0, 0.78, 0.2)), ...[-0.65, 0.65].flatMap((x) => [-0.1, 0.5].map((z) => part(cyl(0.025, 0.76, 4), '#5a4630', x, 0.38, z))), ...Array.from({ length: 12 }, (_, i) => part(box(0.16, 0.1, 0.13), ['#c9402f', '#2f62ad', '#dba92a', '#80549f', '#3c8a4a'][i % 5], -0.6 + (i % 6) * 0.24, 0.86, 0.05 + ((i / 6) | 0) * 0.28))]),
  tank: () => part(turned([[0.55, 0], [0.56, 0.92], [0.24, 1.14], [0.2, 1.3], [0.001, 1.32]], 14), '#26282a'),
  darchog: () => merge([part(cyl(0.05, 6.5, 5), '#7a5a3c', 0, 3.25, 0), ...['#2f62ad', '#f5f3ea', '#c8352b', '#3c8a4a', '#edbd2d'].map((c, i) => part(box(0.02, 1.08, 0.5), c, 0, 5.8 - i * 1.1, 0.28))]),
  gondola: () => merge([...as(SKIN.paint, part(taper(1.9, 1.1, 3, 0.95, 0.1, 0.1), '#c2382b', 0, -2.9, 0)), part(taper(1.84, 0.9, 2.9, 0.92, 0.12, 0.12), GLASS, 0, -1.95, 0), part(box(1.7, 0.14, 2.7), '#f7f4ea', 0, -1.45, 0), part(box(0.12, 1.5, 0.12), BLACK, 0, -0.7, 0)]),
};
