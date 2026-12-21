import { risingLights } from "../core/lights.js";
import { risePassShape, riseShape } from "../core/rise.js";
import { pushOpenness } from "../core/shape.js";
import { neverExplodes, plainTiming } from "../core/swing-timing.js";

export const ascend = {
  key: "ascend",
  label: null,
  imageFrom: null,
  texture: "samples/ascend-portcullis.webp",
  drawn: true,
  mural: "panel",
  peek: null,
  reveals: true,
  lightBlockers: risingLights,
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
  sinks: false,
  snapsShut: false,
  ease: "inOut",
  shape: (door, openness, env) => riseShape(door, openness, env, false),
  passShape: (door, push, env) => risePassShape(door, pushOpenness(push), env),
  timing: plainTiming,
  explodesAt: neverExplodes,
  roof: null,
  touch: null
};
