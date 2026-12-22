import { leavesShape, pushedLeaves, swingLeaves } from "../core/leaves.js";
import { defineType } from "./define.js";

export const swing = defineType({
  key: "swing",
  drawn: true,
  mural: "leaves",
  barsGroup: true,
  passThrough: { signed: true, amplitude: 0.9 },
  shape: (door, openness) => leavesShape(swingLeaves(door.coords, openness, door), door),
  passShape: (door, push) => pushedLeaves(swingLeaves, door, push, true)
});
