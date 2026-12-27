// Lines over the rooftops: up a plank from the street, across from roof to roof, and back down further on.
// tools/find_roofs.mjs works them out from the map; this puts them in place before anything is built or ridden.
import { FLOOR, Squares, addPlank, buildings } from './map.js';
import list from './roofs.json';

const marks = new Squares(10);
export const runs = list.map(({ roofs, planks, line, jumps }, id) => {
  const run = { id, jumps, line: line.map(([x, z, y]) => ({ x, z, y })) };
  run.roofs = roofs.map(([i, top]) => { const b = buildings[i]; Object.assign(b, { run, roof: 'flat', top, floors: Math.max(1, Math.round((top - b.hi) / FLOOR)) }); return b; });
  run.planks = planks.map(([x0, z0, x1, z1, y0, y1, w, kind]) => { const k = addPlank([x0, z0], [x1, z1], y0, y1, w, kind); marks.add(k, Math.min(x0, x1) - 5, Math.min(z0, z1) - 5, Math.max(x0, x1) + 5, Math.max(z0, z1) + 5); return k; });
  run.length = run.line.reduce((s, p, i) => (i ? s + Math.hypot(p.x - run.line[i - 1].x, p.z - run.line[i - 1].z) : 0), 0);
  run.drop = run.line[0].y - run.line.at(-1).y;
  return run;
});
/** Is this spot on, or just before or after, one of the planks? Keeps lamps, trees and parked cars off them. */
export const onPlank = (x, z, room = 0.8) => marks.at(x, z).some((k) => { const u = (x - k.x) * k.ux + (z - k.z) * k.uz, v = (x - k.x) * k.uz - (z - k.z) * k.ux; return u > -4 && u < k.len + 4 && Math.abs(v) < k.w / 2 + room; });
