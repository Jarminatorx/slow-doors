import { closedRing, fragmentPieces } from "../core/fragments.js";
import { doorway } from "../core/leaves.js";
import { barredLeaves, move, pushedOpen } from "../core/shape.js";
import { fragmentBlockers, fragmentLayout, liftFragments } from "../core/spray.js";
import { neverExplodes, plainTiming } from "../core/swing-timing.js";

const KEY = "scifi";
const PASSABLE_AT = 0.5;

// From a perfect ring at Randomness 0 to a scattered swarm at 1.
function layout(door, env) {
  const wild = door.flags.fragmentRandomness;
  return fragmentLayout(door, env, { kind: KEY, spray: "omni", chaos: wild, maxSpread: 1.3, maxDelay: 0.3 * wild });
}

function shape(door, openness, env) {
  const { coords } = door;
  const { seeds, targets, maxDelay } = layout(door, env);
  const grow = door.flags.pieceScale ?? 1;
  // Slamming shut, every piece arrives together, at speed.
  const drawn = fragmentPieces(seeds, targets, Math.max(openness, 0), false, door.slam ? 0 : maxDelay, !!door.slam, grow);
  if (openness <= 0) return { pieces: barredLeaves([doorway(coords)], door), images: { pieces: drawn } };
  const pieces = openness < PASSABLE_AT ? [move([...coords], 0)] : [];
  const bands = liftFragments(door, env, drawn, { kind: KEY, scales: true });
  // Grown pieces float overhead, where no ring stands.
  if (door.flags.fragmentRing && !(grow > 1)) closedRing(pieces, drawn, coords, bands, env.roomWalls);
  return { pieces: fragmentBlockers(pieces, drawn, bands, env.roomWalls), images: { pieces: drawn, byHeight: true } };
}

export const scifi = {
  key: KEY,
  label: "SLOWDOORS.AnimationTypes.Scifi",
  imageFrom: "ascend",
  texture: "samples/scifi-cyan.webp",
  drawn: true,
  mural: "pieces",
  peek: null,
  reveals: false,
  lightBlockers: null,
  ceiling: false,
  overhead: true,
  strength: false,
  bars: true,
  pieceScale: true,
  fragments: true,
  ring: true,
  wings: false,
  arc: false,
  passThrough: { allowed: true, default: true, signed: false, amplitude: 0.75, echoes: true, echo: 0, turns: false, firstMs: null },
  closedPanel: false,
  proximity: true,
  slams: true,
  barred: false,
  slats: false,
  sinks: false,
  snapsShut: false,
  ease: "linear",
  shape,
  // Pushed or echoing, the pieces move together.
  passShape: (door, push, env) => pushedOpen(scifi, { ...door, slam: true }, push, env),
  timing: plainTiming,
  explodesAt: neverExplodes,
  roof: null,
  touch: null
};
