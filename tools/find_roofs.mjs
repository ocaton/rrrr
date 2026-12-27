// Lines over the rooftops: up a plank from the street, across from roof to roof, and back down to the street further on.
// Run `node tools/find_roofs.mjs` after rebuilding the map: it writes src/roofs.json, which src/roofs.js puts in place.
// Every line starts and ends on a street. Heights of buildings are not
// on the map, so where it makes a line work a building may be given fewer floors than it would have had (never more,
// and never on MG Marg).
import { readFileSync, writeFileSync } from 'node:fs';
import { data } from '../src/load.js';

const here = (f) => new URL(`../src/${f}`, import.meta.url);
data.raw = JSON.parse(readFileSync(here('map.json'), 'utf8'));
const { FLOOR, FOOT, Squares, buildings, buildingsAt, eachStreet, ground, insideBuilding, nearestWall, verts, ways } = await import('../src/map.js');

const MOST = 90, LONGEST = 8, WIDE = 2.4;
const turn = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
const heading = (a, b) => Math.atan2(b[0] - a[0], b[1] - a[1]);
const usable = (b) => b.roof !== 'holy' && b.roof !== 'hip' && !b.n && b.area > 34 && b.area < 1100;
/** Heights this building could have. */
const levels = (b) => (b.mall ? [b.top] : Array.from({ length: b.floors }, (_, i) => b.hi + (i + 1) * FLOOR));

/** Where the line from a (outside or in) to c crosses the walls of b, nearest to a. */
function crossing(b, a, c, last = false) {
  const p = b.p; let best = last ? -1 : 2;
  for (let i = 0; i < p.length; i += 2) {
    const j = (i + 2) % p.length, ex = p[j] - p[i], ez = p[j + 1] - p[i + 1], dx = c[0] - a[0], dz = c[1] - a[1], det = dx * ez - dz * ex;
    if (Math.abs(det) < 1e-6) continue;
    const t = ((p[i] - a[0]) * ez - (p[i + 1] - a[1]) * ex) / det, u = ((p[i] - a[0]) * dz - (p[i + 1] - a[1]) * dx) / det;
    if (t >= 0 && t <= 1 && u >= 0 && u <= 1 && (last ? t > best : t < best)) best = t;
  }
  return best < 0 || best > 1 ? null : [a[0] + (c[0] - a[0]) * best, a[1] + (c[1] - a[1]) * best];
}
/** Is there room to ride from p to q through the air, at these heights? Streets need headroom for the traffic. */
function clear(p, q, y0, y1, mine, own) {
  const len = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.ceil(len / 1.2)), nx = (q[1] - p[1]) / (len || 1), nz = -(q[0] - p[0]) / (len || 1);
  for (let i = 0; i <= n; i++) {
    const t = i / n, cx = p[0] + (q[0] - p[0]) * t, cz = p[1] + (q[1] - p[1]) * t, y = y0 + (y1 - y0) * t;
    for (const s of [-1.1, 0, 1.1]) {
      const x = cx + nx * s, z = cz + nz * s;
      if (ground(x, z) > y + 0.12) return false;
      for (const b of buildingsAt(x, z)) if (!mine.includes(b) && b.top > y + 0.15 && (insideBuilding(b, x, z) || nearestWall(b, x, z)[0] < 0.5)) return false;
    }
    let ok = true;
    eachStreet(cx, cz, 1.2, (w, h) => { if (own !== undefined && Math.abs(h - own) < 1.2 && Math.abs(h - y) < 1.6) return; if (h > y - (FOOT.has(w.k) ? 2.3 : 3.6) && h < y + 2.6) ok = false; });
    if (!ok) return false;
  }
  return true;
}

/** Points along every street, with the way it runs. */
const points = new Squares(12);
for (const w of ways) {
  let run = 0;
  for (let i = 1; i < w.v.length; i++) {
    const a = verts[w.v[i - 1]], b = verts[w.v[i]], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 0.5) continue;
    for (let s = (4 - run) % 4; s < len; s += 4) { const t = s / len, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t; points.add({ x, z, y: a[2] + (b[2] - a[2]) * t, hw: (a[3] + (b[3] - a[3]) * t) / 2, yaw: Math.atan2(b[0] - a[0], b[1] - a[1]), fall: (a[2] - b[2]) / len, w }, x, z); }
    run = (run + len) % 4;
  }
}

const decks = buildings.filter(usable), nearRoofs = new Squares(24);
for (const b of decks) { b.reach = 0; for (let i = 0; i < b.p.length; i += 2) b.reach = Math.max(b.reach, Math.hypot(b.p[i] - b.cx, b.p[i + 1] - b.cz)); if (insideBuilding(b, b.cx, b.cz)) nearRoofs.add(b, b.cx, b.cz); }

