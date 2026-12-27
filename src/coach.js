// Teaches one move at a time, by doing it. A lesson waits for a moment when it makes sense, goes away the instant
// you have done it, and never appears at all if you worked it out yourself.
const LABELS = { // keyboard, touch, gamepad
  gas: ['W', 'Pedal', 'the right trigger'], brake: ['S', 'Brake', 'the left trigger'], lean: ['A|D', '◀|▶', 'the left stick'], hop: ['Space', 'Jump', 'A'],
  sprint: ['Shift', 'Sprint', 'the right bumper'], trick: ['E', 'Trick', 'X'], bell: ['B', 'Bell', 'B'], map: ['M', 'the small map', 'View'], reset: ['R', 'Reset', 'Reset'],
};
const steep = (p) => p.slope < -0.1 || p.way?.k === 'steps';
/** `need` is how long, or how often, to do it. `race`: worth interrupting a race for. */
const LESSONS = [
  { id: 'pedal', say: 'Hold {gas} to pedal', key: 'gas', when: () => true, doing: ({ p }) => p.speed > 4, need: 0.1, race: true },
  { id: 'lean', say: 'Hold {lean} to lean into a bend', key: 'lean', when: ({ p }) => p.speed > 3, doing: ({ p }) => p.speed > 2 && Math.abs(p.tip) > 0.4, need: 0.6, race: true },
  { id: 'brake', say: 'Hold {brake} to brake. Slow down before the bend, not in it', key: 'brake', when: ({ p }) => p.speed > 5, doing: ({ p, input }) => input.brake > 0.3 && p.speed > 2 && !p.airborne, need: 0.35, race: true },
  { id: 'hop', say: 'Hold {hop}, then let go to jump', key: 'hop', when: ({ p }) => p.speed > 3, event: 'hop', race: true },
  { id: 'sprint', say: 'Hold {sprint} as well as pedalling to sprint. It uses the yellow bar', key: 'sprint', when: ({ p }) => p.speed > 3 && p.energy > 0.45 && !steep(p), doing: ({ p }) => p.sprinting, need: 0.5, race: true },
  { id: 'air', say: 'Jump, then hold {brake} in the air to lift the front wheel', key: 'brake', when: ({ p }) => p.speed > 4, doing: ({ p, input }) => p.airborne && input.brake > 0.3, need: 0.2 },
  { id: 'land', say: 'Jump on the way down. Land with both wheels matching the slope to keep your speed', key: 'hop', when: ({ p }) => p.speed > 5 && steep(p), event: 'smooth' },
  { id: 'bell', say: 'Ring {bell} and people step aside sooner', key: 'bell', touch: false, when: ({ p, people }) => p.speed > 3 && people(), event: 'bell' },
  { id: 'trick', say: 'From a big drop, press {trick} in the air for a trick', key: 'trick', when: ({ p }) => p.speed > 6 && steep(p), event: 'trick' },
  { id: 'map', say: 'Open {map} for races and places to visit', key: 'map', when: () => true, event: 'map' },
];
export const BASICS = ['pedal', 'lean', 'brake', 'hop', 'sprint'];
const SHOW = 13, TRIES = 2; // seconds on screen, and how often to offer the same lesson in one visit

export class Coach {
  constructor(el, learned, touch, save) { Object.assign(this, { el, learned: new Set(learned), touch, save, pad: false, tally: {}, tries: {}, on: null, age: 0, gap: 0.8, stuck: 0, ridden: 0, events: new Set() }); }
  /** Something happened that a lesson may be waiting for. */
  note(event) { this.events.add(event); }
  /** On a first ride, reading matter waits until you can pedal and steer, or have clearly found your own way. */
  get starting() { return this.ridden < 40 && (!this.learned.has('pedal') || !this.learned.has('lean')); }
  again() { this.learned.clear(); this.events.clear(); this.ridden = 0; this.tries = {}; this.tally = {}; this.hide(1); this.save([]); }

  show(id, say, key) {
    this.on = id; this.age = 0;
    this.el.replaceChildren(...say.split(/(\{\w+\})/).filter(Boolean).flatMap((bit) => {
      if (bit[0] !== '{') return [bit];
      const text = LABELS[bit.slice(1, -1)][this.pad ? 2 : this.touch ? 1 : 0];
      return /^the /.test(text) ? [text] : text.split('|').flatMap((t, i) => [...(i ? [' or '] : []), Object.assign(document.createElement('kbd'), { textContent: t })]);
    }));
    this.el.classList.remove('good'); this.el.classList.add('on');
    this.light(this.touch ? key : null);
  }
  /** On a phone, ring the button being talked about. */
  light(key) {
    for (const b of document.querySelectorAll('.teach')) b.classList.remove('teach');
    if (key) for (const k of key === 'lean' ? ['left', 'right'] : [key]) document.querySelector(`[data-hold=${k}], [data-tap=${k}], #radarbox[data-do=${k}], #tools [data-do=${k}]`)?.classList.add('teach');
  }
  hide(gap) { this.on = null; this.gap = gap; this.el.classList.remove('on'); this.light(null); }

  /** `busy`: something else needs reading. `racing`: only the moves that matter in a race. */
  update(dt, ctx) {
    const { p, input, busy, racing } = ctx;
    for (const l of LESSONS) {
      if (this.learned.has(l.id)) continue;
      if (l.event ? this.events.has(l.event) : l.doing(ctx) && (this.tally[l.id] = (this.tally[l.id] ?? 0) + dt) >= l.need) {
        this.learned.add(l.id); this.save([...this.learned]);
        if (this.on === l.id) { this.el.textContent = 'Got it'; this.el.classList.add('good'); this.light(null); this.on = 'good'; this.age = 0; }
      }
    }
    this.ridden = this.events.has('map') ? 99 : this.ridden + (p.held ? 0 : dt);
    this.events.clear();

    // Pushing against something and going nowhere
    this.stuck = input.gas > 0.3 && p.speed < 0.8 && !p.down && !p.held && !p.airborne ? this.stuck + dt : 0;
    if (this.stuck > 2.5 && this.on !== 'stuck') { this.show('stuck', 'Stuck? {reset} puts you back on the path', 'reset'); return; }
    if (this.on === 'stuck') { if (p.speed > 2 || p.held) this.hide(0.5); return; }

    if (this.on) {
      this.age += dt;
      if (this.on === 'good') { if (this.age > 0.9) this.hide(1.4); } else if (busy || p.held) { this.tries[this.on]--; this.hide(0.5); } else if (this.age > SHOW) this.hide(9); // not now, then; offer it once more later
      return;
    }
    if ((this.gap -= dt) > 0 || busy || p.down || p.airborne || p.held) return;
    const next = LESSONS.find((l) => !this.learned.has(l.id) && (this.tries[l.id] ?? 0) < TRIES && !(this.touch && !this.pad && l.touch === false) && (l.race || !racing) && l.when(ctx));
    // First things first: nothing fancy until the basics have been shown
    if (!next || (!l0(next) && LESSONS.some((l) => l0(l) && !this.learned.has(l.id) && (this.tries[l.id] ?? 0) < 1))) return;
    this.tries[next.id] = (this.tries[next.id] ?? 0) + 1;
    this.show(next.id, next.say, next.key);
  }
}
const l0 = (l) => BASICS.includes(l.id);
