import { segmentLength } from "../core/segment.js";
import { ROLES } from "../core/shape.js";
import { typeOf } from "../types/registry.js";
import { doors } from "../host/doors.js";
import { edgeClassOf } from "../host/edges.js";
import { doorFlags, isDestroyedDoor } from "../host/flags.js";
import { doorBand, doorHeightUnits } from "../host/heights.js";
import { placeDoorPanel } from "../host/panel.js";
import { syncRoof } from "../host/roofs.js";
import { wallDocOf } from "../host/walls.js";
import { drawImages } from "./door-pictures.js";
import { doorView, typeShape } from "./door-shapes.js";
import { doorAnimation, doorType, isOpen } from "./door-state.js";

const round2 = v => Math.round(v * 100) / 100;

// What a shape draws for a type whose `mural` is "pieces", [{ segment, u, bottom?, top? }], or null when its pieces do
// not map onto the door's picture: Foundry's own image, or Sci-fi pieces grown to float overhead.
function muralPiecesOf(doorDoc, shape) {
  const type = doorType(doorDoc);
  if (type.mural !== "pieces") return null;
  const drawn = shape?.images?.pieces;
  if (!Array.isArray(drawn) || drawn.some(p => p.mirror !== undefined || !Array.isArray(p.window))) return null;
  if (type.pieceScale && Number(doorFlags(doorDoc).pieceScale) > 1) return null;
  return drawn.filter(p => !p.hidden && Array.isArray(p.segment) && segmentLength(p.segment) >= 0.5)
    .map(p => ({ segment: [...p.segment], u: [...p.window],
      ...(p.muralBand && Number.isFinite(p.muralBand.bottom) && Number.isFinite(p.muralBand.top) ? { bottom: round2(p.muralBand.bottom), top: round2(p.muralBand.top) } : {}) }));
}

const barsLaid = info => (info?.pieces ?? []).filter(p => p.role === "bar")
  .map(({ segment, band }) => ({ segment: [...segment], ...(band ? { bottom: round2(band.bottom), top: round2(band.top) } : {}) }));

// api.doorPieces, which Wall Murals reads: { state, open, live, doorway: { bottom, top }, pieces: [{ segment, u, bottom?, top? }], bars: [{ segment, bottom?, top? }] },
// or null for a wall that is no door. `u`: the stretch of the door's picture the piece carries, 0 at end a; null when it
// has no clean mapping. `bars`: the door's own bars as laid, solid in front of the picture; without a height of its own
// a bar stands as high as the doorway. Heights are absolute, in scene units. `live`: what the panel laid, while the door moves or rests
// with one. Otherwise the layout its type gives at rest, for doors this module does not run too.
export function doorPieces(docOrId) {
  const doc = typeof docOrId === "string" ? wallDocOf(docOrId) : docOrId;
  if (!doc?.door) return null;
  const placed = doors.get(doc.id)?.pieces ?? null;
  const info = placed?.info;
  const rest = !info;
  const animation = doorAnimation(doc);
  const animType = info?.animType ?? animation.animType;
  const open = rest ? (isOpen(doc) ? 1 : 0) : info.openness;
  const coords = info?.coords ?? [...doc.c];
  const state = open >= 1 ? "open" : open <= 0 ? "closed" : "moving";
  const live = !rest;
  // Absolute; a top of Infinity is as tall as a wall with no top.
  const band = doorBand(doc);
  const doorway = { bottom: round2(band.bottom), top: round2(band.top) };
  if (rest && isDestroyedDoor(doc)) return { state: "open", open: 1, live, doorway, pieces: [], bars: [] };
  const now = { state, open, live, doorway, bars: barsLaid(info) };
  const { mural } = typeOf(animType);
  if (mural === "panel") {
    // Garage: rolls up into the room like Ascend rises; what stands
    // in the doorway is the panel's lower part, as Ascend's.
    const floor = band.bottom;
    const H = doorHeightUnits(doc);
    const shift = (typeOf(animType).sinks ? -1 : 1) * open * H;
    return { ...now, pieces: [{ segment: [...coords], u: [0, 1], bottom: round2(floor + shift), top: round2(floor + H + shift) }] };
  }
  if (mural === "leaves") {
    const all = rest ? typeShape(doorView(doc, { coords, bars: [] }), open).pieces : info.pieces;
    const pieces = all.filter(p => ROLES[p.role].leaf).map(p => ({ segment: [...p.segment], u: [...p.window] }));
    return { ...now, pieces };
  }
  // Slow Doors' own types that map: what it drew, each with its
  // slice. Closed and resting with no panel: the whole picture in the doorway;
  // open and resting with none: nothing.
  if (mural === "pieces") {
    const drawn = placed?.drawn;
    if (drawn) return { ...now, pieces: drawn.map(p => ({ ...p, segment: [...p.segment], u: [...p.u] })) };
    if (rest && !placed) return { ...now, pieces: state === "closed" ? [{ segment: [...coords], u: [0, 1] }] : [] };
  }
  // The rest (Iris, Revolving, and pieces that don't map): what it laid down,
  // u null. Closed and resting with no panel: the doorway itself.
  const laid = (placed?.laid ?? []).filter(g => !g.moveOnly);
  const pieces = laid.length || !rest || state !== "closed" ? laid.map(g => ({ segment: [...g.segment], u: null }))
    : [{ segment: [...coords], u: null }];
  return { ...now, pieces };
}

export function deleteDoorEdgesOnly(doorId) {
  doors.get(doorId)?.clearPanel();
}

// Lays the shape's panel on the door's record, then its roof and its images. Answers the edge ids laid.
export function placeShape(door, shape, sense) {
  const ids = placeDoorPanel(door, edgeClassOf(door.doc), { ...shape, drawn: muralPiecesOf(door.doc, shape) }, sense); // the images are reused, not remade
  syncRoof(door, shape.roof ?? null);
  drawImages(door, shape.images);
  return ids;
}