const hops = new Map();
/** Every roof that can be reached from this one. */
function onward(a, top) {
  const key = `${a.cx},${a.cz},${top}`;
  if (hops.has(key)) return hops.get(key);
  const out = [], c = [a.cx, a.cz];
  for (const b of nearRoofs.near(a.cx, a.cz, a.reach + 26)) {
    if (b === a) continue;
    const e = [b.cx, b.cz], leave = crossing(a, c, e), land = leave && crossing(b, leave, e);
    if (!land) continue;
    const gap = Math.hypot(land[0] - leave[0], land[1] - leave[1]);
    let best = null;
    for (const t of levels(b)) {
    const drop = top - t, slope = drop / Math.max(gap, 0.1);
    let kind = null;
    if (gap < 1.1 && drop > -0.25 && drop < 5.5) kind = 'step';
    else if (gap <= 15 && gap > 0.9 && slope > -0.22 && slope < 0.62) kind = 'plank';
    else if (drop > 0.8 && drop < 6.5 && gap < 5.5 * Math.sqrt(drop / 7) + 0.4) kind = 'jump';
    // A little downhill is best; a gap to jump is worth having too
      const like = kind === 'jump' ? 0.08 + Math.abs(drop - 2.4) * 0.1 : Math.abs(drop - 1.2) * 0.12;
      if (kind && (!best || like < best.like) && clear(leave, land, top, kind === 'plank' ? t : Math.max(t, top - gap * 0.7), [a, b])) best = { b, top: t, leave, land, kind, gap, drop, like, yaw: heading(c, e) };
    }
    if (best) out.push(best);
  }
  hops.set(key, out);
  return out;
}
/** Would a plank from p (at the street) to q stand in the middle of a path? People on the path must be able to pass. */
function blocks(p, q, y0, y1) {
  const len = Math.hypot(q[0] - p[0], q[1] - p[1]), ux = (q[0] - p[0]) / len, uz = (q[1] - p[1]) / len;
  for (let u = 0; u <= len; u += 0.25) for (const v of [-0.9, 0, 0.9]) {
    const y = y0 + ((y1 - y0) * u) / len; let hit = false;
    eachStreet(p[0] + ux * u + uz * v, p[1] + uz * u - ux * v, 0, (w, h, d) => { if (y - h > 0.32 && y - h < 2.4 && d < 0.55) hit = true; });
    if (hit) return true;
  }
  return false;
}
/** Ways between a roof and the streets around it: `up` for getting on, otherwise for getting off. */
const doors = new Map();
function street(b, top, up) {
  const key = `${b.cx},${b.cz},${top},${up}`;
  if (doors.has(key)) return doors.get(key);
  const out = [], c = [b.cx, b.cz];
  for (const p of points.near(b.cx, b.cz, b.reach + 22)) {
    if (p.w.k === 'trail' && !up) continue;
    const away = Math.atan2(b.cx - p.x, b.cz - p.z), nx = Math.cos(p.yaw), nz = -Math.sin(p.yaw), s = Math.sign((b.cx - p.x) * nx + (b.cz - p.z) * nz) || 1, off = Math.max(0, p.hw - 1.5) * s;
    const foot = [p.x + nx * off, p.z + nz * off], edge = crossing(b, foot, c);
    if (!edge || insideBuilding(b, ...foot)) continue;
    const gap = Math.hypot(edge[0] - foot[0], edge[1] - foot[1]), drop = up ? p.y - top : top - p.y, slope = drop / Math.max(gap, 0.1);
    if (gap < 2 || gap > 21) continue;
    const yaw = up ? heading(foot, c) : heading(c, foot), ways2 = [p.yaw, p.yaw + Math.PI].filter((a) => turn(a, yaw) < (up ? 1.0 : 1.25));
    if (!ways2.length || (up && Math.min(...ways2.map((a) => (a === p.yaw ? -p.fall : p.fall))) > 0.06)) continue;
    let kind = null;
    if (slope > (up ? -0.34 : -0.05) && slope < 0.62) kind = 'plank';
    else if (!up && drop > 0.8 && drop < 5.2 && gap < 5.5 * Math.sqrt(drop / 7) + p.hw * 0.6) kind = 'jump';
    if (!kind) continue;
    if (kind === 'plank' && blocks(foot, edge, p.y, top)) continue;
    const at = up ? [foot, edge, p.y, top] : [edge, foot, top, p.y];
    if (!clear(...at, [b], p.y)) continue;
    out.push({ p, foot, edge, kind, gap, drop, yaw, score: Math.min(...ways2.map((a) => turn(a, yaw))) + gap * 0.03 + (kind === 'jump' ? 0.25 : 0) + Math.max(0, -slope) * 2, top });
  }
  out.sort((m, n) => m.score - n.score);
  const few = out.slice(0, up ? 2 : 6);
  doors.set(key, few);
  return few;
}

