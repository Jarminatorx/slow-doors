import { irisAperture, irisBlades } from "../core/iris.js";
import { doorway, openSide } from "../core/leaves.js";
import { doorwayLights } from "../core/lights.js";
import { MIN_REVEAL_PX, revealEndBlend, revealIris, revealRadius } from "../core/reveal.js";
import { clamp01, segmentLength } from "../core/segment.js";
import { barredLeaves, move, pushedOpen } from "../core/shape.js";
import { defineType } from "./define.js";

const BLADE_PX = 25;   // roughly one blade per this much door

export function irisBladeCount(coords, detail = 1) {
  const n = 2 * Math.round(segmentLength(coords) / (BLADE_PX * detail) / 2);
  return Math.min(Math.max(n, 4), 16);
}

function shape(door, openness, env) {
  const { coords } = door;
  const images = irisBlades(coords, openness, irisBladeCount(coords, env.detail), openSide(door.direction), door.flags.pieceScale);
  if (openness >= 1) return { pieces: [], images };
  if (openness <= 0) return { pieces: barredLeaves([doorway(coords)], door), images };
  const { leaves, radius } = irisAperture(coords, openness, revealRadius(door, env));
  // A circle too small to draw would leave the view through it unlimited: stay solid.
  if (radius < MIN_REVEAL_PX) return { pieces: barredLeaves([doorway(coords)], door), images };
  return { pieces: [move([...coords], 0), ...barredLeaves(leaves, door), ...revealIris(coords, radius, revealEndBlend(openness), env.revealLimits)], images };
}

const LIGHT_STRIPS = 12;

// A circle in the doorway's plane, centred halfway up, reaching the doorway's corners when fully open. Strips the
// hole does not reach block full height; neighbours that block alike are merged.
function lightBlockers(door, openness, env) {
  const o = clamp01(openness);
  const [x1, y1, x2, y2] = door.coords;
  const width = Math.hypot(x2 - x1, y2 - y1) / ((env.pixelsPerUnit ?? 1) || 1);
  const n = env.lightStrips || LIGHT_STRIPS;
  const at = f => [x1 + (x2 - x1) * f, y1 + (y2 - y1) * f];
  return doorwayLights(door, env, (push, { floor, wallTop, height }) => {
    const rho = o * Math.hypot(width / 2, height / 2), mid = floor + height / 2;
    let run = null;
    const flush = () => { if (run) for (const [b, t] of run.parts) push([...at(run.from), ...at(run.to)], b, t); };
    for (let i = 0; i < n; i++) {
      const x = ((i + 0.5) / n - 0.5) * width;
      const h = rho > Math.abs(x) ? Math.sqrt(rho * rho - x * x) : 0;
      const parts = h <= 0 ? [[floor, wallTop]]
        : [[floor, mid - h], [Math.min(mid + h, floor + height), wallTop]].filter(([b, t]) => t - b > 1e-3);
      const key = parts.map(p => p.map(v => (Number.isFinite(v) ? v.toFixed(3) : v)).join(":")).join("|");
      if (run && run.key === key) { run.to = (i + 1) / n; continue; }
      flush();
      run = { key, parts, from: i / n, to: (i + 1) / n };
    }
    flush();
  });
}

export const iris = defineType({
  key: "iris",
  label: "SLOWDOORS.AnimationTypes.Iris",
  imageFrom: "ascend",
  texture: "samples/iris-steel.webp",
  drawn: true,
  reveals: true,
  lightBlockers,
  overhead: true,
  strength: false,
  bars: true,
  pieceScale: true,
  shape,
  passShape: (door, push, env) => pushedOpen(iris, door, push, env)
});
