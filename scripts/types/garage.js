import { doorwayLeaf, openSide } from "../core/leaves.js";
import { risingLights } from "../core/lights.js";
import { MIN_REVEAL_PX, revealEndBlend, revealFlat, revealRadius } from "../core/reveal.js";
import { barBand } from "../core/rise.js";
import { pushedOpen } from "../core/shape.js";
import { neverExplodes, plainTiming } from "../core/swing-timing.js";

// Through the widening gap the view first reaches only the floor just past the door, then races out as the gap nears
// eye height, so the reveal starts slow and accelerates.
const REVEAL_POWER = 2;
const PASSABLE_AT = 0.7;   // openness at which tokens fit underneath
const REACH_FT = 11;       // how far the raised door reaches into the garage
const PANELS = 4;
const STRIP_FADE = 0.25;   // the doorway strip fades over the last 25% of opening

// The image rolls up like a sectional door: panels ride up the doorway and along ceiling tracks to `side`, top panel
// first. A panel going up is edge-on; on the tracks it lies flat and shows its depth.
function garagePanels(coords, openness, side, pixelsPerUnit) {
  const [x1, y1, x2, y2] = coords;
  const L = Math.hypot(x2 - x1, y2 - y1) || 1;
  const ux = (x2 - x1) / L, uy = (y2 - y1) / L, nx = -uy * side, ny = ux * side;
  const H = REACH_FT * pixelsPerUnit; // the door's height, laid flat
  const o = Math.min(Math.max(openness, 0), 1);
  const n = PANELS, h = H / n, travel = o * H;
  // The door's top edge fades as the bottom panel leaves the doorway.
  const strip = Math.min(Math.max((1 - o) / STRIP_FADE, 0), 1);
  const pieces = [{ segment: [...coords], window: [0, 1], hidden: strip <= 0, alpha: strip }];
  let deepest = 0;
  for (let k = 0; k < n; k++) {                   // k = 0: the top panel
    const lo = H - (k + 1) * h + travel;          // along the track: up H, then inward
    const near = Math.max(lo - H, 0), far = Math.max(lo + h - H, 0);
    const mid = (near + far) / 2;
    deepest = Math.max(deepest, far);
    pieces.push({
      segment: [x1 + nx * mid, y1 + ny * mid, x2 + nx * mid, y2 + ny * mid],
      window: [0, 1], heightPx: far - near, band: [k / n, (k + 1) / n], hidden: far - near < 0.5
    });
  }
  const fade = deepest > 0
    ? { x: (x1 + x2) / 2 + nx * deepest / 2, y: (y1 + y2) / 2 + ny * deepest / 2, ux, uy, halfLength: L / 2, halfDepth: deepest / 2 }
    : null;
  return { pieces, overhead: o > 0, fade };
}

function shape(door, openness, env) {
  const { coords, bars } = door;
  const doorway = doorwayLeaf(coords);
  const images = garagePanels(coords, openness, openSide(door.direction), env.pixelsPerUnit ?? 20);
  if (openness >= 1) return { leaves: [], bars: [], images }; // stays up on its tracks
  const radius = revealRadius(door, env) * Math.pow(openness, REVEAL_POWER);
  if (openness <= 0) return { leaves: [doorway], bars, images };
  if (bars.length) return { leaves: [doorway], bars, barBand: barBand(env.band, openness, false), images };
  if (radius < MIN_REVEAL_PX) return { leaves: [doorway], bars, images };
  const leaves = openness < PASSABLE_AT ? [{ ...doorway, moveOnly: true }] : [];
  return { leaves, bars: [], reveal: revealFlat(coords, radius, revealEndBlend(openness), env.revealLimits), images };
}

export const garage = {
  key: "garage",
  label: "SLOWDOORS.AnimationTypes.Garage",
  imageFrom: "ascend",
  texture: "samples/garage-steel.webp",
  drawn: true,
  mural: "panel",
  peek: null,
  reveals: true,
  lightBlockers: risingLights,
  ceiling: false,
  overhead: true,
  strength: false,
  bars: true,
  pieceScale: false,
  fragments: false,
  ring: false,
  wings: false,
  arc: false,
  passThrough: { allowed: true, default: false, signed: false, amplitude: 0.75, echoes: true, echo: 0, turns: false, firstMs: null },
  closedPanel: false,
  proximity: false,
  slams: true,
  barred: true,
  slats: false,
  sinks: false,
  snapsShut: false,
  ease: "inOut",
  shape,
  passShape: (door, push, env) => pushedOpen(garage, door, push, env),
  timing: plainTiming,
  explodesAt: neverExplodes,
  roof: null,
  touch: null
};
