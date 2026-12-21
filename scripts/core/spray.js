import { FLAG_SCHEMA } from "./flag-schema.js";
import { fragmentSeeds, fragmentTargets } from "./fragments.js";
import { heightUnits } from "./heights.js";
import { openSide } from "./leaves.js";
import { seededRandom } from "./random.js";
import { beyondWall } from "./reveal.js";
import { segmentLength } from "./segment.js";
import { fragment } from "./shape.js";

const FRAGMENT_PX = 12;

// One fragment per FRAGMENT_PX, 6 to 40, fewer at a lower piece detail, times the door's Density; never fewer than 2.
export function fragmentCount(coords, density = 1, detail = 1) {
  const limits = FLAG_SCHEMA.fragmentDensity;
  const d = Math.min(Math.max(Number(density) || 1, limits.min), limits.max);
  const base = Math.min(Math.max(Math.round(segmentLength(coords) / (FRAGMENT_PX * detail)), 6), 40);
  return Math.max(2, Math.round(base * d));
}

export const blastRadius = (flags, pixelsPerUnit) => flags.blastRadius * (pixelsPerUnit ?? 0);

// `kind` seeds the spray; `spray` is the type's own when the door sets none.
export function fragmentLayout(door, env, { kind, spray: ownSpray, chaos, maxSpread, maxDelay }) {
  const { fragmentSeed, fragmentDensity } = door.flags;
  const spray = door.flags.spray ?? ownSpray;
  const seeds = fragmentSeeds(door.id, fragmentCount(door.coords, fragmentDensity, env.detail), kind, fragmentSeed);
  const targets = fragmentTargets(door.coords, seeds, blastRadius(door.flags, env.pixelsPerUnit), openSide(door.direction), spray === "omni", chaos, maxSpread, spray === "spiral");
  return { seeds, targets, maxDelay };
}

// Each fragment's own height band, or null when they all stand the doorway's height. A piece is as tall as the
// doorway times its size and lifts as it flies by up to Height Scatter x the doorway's height; about a third stay on
// the floor. Seeded apart from the spray, so Height Scatter moves nothing sideways. Pieces stay under the wall's top.
const FRAGMENT_FLOOR_SHARE = 0.3;
function fragmentBands(door, env, pieces, { kind, scales = false }) {
  const { pieceScale, fragmentLift, fragmentSeed, doorHeight } = door.flags;
  const scaled = scales && pieceScale !== null && pieceScale !== 1;
  if (!(fragmentLift > 0) && !scaled) return null;
  const { bottom: floor, wallTop } = env.band;
  const H = heightUnits(env.band, doorHeight, env.gridDistance);
  if (!(H > 0)) return null;
  const random = seededRandom(`${door.id}:${kind}:${pieces.length}:${fragmentSeed}:lift`);
  return pieces.map(p => {
    const u = random();
    const h = H * Math.max(p.thickness ?? 1, 0);
    const lift = Math.max(0, (u - FRAGMENT_FLOOR_SHARE) / (1 - FRAGMENT_FLOOR_SHARE)) * fragmentLift * H * (p.flown ?? 0);
    let bottom = floor + lift, top = bottom + h;
    if (Number.isFinite(wallTop) && top > wallTop) { bottom = Math.max(floor, wallTop - h); top = Math.min(wallTop, bottom + h); }
    return { bottom, top, thrown: lift };   // thrown: the lift before the wall's top held it down
  });
}

// Each drawn fragment learns its lift, its elevation and its band. Answers the bands, one per drawn fragment, or null
// when they all stand the doorway's height. `seeding`: { kind, scales }, where `scales` says Piece Scale changes a height.
export function liftFragments(door, env, drawn, seeding) {
  const bands = fragmentBands(door, env, drawn, seeding);
  if (!bands) return null;
  const floor = env.band.bottom;
  const H = heightUnits(env.band, door.flags.doorHeight, env.gridDistance) || 1;
  drawn.forEach((p, i) => {
    p.liftUnits = Math.max(bands[i].bottom - floor, 0);
    // Drawn as big as Height Scatter threw it, even where the wall's top holds it lower: blocking keeps its real band.
    p.liftShare = Math.max(bands[i].thrown ?? p.liftUnits, p.liftUnits) / H;
    // Drawn at its top: seen from above a piece covers whatever is lower than its top.
    p.elevation = bands[i].top;
    p.muralBand = { bottom: bands[i].bottom, top: bands[i].top };
  });
  return bands;
}

// Onto `out`, the fragments that block: each one drawn, but for those past a wall as seen from the doorway's middle. Such a piece
// is in another room, where it would cut sight at a Blast Radius bigger than its own room.
export function fragmentBlockers(out, drawn, bands, walls) {
  let n = 0;
  drawn.forEach((p, i) => {
    if (p.hidden) return;
    const at = n++;
    if (!walls || !beyondWall(walls, p.segment)) out.push(fragment(p.segment, at, bands ? bands[i] : null));
  });
  return out;
}
