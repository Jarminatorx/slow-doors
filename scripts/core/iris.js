import { clamp01 } from "./segment.js";
import { leaf } from "./shape.js";

// A circular aperture centred on the middle of the doorway. Where the circle
// meets the doorway the door splits and slides apart from the centre — a slow
// double slide over the whole duration — and beyond the door only what lies
// inside the circle can be seen, so the view grows with the opening instead
// of racing ahead of it. The circle starts at the opening's width and only
// late in the animation accelerates out toward Reveal Distance. Movement is
// blocked until the door is fully open.
//
// Sealing: on each side the boundary is a half circle from (middle - r) to
// (middle + r) along the doorway line. While r is inside the doorway its ends
// land on the sliding halves; once past the door's ends they land on the wall
// line. Either way every sight line through the opening has to cross it.
const IRIS_CIRCLE_POWER = 3; // how late the circle accelerates past the opening

const IRIS_RING = 1.15;         // the ring's radius, x half the door's width
const IRIS_BLADE_OVERLAP = 1.7; // blades grow to overlap this much round the ring
const IRIS_BLADE_TILT = Math.PI / 9; // open blades lean in from the ring's tangent
const IRIS_BLADE_THICKEN = 2;

// `scale` (Piece Scale): each blade, fully open, at this many times its
// closed size, length and thickness alike, growing as it moves; null = the
// type's own (blades stretch to overlap round the ring and thicken).
export function irisBlades(coords, openness, count, swirl, scale = null) {
  const [x1, y1, x2, y2] = coords;
  const L = Math.hypot(x2 - x1, y2 - y1) || 1;
  const ux = (x2 - x1) / L, uy = (y2 - y1) / L;
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
  const doorAngle = Math.atan2(uy, ux);
  const o = clamp01(openness);
  const half = count / 2, w = L / count, R = (L / 2) * IRIS_RING;
  const openLength = ((2 * Math.PI * R) / count) * IRIS_BLADE_OVERLAP;
  const pieces = [];
  for (let i = 0; i < count; i++) {
    const s = (i + 0.5) * w - L / 2;             // from the middle, along the door
    const j = Math.min(Math.floor(Math.abs(s) / w), half - 1); // 0 = a middle blade
    const r0 = Math.abs(s), a0 = s >= 0 ? 0 : Math.PI;
    const a1 = a0 + swirl * Math.PI * ((j + 0.5) / half); // together they fill the ring
    const startsAt = j / half;                   // when the opening reaches its inner edge
    const u = clamp01((o - startsAt) / (1 - startsAt));
    const e = 1 - Math.pow(1 - u, 3);
    const r = r0 + (R - r0) * e, a = a0 + (a1 - a0) * e;
    const cx = mx + r * Math.cos(doorAngle + a), cy = my + r * Math.sin(doorAngle + a);
    const facing = doorAngle + (a - a0) + swirl * (Math.PI / 2 - IRIS_BLADE_TILT) * e;
    const grown = scale === null ? null : 1 + (scale - 1) * e;
    const len = grown === null ? (w + (openLength - w) * e) / 2 : (w * grown) / 2;
    pieces.push({
      segment: [cx - Math.cos(facing) * len, cy - Math.sin(facing) * len, cx + Math.cos(facing) * len, cy + Math.sin(facing) * len],
      window: [i / count, (i + 1) / count],
      thickness: grown === null ? 1 + (IRIS_BLADE_THICKEN - 1) * e : grown
    });
  }
  const reach = scale === null ? openLength : w * Math.max(scale, 1);
  return { pieces, overhead: o > 0, fade: o > 0 ? { x: mx, y: my, r: R + reach / 2 } : null };
}

// The two sliding halves and the circle's radius at `openness`.
export function irisAperture(coords, openness, revealPx) {
  const [x1, y1, x2, y2] = coords;
  const L = Math.hypot(x2 - x1, y2 - y1);
  const ux = (x2 - x1) / L, uy = (y2 - y1) / L;
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
  const half = (L / 2) * openness;                       // half-width of the opening
  const radius = half + Math.max(revealPx, 0) * Math.pow(openness, IRIS_CIRCLE_POWER);
  const f = 0.5 - half / L;                              // doorway fraction where each half ends
  return {
    radius,
    // Leaves 1 and 2: the doorway they slide in is leaf 0.
    leaves: [leaf([x1, y1, mx - ux * half, my - uy * half], [0, f], 1), leaf([mx + ux * half, my + uy * half, x2, y2], [1 - f, 1], 2)]
  };
}
