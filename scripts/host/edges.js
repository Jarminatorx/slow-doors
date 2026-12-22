import { readFlag, slowDoorOn } from "./flags.js";
import { unregisterEdge } from "./heights.js";
import { drawsDoorSight, tintsLight } from "./murals.js";
import { MODULE_ID, log } from "./settings.js";
import { wallDocOf } from "./walls.js";

export const SYNTHETIC_EDGE_PREFIX = `${MODULE_ID}-`;

export function isSyntheticEdgeId(key) {
  return typeof key === "string" && key.startsWith(SYNTHETIC_EDGE_PREFIX);
}

// slowDoors.edgesChanged fires at most once per door per tick: every frame while it moves, once when it stops.
const edgesChangedQueue = new Set();
export function edgesChanged(doorDoc) {
  if (!doorDoc) return;
  if (!edgesChangedQueue.size) queueMicrotask(() => {
    const docs = [...edgesChangedQueue];
    edgesChangedQueue.clear();
    for (const d of docs) { try { Hooks.callAll("slowDoors.edgesChanged", d); } catch (err) { console.error(`${MODULE_ID} | a slowDoors.edgesChanged hook failed:`, err); } }
  });
  edgesChangedQueue.add(doorDoc);
}

// V14 keeps one CanvasEdges collection per Level, and canvas.edges is only the viewed one.
export function allEdgeCollections() {
  const collections = new Set();
  for (const level of canvas.scene?.levels ?? []) {
    if (level?.edges) collections.add(level.edges);
  }
  if (canvas.edges) collections.add(canvas.edges);
  return [...collections];
}

// The key of a door's real Edge comes from the Edge itself and can differ from the Wall's document id.
export function realEdgeId(doorDoc) {
  return doorDoc.object?.edge?.id ?? doorDoc.id;
}

// Synthetic edges go into the collections that hold the door's real Edge, so they take the door's levels.
export function doorEdgeCollections(doorDoc) {
  const id = realEdgeId(doorDoc);
  const found = allEdgeCollections().filter(c => c.has(id));
  if (found.length) return found;
  return canvas.edges ? [canvas.edges] : [];
}

export function syntheticEdgeIds() {
  const ids = new Set();
  for (const c of allEdgeCollections()) {
    for (const key of c.keys()) if (isSyntheticEdgeId(key)) ids.add(key);
  }
  return [...ids];
}

export function deleteEdgeEverywhere(id) {
  let unlinked = false;
  for (const c of allEdgeCollections()) {
    const edge = c.get(id);
    if (!edge) continue;
    // One Edge instance is shared across levels: its crossings leave the walls it crossed once.
    if (!unlinked) { unlinked = true; try { edge.removeIntersections?.(); } catch { /* best-effort */ } }
    c.delete(id);
  }
  unregisterEdge(id);
}

// Foundry's sweep splits walls only at crossings it recorded when walls were drawn, so each placed edge records its own.
// Never through canvas.edges.getEdges(): in V14 it redoes the crossings of every edge in the scene.
// `near` (from nearEdges) holds the edges around the whole door; pieces placed in the same pass are added as they go.
// The box tests stay written out in both loops: a shared helper cost a moving door a fifth of its frame.
export function linkEdgeCrossings(edge, collections, near = null) {
  if (typeof edge?.recordIntersections !== "function") return;
  const minX = Math.min(edge.a.x, edge.b.x) - 1, maxX = Math.max(edge.a.x, edge.b.x) + 1;
  const minY = Math.min(edge.a.y, edge.b.y) - 1, maxY = Math.max(edge.a.y, edge.b.y) + 1;
  const seen = new Set([edge]);
  for (const c of collections) {
    const list = near ? near.get(c) : null;
    for (const other of list ?? c.values()) {
      if (seen.has(other) || !other?.a || !other?.b) continue;
      seen.add(other);
      if (Math.max(other.a.x, other.b.x) < minX || Math.min(other.a.x, other.b.x) > maxX
        || Math.max(other.a.y, other.b.y) < minY || Math.min(other.a.y, other.b.y) > maxY) continue;
      try { edge.recordIntersections(other); } catch { /* best-effort */ }
    }
    if (list) list.push(edge);
  }
}

// Per collection, the edges inside `box`.
export function nearEdges(collections, box) {
  const near = new Map();
  for (const c of collections) {
    const list = [];
    if (box) for (const e of c.values()) {
      if (!e?.a || !e?.b) continue;
      if (Math.max(e.a.x, e.b.x) < box.minX || Math.min(e.a.x, e.b.x) > box.maxX
        || Math.max(e.a.y, e.b.y) < box.minY || Math.min(e.a.y, e.b.y) > box.maxY) continue;
      list.push(e);
    }
    near.set(c, list);
  }
  return near;
}

