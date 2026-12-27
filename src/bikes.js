// The bikes to choose from, what each is good at, and the colours on offer.

/** How the trail bike rides. The others change some of these. */
export const RIDE = {
  pedal: 10.5, sprint: 15, power: 7.5, drag: 0.0088, turn: 2.6, grip: 9, // speeds in metres a second
  loose: 1, // how much rough ground upsets the tyres: less is better
  pop: 1, flick: 1, // jump height, and how quickly tricks come round
  wallCrash: 8.5, fallCrash: 19, soft: 1, // how hard a knock or a landing it takes, and how much of the bumps you feel
  refill: 1, bell: 1, // how fast energy returns, and how far the bell carries
  width: 0.38, ends: [0.55, -0.45], base: 0.55,
};
export const BIKES = [
  { id: 'trail', name: 'Trail bike', about: 'Good at everything. The one to start on.', ride: {}, hub: 1 },
  { id: 'downhill', name: 'Downhill bike', about: 'Fat tyres and deep springs. Stairs, roots and big drops hardly bother it, but it is slow to pedal.', ride: { pedal: 9.8, sprint: 13.8, power: 6.6, turn: 2.45, loose: 0.45, pop: 0.95, wallCrash: 10.5, fallCrash: 25, soft: 0.55, drag: 0.0078 }, hub: 1.5 },
  { id: 'bmx', name: 'BMX', about: 'Small and quick to turn. Jumps highest and finishes tricks sooner, but runs out of speed.', ride: { pedal: 9.6, sprint: 13.4, power: 8.6, turn: 3.05, loose: 1.1, pop: 1.22, flick: 1.3, fallCrash: 21, soft: 1.15, drag: 0.0098 }, hub: 1.3 },
  { id: 'racer', name: 'Road racer', about: 'Fastest on tarmac. The thin tyres slide on dirt and it won’t forgive a big drop.', ride: { pedal: 12.2, sprint: 17, power: 8.2, turn: 2.5, drag: 0.0074, loose: 1.8, pop: 0.86, wallCrash: 7.6, fallCrash: 14.5, soft: 1.35 }, hub: 0.8 },
  { id: 'roadster', name: 'Old roadster', about: 'The heavy town bike. Slow, but its bell clears the street from far off and you get your breath back twice as fast.', ride: { pedal: 9.9, sprint: 13, power: 6.4, turn: 2.35, loose: 1.05, pop: 0.8, fallCrash: 18, refill: 2, bell: 1.7, drag: 0.0094 }, hub: 0.45 },
];
export const bikeOf = (id) => BIKES.find((b) => b.id === id) ?? BIKES[0];

const all = BIKES.map((b) => ({ ...RIDE, ...b.ride }));
/** The bars in the menu, worked out from the numbers above so that they can't disagree with how a bike rides. */
const SCORES = { Speed: (r) => r.sprint, 'Rough ground': (r) => 0.74 ** r.loose, Jumping: (r) => r.pop, Turning: (r) => r.turn, Toughness: (r) => r.fallCrash + r.wallCrash };
export function scores(bike) {
  const me = { ...RIDE, ...bike.ride };
  return Object.entries(SCORES).map(([name, f]) => { const v = all.map(f), lo = Math.min(...v), hi = Math.max(...v); return [name, 0.2 + (0.8 * (f(me) - lo)) / (hi - lo)]; });
}

export const COLOURS = [['Yellow', '#f6c21c'], ['Red', '#d6281e'], ['Orange', '#e8762c'], ['Green', '#2f8f57'], ['Blue', '#2c6fb5'], ['Purple', '#74489c'], ['White', '#f0ede2'], ['Black', '#2a2d31']];
export const TONES = [['Light', '#dcae88'], ['Tan', '#c08c64'], ['Brown', '#9a6845'], ['Dark', '#6b452e']];
export const LOOK = { body: 'man', shirt: '#f6c21c', skin: '#c08c64', frame: '#d6281e', bike: 'trail' };
/** Fill in or throw out anything odd in a saved look. */
export function tidy(look) {
  const l = { ...LOOK, ...look }, has = (list, v) => list.some((c) => c[1] === v);
  return { body: l.body === 'woman' ? 'woman' : 'man', shirt: has(COLOURS, l.shirt) ? l.shirt : LOOK.shirt, skin: has(TONES, l.skin) ? l.skin : LOOK.skin, frame: has(COLOURS, l.frame) ? l.frame : LOOK.frame, bike: bikeOf(l.bike).id };
}
