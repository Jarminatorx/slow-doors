import { blastExplodesAt, blastKnocks, fragmentPieces } from "../core/fragments.js";
import { doorwayLeaf } from "../core/leaves.js";
import { seededRandom } from "../core/random.js";
import { pushedOpen } from "../core/shape.js";
import { fragmentBandsShape, fragmentLayout } from "../core/spray.js";
import { durationMs } from "../core/swing-timing.js";

const KEY = "blast";
const BASH_MS = 90;

// Always chaotic; Randomness makes it wilder.
function layout(door, env) {
  const wild = door.flags.fragmentRandomness;
  return fragmentLayout(door, env, { kind: KEY, spray: "inward", chaos: 0.6 + 0.4 * wild, maxSpread: 1 + 0.4 * wild, maxDelay: 0.15 });
}

// The chunks a bash knocks out at `openness`, or null between bashes: evenly spaced knocks, harder each time.
function knockedOut(door, openness, duration, count) {
  const halfWidth = BASH_MS / duration / 2;
  let knocked = null;
  for (const [k, { at, strength }] of blastKnocks(duration).entries()) {
    if (Math.abs(openness - at) > halfWidth) continue;
    const random = seededRandom(`${door.id}:bash:${k}:${door.flags.fragmentSeed}`);
    knocked = new Set(Array.from({ length: count }, (_, i) => i).filter(() => random() < strength));
  }
  return knocked;
}

function shape(door, openness, env) {
  const { coords, bars } = door;
  const doorway = doorwayLeaf(coords);
  const { seeds, targets, maxDelay } = layout(door, env);
  // Blown open: nothing is left to draw, and Foundry's image stays hidden.
  if (openness >= 1) return { leaves: [], bars: [], images: { pieces: fragmentPieces(seeds, targets, 1, true, maxDelay) } };
  if (openness <= 0) return { leaves: [doorway], bars, images: { pieces: fragmentPieces(seeds, targets, 0, true, maxDelay) } };
  const duration = durationMs(door.duration);
  const pre = blastExplodesAt(duration);
  if (openness < pre) {
    const knocked = knockedOut(door, openness, duration, seeds.length);
    const pieces = fragmentPieces(seeds, targets, 0, true, maxDelay).map((p, i) => ({ ...p, hidden: knocked?.has(i) ?? false }));
    return { leaves: [{ ...doorway, moveOnly: true }], bars: [], ...fragmentBandsShape(door, env, pieces, { kind: KEY }), images: { pieces } };
  }
  const pieces = fragmentPieces(seeds, targets, (openness - pre) / (1 - pre), true, maxDelay);
  return { leaves: [], bars: [], ...fragmentBandsShape(door, env, pieces, { kind: KEY }), images: { pieces, byHeight: true } };
}

// Blast doors do not reassemble: closing takes no time.
function timing(door, opening) {
  if (!opening) return { duration: 0, bashes: [], blast: null };
  const duration = durationMs(door.duration);
  return {
    duration,
    bashes: blastKnocks(duration).map(k => ({ at: Math.round(k.at * duration), strength: Math.round(k.strength * 100) / 100 })),
    blast: Math.round(blastExplodesAt(duration) * duration)
  };
}

export const blast = {
  key: KEY,
  label: "SLOWDOORS.AnimationTypes.Blast",
  imageFrom: "ascend",
  texture: "samples/blast-hazard.webp",
  drawn: true,
  mural: "pieces",
  peek: null,
  reveals: false,
  lightBlockers: null,
  ceiling: false,
  overhead: true,
  strength: false,
  bars: true,
  pieceScale: false,
  fragments: true,
  ring: false,
  wings: false,
  arc: false,
  passThrough: { allowed: false, default: false, signed: false, amplitude: 0.75, echoes: false, echo: 0, turns: false, firstMs: null },
  closedPanel: false,
  proximity: false,
  slams: true,
  barred: false,
  slats: false,
  sinks: false,
  snapsShut: true,
  ease: "linear",
  shape,
  passShape: (door, push, env) => pushedOpen(blast, door, push, env),
  timing,
  explodesAt: door => blastExplodesAt(door.duration),
  roof: null,
  touch: null
};