// The collections' entry comes first: perception queries them, and they can diverge from the placeable's own after a rebuild.
export function realEdgeOf(doorDoc) {
  const id = realEdgeId(doorDoc);
  for (const c of allEdgeCollections()) {
    const edge = c.get(id);
    if (edge) return edge;
  }
  return doorDoc.object?.edge ?? null;
}

// Height-aware code reads an Edge's bounds from edge.object, its Wall. `own`: a door piece with no Wall behind it,
// whose heights are in Wall Profile's registry.
export function makeLeafEdge(EdgeClass, doorDoc, { id, segment, sense, own = false }) {
  return new EdgeClass(
    new PIXI.Point(segment[0], segment[1]),
    new PIXI.Point(segment[2], segment[3]),
    {
      id, type: "wall", object: own ? null : doorDoc.object ?? null,
      direction: doorDoc.dir, threshold: leafThreshold(doorDoc), ...sense
    }
  );
}

// A piece takes the Proximity distances of the wall's own Edge, in pixels. The WallDocument stores them in scene units.
export function leafThreshold(doorDoc) {
  const real = realEdgeOf(doorDoc);
  if (real?.threshold) return real.threshold;
  const t = doorDoc.threshold;
  if (!t) return t;
  const px = canvas?.dimensions?.distancePixels ?? 1;
  const out = { ...(typeof t.toObject === "function" ? t.toObject() : t) };
  for (const k of ["light", "sight", "sound"]) if (Number.isFinite(out[k])) out[k] *= px;
  return out;
}
// What a wall or an edge blocks. A glass door is seen and lit through; movement and sound stay as its wall says.
export function senseOf(obj) {
  const sense = { move: obj.move, sight: obj.sight, light: obj.light, sound: obj.sound };
  if (isGlassDoor(obj)) sense.sight = sense.light = CONST.EDGE_SENSE_TYPES.NONE;
  return sense;
}

// See-through by Wall Murals alone: a door whose mural lets light through. A door whose mural draws its sight from the
// picture stays solid in this flat view, so nothing is ever more seen than without Murals.
export function isGlassDoor(doc) {
  try {
    if (!doc?.door || typeof doc.getFlag !== "function") return false;
    return slowDoorOn(doc) && tintsLight(doc)
      && !readFlag(doc, "destroyed") && !drawsDoorSight(doc);
  } catch { return false; }
}

export function openSense() {
  const NONE = CONST.EDGE_SENSE_TYPES.NONE;
  return { move: NONE, sight: NONE, light: NONE, sound: NONE };
}

// For the real Edge while the door's own pieces do the blocking. It is not the glass then and carries no light filter,
// which would cover a barred glass door's whole doorway, gaps and all.
export function heldOpenSense() {
  return Object.defineProperty(openSense(), "heldOpen", { value: true });
}

// Whether the door is on the scene and the level this client is looking at.
export function doorInView(doorDoc) {
  if (!canvas.ready || doorDoc?.parent !== canvas.scene) return false;
  return !!canvas.edges?.has?.(realEdgeId(doorDoc));
}

// Sets the sense on the real Edge's entry in each level collection. Answers whether any held it.
function senseInCollections(id, own, sense) {
  let found = false;
  for (const c of allEdgeCollections()) {
    const edge = c.get(id);
    if (!edge) continue;
    found = true;
    if (edge !== own) Object.assign(edge, sense);
    c.set(id, edge);
  }
  return found;
}

// Sets the sense on every copy of the real Edge perception might read: the entry in each level collection and the
// Wall's own reference. With no collection holding it, the Wall's Edge goes into the viewed collection.
export function setRealEdgeSense(doorDoc, sense) {
  const id = realEdgeId(doorDoc);
  const own = doorDoc.object?.edge ?? null;
  if (own) Object.assign(own, sense);
  if (!senseInCollections(id, own, sense)) {
    if (!own) log(`setRealEdgeSense: no real edge found for door=${doorDoc.id}`);
    else if (canvas.edges) canvas.edges.set(id, own);
  }
  edgesChanged(doorDoc);
}

export const edgesGone = doorId => edgesChanged(wallDocOf(doorId) ?? null);

export const edgeClassOf = doorDoc => (doorDoc.object?.edge ?? realEdgeOf(doorDoc))?.constructor;
