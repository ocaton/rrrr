// The places people know, modelled by hand, each with something to learn when you ride up.
import * as THREE from 'three';
import { addSolid, buildings, cable, ground, insideBuilding, nearestStreet, surface, verts } from './map.js';
import { merge, paintwork, part } from './models.js';

// Sources for these facts are listed in the README.
export const LANDMARKS = [
  { id: 'mg', name: 'MG Marg', x: -181, z: -150, r: 26, fact: 'Gangtok’s main street is closed to traffic and kept free of litter and spitting. Buildings along it are painted green, after the state’s green initiative.' },
  { id: 'enchey', name: 'Enchey Monastery', x: 478, z: -829, r: 42, fact: 'Enchey means “the solitary temple”. Local belief says the site was blessed by Lama Drupthob Karpo, a tantric master known for his power of flying.' },
  { id: 'tsuk', name: 'Tsuklakhang', x: 48, z: 253, r: 40, fact: 'The royal chapel of the Chogyals, the kings of Sikkim. They were crowned and married here.' },
  { id: 'lal', name: 'Lal Bazaar', x: -300, z: 270, r: 42, fact: 'The market dates from 1956. Sunday is haat day, when farmers bring in their produce. In 2016 Sikkim became India’s first fully organic state.' },
  { id: 'ropeway', name: 'Gangtok Ropeway', x: -71, z: 528, r: 34, fact: 'Cable cars have run since 2003 between Deorali, Namnang and Tashiling, about a kilometre in all. You ride standing up.' },
  { id: 'paljor', name: 'Paljor Stadium', x: -222, z: -636, r: 85, fact: 'It is popularly known as the Polo Ground, because Sikkim’s royal family and the British played polo here. These days it is home to football.' },
  { id: 'chorten', name: 'Do Drul Chorten', x: -884, z: 1386, r: 34, fact: 'Trulshik Rinpoche built this gold-topped stupa in 1945. Around it stand 108 prayer wheels, each carrying the mantra Om mani padme hum.' },
  { id: 'nit', name: 'Institute of Tibetology', x: -936, z: 1412, r: 30, fact: 'The Dalai Lama laid the foundation stone in February 1957, and Jawaharlal Nehru opened the institute in October 1958.' },
  { id: 'flower', name: 'Flower Exhibition Centre', x: 201, z: -356, r: 34, fact: 'A greenhouse just below Ridge Park. Sikkim has more than 450 species of orchid.' },
  { id: 'assembly', name: 'Legislative Assembly', x: -238, z: 606, r: 45, fact: 'Sikkim was a kingdom until 1975, when it joined India as the 22nd state. Its assembly has 32 seats.' },
  { id: 'friends', name: 'Four Harmonious Friends', x: -243, z: 328, r: 22, fact: 'An elephant, a monkey, a rabbit and a bird reach fruit by standing on each other. The Buddhist tale is about respect and working together.' },
  { id: 'kangch', name: 'Kangchenjunga view', x: 662, z: -774, r: 40, fact: 'Look north-west. At 8,586 m it is the world’s third highest mountain. The national park around it became India’s first mixed World Heritage Site in 2016.' },
];

const col = (c) => new THREE.Color(c), box = (w, h, d) => new THREE.BoxGeometry(w, h, d), cyl = (r, h, n = 10, r2 = r) => new THREE.CylinderGeometry(r2, r, h, n), ball = (r, d = 1) => new THREE.IcosahedronGeometry(r, d);
const GOLD = '#dda92f', WHITE = '#f7f3e8', RED = '#9c2f24';
const street = (x, z) => nearestStreet(x, z);

