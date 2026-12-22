import { senseOf, setRealEdgeSense } from "../host/edges.js";
import { MODULE_ID } from "../host/settings.js";
import { markDoorBusy } from "./busy-icon.js";
import { drawImages, drawRestImages } from "./door-pictures.js";
import { deleteDoorEdgesOnly, placeShape } from "./door-pieces.js";
import { doorBarLayout, doorView, keepsClosedPanel, panelShape, pushedShape } from "./door-shapes.js";
import { closedSense, doorAnimation, isOpen, isPassThroughDoor } from "./door-state.js";
import { movementRunner } from "./movement-runner.js";
import { placeRestPanel } from "./rest-panels.js";
import { doorUnseen } from "./unseen.js";

// The shape a moving door takes now. A frame reads every setting afresh, so a change shows at once; the timing stays as
// the movement started. `shapeArgs`: { s, side, at, gap, walked } for a door pushed aside.
function movingShape(door, motion, { openness, shapeArgs }) {
  const doorDoc = door.doc;
  const animation = { ...doorAnimation(doorDoc), duration: motion.duration, slam: motion.slam };
  const view = doorView(doorDoc, { coords: motion.coords, animation, closing: motion.targetState !== 1 });
  if (shapeArgs) {
    const { walked, ...push } = shapeArgs;
    return pushedShape(view, push, { passable: walked || isPassThroughDoor(doorDoc) });
  }
  // Turning, it still lets tokens through.
  return panelShape(view, openness, { passable: view.type.passThrough.turns && isPassThroughDoor(doorDoc) });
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
