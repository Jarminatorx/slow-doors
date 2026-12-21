import { barSegments } from "../core/bars.js";
import { curtainGather, foldDepth } from "../core/curtain.js";
import { openSide } from "../core/leaves.js";
import { segmentLength } from "../core/segment.js";
import { fold, lookAmount, move, pushOpenness } from "../core/shape.js";
import { neverExplodes, plainTiming } from "../core/swing-timing.js";

const PLEAT_PX = 40;         // roughly one fold per this much curtain
const BULGE_SQUARES = 0.6;   // how far a token pushes the fabric, in grid squares
const PEEK_DEPTH = 0.15;     // grid squares the fabric is pulled toward a peeker

// The curtain's folds at `openness`: [{ segment, window }], where window is the stretch of doorway that piece of
// fabric covers when the curtain is flat.
export function curtainFolds(coords, openness, { isDoubleDoor, reversed, alwaysPleated = false, strength = 1, detail = 1 }) {
  const [x1, y1, x2, y2] = coords;
  const L = Math.hypot(x2 - x1, y2 - y1);
  if (L <= 0) return [];
  const ux = (x2 - x1) / L, uy = (y2 - y1) / L;
  const nx = -uy, ny = ux;
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
  // [anchor x, anchor y, direction x, direction y, length, anchor's doorway fraction, fraction step sign]
  const panels = isDoubleDoor
    ? reversed
      ? [[mx, my, -ux, -uy, L / 2, 0.5, -1], [mx, my, ux, uy, L / 2, 0.5, 1]]
      : [[x1, y1, ux, uy, L / 2, 0, 1], [x2, y2, -ux, -uy, L / 2, 1, -1]]
    : reversed ? [[x2, y2, -ux, -uy, L, 1, -1]] : [[x1, y1, ux, uy, L, 0, 1]];
  const open = Math.min(Math.max(openness, 0), 1);
  const folds = [];
  for (const [ax, ay, dx, dy, len, f0, sign] of panels) {
    const span = len * (1 - curtainGather(strength) * open);
    const n = 2 * Math.max(2, Math.round(len / (PLEAT_PX * detail)));
    const depth = foldDepth(len, span, n);
    const fracAt = fabric => f0 + sign * fabric / L;
    if (depth < 0.5 && !alwaysPleated) {             // flat: one straight edge
      folds.push({ segment: [ax, ay, ax + dx * span, ay + dy * span], window: [fracAt(0), fracAt(len)] });
      continue;
    }
    let prev = [ax, ay], used = 0;
    for (let i = 1; i <= n; i++) {
      const along = span * i / n;
      const off = i === n || depth < 0.5 ? 0 : (i % 2 ? depth : -depth);
      const pt = [ax + dx * along + nx * off, ay + dy * along + ny * off];
      const piece = Math.hypot(pt[0] - prev[0], pt[1] - prev[1]);
      folds.push({ segment: [...prev, ...pt], window: [fracAt(used), fracAt(used + piece)] });
      used += piece;
      prev = pt;
    }
  }
  return folds;
}

