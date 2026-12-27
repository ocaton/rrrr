// Getting from an empty page to the first pedal stroke: what the sign says while the town is fetched and built,
// and what happens when that goes wrong.
const $ = (s) => document.querySelector(s);
/** The map, once it has arrived. src/map.js reads it from here. */
export const data = { raw: null };

let failed = false, slowTimer = 0;
const SLOW = 12000;
/** Let the browser draw. A hidden tab never gets an animation frame, so don't wait for one there. */
const breathe = () => new Promise((r) => { const t = setTimeout(r, 60); requestAnimationFrame(() => { clearTimeout(t); setTimeout(r); }); });

/** Show how far along we are, from 0 to 1. Wait for it before starting anything slow, so that the bar is drawn first. */
export function stage(text, share) {
  if (failed) return Promise.resolve();
  $('#stage').textContent = text;
  $('#bar').setAttribute('aria-valuenow', Math.round(share * 100));
  $('#bar i').style.transform = `scaleX(${share.toFixed(3)})`;
  clearTimeout(slowTimer);
  if (share < 1) slowTimer = setTimeout(() => { if (!failed) $('#stage').textContent = `${text}. Still going, this is taking longer than usual`; }, SLOW);
  return breathe();
}
/** The game is ready: swap the progress bar for the buttons. */
export function ready() {
  clearTimeout(slowTimer);
  $('#loading').hidden = true;
  for (const b of document.querySelectorAll('.choose button')) b.disabled = false;
}
/** Say plainly what went wrong and offer another go. Trying again is a fresh page, so nothing is ever half started twice. */
export function fail(title, advice) {
  if (failed) return;
  failed = true;
  clearTimeout(slowTimer);
  document.body.classList.add('menu');
  $('#menu').hidden = false; $('#hud').hidden = true; $('#panel').hidden = true;
  $('#start').hidden = $('#loading').hidden = true; $('#trouble').hidden = false;
  $('#trouble strong').textContent = title; $('#trouble span').textContent = advice;
  $('#retry').focus({ preventScroll: true });
}

/** An error that already knows what to tell the player. */
export class Trouble extends Error { constructor(title, advice) { super(title); this.title = title; this.advice = advice; } }

/** Fetch a big file, reporting progress. Gives up if nothing arrives for `patience` milliseconds, and tries twice. */
export async function fetchBig(url, size, onShare, { tries = 2, patience = 20000 } = {}) {
  for (let go = 1; ; go++) {
    const stop = new AbortController();
    let timer = 0;
    const wait = () => { clearTimeout(timer); timer = setTimeout(() => stop.abort(), patience); };
    try {
      wait();
      const res = await fetch(url, { signal: stop.signal });
      if (!res.ok) throw new Error(`${res.status} for the map`);
      if (!res.body) return await res.json();
      const reader = res.body.getReader(), text = new TextDecoder(), parts = [];
      let got = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        wait(); got += value.length; parts.push(text.decode(value, { stream: true }));
        onShare(Math.min(1, got / size));
      }
      return JSON.parse(parts.join('') + text.decode());
    } catch (e) {
      if (go >= tries) throw e;
      await new Promise((r) => setTimeout(r, 1200));
    } finally { clearTimeout(timer); }
  }
}
