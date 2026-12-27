// The radar in the corner and the full map you can open.
import { FOOT, bounds, buildings, cable, flats, grid, parks, verts, ways } from './map.js';
import { runs } from './roofs.js';
import { LANDMARKS } from './landmarks.js';
import { RACES } from './race.js';

const K = matchMedia('(pointer: coarse)').matches ? 0.6 : 0.85, sheet = document.createElement('canvas');
sheet.width = (bounds.x1 - bounds.x0) * K; sheet.height = (bounds.z1 - bounds.z0) * K;
{
  const g = sheet.getContext('2d'), X = (x) => (x - bounds.x0) * K, Z = (z) => (z - bounds.z0) * K;
  const area = (p) => { g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(X(p[i]), Z(p[i + 1])); g.fill(); };
  g.fillStyle = '#3c4a3f'; g.fillRect(0, 0, sheet.width, sheet.height);
  { // hill shading, lit from the north-west
    const small = document.createElement('canvas'), { nx, nz, h, cell } = grid; small.width = nx; small.height = nz;
    const s = small.getContext('2d'), im = s.createImageData(nx, nz);
    for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) { const k = j * nx + i, l = ((h[k + 1] - h[k - 1]) + (h[k + nx] - h[k - nx])) / (cell * 4), o = k * 4; im.data[o] = im.data[o + 1] = im.data[o + 2] = l < 0 ? 0 : 255; im.data[o + 3] = Math.min(90, Math.abs(l) * 95); }
    s.putImageData(im, 0, 0); g.imageSmoothingEnabled = true; g.drawImage(small, 0, 0, sheet.width, sheet.height);
  }
  g.fillStyle = '#4b6b49'; for (const p of parks) area(p);
  g.fillStyle = '#5a8a52'; for (const f of flats) area(f.p);
  g.fillStyle = '#59615b'; for (const b of buildings) { if (b.n) g.fillStyle = '#9a8f6d'; area(b.p); g.fillStyle = '#59615b'; }
  g.lineCap = g.lineJoin = 'round';
  const draw = (w, color, width, dash = []) => { g.strokeStyle = color; g.lineWidth = width * K; g.setLineDash(dash); g.beginPath(); for (const i of w.v) g.lineTo(X(verts[i][0]), Z(verts[i][1])); g.stroke(); };
  const roads = ways.filter((w) => !FOOT.has(w.k));
  for (const w of roads) draw(w, '#20261f', (w.k === 'service' ? 5 : 8) + 2.5);
  for (const w of roads) draw(w, w.k === 'pedestrian' ? '#e8b48c' : ['trunk', 'primary'].includes(w.k) ? '#f0ead6' : '#c4c6bd', w.k === 'service' ? 5 : 8);
  for (const w of ways) if (FOOT.has(w.k)) { draw(w, '#20261f', 4.5); draw(w, w.k === 'steps' ? '#8fd3ff' : w.k === 'trail' ? '#ff9f43' : '#d9c79a', 2.8, w.k === 'steps' ? [3, 4] : w.k === 'trail' ? [6, 5] : []); }
  g.setLineDash([]);
  for (const [c, l] of [['#20261f', 5.5], ['#ff7fbf', 3.2]]) for (const r of runs) { g.strokeStyle = c; g.lineWidth = l * K; g.beginPath(); for (const p of r.line) g.lineTo(X(p.x), Z(p.z)); g.stroke(); }
  g.setLineDash([12, 8]); g.strokeStyle = '#e2564a'; g.lineWidth = 2;
  for (const c of cable) { g.beginPath(); for (const p of c) g.lineTo(X(p[0]), Z(p[1])); g.stroke(); }
}