// Curtains pushed by a body at doorway fraction `at`: the fabric runs from each end to the push point, `depth` px out
// (+ is the side where cross(door, p) > 0); double curtains part `gap` px around it, and `alwaysPart` parts a single
// one too. The image keeps its resting pleats, each moved onto the pushed shape.
function curtainBulge(coords, { at, depth, gap, isDoubleDoor, reversed, alwaysPart = false, detail }) {
  const [x1, y1, x2, y2] = coords;
  const L = Math.hypot(x2 - x1, y2 - y1) || 1;
  const ux = (x2 - x1) / L, uy = (y2 - y1) / L, nx = -uy, ny = ux;
  const f = Math.min(Math.max(at, 0.15), 0.85);
  const g = isDoubleDoor || alwaysPart ? Math.min(gap, f * L * 0.8, (1 - f) * L * 0.8) : 0;
  const px = x1 + ux * L * f + nx * depth, py = y1 + uy * L * f + ny * depth;
  const left = [px - ux * g, py - uy * g], right = [px + ux * g, py + uy * g];
  const map = w => (w <= f
    ? [x1 + (left[0] - x1) * (w / f), y1 + (left[1] - y1) * (w / f)]
    : [right[0] + (x2 - right[0]) * ((w - f) / (1 - f)), right[1] + (y2 - right[1]) * ((w - f) / (1 - f))]);
  const fabric = [
    { segment: [x1, y1, ...left], window: [0, f] },
    { segment: [...right, x2, y2], window: [f, 1] }
  ];
  // A pleat straddling the parting stays on the side holding most of it, so the gap stays open.
  const pieces = curtainFolds(coords, 0, { isDoubleDoor, reversed, alwaysPleated: true, detail }).map(p => {
    const lo = Math.min(...p.window), hi = Math.max(...p.window);
    if (!(g > 0) || lo >= f || hi <= f) return { ...p, segment: [...map(p.window[0]), ...map(p.window[1])] };
    const ends = f - lo >= hi - f ? [map(lo), left] : [right, map(hi)];
    const forward = p.window[1] >= p.window[0];
    return { ...p, segment: forward ? [...ends[0], ...ends[1]] : [...ends[1], ...ends[0]] };
  });
  return { fabric, pieces };
}

const foldsOf = (door, env) => ({ isDoubleDoor: door.isDoubleDoor, reversed: openSide(door.direction) < 0, strength: door.strength, detail: env.detail });

// Fabric pieces onto `out`: each fold whole, or where the door has bars, each stretch of it a bar covers.
function fabric(out, folds, bars) {
  folds.forEach(({ segment, window }, n) => {
    if (!bars.length) return out.push(fold(segment, n));
    barSegments({ segment, window }, bars).forEach((cut, k) => out.push(fold(cut, n, k)));
  });
  return out;
}

function shape(door, openness, env) {
  const { coords, bars } = door;
  const settings = foldsOf(door, env);
  // The image is always cut into its pleats, so Tile shows the same pieces at rest as while moving.
  const drawn = curtainFolds(coords, openness, { ...settings, alwaysPleated: true });
  // The real Edge may be held open for a barred curtain, so the closed doorway still stops tokens here.
  const pieces = openness <= 0 && bars.length ? [move([...coords], 0)] : [];
  return { pieces: fabric(pieces, curtainFolds(coords, openness, settings), bars), images: { pieces: drawn } };
}

function passShape(door, push, env) {
  const { isDoubleDoor, reversed, detail } = foldsOf(door, env);
  const { fabric: halves, pieces: drawn } = curtainBulge(door.coords, { at: push.at, depth: push.s * push.side * BULGE_SQUARES * env.gridSize,
    gap: push.gap * pushOpenness(push), isDoubleDoor, reversed, detail });
  return { pieces: fabric([], halves, door.bars), images: { pieces: drawn } };
}

function peek(door, look, env) {
  const { isDoubleDoor, reversed, detail } = foldsOf(door, env);
  const eased = lookAmount(look);
  const { pieces } = curtainBulge(door.coords, { at: look.at, depth: look.side * PEEK_DEPTH * env.gridSize * eased,
    gap: (look.size * (segmentLength(door.coords) || 1) / 2) * eased, isDoubleDoor, reversed, alwaysPart: true, detail });
  return { pieces };
}

export const curtains = {
  key: "curtains",
  label: "SLOWDOORS.AnimationTypes.Curtains",
  imageFrom: "slide",
  texture: "samples/curtains-velvet.webp",
  drawn: true,
  mural: "pieces",
  peek,
  reveals: false,
  lightBlockers: null,
  ceiling: false,
  overhead: false,
  strength: true,
  bars: true,
  pieceScale: false,
  fragments: false,
  ring: false,
  wings: false,
  arc: false,
  passThrough: { allowed: true, default: true, signed: true, amplitude: 1, echoes: true, echo: 1, turns: false, firstMs: 500 },
  closedPanel: false,
  proximity: false,
  slams: true,
  barred: true,
  slats: false,
  sinks: false,
  snapsShut: false,
  ease: "inOut",
  shape,
  passShape,
  timing: plainTiming,
  explodesAt: neverExplodes,
  roof: null,
  touch: null
};