/** The best line that begins up `on`: as many roofs as possible, ending back on a street. */
function longest(b, on) {
  let best = null, tries = 0;
  const walk = (a, top, yaw, steps, seen, metres) => {
    if (++tries > 260) return;
    if (steps.length || a.area > 90) for (const off of street(a, top, false)) {
      if (turn(off.yaw, yaw) > 1.15 || Math.hypot(off.p.x - on.p.x, off.p.z - on.p.z) < 12 || off.p.y > on.p.y + 1) continue;
      const score = steps.length * 3 + metres * 0.06 + Math.max(0, on.p.y - off.p.y) * 0.25 + (steps.some((s) => s.kind === 'jump') ? 1.5 : 0) - off.score;
      if (!best || score > best.score) best = { score, on, steps: [...steps], off, roofs: [...seen], metres };
      break;
    }
    if (steps.length >= LONGEST) return;
    for (const h of onward(a, top)) if (!seen.includes(h.b) && turn(h.yaw, yaw) < 0.95) walk(h.b, h.top, h.yaw, [...steps, h], [...seen, h.b], metres + Math.hypot(h.b.cx - a.cx, h.b.cz - a.cz));
  };
  walk(b, on.top, on.yaw, [], [b], 0);
  return best;
}

/** Every line, best first, no two sharing a roof or crossing in the air. */
const runs = [], index = new Map(buildings.map((b, i) => [b, i])), found = [], used = new Set(), taken = new Squares(10), R = (v) => Math.round(v * 100) / 100;
for (const b of decks) for (const top of levels(b)) for (const on of street(b, top, true)) { const r = longest(b, on); if (r && r.steps.length >= 1) found.push(r); }
found.sort((a, b) => b.score - a.score);
for (const r of found) {
  if (runs.length >= MOST) break;
  if (r.roofs.some((b) => used.has(b)) || runs.some((o) => Math.hypot(o.on.p.x - r.on.p.x, o.on.p.z - r.on.p.z) < 22 || Math.hypot(o.off.p.x - r.off.p.x, o.off.p.z - r.off.p.z) < 9)) continue;
  const tops = r.roofs.map((_, i) => (i ? r.steps[i - 1].top : r.on.top)), planks = [], line = [[...r.on.foot, r.on.p.y]];
  const lay = (p, q, y0, y1, w, kind) => planks.push([p[0], p[1], q[0], q[1], y0, y1, w].map(R).concat(kind));
  /** Carry a plank a little way on to the roof, so that it rests on it. */
  const past = (p, q, by) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [q[0] + ((q[0] - p[0]) / l) * by, q[1] + ((q[1] - p[1]) / l) * by]; };
  const kicker = (yaw, edge, top) => lay([edge[0] - Math.sin(yaw) * 3, edge[1] - Math.cos(yaw) * 3], [edge[0] - Math.sin(yaw) * 0.1, edge[1] - Math.cos(yaw) * 0.1], top + 0.02, top + 0.75, 1.9, 'kick');
  lay(r.on.foot, past(r.on.foot, r.on.edge, 0.7), r.on.p.y, tops[0] + 0.05, WIDE, 'on');
  r.steps.forEach((s, i) => {
    const a = r.roofs[i];
    line.push([a.cx, a.cz, tops[i]], [...s.leave, tops[i]], [...s.land, s.top]);
    if (s.kind === 'plank') lay(past(s.land, s.leave, 0.7), past(s.leave, s.land, 0.7), tops[i] + 0.05, s.top + 0.05, WIDE, 'over'); else if (s.kind === 'jump') kicker(s.yaw, s.leave, tops[i]);
  });
  const z = r.roofs.at(-1), top = tops.at(-1);
  line.push([z.cx, z.cz, top], [...r.off.edge, top], [...r.off.foot, r.off.p.y]);
  if (r.off.kind === 'plank') lay(past(r.off.foot, r.off.edge, 0.7), r.off.foot, top + 0.05, r.off.p.y + 0.02, WIDE, 'off'); else kicker(r.off.yaw, r.off.edge, top);
  // Keep clear of lines already chosen
  const spots = planks.flatMap(([x0, z0, x1, z1, y0, y1]) => { const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 1.5) || 1; return Array.from({ length: n + 1 }, (_, i) => [x0 + ((x1 - x0) * i) / n, z0 + ((z1 - z0) * i) / n, y0 + ((y1 - y0) * i) / n]); });
  if (spots.some(([x, z, y]) => [...taken.near(x, z, 3)].some((o) => Math.hypot(o[0] - x, o[1] - z) < 3 && Math.abs(o[2] - y) < 3.4))) continue;
  for (const q of spots) taken.add(q, q[0], q[1]);
  r.roofs.forEach((b) => used.add(b));
  runs.push({ on: r.on, off: r.off, out: { roofs: r.roofs.map((b, i) => [index.get(b), R(tops[i])]), planks, line: line.map((p) => p.map(R)), jumps: r.steps.filter((s) => s.kind === 'jump').length + (r.off.kind === 'jump') } });
}
// Lines that turned out not to ride well can be left out by number: node tools/find_roofs.mjs 3,17
if (process.argv[2]) { const skip = new Set(process.argv[2].split(',').map(Number)); runs.splice(0, runs.length, ...runs.filter((_, i) => !skip.has(i))); }
writeFileSync(here('roofs.json'), JSON.stringify(runs.map((r) => r.out)));
console.log(`${runs.length} lines over ${runs.reduce((n, r) => n + r.out.roofs.length, 0)} roofs`);
