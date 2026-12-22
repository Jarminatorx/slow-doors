import { doors } from "../host/doors.js";
import { doorFlags, isDestroyedDoor, isStandingDoor } from "../host/flags.js";
import { doorMeshesOf, drawShapeImages, removeDoorImages } from "../host/images.js";
import { isGloballyDisabled } from "../host/settings.js";
import { doorView, typeShape } from "./door-shapes.js";
import { doorType, isOpen } from "./door-state.js";

export function applyDestroyedLook(wall) {
  const doc = wall?.document;
  if (!doc?.door || doors.get(doc.id)?.images) return; // our pieces manage the meshes meanwhile
  const hide = isDestroyedDoor(doc);
  for (const m of doorMeshesOf(doc)) if (m.renderable === hide) m.renderable = !hide;
}

// "core": Foundry's own door animation. "slice": the door texture cut into one piece per slat.
// "tile": the whole texture on each slat.
// `forced`: a Foundry-type door being pushed, which Foundry can't animate, has a motion that names the mode this module draws it in.
export function doorGraphicMode(doorDoc, forced = null) {
  if (forced) return forced;
  const chosen = doorFlags(doorDoc).graphic;
  if (chosen) return chosen;
  return doorType(doorDoc).drawn ? "slice" : "core";
}

export const drawImages = (door, images) => drawShapeImages(door, images, doorGraphicMode(door.doc, door.motion?.graphic));

// Whether this door shows our pieces instead of Foundry's image.
export function wantsDoorImages(doorDoc) {
  if (!doorDoc?.door || isGloballyDisabled() || !isStandingDoor(doorDoc)) return false;
  return doorType(doorDoc).drawn && doorGraphicMode(doorDoc, doors.get(doorDoc.id)?.motion?.graphic) !== "core";
}

export function peekImages(doorDoc, look) {
  const view = doorView(doorDoc, { coords: [...doorDoc.c] });
  return view.type.peek ? view.type.peek(view.settings, look, view.env) : null;
}

// The images of a door at rest, without touching its edges.
export function drawRestImages(doorDoc) {
  if (!canvas.ready || !wantsDoorImages(doorDoc)) return removeDoorImages(doors.get(doorDoc.id));
  const door = doors.ensure(doorDoc);
  const look = door.peek;
  if (look?.amount > 0 && !isOpen(doorDoc)) {
    const images = peekImages(doorDoc, look);
    if (images) return drawImages(door, images);
  }
  const open = isOpen(doorDoc);
  drawImages(door, typeShape(doorView(doorDoc, { coords: [...doorDoc.c], closing: !open }), open ? 1 : 0).images);
}
