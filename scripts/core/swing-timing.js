import { easeInOut } from "./ease.js";
import { clamp, clamp01 } from "./segment.js";

const ECHO_DECAY = 0.45;           // each echo swings this much of the last
const ECHO_QUICKEN = 0.8;          // and takes this much of its time
const ECHO_FIRST_BOOST = 1.4;      // the first bounce back is this much bigger; the rest shrink from it

// The push over time: { s (signed openness; negative = swung back past
// closed), done }. Hump 0 is the push, then `echo` smaller, quicker humps,
// alternating sides when signed. `decay` and `quicken`: what each keeps of the last one's swing and time.
export function passSwing(elapsed, { firstMs, echo, amplitude, signed, fromHump = 0, decay = ECHO_DECAY, quicken = ECHO_QUICKEN }) {
  let t = elapsed, ms = firstMs * Math.pow(quicken, fromHump), a = amplitude * Math.pow(decay, fromHump);
  for (let k = fromHump; k <= echo; k++) {
    if (t < ms) {
      const v = a * (k >= 1 ? ECHO_FIRST_BOOST : 1) * Math.sin(Math.PI * t / ms);
      return { s: signed && k % 2 ? -v : v, done: false };
    }
    t -= ms; ms *= quicken; a *= decay;
  }
  return { s: 0, done: true };
}

export const DEFAULT_DURATION_MS = 1500;
export const durationMs = duration => (Number(duration) > 0 ? Number(duration) : DEFAULT_DURATION_MS);

// A revolving door pushed through turns one wing over its own duration,
// easing in and out (no echo).
export function revolveTurn(elapsed, duration) {
  const ms = clamp(durationMs(duration), 400, 4000);
  const p = clamp01(elapsed / ms);
  return { s: easeInOut(p), done: p >= 1 };
}

const PUSH_MIN_MS = 300, PUSH_MAX_MS = 900;

// The first swing of a pushed door: half the door's duration, within limits.
export function pushMs(duration) {
  return clamp(durationMs(duration) / 2, PUSH_MIN_MS, PUSH_MAX_MS);
}

// When things happen in a door's animation, in ms from its start: { duration, bashes: [{ at, strength }], blast }.
export function plainTiming(door) {
  return { duration: durationMs(door.duration), bashes: [], blast: null };
}

export const neverExplodes = () => null;
