// Keeps the ride smooth by drawing fewer pixels when a device struggles, and gives them back when it can cope.
const LATE = 0.026; // a frame longer than this is a missed one at 60 Hz
const LOOK = 1.2; // seconds of frames to judge at a time

export class Quality {
  /** `best` is the sharpest pixel ratio to use and `fx` how many effects to start with; `apply` is called at each change. */
  constructor(best, apply, fx = 0, least = 0.7) {
    this.steps = []; this.fixed = null;
    for (let k = fx; k >= 0; k--) this.steps.push([best, k]); // effects go first, then sharpness
    while (this.steps.at(-1)[0] > least) this.steps.push([Math.max(least, this.steps.at(-1)[0] * 0.82), 0]);
    this.apply = apply; this.at = 0;
    this.wait = 8; // how long things must run well before trying a sharper picture
    this.calm = this.trial = this.rest = this.capped = 0; this.cap = 60; this.from = null;
    this.clear();
  }
  get ratio() { return this.steps[this.at][0]; }
  get fx() { return this.steps[this.at][1]; }
  /** 'best' and 'fast' stay put; 'auto' adjusts itself. */
  hold(mode) { this.fixed = mode === 'auto' ? null : mode; this.clear(); this.go(mode === 'fast' ? this.steps.findIndex((s, i) => s[1] === 0 && (s[0] <= 1.01 || i === this.steps.length - 1)) : 0); }
  clear() { this.time = this.count = this.late = 0; }
  go(to) { this.at = to; this.rest = 1; this.calm = 0; this.apply(this.ratio); }
  frame(raw) {
    if (this.fixed || !(raw > 0 && raw < 0.3)) return; // a hidden tab or a one-off stall says nothing about quality
    this.time += raw; this.count++; if (raw > LATE) this.late++;
    this.trial = Math.max(0, this.trial - raw); this.capped = Math.max(0, this.capped - raw);
    if (this.time < LOOK) return;
    const mean = this.time / this.count, share = this.late / this.count, spell = this.time;
    this.clear();
    if (this.rest) { this.rest--; return; } // the first look after a change is not typical
    if (share > 0.55) {
      this.calm = 0;
      if (this.capped) return;
      if (this.at < this.steps.length - 1) {
        // A sharper picture that didn't last: wait twice as long before trying it again, so it never flickers to and fro
        if (this.trial) { this.wait = Math.min(160, this.wait * 2); this.trial = 0; }
        this.from ??= mean;
        this.go(this.at + 1);
      } else if (this.from !== null && mean > this.from * 0.92) {
        // Fewer pixels made no difference, so they aren't what is slow (a phone saving battery, say). Have them back.
        this.capped = this.cap; this.cap *= 10; this.from = null;
        this.go(0);
      }
    } else if (share < 0.08) {
      this.from = null;
      if (!this.trial && this.at === 0) this.wait = 8;
      this.calm += spell;
      if (this.at && this.calm >= this.wait) { this.trial = 12; this.go(this.at - 1); }
    } else this.calm *= 0.5;
  }
}
