import { typeOf } from "../types/registry.js";
import { markDoorBusy } from "./busy-icon.js";
import { drawImages, drawRestImages } from "./door-pictures.js";
import { deleteDoorEdgesOnly, placeShape } from "./door-pieces.js";
import { doorBarLayout, doorPanelShape, keepsClosedPanel, passThroughShape } from "./door-shapes.js";
import { closedSense, doorAnimation, isOpen, isPassThroughDoor } from "./door-state.js";
import { senseOf, setRealEdgeSense } from "./edges.js";
import { movementRunner } from "./movement-runner.js";
import { placeRestPanel } from "./rest-panels.js";
import { MODULE_ID } from "./settings.js";
import { doorUnseen } from "./unseen.js";

// The shape a moving door takes now. A frame reads every setting afresh, so a change shows at once; the timing stays as
// the movement started. `push`: { s, side, at, gap, walked } for a door pushed aside.
function movingShape(door, motion, { openness, shapeArgs: push }) {
  const doorDoc = door.doc;
  const live = { ...doorAnimation(doorDoc), duration: motion.duration, slam: motion.slam };
  const bars = doorBarLayout(doorDoc);
  if (push) {
    const shape = passThroughShape(doorDoc, motion.coords, push.s, push.side, live, bars, push.at, push.gap);
    if (push.walked || isPassThroughDoor(doorDoc)) shape.passable = true;
    return shape;
  }
  const progress = motion.targetState === 1 ? openness : 1 - openness;
  const shape = doorPanelShape(doorDoc, motion.coords, progress, motion.targetState, live, bars);
  if (typeOf(live.animType).passThrough.turns && isPassThroughDoor(doorDoc)) shape.passable = true; // turning, it still lets tokens through
  return shape;
}

// A door that has finished closing. One that keeps no panel shut hands its blocking back to the real Edge first and
// loses its panel second, so the doorway is never unblocked. Any other panel stays where it ended: it is the rest panel.
function shutPanel(door) {
  const doorDoc = door.doc;
  if (keepsClosedPanel(doorDoc, doorBarLayout(doorDoc))) return;
  try { setRealEdgeSense(doorDoc, closedSense(doorDoc)); }
  catch (err) { console.error(`${MODULE_ID} | failed to restore the real edge after closing:`, err); }
  deleteDoorEdgesOnly(doorDoc.id);
  drawRestImages(doorDoc); // our closed pieces stay, if this door uses them
}

// A door pushed aside is back where it rests: shut, or turned once round.
function backToRest(door) {
  const doorDoc = door.doc;
  if (!isOpen(doorDoc)) setRealEdgeSense(doorDoc, closedSense(doorDoc));
  deleteDoorEdgesOnly(doorDoc.id);
  if (keepsClosedPanel(doorDoc, doorBarLayout(doorDoc))) placeRestPanel(doorDoc);
  else drawRestImages(doorDoc);
}

export const { run } = movementRunner({
  shape: movingShape,
  lay: (door, shape) => placeShape(door, shape, senseOf(door.doc)),
  draw: (door, shape) => drawImages(door, shape.images),
  drawRest: door => drawRestImages(door.doc),
  unseen: door => doorUnseen(door.doc),
  busy: (door, on) => markDoorBusy(door.doc, on),
  shut: shutPanel,
  backToRest
});
