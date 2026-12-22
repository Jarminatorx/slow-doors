import { leavesShape, pushedLeaves, swivelLeaves } from "../core/leaves.js";
import { defineType } from "./define.js";

export const swivel = defineType({
  key: "swivel",
  texture: "samples/swing-painted-panel.webp",
  drawn: true,
  mural: "leaves",
  barsGroup: true,
  passThrough: { signed: true, amplitude: 0.6 },
  shape: (door, openness) => leavesShape(swivelLeaves(door.coords, openness, door), door),
  passShape: (door, push) => pushedLeaves(swivelLeaves, door, push, true)
});
