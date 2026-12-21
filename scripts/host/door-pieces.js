import { segmentLength } from "../core/segment.js";
import { ROLES } from "../core/shape.js";
import { typeOf } from "../types/registry.js";
import { drawImages } from "./door-pictures.js";
import { SceneEnv, settingsOf, typeFrame } from "./door-shapes.js";
import { animationOf, doorAnimation, isOpen } from "./door-state.js";
import { doors } from "./doors.js";
import { edgeClassOf, edgesGone } from "./edges.js";
import { doorFlags, isDestroyedDoor } from "./flags.js";
import { doorElevations, doorHeightUnits } from "./heights.js";
import { placeDoorPanel } from "./panel.js";
import { syncRoof } from "./roofs.js";

// What a shape draws for a type whose `mural` is "pieces", [{ segment, u, bottom?, top? }], or null when its pieces do
// not map onto the door's picture: Foundry's own image, or Sci-fi pieces grown to float overhead.
function muralPiecesOf(doorDoc, shape) {
  const type = doorAnimation(doorDoc).animType;
  if (typeOf(type).mural !== "pieces") return null;
  const drawn = shape?.images?.pieces;
  if (!Array.isArray(drawn) || drawn.some(p => p.mirror !== undefined || !Array.isArray(p.window))) return null;
  if (typeOf(type).pieceScale && Number(doorFlags(doorDoc).pieceScale) > 1) return null;
  const r = v => Math.round(v * 100) / 100;
  return drawn.filter(p => !p.hidden && Array.isArray(p.segment) && segmentLength(p.segment) >= 0.5)
    .map(p => ({ segment: [...p.segment], u: [...p.window],
      ...(p.muralBand && Number.isFinite(p.muralBand.bottom) && Number.isFinite(p.muralBand.top) ? { bottom: r(p.muralBand.bottom), top: r(p.muralBand.top) } : {}) }));
}

// api.doorPieces, which Wall Murals reads: { state, open, live, doorway: { bottom, top }, pieces: [{ segment, u, bottom?, top? }] },
// or null for a wall that is no door. `u`: the stretch of the door's picture the piece carries, 0 at end a; null when it
// has no clean mapping. Heights are absolute, in scene units. `live`: what the panel laid, while the door moves or rests
// with one. Otherwise the layout its type gives at rest, for doors this module does not run too.
export function doorPieces(docOrId) {
  return doorPiecesOf(docOrId);
}

function doorPiecesOf(docOrId) {
  const doc = typeof docOrId === "string" ? canvas.walls?.get?.(docOrId)?.document : docOrId;
  if (!doc?.door) return null;
  const placed = doors.get(doc.id)?.pieces ?? null;
  const info = placed?.info;
  const r = v => Math.round(v * 100) / 100;
  const rest = !info;
  const animation = doorAnimation(doc);
  const animType = info?.animType ?? animation.animType;
  const open = rest ? (isOpen(doc) ? 1 : 0) : info.openness;
  const coords = info?.coords ?? [...doc.c];
  const state = open >= 1 ? "open" : open <= 0 ? "closed" : "moving";
  const live = !rest;
  // The doorway in its wall (Door Bottom / Door Top, absolute; top Infinity =
  // as tall as a wall with no top), from the one height model (doorFrame).
  const frame = typeFrame(doc, coords, { ...animationOf(doc), animType });
  const doorway = { bottom: r(frame.doorBottom), top: r(frame.doorTop) };
  if (rest && doorFlags(doc).enabled && isDestroyedDoor(doc)) return { state: "open", open: 1, live, doorway, pieces: [] };
  const { mural } = typeOf(animType);
  if (mural === "panel") {
    // Garage: rolls up into the room like Ascend rises; what stands
    // in the doorway is the panel's lower part, as Ascend's.
    const { floor } = doorElevations(doc);
    const H = doorHeightUnits(doc);
    const shift = (typeOf(animType).sinks ? -1 : 1) * open * H;
    return { state, open, live, doorway, pieces: [{ segment: [...coords], u: [0, 1], bottom: r(floor + shift), top: r(floor + H + shift) }] };
  }
  if (mural === "leaves") {
    const all = rest ? typeOf(animType).shape(settingsOf(doc, coords, animation), open, new SceneEnv(doc, coords)).pieces : info.pieces;
    const pieces = all.filter(p => ROLES[p.role].leaf).map(p => ({ segment: [...p.segment], u: [...p.window] }));
    return { state, open, live, doorway, pieces };
  }
  // Slow Doors' own types that map: what it drew, each with its
  // slice. Closed and resting with no panel: the whole picture in the doorway;
  // open and resting with none: nothing.
  if (mural === "pieces") {
    const drawn = placed?.drawn;
    if (drawn) return { state, open, live, doorway, pieces: drawn.map(p => ({ ...p, segment: [...p.segment], u: [...p.u] })) };
    if (rest && !placed) return { state, open, live, doorway, pieces: state === "closed" ? [{ segment: [...coords], u: [0, 1] }] : [] };
  }
  // The rest (Iris, Revolving, and pieces that don't map): what it laid down,
  // u null. Closed and resting with no panel: the doorway itself.
  const laid = (placed?.laid ?? []).filter(g => !g.moveOnly);
  const pieces = laid.length || !rest || state !== "closed" ? laid.map(g => ({ segment: [...g.segment], u: null }))
    : [{ segment: [...coords], u: null }];
  return { state, open, live, doorway, pieces };
}

export function deleteDoorEdgesOnly(doorId) {
  if (doors.get(doorId)?.clearPanel()) edgesGone(doorId);
}

// Lays the shape's panel on the door's record, then its roof and its images. Answers the edge ids laid.
export function placeShape(door, shape, sense) {
  if (door.edges.length) edgesGone(door.id);
  shape.drawn = muralPiecesOf(door.doc, shape);
  const ids = placeDoorPanel(door, edgeClassOf(door.doc), shape, sense); // the images are reused, not remade
  syncRoof(door, shape.roof ?? null);
  drawImages(door, shape.images);
  return ids;
}
