import { segmentLength } from "../core/segment.js";
import { ROLES, piecesBox } from "../core/shape.js";
import { SYNTHETIC_EDGE_PREFIX, doorEdgeCollections, edgesChanged, linkEdgeCrossings, makeLeafEdge, nearEdges } from "./edges.js";
import { registerEdge } from "./heights.js";

// On a reveal Edge, { ax, ay, bx, by, side }: the door line and which side of it (sign of the cross product) this piece of boundary is on.
export const REVEAL_TAG = "slowDoorsReveal";
// On a light-only door Edge with heights: never part of Foundry's sweeps. Wall Profile holds its heights (role "light") for Penumbra's Soft Shadows.
export const LIGHT_TAG = "slowDoorsLight";
// On a Closed Ring's edges, for the ceiling that holds tokens.
export const RING_TAG = "slowDoorsRing";

const blocks = (sense, none) => [sense.move, sense.sight, sense.light, sense.sound].some(v => (v ?? none) !== none);

// What a role stops on this door: `stops` as its row says, `lit` the light it hands to a copy with heights, `kept` what
// its own edge keeps. `from`: { door, held, wall } senses. A shape with `doorLight` hands its light to copies; one with
// `ownLights` brings its own light pieces.
export function roleSenses(rule, from, shape) {
  const NONE = CONST.EDGE_SENSE_TYPES.NONE;
  const of = (who, key) => (who ? from[who][key] : NONE);
  const stops = { move: of(rule.move, "move"), sight: of(rule.sight, "sight"), light: of(rule.light, "light"), sound: of(rule.sound, "sound") };
  const hands = !!(shape.doorLight || shape.ownLights) && rule.profile !== "light" && (stops.light ?? NONE) !== NONE;
  const kept = hands ? { ...stops, light: NONE } : stops;
  const lit = hands && shape.doorLight ? { move: NONE, sight: NONE, light: stops.light, sound: NONE } : null;
  return { stops, lit, kept: blocks(kept, NONE) ? kept : null };
}

// The band a lintel or a framed piece keeps for the sweeps: sight and light pass under or over it. null for any other edge.
function ownBand(profile, band, frame) {
  if (profile === "lintel") return { bottom: band.bottom, top: band.top, lintel: true, frame };
  if (profile !== "piece" || !frame) return null;
  const bottom = band ? band.bottom : frame.pieceBottom, top = band ? band.top : frame.doorTop;
  if (!Number.isFinite(top) && !Number.isFinite(bottom)) return null;
  return band?.risen ? { bottom, top, frame, risen: true } : { bottom, top, frame };
}

// Tells Wall Profile an edge's heights and its role. Answers the band the edge keeps, or null.
export function registerPieceEdge(lay, edge, profile, band) {
  const wallId = lay.door.id;
  const own = ownBand(profile, band, lay.frame);
  if (own) registerEdge(edge.id, { bottom: own.bottom, top: own.top, role: own.lintel ? "lintel" : "piece", wallId });
  else registerEdge(edge.id, profile === "light" ? { bottom: band.bottom, top: band.top, role: "light", wallId } : { role: "other", wallId });
  return own;
}

// `lay`: { door, collections, frame, pieces, near } for one placement. Wall Profile hears of the edge before a collection holds it.
export function layEdge(lay, edge, profile, band) {
  const own = registerPieceEdge(lay, edge, profile, band);
  if (profile === "light") edge[LIGHT_TAG] = true;
  for (const c of lay.collections) c.set(edge.id, edge);
  linkEdgeCrossings(edge, lay.collections, lay.near ??= nearEdges(lay.collections, piecesBox(lay.pieces)));
  lay.door.addEdge(edge.id, edge[REVEAL_TAG] ?? null, own, profile === "piece");
}

// Lays a door's panel, the edges that stand in for the door, in place of what it had: one edge for each piece of
// `shape.pieces` that its role (ROLES) makes block, and a light copy with heights where `shape.doorLight` says so.
// Always fresh Edges: the quadtree needs a genuine remove and re-add to follow a moving edge. Each Edge instance is
// shared across the door's level collections, as core does for the Wall's own Edge. Answers the edge ids laid.
export function placeDoorPanel(door, EdgeClass, shape, sense) {
  const NONE = CONST.EDGE_SENSE_TYPES.NONE;
  const doorDoc = door.doc;
  door.clearPanel();
  const from = {
    door: shape.passable ? { ...sense, move: NONE } : sense,
    held: sense,
    wall: { move: doorDoc.move ?? CONST.EDGE_SENSE_TYPES.NORMAL, sight: doorDoc.sight, light: doorDoc.light }
  };
  const frame = shape.frame ?? null;
  const lay = { door, collections: doorEdgeCollections(doorDoc), frame, pieces: shape.pieces, near: null };
  const base = `${SYNTHETIC_EDGE_PREFIX}${doorDoc.id}-`;
  const senses = {}, laid = [];
  for (const piece of shape.pieces) {
    if (segmentLength(piece.segment) < 1) continue; // zero-length edges crash some vision modules
    const rule = ROLES[piece.role];
    const { stops, lit, kept } = senses[piece.role] ??= roleSenses(rule, from, shape);
    if (rule.laid) laid.push({ segment: piece.segment, moveOnly: rule.moveOnly && (stops.move ?? NONE) !== NONE });
    if (lit) layEdge(lay, makeLeafEdge(EdgeClass, doorDoc, { id: `${base}${piece.id}-lit`, segment: piece.segment, sense: lit }), "light", piece.band ?? shape.doorLight);
    if (!kept) continue;
    // A piece of a framed door has no Wall behind it: its heights are its own.
    const edge = makeLeafEdge(EdgeClass, doorDoc, { id: base + piece.id, segment: piece.segment, sense: kept, own: rule.profile === "piece" && !!frame });
    if (piece.tag) edge[REVEAL_TAG] = piece.tag;
    if (rule.ring) edge[RING_TAG] = true;
    layEdge(lay, edge, rule.profile, piece.band);
  }
  // `laid`: every piece laid down, whatever it blocks. `drawn`: the drawn pieces with their slice of the picture, as the shape brings them.
  door.pieces = { info: shape.pieceInfo ? { ...shape.pieceInfo, pieces: shape.pieces } : null, laid, drawn: shape.drawn ?? null };
  edgesChanged(doorDoc);
  return door.edges;
}
