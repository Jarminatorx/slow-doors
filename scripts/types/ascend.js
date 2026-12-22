import { risingLights } from "../core/lights.js";
import { risePassShape, riseShape } from "../core/rise.js";
import { pushOpenness } from "../core/shape.js";
import { defineType } from "./define.js";

export const ascend = defineType({
  key: "ascend",
  texture: "samples/ascend-portcullis.webp",
  drawn: true,
  mural: "panel",
  reveals: true,
  lightBlockers: risingLights,
  barsGroup: true,
  slams: false,
  shape: (door, openness, env) => riseShape(door, openness, env, false),
  passShape: (door, push, env) => risePassShape(door, pushOpenness(push), env)
});
