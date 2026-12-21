import { typeOf } from "../types/registry.js";
import { drawRestImages } from "./door-pictures.js";
import { placeShape } from "./door-pieces.js";
import { doorBarLayout, doorPanelShape, keepsClosedPanel } from "./door-shapes.js";
import { closedSense, doorAnimation, isOpen, isPassThroughDoor } from "./door-state.js";
import { doors } from "./doors.js";
import { deleteEdgeEverywhere, edgeClassOf, edgesGone, heldOpenSense, isGlassDoor, senseOf, setRealEdgeSense, syntheticEdgeIds } from "./edges.js";
import { doorFlags, isDestroyedDoor } from "./flags.js";
import { removeDoorImages } from "./images.js";
import { refreshPerception } from "./perception.js";
import { isGloballyDisabled } from "./settings.js";

// A door at rest keeps a panel when it is open, for the leaf that stands aside, and when it is shut but lets something
// through. A solid shut door has none: its real Edge blocks. Answers the edge ids placed.
export function placeRestPanel(doorDoc) {
  if (!doorDoc.door) return [];
  if (!doorFlags(doorDoc).enabled) return [];
  const open = isOpen(doorDoc);
  // A destroyed door blocks nothing and has no panel, open or shut.
  if (isDestroyedDoor(doorDoc)) {
    if (!open) setRealEdgeSense(doorDoc, heldOpenSense());
    removeDoorImages(doors.get(doorDoc.id));
    return [];
  }
  const bars = doorBarLayout(doorDoc);
  const { turns } = typeOf(doorAnimation(doorDoc).animType).passThrough;
  const passable = (!open || turns) && isPassThroughDoor(doorDoc);
  if (!open && !keepsClosedPanel(doorDoc, bars)) {
    // Walk through: no movement block. Glass: no sight or light block.
    if (passable || isGlassDoor(doorDoc)) setRealEdgeSense(doorDoc, closedSense(doorDoc));
    drawRestImages(doorDoc); // no panel, but our pieces stay drawn
    return [];
  }
  if (!edgeClassOf(doorDoc)) return [];
  if (!open) setRealEdgeSense(doorDoc, heldOpenSense());
  const shape = doorPanelShape(doorDoc, [...doorDoc.c], 1, open ? 1 : 0, doorAnimation(doorDoc), bars);
  if (passable) shape.passable = true;
  return placeShape(doors.ensure(doorDoc), shape, senseOf(doorDoc)); // open reveal door: no panel
}

function deleteDoorEdges(doorId) {
  const door = doors.get(doorId);
  if (!door) return;
  const had = door.edges.length > 0;
  door.strip();
  if (had) edgesGone(doorId);
}

// Gives a shut door's real Edge back its sense. An open door's real Edge is core's, never touched.
function clearRestPanel(doorDoc) {
  deleteDoorEdges(doorDoc.id);
  if (doorDoc.door && !isOpen(doorDoc)) setRealEdgeSense(doorDoc, closedSense(doorDoc));
}

// Rebuilds one resting door after its settings or geometry changed.
export function refreshRestPanel(doorDoc) {
  if (!canvas.ready || !canvas.edges) return;
  clearRestPanel(doorDoc);
  if (!isGloballyDisabled()) placeRestPanel(doorDoc);
  refreshPerception(doorDoc);
}

export function restoreDoorPanels({ refresh = true } = {}) {
  const placed = [];
  if (!canvas.ready || !canvas.edges || isGloballyDisabled()) return placed;
  for (const wall of canvas.walls.placeables) {
    if (!wall.isDoor) continue;
    if (doors.motions.has(wall.id)) continue; // its own transition owns its edges
    placed.push(...placeRestPanel(wall.document));
  }
  if (refresh) refreshPerception();
  return placed;
}

// Lays again everything this module keeps in the edge collections: the resting panels and each movement's current one.
// Idempotent. Answers the edge ids placed.
export function reapplyEdges() {
  if (!canvas.ready || !canvas.edges || isGloballyDisabled()) return [];
  const placed = restoreDoorPanels({ refresh: false });
  for (const anim of doors.motions.values()) placed.push(...anim.reapply());
  return placed;
}

function cancelAllAnimations(reason) {
  for (const anim of [...doors.motions.values()]) anim.cancel(reason);
  for (const door of doors) door.motion = null;
}

// Safe at any time: the only state is in-memory edges and ticker callbacks.
export function resetAllAnimations() {
  cancelAllAnimations("cancelled");
  if (canvas.ready && canvas.edges) {
    for (const door of doors) door.strip();
    for (const id of syntheticEdgeIds()) deleteEdgeEverywhere(id);
    // Closed barred doors had their real Edge held open; give it back.
    for (const wall of canvas.walls.placeables) {
      if (wall.isDoor && !isOpen(wall.document)) setRealEdgeSense(wall.document, closedSense(wall.document));
    }
    refreshPerception();
  }
}
