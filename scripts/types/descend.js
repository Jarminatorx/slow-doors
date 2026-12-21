import { doorwayLights } from "../core/lights.js";
import { risePassShape, riseShape } from "../core/rise.js";
import { pushOpenness } from "../core/shape.js";
import { neverExplodes, plainTiming } from "../core/swing-timing.js";

// It blocks from the floor to its sinking top, and above the doorway.
function lightBlockers(door, openness, env) {
  const o = Math.min(Math.max(openness, 0), 1);
  return doorwayLights(door, env, (push, { floor, wallTop, height }) => {
    push(door.coords, floor, floor + (1 - o) * height);
    push(door.coords, floor + height, wallTop);
  });
}

export const descend = {
  key: "descend",
  label: null,
  imageFrom: null,
  texture: "samples/descend-stone-slab.webp",
  drawn: true,
  mural: "panel",
  peek: null,
  reveals: true,
  lightBlockers,
  ceiling: false,
  overhead: false,
  strength: true,
  bars: true,
  pieceScale: false,
  fragments: false,
  ring: false,
  wings: false,
  arc: false,
  passThrough: { allowed: true, default: false, signed: false, amplitude: 0.75, echoes: true, echo: 0, turns: false, firstMs: null },
  closedPanel: false,
  proximity: false,
  slams: false,
  barred: true,
  slats: false,
  sinks: true,
  snapsShut: false,
  ease: "inOut",
  shape: (door, openness, env) => riseShape(door, openness, env, true),
  passShape: (door, push, env) => risePassShape(door, pushOpenness(push), env),
  timing: plainTiming,
  explodesAt: neverExplodes,
  roof: null,
  touch: null
};