function blip(g, x, y, kind, r) {
  g.save(); g.translate(x, y); g.lineWidth = r * 0.28; g.strokeStyle = '#111';
  g.beginPath();
  if (kind === 'race') { g.arc(0, 0, r, 0, 7); g.fillStyle = '#e2392b'; g.fill(); g.stroke(); g.fillStyle = '#fff'; g.fillRect(-r * 0.42, -r * 0.55, r * 0.16, r * 1.1); g.beginPath(); g.moveTo(-r * 0.26, -r * 0.55); g.lineTo(r * 0.55, -r * 0.2); g.lineTo(-r * 0.26, r * 0.15); g.fill(); }
  else if (kind === 'gate') { g.arc(0, 0, r, 0, 7); g.fillStyle = '#ffd02e'; g.fill(); g.stroke(); }
  else if (kind === 'rival') { g.arc(0, 0, r * 0.62, 0, 7); g.fillStyle = '#ff7a5c'; g.fill(); g.stroke(); }
  else { g.rotate(Math.PI / 4); g.rect(-r * 0.68, -r * 0.68, r * 1.36, r * 1.36); g.fillStyle = kind === 'found' ? '#7fd08a' : '#fff'; g.fill(); g.stroke(); }
  g.restore();
}
function route(g, pts, X, Z, width) {
  for (const [c, w] of [['#4a3300', width * 1.5], ['#ffd02e', width]]) { g.strokeStyle = c; g.lineWidth = w; g.lineJoin = g.lineCap = 'round'; g.beginPath(); for (const p of pts) g.lineTo(X(p.x), Z(p.z)); g.stroke(); }
}
function rider(g, x, y, a, r) {
  g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = '#fff'; g.strokeStyle = '#111'; g.lineWidth = r * 0.28; g.lineJoin = 'round';
  g.beginPath(); g.moveTo(0, -r * 1.25); g.lineTo(r * 0.9, r); g.lineTo(0, r * 0.5); g.lineTo(-r * 0.9, r); g.closePath(); g.stroke(); g.fill(); g.restore();
}

const radar = document.querySelector('#radar'), rg = radar.getContext('2d');
let zoom = 1.7;
export function drawRadar(player, racing, traffic, found, dt) {
  const W = radar.width, H = radar.height, cx = W / 2, cy = H * 0.64, { x, z } = player.pos;
  zoom += (1.95 - Math.min(0.75, player.speed * 0.045) - zoom) * Math.min(1, dt * 1.5);
  const a = Math.PI + player.yaw, c = Math.cos(a), s = Math.sin(a), k = zoom * (W / 460);
  rg.setTransform(1, 0, 0, 1, 0, 0);
  rg.fillStyle = '#2c372f'; rg.fillRect(0, 0, W, H);
  rg.save(); rg.translate(cx, cy); rg.rotate(a); rg.scale(k / K, k / K);
  rg.drawImage(sheet, (bounds.x0 - x) * K, (bounds.z0 - z) * K);
  if (racing.race && !racing.over) route(rg, racing.path.map((i) => ({ x: verts[i][0], z: verts[i][1] })), (v) => (v - x) * K, (v) => (v - z) * K, 6);
  rg.fillStyle = '#8fb6d6';
  for (const t of traffic.cars) if (Math.abs(t.x - x) < 200 && Math.abs(t.z - z) < 200) { rg.beginPath(); rg.arc((t.x - x) * K, (t.z - z) * K, 3.4, 0, 7); rg.fill(); }
  rg.restore();
  const put = (bx, bz, kind, r, clampIt) => {
    const dx = (bx - x) * k, dz = (bz - z) * k;
    let px = cx + dx * c - dz * s, py = cy + dx * s + dz * c;
    const m = r + 5, out = px < m || py < m || px > W - m || py > H - m;
    if (out && !clampIt) return;
    if (out) { const ux = px - cx, uy = py - cy, t = Math.min(ux > 0 ? (W - m - cx) / ux : ux < 0 ? (m - cx) / ux : 9, uy > 0 ? (H - m - cy) / uy : uy < 0 ? (m - cy) / uy : 9); px = cx + ux * t; py = cy + uy * t; }
    if (kind === 'N') { rg.font = '800 26px "Overpass Variable", sans-serif'; rg.textAlign = 'center'; rg.textBaseline = 'middle'; rg.lineWidth = 6; rg.strokeStyle = '#111'; rg.lineJoin = 'round'; rg.strokeText('N', px, py); rg.fillStyle = '#fff'; rg.fillText('N', px, py); } else blip(rg, px, py, kind, r);
  };
  for (const l of LANDMARKS) put(l.x, l.z, found.has(l.id) ? 'found' : 'place', 11, !racing.race && Math.hypot(l.x - x, l.z - z) < 450);
  if (!racing.race) for (const r of RACES) put(r.pts[0].x, r.pts[0].z, 'race', 13, Math.hypot(r.pts[0].x - x, r.pts[0].z - z) < 700);
  else {
    for (const r of racing.crew) put(r.m.root.position.x, r.m.root.position.z, 'rival', 11, false);
    if (!racing.over) { const g = verts[racing.race.legs[racing.leg].to]; put(g[0], g[1], 'gate', 12, true); }
  }
  put(x, z - 5000, 'N', 13, true);
  rider(rg, cx, cy, 0, 14);
}

