import { doorwayLights } from "../core/lights.js";
import { risePassShape, riseShape } from "../core/rise.js";
import { clamp01 } from "../core/segment.js";
import { pushOpenness } from "../core/shape.js";
import { defineType } from "./define.js";

// It blocks from the floor to its sinking top, and above the doorway.
function lightBlockers(door, openness, env) {
  const o = clamp01(openness);
  return doorwayLights(door, env, (push, { floor, wallTop, height }) => {
    push(door.coords, floor, floor + (1 - o) * height);
    push(door.coords, floor + height, wallTop);
  });
}

export const descend = defineType({
  key: "descend",
  texture: "samples/descend-stone-slab.webp",
  drawn: true,
  mural: "panel",
  reveals: true,
  lightBlockers,
  barsGroup: true,
  slams: false,
  sinks: true,
  shape: (door, openness, env) => riseShape(door, openness, env, true),
  passShape: (door, push, env) => risePassShape(door, pushOpenness(push), env)
});
