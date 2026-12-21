import { typeOf } from "../types/registry.js";
import { SceneEnv, doorBarLayout, doorPanelShape, settingsOf } from "./door-shapes.js";
import { doorAnimation, isOpen } from "./door-state.js";
import { doors } from "./doors.js";
import { doorFlags, isDestroyedDoor } from "./flags.js";
import { doorMeshesOf, drawShapeImages, removeDoorImages } from "./images.js";
import { isGloballyDisabled } from "./settings.js";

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
  return typeOf(doorAnimation(doorDoc).animType).drawn ? "slice" : "core";
}

export const drawImages = (door, images) => drawShapeImages(door, images, doorGraphicMode(door.doc, door.motion?.graphic));

// Whether this door shows our pieces instead of Foundry's image.
export function wantsDoorImages(doorDoc) {
  if (!doorDoc?.door || isGloballyDisabled() || !doorFlags(doorDoc).enabled || isDestroyedDoor(doorDoc)) return false;
  return typeOf(doorAnimation(doorDoc).animType).drawn && doorGraphicMode(doorDoc, doors.get(doorDoc.id)?.motion?.graphic) !== "core";
}

export function peekImages(doorDoc, look) {
  const leafConfig = doorAnimation(doorDoc);
  const { peek } = typeOf(leafConfig.animType);
  if (typeof peek !== "function") return null;
  const coords = [...doorDoc.c];
  return peek(settingsOf(doorDoc, coords, leafConfig), look, new SceneEnv(doorDoc, coords));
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
  const shape = doorPanelShape(doorDoc, [...doorDoc.c], 1, isOpen(doorDoc) ? 1 : 0, doorAnimation(doorDoc), doorBarLayout(doorDoc));
  drawImages(door, shape.images);
}