/** The big map. `look` is what it shows: { x, z, zoom }, where zoom 1 fits the width and anything smaller shows more.
 * Returns a function that turns a tap into map metres. */
export function drawAtlas(canvas, player, racing, found, look, preview) {
  const box = canvas.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio), g = canvas.getContext('2d');
  canvas.width = box.width * dpr; canvas.height = box.height * dpr;
  const wide = bounds.x1 - bounds.x0, tall = bounds.z1 - bounds.z0, whole = Math.min(canvas.width / wide, canvas.height / tall);
  let k = Math.max(canvas.width / wide, whole) * look.zoom, { x: mx, z: mz } = look;
  if (preview) { // fit the race
    const xs = preview.pts.map((p) => p.x), zs = preview.pts.map((p) => p.z), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
    k = Math.min((canvas.width / wide) * 1.6, canvas.width / (x1 - x0 + 300), canvas.height / (z1 - z0 + 300)); mx = (x0 + x1) / 2; mz = (z0 + z1) / 2;
  }
  k = Math.max(k, whole);
  // Keep the sheet filling the panel, or centred where it is smaller
  const place = (at, lo, size, room) => (size * k <= room ? (room - size * k) / 2 : Math.min(0, Math.max(room - size * k, room / 2 - (at - lo) * k)));
  const ox = place(mx, bounds.x0, wide, canvas.width), oz = place(mz, bounds.z0, tall, canvas.height);
  if (!preview) { look.x = (canvas.width / 2 - ox) / k + bounds.x0; look.z = (canvas.height / 2 - oz) / k + bounds.z0; look.k = k / dpr; look.least = whole / Math.max(canvas.width / wide, whole); }
  const X = (x) => ox + (x - bounds.x0) * k, Z = (z) => oz + (z - bounds.z0) * k;
  g.imageSmoothingQuality = 'high';
  g.drawImage(sheet, ox, oz, (bounds.x1 - bounds.x0) * k, (bounds.z1 - bounds.z0) * k);
  const shown = preview ?? racing.race;
  if (shown) route(g, shown.pts, X, Z, 3.5 * dpr);
  for (const l of LANDMARKS) blip(g, X(l.x), Z(l.z), found.has(l.id) ? 'found' : 'place', 6.5 * dpr);
  for (const r of RACES) blip(g, X(r.pts[0].x), Z(r.pts[0].z), 'race', 7.5 * dpr);
  if (k / dpr > 0.24) { // names, once there is room for them, skipping any that would overlap
    const used = [];
    g.font = `750 ${13 * dpr}px "Overpass Variable", sans-serif`; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = 4 * dpr; g.strokeStyle = 'rgba(20,28,22,.85)'; g.fillStyle = '#fff'; g.textAlign = 'left';
    for (const l of LANDMARKS) {
      const x = X(l.x) + 11 * dpr, y = Z(l.z), w = g.measureText(l.name).width;
      if (used.some((u) => Math.abs(u[1] - y) < 15 * dpr && x < u[0] + u[2] && u[0] < x + w)) continue;
      used.push([x, y, w]); g.strokeText(l.name, x, y + dpr); g.fillText(l.name, x, y + dpr);
    }
  }
  rider(g, X(player.pos.x), Z(player.pos.z), Math.PI - player.yaw, 8 * dpr);
  return (cx, cy) => [((cx - box.left) * dpr - ox) / k + bounds.x0, ((cy - box.top) * dpr - oz) / k + bounds.z0];
}
