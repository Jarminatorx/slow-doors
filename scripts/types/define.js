import { leavesShape, stillLeaves } from "../core/leaves.js";
import { neverExplodes, plainTiming } from "../core/swing-timing.js";

const stillShape = door => leavesShape(stillLeaves(door.coords, door.isDoubleDoor), door);

// imageFrom  the Foundry type whose image movement an added type borrows; null on Foundry's own five
// mural      what api.doorPieces reports: "panel" one rising panel, "leaves" the leaves, "pieces" each drawn piece with its slice of the picture, null no mapping
// strength   the type uses Foundry's Animation Strength
// barsGroup  the window offers the Bars group; barred: bars are laid across the doorway; slats: Bars counts slats
// passThrough.default  Walk Through is on until unticked
// passThrough.signed   a push swings it one way and the echo swings it the other
// passThrough.echo     the Walk-through Echo count when unset
// passThrough.turns    a push turns it one step on and it stays there, open or shut
// passThrough.firstMs  the first swing of a push; null: half the door's duration
// closedPanel  closed, it is never just its wall
// proximity    Proximity is on until unticked
// slams        closing with a Closing Echo, it speeds up into the frame; false where the image copies Foundry's
// sinks        its panel sinks into the floor
// snapsShut    closing takes no time
// ease         "inOut", or "linear" where the type times its own phases
//
// shape(door, openness, env) and passShape(door, push, env) answer { pieces, images }, the pieces made by core/shape.js.
// timing(door, opening) and explodesAt(door) are on every type.
// rattleShape(door, push, env) is how a rattle draws a type whose pushed shape doesn't suit one; null: as pushed.
// lightBlockers(door, openness, env), peek(door, look, env), roof(door, env) and touch(door, env) are null where a type has none.
// door  { id, coords, flags, strength, direction, isDoubleDoor, duration, slam, bars, closing, glassGaps }: settings the caller read
// env   { gridSize, gridDistance, pixelsPerUnit, detail, lightStrips, band, revealLimits, meshCount, roomWalls }: what the scene supplies
// push  { s, side, at, gap }    look  { amount, at, side, size }

const PASS_THROUGH = { allowed: true, default: false, signed: false, amplitude: 0.75, echoes: true, echo: 0, turns: false, firstMs: null };

// An Animation Type another module registered: Slow Doors draws nothing for it and Foundry animates its image; a
// pass-through or an echo moves plain leaves. A type of Slow Doors states the fields in which it differs.
const DEFAULTS = {
  key: null,
  label: null,
  imageFrom: null,
  texture: "door.webp",
  drawn: false,
  mural: null,
  peek: null,
  reveals: false,
  lightBlockers: null,
  ceiling: false,
  overhead: false,
  strength: true,
  barsGroup: false,
  pieceScale: false,
  fragments: false,
  ring: false,
  wings: false,
  arc: false,
  passThrough: PASS_THROUGH,
  closedPanel: false,
  proximity: false,
  slams: true,
  barred: true,
  slats: false,
  sinks: false,
  snapsShut: false,
  ease: "inOut",
  shape: stillShape,
  passShape: stillShape,
  rattleShape: null,
  timing: plainTiming,
  explodesAt: neverExplodes,
  roof: null,
  touch: null
};

function refuseStray(fields, known, name) {
  const stray = Object.keys(fields).find(field => !(field in known));
  if (stray) throw new Error(`Slow Doors type ${name}: ${stray} is no field`);
}

export function defineType(fields = {}) {
  refuseStray(fields, DEFAULTS, fields.key);
  refuseStray(fields.passThrough ?? {}, PASS_THROUGH, `${fields.key}.passThrough`);
  return Object.freeze({ ...DEFAULTS, ...fields, passThrough: Object.freeze({ ...PASS_THROUGH, ...fields.passThrough }) });
}
