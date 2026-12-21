import { FLAG_SCHEMA } from "../core/flag-schema.js";
import { openSide } from "../core/leaves.js";
import { louvrePart, louvreSlats } from "../core/louvre.js";
import { segmentLength } from "../core/segment.js";
import { lookAmount, pushOpenness, pushToward, slat } from "../core/shape.js";
import { neverExplodes, plainTiming } from "../core/swing-timing.js";

const SLAT_PX = 20;
const SLIDE = 1.2;             // the gap slats slide open, x the token's half width
const OPEN_THICKNESS = 0.15;   // a board turned edge-on is this share of the door's thickness
const PEEK_TURN = 0.6;         // share of a quarter turn the peeked slats open

// Bars sets the slat count; otherwise about one per SLAT_PX of door.
export function louvreSlatCount(bars, coords, detail = 1) {
  if (bars >= 2) return bars;
  return Math.min(Math.max(Math.round(segmentLength(coords) / (SLAT_PX * detail)), 4), FLAG_SCHEMA.bars.max);
}

const thinned = turned => 1 - (1 - OPEN_THICKNESS) * Math.min(turned, 1);

function shape(door, openness, env) {
  const count = louvreSlatCount(door.flags.bars, door.coords, env.detail);
  const slats = louvreSlats(door.coords, openness, count, openSide(door.direction) < 0, door.isDoubleDoor, door.strength);
  const drawn = slats.map((segment, i) => ({ segment, window: [i / count, (i + 1) / count] }));
  return { pieces: slats.map(slat), images: { pieces: drawn, thickness: thinned(Math.max(openness, 0)) } };
}

function passShape(door, push, env) {
  const { coords } = door;
  const count = louvreSlatCount(door.flags.bars, coords, env.detail);
  const o = pushOpenness(push);
  // They part where the token hits, each side turning its own way: the slats against the token turn furthest.
  const L = segmentLength(coords) || 1;
  const hit = Math.min(Math.max(push.at, 0), 1);
  const part = f => o * louvrePart(Math.abs(f - hit) * L, push.gap, L);
  // And they slide apart: each side squeezes toward its end of the doorway, opening a gap the token's width.
  const gap = Math.min(o * push.gap * SLIDE / L, hit * 0.6, (1 - hit) * 0.6);
  const moveTo = f => (f <= hit
    ? (hit > 0 ? f * (hit - gap) / hit : f)
    : (hit < 1 ? 1 - (1 - f) * (1 - hit - gap) / (1 - hit) : f));
  const slats = louvreSlats(coords, part, count, pushToward(push) < 0, door.isDoubleDoor, door.strength, hit, moveTo);
  const drawn = slats.map((segment, i) => ({ segment, window: [i / count, (i + 1) / count], thickness: thinned(part((i + 0.5) / count)) }));
  return { pieces: slats.map(slat), images: { pieces: drawn } };
}

function peek(door, look, env) {
  const count = louvreSlatCount(door.flags.bars, door.coords, env.detail);
  const slat = 1 / count, half = look.size / 2;
  const eased = lookAmount(look);
  // The slats over the peek open; the next one out, partly; the rest stay shut.
  const weight = f => {
    const d = Math.abs(f - look.at) - half;
    if (d <= slat / 2) return 1;
    const t = Math.min((d - slat / 2) / slat, 1);
    return 1 - t * t * (3 - 2 * t);
  };
  const part = f => eased * PEEK_TURN * weight(f);
  const slats = louvreSlats(door.coords, part, count, look.side < 0, door.isDoubleDoor, door.strength, look.at);
  const pieces = slats.map((segment, i) => ({ segment, window: [i / count, (i + 1) / count], thickness: thinned(part((i + 0.5) / count) / PEEK_TURN) }));
  return { pieces, thickness: 1 };
}

export const louvres = {
  key: "louvres",
  label: "SLOWDOORS.AnimationTypes.Louvres",
  imageFrom: "swivel",
  texture: "samples/louvres-wood.webp",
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
  passThrough: { allowed: true, default: true, signed: true, amplitude: 1, echoes: true, echo: 0, turns: false, firstMs: 500 },
  closedPanel: false,
  proximity: false,
  slams: true,
  barred: false,
  slats: true,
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
