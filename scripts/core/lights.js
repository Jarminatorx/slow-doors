import { heightUnits, wallBelow } from "./heights.js";
import { clamp01 } from "./segment.js";

// A door's light blockers, [{ segment, bottom, top }]: the wall under a raised doorway, then what `fill` adds.
// `fill(push, { floor, wallTop, height })` calls push(segment, bottom, top) for each blocker.
export function doorwayLights(door, env, fill) {
  const { bottom: floor, wallTop } = env.band;
  const height = heightUnits(env.band, door.flags.doorHeight, env.gridDistance);
  if (!(height > 0)) return [];
  const out = [];
  const push = (segment, bottom, top) => { if (top - bottom > 1e-3) out.push({ segment: [...segment], bottom, top }); };
  const below = wallBelow(env.band);
  if (below) push(door.coords, below.bottom, below.top);
  fill(push, { floor, wallTop, height });
  return out;
}

// A door that rises blocks from its bottom edge up.
export function risingLights(door, openness, env) {
  const o = clamp01(openness);
  return doorwayLights(door, env, (push, { floor, wallTop, height }) => push(door.coords, floor + o * height, wallTop));
}
