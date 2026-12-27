// Which key does what, what each is called on screen, and changing them.
/** Every control: [name, what it does, first key, spare keys, on-screen button, gamepad]. */
export const CONTROLS = {
  gas: ['Pedal', 'Hold to pick up speed. Downhill you can just roll', 'KeyW', ['ArrowUp'], 'Pedal', 'the right trigger'],
  left: ['Lean left', '', 'KeyA', ['ArrowLeft'], '◀', 'the left stick'],
  right: ['Lean right', '', 'KeyD', ['ArrowRight'], '▶', 'the left stick'],
  brake: ['Brake', 'Slow down before the bend, not in it', 'KeyS', ['ArrowDown'], 'Brake', 'the left trigger'],
  hop: ['Jump', 'Hold to crouch, let go to jump', 'Space', [], 'Jump', 'A'],
  sprint: ['Sprint', 'Faster pedalling, while the yellow bar lasts', 'ShiftLeft', ['ShiftRight'], 'Sprint', 'the right bumper'],
  trick: ['Trick or kick', 'In the air, a trick. Beside a rival, a kick. Hold it on the ground for a wheelie', 'KeyE', ['KeyF'], 'Trick', 'X'],
  bell: ['Bell', 'People step aside sooner', 'KeyB', ['KeyH'], null, 'B'],
  reset: ['Reset', 'Puts you back on the path', 'KeyR', [], 'Reset', null],
  map: ['Map', 'Races and places to visit', 'KeyM', [], 'Map', 'View'],
  view: ['Camera', 'Near, far or through the rider’s eyes', 'KeyC', [], 'View', 'Y'],
  time: ['Skip ahead', 'Moves the clock on three hours', 'KeyT', [], null, null],
  mute: ['Sound', 'On or off', 'KeyN', [], null, null],
};
/** Tricks, as the controls to hold and then press. */
export const MOVES = [['No-hander', ['trick']], ['Superman', ['gas', 'trick']], ['360 spin', ['left', 'trick']], ['Backflip', ['brake', 'trick']], ['Tailwhip', ['sprint', 'trick']], ['720 spin', ['sprint', 'left', 'trick']], ['Front flip', ['sprint', 'brake', 'trick']]];
const FIXED = new Set(['Escape', 'Enter', 'Tab', 'MetaLeft', 'MetaRight', 'ContextMenu']);
/** The keys in use now: control → key code. */
export const bound = Object.fromEntries(Object.entries(CONTROLS).map(([k, c]) => [k, c[2]]));
/** Key code → control, spare keys included. */
export const byKey = {};
function rebuild() {
  for (const k in byKey) if (!k.startsWith('touch:')) delete byKey[k];
  for (const k in CONTROLS) for (const code of CONTROLS[k][3]) byKey[code] = k;
  for (const k in bound) byKey[bound[k]] = k;
}
rebuild();
export function loadKeys(saved) { for (const k in saved ?? {}) if (k in bound && typeof saved[k] === 'string') bound[k] = saved[k]; rebuild(); }
/** Use `code` for a control. If another control had it, the two swap. Returns false for keys that can't be used. */
export function rebind(control, code) {
  if (!code || FIXED.has(code)) return false;
  const other = Object.keys(bound).find((k) => k !== control && bound[k] === code);
  if (other) bound[other] = bound[control];
  bound[control] = code; rebuild();
  return true;
}
export function resetKeys() { for (const k in bound) bound[k] = CONTROLS[k][2]; rebuild(); }
const ARROWS = { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→' };
export const keyName = (code) => ARROWS[code] ?? code.replace(/^Key|^Digit/, '').replace(/^(Shift|Control|Alt)(Left|Right)$/, '$1').replace(/^Numpad/, 'Num ').replace(/([a-z])([A-Z])/g, '$1 $2');
/** What to call a control on this device: a list of things to press, or words such as "the left stick". */
export const label = (control, device) => (device === 'pad' ? CONTROLS[control][5] : device === 'touch' ? CONTROLS[control][4] : keyName(bound[control]));
