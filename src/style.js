// Points for riding with style. Moves made close together form a chain; the chain multiplies, and a high one makes you faster.
// Keep moving fast and it holds. Slow down and it is banked. Crash and it is gone.
const HOLD = 4.2, MOST = 12; // seconds a chain lasts, and the highest multiplier

export class Style {
  constructor() { this.total = 0; this.best = 0; this.clear(); }
  /** Forget the chain without banking it. */
  clear() { Object.assign(this, { points: 0, mult: 1, left: 0, seen: new Map(), said: [], fresh: 0, metres: 0, smashed: 0, tricks: new Set(), top: null, fast: 0, rolling: 0 }); }
  reset() { this.total = 0; this.clear(); }
  get on() { return this.left > 0; }
  get worth() { return Math.round(this.points) * Math.floor(this.mult); }
  /** 0 to 1: how much the chain is lifting your speed. */
  get flow() { return this.on ? Math.min(1, (this.mult - 1) / 7) : 0; }

  /** A move. The same one again in a chain is worth less each time; a new one raises the multiplier most. */
  add(kind, name, points, lift = 1) {
    const n = this.seen.get(kind) ?? 0; this.seen.set(kind, n + 1);
    const got = Math.round((points * Math.max(0.3, 0.8 ** n)) / 5) * 5;
    this.points += got; this.mult = Math.min(MOST, this.mult + lift * (n ? 0.25 : 1)); this.left = HOLD; this.fresh = 0;
    const same = this.said.find((s) => s.name === name && s.age < 1.4);
    if (same) { same.n++; same.got += got; same.age = 0; } else this.said.push({ name, got, n: 1, age: 0 });
    if (this.said.length > 3) this.said.shift();
    return got;
  }
  /** Moves time on. Returns what was banked, or null. */
  update(dt, p) {
    this.fresh += dt;
    this.said = this.said.filter((s) => (s.age += dt) < 2.6);
    const v = p.speed, y = p.pos.y;
    if (p.down || p.held) return null;
    // Flat out: worth points by itself, and enough to start a chain
    this.fast = v > 12.5 ? this.fast + dt : 0;
    if (this.fast > 1.2 && this.rolling <= 0) { this.rolling = 5; this.add('fast', `${Math.round(v * 3.6)} km/h`, 60, 0.5); }
    this.rolling -= dt;
    if (!this.on) { this.top = y; return null; }
    if (v > 9) this.points += (v - 9) * 7 * dt;
    // Every metre lower than you have been pays, so riding up and down on the spot doesn't
    if (y < this.top) { const d = this.top - y; this.points += d * 6; this.metres += d; this.top = y; }
    if (!p.airborne) this.left -= dt * (v > 13 ? 0.3 : v > 9 ? 0.6 : v > 4 ? 1 : 2.2);
    if (this.left > 0) return null;
    const got = { points: this.worth, mult: Math.floor(this.mult), metres: this.metres, smashed: this.smashed, tricks: this.tricks.size };
    this.total += got.points; this.clear(); this.top = y;
    return got.points > 0 ? got : null;
  }
  /** Came off. Returns what was lost. */
  lose() { const w = this.on ? this.worth : 0; this.clear(); return w; }
}

/** Things to try. `at` is the number to reach in `what`; `best` ones are a best so far, the others add up over time. */
export const GOALS = [
  { id: 'chain1', what: 'chain', at: 2500, name: 'Bank a chain worth 2,500', best: true },
  { id: 'smash10', what: 'smashrun', at: 10, name: 'Smash 10 things in one chain', best: true },
  { id: 'line1', what: 'lines', at: 1, name: 'Ride a rooftop line from end to end' },
  { id: 'speed60', what: 'speed', at: 60, name: 'Reach 60 km/h', best: true },
  { id: 'tricks3', what: 'trickrun', at: 3, name: 'Land 3 different tricks in one chain', best: true },
  { id: 'double', what: 'double', at: 2, name: 'Land 2 tricks in one jump', best: true },
  { id: 'drop100', what: 'drop', at: 100, name: 'Come down 100 m in one chain', best: true },
  { id: 'gap5', what: 'gaps', at: 5, name: 'Jump 5 gaps between roofs' },
  { id: 'chain2', what: 'chain', at: 20000, name: 'Bank a chain worth 20,000', best: true },
  { id: 'smash200', what: 'smashes', at: 200, name: 'Smash 200 things' },
  { id: 'line12', what: 'lines', at: 12, name: 'Ride 12 different rooftop lines' },
  { id: 'win', what: 'wins', at: 3, name: 'Win 3 different races' },
];
/** `tally` is saved between visits. Returns any goals this reaches for the first time. */
export function mark(tally, what, value) {
  const list = GOALS.filter((g) => g.what === what), was = tally[what] ?? 0;
  if (!list.length || value <= was) return [];
  tally[what] = value;
  return list.filter((g) => was < g.at && value >= g.at);
}
export const reached = (tally) => GOALS.filter((g) => (tally[g.what] ?? 0) >= g.at).length;