const signs = [];
export function buildLandmarks(group) {
  const add = (parts, x, y, z, yaw = 0, s = 1) => {
    const m = new THREE.Mesh(merge(parts), paintwork);
    m.position.set(x, y, z); m.rotation.y = yaw; m.scale.setScalar(s);
    m.castShadow = m.receiveShadow = true;
    group.add(m);
    return m;
  };
  const many = (geo, list, color) => {
    const m = new THREE.InstancedMesh(geo, paintwork, list.length), o = new THREE.Object3D();
    list.forEach((p, i) => { o.position.set(p[0], p[1], p[2]); o.rotation.y = p[3] ?? 0; o.scale.set(p[4] ?? 1, p[5] ?? 1, p[6] ?? 1); o.updateMatrix(); m.setMatrixAt(i, o.matrix); if (color) m.setColorAt(i, color(i)); });
    m.castShadow = m.receiveShadow = true;
    m.computeBoundingSphere();
    group.add(m);
    return m;
  };
  const highest = (x, z, r) => { let h = -1e9; for (let a = 0; a < 8; a++) h = Math.max(h, ground(x + Math.cos(a * 0.785) * r, z + Math.sin(a * 0.785) * r)); return h; };

  // MG Marg: Gandhi in bronze with his staff, and the tall national flag
  for (const [x, z] of [[-181, -154], [-193, -29]]) {
    const y = surface(x, z, street(x, z).y + 1).h;
    add([...['#cfc9ba', '#ded8c8'].flatMap((c, i) => [part(box(3 - i * 0.9, 0.35, 3 - i * 0.9), c, 0, 0.17 + i * 0.35, 0)]), part(box(1.3, 1.5, 1.3), '#6e2f26', 0, 1.4, 0), part(box(1.5, 0.14, 1.5), '#ded8c8', 0, 2.2, 0),
      part(cyl(0.42, 1.25, 9, 0.3), '#7a5a34', 0, 2.95, 0), part(cyl(0.32, 0.75, 9, 0.26), '#8a6a3c', 0, 3.8, 0.04, 0.12), part(ball(0.21), '#8a6a3c', 0, 4.36, 0.1), part(box(0.12, 0.7, 0.14), '#8a6a3c', 0.36, 3.65, 0.2, -0.6), part(box(0.12, 0.7, 0.14), '#8a6a3c', -0.34, 3.7, 0.05, 0, 0, -0.15),
      part(cyl(0.03, 2.5, 5), '#4d3a20', 0.45, 3.35, 0.45), part(box(0.06, 0.22, 0.03), '#8a6a3c', 0, 4.36, 0.31), part(new THREE.TorusGeometry(0.055, 0.012, 4, 10), '#2a2016', 0.075, 4.4, 0.3), part(new THREE.TorusGeometry(0.055, 0.012, 4, 10), '#2a2016', -0.075, 4.4, 0.3)], x, y - 0.05, z, street(x, z).yaw + Math.PI);
    addSolid(x, z, 1.6, y, y + 4.5, 4, Math.PI / 4);
  }
  {
    const x = -177, z = -178, y = surface(x, z, street(x, z).y + 1).h;
    add([part(cyl(0.14, 20, 8, 0.08), '#d8dadb', 0, 10, 0), part(ball(0.2), GOLD, 0, 20.1, 0), ...['#ff9a33', '#ffffff', '#138808'].map((c, i) => part(box(0.05, 1.1, 4.8), c, 0, 19 - i * 1.1, 2.5)), part(cyl(0.42, 0.07, 16), '#0a2a80', 0, 17.9, 2.5, 0, 0, Math.PI / 2), part(cyl(0.33, 0.09, 16), '#ffffff', 0, 17.9, 2.5, 0, 0, Math.PI / 2), part(cyl(0.08, 0.11, 8), '#0a2a80', 0, 17.9, 2.5, 0, 0, Math.PI / 2)], x, y, z, 0.6);
  }

  // Do Drul Chorten: stepped base, white dome, gold spire and its ring of prayer wheels
  const stupa = (x, z, s, wheels) => {
    const y = highest(x, z, wheels ? 9 : 2 * s);
    add([part(cyl(9.4 / s, 5, 24), '#c9c0ae', 0, -2.5, 0), ...[[6.2, 0.9], [5.2, 0.9], [4.3, 0.9]].map(([w, h], i) => part(box(w, h, w), i % 2 ? '#efe9da' : WHITE, 0, 0.45 + i * 0.9, 0)), part(cyl(2, 0.5, 20), GOLD, 0, 2.95, 0), part(new THREE.SphereGeometry(2.2, 20, 12, 0, 7, 0, 1.75), WHITE, 0, 4.4, 0),
      part(box(1.5, 0.9, 1.5), GOLD, 0, 6.8, 0), part(box(1.7, 0.16, 1.7), RED, 0, 7.3, 0), part(cyl(0.62, 3, 12, 0.14), GOLD, 0, 8.8, 0), part(cyl(0.75, 0.16, 12), GOLD, 0, 10.35, 0), part(ball(0.28), GOLD, 0, 10.7, 0), ...[0, 1, 2, 3].map((k) => part(box(0.7, 0.9, 0.1), '#2f62ad', Math.sin(k * 1.571) * 2.18, 4.5, Math.cos(k * 1.571) * 2.18, 0, k * 1.571))], x, y, z, 0.3, s);
    addSolid(x, z, 3.6 * s, y - 4, y + 9 * s, 4, 0.3);
    if (!wheels) return;
    const ring = Array.from({ length: 108 }, (_, i) => { const a = ((i + 5) / 118) * Math.PI * 2; return [x + Math.cos(a) * 8.6, y + 1.05, z + Math.sin(a) * 8.6, -a]; });
    many(merge([part(cyl(0.17, 0.62, 10), '#c9952b'), part(cyl(0.18, 0.1, 10), RED, 0, 0.2, 0), part(cyl(0.18, 0.1, 10), RED, 0, -0.2, 0)]), ring);
    many(merge([part(box(0.5, 0.7, 0.5), WHITE, 0, -0.7, 0), part(box(0.75, 0.1, 0.56), '#2f7f57', 0, 0.52, 0)]), ring);
  };
  stupa(-884, 1386, 1, true);
  stupa(500, -883, 0.42, false);

  // Four harmonious friends
  for (const [x, z] of [[-243, 328], [183, -329]]) {
    const y = ground(x, z);
    add([part(cyl(1.6, 2.6, 10), '#cfc9ba', 0, -0.9, 0), part(box(1.1, 1, 1.9), '#e8e6e0', 0, 1.35, 0), ...[-1, 1].flatMap((a) => [-1, 1].map((b) => part(cyl(0.17, 0.75, 6), '#d9d6cd', a * 0.35, 0.72, b * 0.65))), part(ball(0.52), '#e8e6e0', 0, 1.7, 1.15), part(cyl(0.1, 0.95, 6), '#d9d6cd', 0, 1.15, 1.6, 0.25), ...[-1, 1].map((a) => part(box(0.08, 0.6, 0.45), '#d9d6cd', a * 0.5, 1.75, 1, 0, a * 0.5)), part(box(1.14, 0.1, 1.1), '#b3271e', 0, 1.88, -0.1),
      part(box(0.5, 0.65, 0.4), '#8a5a34', 0, 2.25, -0.1), part(ball(0.25), '#a06b3e', 0, 2.75, 0), part(box(0.3, 0.34, 0.45), '#f4f1e8', 0, 3.1, -0.05), part(ball(0.17), '#f4f1e8', 0, 3.38, 0.12), ...[-1, 1].map((a) => part(box(0.06, 0.3, 0.04), '#f4f1e8', a * 0.08, 3.6, 0.08)), part(ball(0.15), '#2f8f6a', 0, 3.72, -0.1), part(box(0.05, 0.05, 0.45), '#3f6fae', 0, 3.75, -0.35), part(new THREE.ConeGeometry(0.04, 0.14, 5), GOLD, 0, 3.74, 0.1, Math.PI / 2)], x, y, z, 1);
    addSolid(x, z, 1.4, y - 2, y + 4);
  }

  // Paljor Stadium: terraces that climb away from the pitch, goals, lines and floodlights
  {
    const cx = -237, cz = -637, rows = [], white = [], stands = buildings.filter((b) => b.t === 'stadium' || b.t === 'grandstand' || (Math.hypot(b.cx - cx, b.cz - cz) < 75 && b.area > 700));
    for (const b of stands) {
      b.terrace = true;
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
      for (let i = 0; i < b.p.length; i += 2) { x0 = Math.min(x0, b.p[i]); x1 = Math.max(x1, b.p[i]); z0 = Math.min(z0, b.p[i + 1]); z1 = Math.max(z1, b.p[i + 1]); }
      const cells = [];
      for (let x = x0; x < x1; x += 1.6) for (let z = z0; z < z1; z += 1.6) if (insideBuilding(b, x, z)) cells.push([x, z, Math.max(Math.abs(x - cx) * 1.5, Math.abs(z - cz))]);
      const low = Math.min(...cells.map((c) => c[2])), base = b.lo - 3;
      for (const [x, z, d] of cells) { const h = Math.floor((d - low) / 2.2) * 0.62 + 1.2 + (b.hi - base) * 0.35; rows.push([x, base + h / 2, z, 0, 1.62, h, 1.62, Math.floor((d - low) / 2.2)]); }
    }
    const seat = ['#2f7f57', '#e9e4d6', '#f0b323', '#e9e4d6'].map(col);
    if (rows.length) many(part(box(1, 1, 1), '#ffffff'), rows, (i) => seat[rows[i][7] % 4]);
    const y = ground(cx, cz) + 0.17, line = (x, z, w, d) => white.push([cx + x, y, cz + z, 0, w, 1, d]);
    line(0, 0, 44, 0.16); for (const s of [-1, 1]) { line(s * 22, 0, 0.16, 74); line(0, s * 37, 44, 0.16); line(0, s * 27, 22, 0.16); line(s * 11, 0, 0, 0); for (const e of [-1, 1]) line(e * 11, s * 32, 0.16, 10); }
    many(part(box(1, 0.03, 1), '#ffffff'), white.filter((w) => w[4]));
    for (const s of [-1, 1]) add([part(cyl(0.07, 2.44, 6), '#fff', -3.6, 1.22, 0), part(cyl(0.07, 2.44, 6), '#fff', 3.6, 1.22, 0), part(box(7.3, 0.12, 0.12), '#fff', 0, 2.44, 0), part(box(7.2, 0.05, 0.05), '#ddd', 0, 0.1, s * 1.6), part(box(0.05, 0.05, 2.6), '#ddd', 3.6, 1.2, s * 0.8, -s * 0.95), part(box(0.05, 0.05, 2.6), '#ddd', -3.6, 1.2, s * 0.8, -s * 0.95)], cx, y, cz + s * 37);
    for (const [x, z] of [[-29, -46], [29, -46], [-29, 46], [29, 46]]) add([part(cyl(0.45, 26, 6, 0.25), '#aab2b0', 0, 13, 0), part(box(4, 2.4, 0.3), '#e9eef0', 0, 26, 0)], cx + x, ground(cx + x, cz + z) - 1, cz + z, Math.atan2(-x, -z));
  }

  // The flower house: a glass vault with beds of colour round it
  {
    const b = buildings.find((q) => q.n === 'Flower Exhibition Centre'), beds = [];
    if (b) for (let i = 0; i < b.p.length; i += 2) {
      const j = (i + 2) % b.p.length, dx = b.p[j] - b.p[i], dz = b.p[j + 1] - b.p[i + 1], len = Math.hypot(dx, dz);
      for (let s = 0.8; s < len; s += 0.9) { const x = b.p[i] + (dx * s) / len - (dz / len) * 1, z = b.p[i + 1] + (dz * s) / len + (dx / len) * 1; beds.push([x, ground(x, z) + 0.3, z, s, 1, 0.8, 1]); }
    }
    const petals = ['#e2473b', '#f3c02e', '#e87ca6', '#ffffff', '#8e5bb5'].map(col);
    if (beds.length) many(part(ball(0.42, 0), '#ffffff'), beds, (i) => petals[(i * 7) % 5]);
  }

  // Ropeway stations
  const c = cable[0].map(([x, z]) => [x, z]), dir = Math.atan2(c.at(-1)[0] - c[0][0], c.at(-1)[1] - c[0][1]);
  const top = cable[0].reduce((m, p) => (Math.hypot(p[0] + 71, p[1] - 528) < Math.hypot(m[0] + 71, m[1] - 528) ? p : m));
  for (const [name, x, z] of [['Deorali', -750, 1177], ['Namnang', -230, 671], ['Tashiling', ...top]]) {
    const y = highest(x, z, 5);
    add([part(box(11, 0.6, 15), '#cfc9ba', 0, 5.4, 0), ...[-1, 1].flatMap((a) => [-1, 0, 1].map((b) => part(box(0.7, 24, 0.7), '#b9b2a4', a * 4.8, 0, b * 6.6))), part(box(0.3, 1.1, 15), '#2f7f57', 5.4, 6.2, 0), part(box(0.3, 1.1, 15), '#2f7f57', -5.4, 6.2, 0), part(box(12.6, 0.4, 16.6), '#2f7f57', 0, 12.2, 0), part(box(9, 1.2, 13), '#3b9167', 0, 13, 0), part(box(5, 0.9, 9), GOLD, 0, 14, 0)], x, y, z, dir);
    signs.push([`Ropeway · ${name}`, x, z]);
  }
}
/** Name boards beside the road, so you know where you have arrived. */
export function buildBoards(group) {
  const list = [...LANDMARKS.filter((l) => l.id !== 'ropeway').map((l) => [l.name, l.x, l.z]), ...signs], W = 1024, H = 160, c = document.createElement('canvas');
  c.width = W; c.height = H * list.length;
  const g = c.getContext('2d'), pos = [], uv = [], legs = [];
  g.textAlign = 'center'; g.textBaseline = 'middle';
  list.forEach(([name, lx, lz], i) => {
    g.fillStyle = '#12603f'; g.fillRect(0, i * H, W, H); g.strokeStyle = '#fff'; g.lineWidth = 7; g.strokeRect(12, i * H + 12, W - 24, H - 24);
    g.fillStyle = '#fff'; g.font = '800 88px "Overpass Variable", sans-serif'; g.fillText(name, W / 2, i * H + H / 2 + 8, W - 70);
    const s = street(lx, lz), side = Math.cos(s.yaw) * (lx - s.x) - Math.sin(s.yaw) * (lz - s.z) > 0 ? 1 : -1, off = verts[s.i][3] / 2 + 0.7, x = s.x + Math.cos(s.yaw) * off * side, z = s.z - Math.sin(s.yaw) * off * side, y = s.y + 2.5;
    const ex = Math.cos(s.yaw), ez = -Math.sin(s.yaw), hw = 2.4, hh = 0.75, v1 = 1 - i / list.length, v0 = 1 - (i + 1) / list.length;
    for (const f of [1, -1]) { // readable from both sides
      const q = (a, b) => [x + ex * a * f + Math.sin(s.yaw) * 0.05 * f, y + b, z + ez * a * f + Math.cos(s.yaw) * 0.05 * f];
      pos.push(...q(-hw, 0), ...q(hw, 0), ...q(hw, hh), ...q(-hw, 0), ...q(hw, hh), ...q(-hw, hh)); uv.push(0, v0, 1, v0, 1, v1, 0, v0, 1, v1, 0, v1);
    }
    for (const a of [-1, 1]) legs.push(part(cyl(0.06, 4.2, 6), '#5a605d', x + ex * a * 1.9, y - 1.3, z + ez * a * 1.9));
  });
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.computeVertexNormals();
  const mat = new THREE.MeshLambertMaterial({ map, emissiveMap: map, emissive: '#fff', emissiveIntensity: 0.15 });
  group.add(new THREE.Mesh(geo, mat), new THREE.Mesh(merge(legs), paintwork));
}
