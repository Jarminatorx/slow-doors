import { clamp } from "./segment.js";

// A curtain gathers toward its anchor end and folds as it goes. Its length
// never changes, so the less room it has the deeper the zigzag, and the folds
// throw real shadows. Fully open it stays bunched. Where it gathers:
//   single: the c[0] end (the c[2] end when the door's direction is reversed)
//   double: both ends — or, reversed, both halves draw into the middle and
//           finish as one thin bunch in the centre of the doorway.
const CURTAIN_GATHER = 0.8;   // fully open, a curtain bunches into 20% of its width
// Animation Strength scales the gather: the bunch is 20% of the width at 1,
// half that at 2, 40% at 0.5 (never tighter than 5%).
export function curtainGather(strength = 1) {
  const st = Math.max(Number(strength) || 1, 0.05);
  return clamp(1 - (1 - CURTAIN_GATHER) / st, 0, 0.95);
}

// Fold depth so a zigzag of n segments across `span` has total length `len`.
// First and last segments rise `a` (from the wall line to a fold), the rest 2a.
export function foldDepth(len, span, n) {
  const dx = span / n;
  const total = a => 2 * Math.hypot(dx, a) + (n - 2) * Math.hypot(dx, 2 * a);
  if (total(0) >= len) return 0;
  let lo = 0, hi = len;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (total(mid) < len) lo = mid; else hi = mid;
  }
  return lo;
}
