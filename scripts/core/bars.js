import { seededRandom } from "./random.js";
import { clamp01 } from "./segment.js";

// Bars as [start, end] fractions of the doorway. `count` bars with a gap
// between each pair, bars at both ends so the door still meets its walls.
//
// Foundry's soft shadows blur every sight-blocking edge, which sets two hard
// limits: a bar Edge shorter than minBarPx() casts no visible shadow, and a
// gap narrower than 2*spread + 1px blurs shut. Between them, `ratio` (the Bar
// Width slider, 0.05..0.95) runs linearly from the thinnest visible bar to
// the widest bar that still leaves every gap open, so the whole slider always
// does something whatever the bar count or door size. (Trying to compensate
// for the blur instead squeezed most of the slider onto the floor.) A doorway
// too short for `count` gets as many bars as fit.
//
// Randomness: after the minimums, each group (bars, gaps) is shared out by
// log-uniform weights — 0 = all equal, 1 = each piece 1/12 to 12x even. The
// sequence depends only on door id, count and seed, so the sliders morph one
// layout smoothly; changing the seed deals a new one. Fewer than 2 bars =
// solid (no bars).
const RANDOMNESS_SPREAD = 2.5; // ln(12)

const MAX_SHADOW_SPREAD = 5;   // barLayout's spreadPx is capped here (callers pass 0)

// Shortest bar Edge that still casts a visible shadow. Tuned by eye: ~2px
// bars vanished, 6px was too thick to thin down to. One number to adjust.
const MIN_VISIBLE_BAR_PX = 3;

function minBarPx(spread) {
  return Math.max(MIN_VISIBLE_BAR_PX, spread);
}

export function barLayout(doorId, count, ratio, randomness, seed, lengthPx, spreadPx) {
  if (count < 2 || lengthPx <= 0) return [];
  const spread = Math.min(Math.max(spreadPx, 0), MAX_SHADOW_SPREAD);
  const minGapPx = 2 * spread + 1;
  const minBar = minBarPx(spread);
  const fit = Math.floor((lengthPx + minGapPx) / (minBar + minGapPx));
  const bars = Math.min(count, fit);
  if (bars < 2) return [];
  const gaps = bars - 1;

  const maxBar = (lengthPx - gaps * minGapPx) / bars;       // widest that keeps every gap open
  const t = clamp01((ratio - 0.05) / 0.9);  // slider position, 0..1
  const barTotalPx = bars * (minBar + t * Math.max(maxBar - minBar, 0));
  const gapTotalPx = lengthPx - barTotalPx;

  const random = seededRandom(seed ? `${doorId}:${count}:${seed}` : `${doorId}:${count}`);
  const weights = Array.from({ length: bars + gaps }, () => Math.exp(randomness * RANDOMNESS_SPREAD * (2 * random() - 1)));
  const share = (totalPx, n, minPx, ws) => {
    const spare = totalPx - n * minPx;
    const sum = ws.reduce((a, w) => a + w, 0);
    return ws.map(w => (minPx + spare * (w / sum)) / lengthPx);
  };
  const barLens = share(barTotalPx, bars, minBar, weights.filter((_, i) => i % 2 === 0));
  const gapLens = share(gapTotalPx, gaps, minGapPx, weights.filter((_, i) => i % 2 === 1));

  const layout = [];
  let pos = 0;
  barLens.forEach((len, i) => {
    layout.push([pos, pos + len]);
    pos += len + (gapLens[i] ?? 0);
  });
  layout[layout.length - 1][1] = 1; // absorb float drift so the last bar meets the wall
  return layout;
}

// The bar segments visible on one leaf right now.
// The gaps between bars: [[from, to]] over 0..1 (bars sorted, may overlap).
export function barGaps(bars) {
  const sorted = [...bars].map(([a, b]) => [Math.min(a, b), Math.max(a, b)]).sort((p, q) => p[0] - q[0]);
  const out = [];
  let at = 0;
  for (const [a, b] of sorted) { if (a > at + 1e-6) out.push([at, a]); at = Math.max(at, b); }
  if (at < 1 - 1e-6) out.push([at, 1]);
  return out;
}

export function barSegments({ segment, window: [w0, w1] }, bars) {
  if (w1 < w0) { // fabric running toward c[0]: flip so the window ascends
    const [ax, ay, bx, by] = segment;
    return barSegments({ segment: [bx, by, ax, ay], window: [w1, w0] }, bars);
  }
  const span = w1 - w0;
  if (span <= 1e-6) return [];
  const [ax, ay, bx, by] = segment;
  const at = s => [ax + (bx - ax) * s, ay + (by - ay) * s];
  const out = [];
  for (const [b0, b1] of bars) {
    const lo = Math.max(b0, w0), hi = Math.min(b1, w1);
    if (hi <= lo) continue;
    out.push([...at((lo - w0) / span), ...at((hi - w0) / span)]);
  }
  return out;
}
