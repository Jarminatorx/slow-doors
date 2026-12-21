import { airlockArcGeometry, airlockRoof } from "../core/airlock.js";
import { FLAG_SCHEMA } from "../core/flag-schema.js";
import { openSide } from "../core/leaves.js";
import { leaf, pushedOpen } from "../core/shape.js";
import { neverExplodes, plainTiming } from "../core/swing-timing.js";

const PIECE_DEG = 10;   // about one piece per this much arc
const MIN_PIECES = 4;

export function airlockPieceCount(arcDeg, isDoubleDoor, detail = 1) {
  const n = Math.max(MIN_PIECES, Math.round((Number(arcDeg) || FLAG_SCHEMA.airlockArc.default) / (PIECE_DEG * detail)));
  return isDoubleDoor ? n + (n % 2) : n;
}

// A curved shell across the doorway that opens by turning along its own circle into a pocket in the wall: a single
// shell toward one end, a double one splitting in the middle. What has passed the door's end is neither drawn nor
// blocking. The pieces are short chords of the arc, the same for blocking and the picture.
// `dir` +1: a single shell turns toward the c[2] end, -1 toward c[0].
export function airlockShape(coords, openness, { arcDeg, flip, isDoubleDoor, dir = 1, detail = 1 }) {
  const o = Math.min(Math.max(openness, 0), 1);
  const { point } = airlockArcGeometry(coords, arcDeg, flip);
  const n = airlockPieceCount(arcDeg, isDoubleDoor, detail);
  // Stretches of the shell (t: 0 = its c[0] end .. 1 = its c[2] end) still in the doorway, each with its shift along the arc.
  const parts = isDoubleDoor
    ? [{ from: o / 2, to: 0.5, shift: -o / 2, count: n / 2, full: 0.5 }, { from: 0.5, to: 1 - o / 2, shift: o / 2, count: n / 2, full: 0.5 }]
    : dir >= 0 ? [{ from: 0, to: 1 - o, shift: o, count: n, full: 1 }] : [{ from: o, to: 1, shift: -o, count: n, full: 1 }];
  const pieces = [], drawn = [];
  for (const { from, to, shift, count, full } of parts) {
    // What is left keeps pieces of about the same arc; the rest are hidden, so the picture keeps its piece count.
    const used = to - from > 1e-4 ? Math.min(Math.max(Math.ceil(count * (to - from) / full - 1e-9), 1), count) : 0;
    for (let k = 0; k < count; k++) {
      if (k >= used) { drawn.push({ segment: [...coords], window: [0, 1], hidden: true }); continue; }
      const ta = from + (to - from) * (k / used), tb = from + (to - from) * ((k + 1) / used);
      const segment = [...point(ta + shift), ...point(tb + shift)];
      pieces.push(leaf(segment, [ta, tb], pieces.length));
      drawn.push({ segment, window: [ta, tb] });
    }
  }
  return { pieces, images: { pieces: drawn } };
}

function shape(door, openness, env) {
  const { airlockArc: arcDeg, airlockFlip: flip } = door.flags;
  return airlockShape(door.coords, openness, { arcDeg, flip, isDoubleDoor: door.isDoubleDoor, dir: openSide(door.direction), detail: env.detail });
}

// The roof over the pod. `outward`: the doorway's middle and the normal toward the pod.
function roof(door, env) {
  const [x1, y1, x2, y2] = door.coords, L = Math.hypot(x2 - x1, y2 - y1) || 1;
  const { airlockArc, airlockFlip } = door.flags;
  const side = airlockFlip ? -1 : 1;
  return { polygon: airlockRoof(door.coords, airlockArc, airlockFlip), top: env.band.top, wallTop: env.band.wallTop, angle: Math.atan2(y2 - y1, x2 - x1),
    outward: { x: (x1 + x2) / 2, y: (y1 + y2) / 2, nx: -(y2 - y1) / L * side, ny: (x2 - x1) / L * side } };
}

// A token meets the closed shell, which stands out of the doorway.
function touch(door, env) {
  const { airlockArc: arcDeg, airlockFlip: flip } = door.flags;
  return airlockShape(door.coords, 0, { arcDeg, flip, isDoubleDoor: false, dir: 1, detail: env.detail }).pieces.map(p => p.segment);
}

export const airlock = {
  key: "airlock",
  label: "SLOWDOORS.AnimationTypes.Airlock",
  imageFrom: "slide",
  texture: "samples/airlock-hull.webp",
  drawn: true,
  mural: "pieces",
  peek: null,
  reveals: false,
  lightBlockers: null,
  ceiling: true,
  overhead: true,
  strength: false,
  bars: false,
  pieceScale: false,
  fragments: false,
  ring: false,
  wings: false,
  arc: true,
  passThrough: { allowed: true, default: false, signed: false, amplitude: 0.75, echoes: true, echo: 0, turns: false, firstMs: null },
  closedPanel: true,
  proximity: false,
  slams: true,
  barred: false,
  slats: false,
  sinks: false,
  snapsShut: false,
  ease: "inOut",
  shape,
  passShape: (door, push, env) => pushedOpen(airlock, door, push, env),
  timing: plainTiming,
  explodesAt: neverExplodes,
  roof,
  touch
};
