import { doorwayLeaf, leavesShape, slideLeaves } from "./leaves.js";
import { MIN_REVEAL_PX, revealEndBlend, revealFlat, revealRadius } from "./reveal.js";

// One piece per Foundry door mesh, copying it: the mesh stays hidden while Foundry keeps animating it.
export function mirrorPieces(count, segment, alpha = 1) {
  return Array.from({ length: Math.max(count, 1) }, (_, i) => ({ mirror: i, alpha, segment: [...segment], window: [0, 1] }));
}

// The height band of a barred door's bars while it rises or sinks, or null when the doorway has no finite height.
// `risen`: the bars are off the doorway's floor, so a sweep sees under them by their own bottom.
export function barBand(band, openness, sinks) {
  const bottom = Number(band.bottom), top = Number(band.top);
  if (!Number.isFinite(bottom) || !Number.isFinite(top) || !(top > bottom)) return null;
  const lift = (top - bottom) * Math.min(Math.max(openness, 0), 1);
  return sinks ? { bottom, top: top - lift } : { bottom: bottom + lift, top, risen: true };
}

// A door that rises out of the doorway or sinks into the floor: the view through it widens as it goes.
export function riseShape(door, openness, env, sinks) {
  const { coords, bars } = door;
  const doorway = doorwayLeaf(coords);
  const images = { pieces: mirrorPieces(env.meshCount, coords) };
  if (openness >= 1) return { leaves: [], bars: [], images };
  const radius = revealRadius(door, env) * openness;
  if (openness > 0 && bars.length) return { leaves: [doorway], bars, barBand: barBand(env.band, openness, sinks), images };
  if (openness <= 0 || bars.length || radius < MIN_REVEAL_PX) return { leaves: [doorway], bars, images };
  return { leaves: [{ ...doorway, moveOnly: true }], bars: [], reveal: revealFlat(coords, radius, revealEndBlend(openness), env.revealLimits), images };
}

// Pushed through, it slides aside and its image fades as it goes.
export function risePassShape(door, openness, env) {
  const shape = leavesShape(slideLeaves(door.coords, openness, door), door.bars);
  shape.images.pieces = mirrorPieces(env.meshCount, door.coords, 1 - 0.85 * openness);
  return shape;
}
