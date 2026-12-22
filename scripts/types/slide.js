import { leavesShape, pushedLeaves, slideLeaves } from "../core/leaves.js";
import { defineType } from "./define.js";

export const slide = defineType({
  key: "slide",
  texture: "samples/slide-shoji.webp",
  drawn: true,
  mural: "leaves",
  barsGroup: true,
  shape: (door, openness) => leavesShape(slideLeaves(door.coords, openness, door), door),
  passShape: (door, push) => pushedLeaves(slideLeaves, door, push, false)
});
