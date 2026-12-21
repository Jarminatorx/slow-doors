import { doorway, leavesShape, slideLeaves } from "./leaves.js";
import { MIN_REVEAL_PX, revealEndBlend, revealFlat, revealRadius } from "./reveal.js";
import { barredLeaves, move, reveal } from "./shape.js";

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
  const images = { pieces: mirrorPieces(env.meshCount, coords) };
  if (openness >= 1) return { pieces: [], images };
  const radius = revealRadius(door, env) * openness;
  if (openness > 0 && bars.length) return { pieces: barredLeaves([doorway(coords)], door, barBand(env.band, openness, sinks)), images };
  if (openness <= 0 || radius < MIN_REVEAL_PX) return { pieces: barredLeaves([doorway(coords)], door), images };
  const bounds = revealFlat(coords, radius, revealEndBlend(openness), env.revealLimits);
  return { pieces: [move([...coords], 0), ...bounds.map((b, n) => reveal(b.segment, n, b.tag))], images };
}

// Pushed through, it slides aside and its image fades as it goes.
export function risePassShape(door, openness, env) {
  const shape = leavesShape(slideLeaves(door.coords, openness, door), door);
  shape.images.pieces = mirrorPieces(env.meshCount, door.coords, 1 - 0.85 * openness);
  return shape;
}
