import { onDoorLine, spanThroughDoorway, sweepEye } from "../core/heights.js";
import { clipHalfPlane, onRoofSide, segmentMeetsRect } from "../core/segment.js";
import { doors } from "./doors.js";
import { isSyntheticEdgeId } from "./edges.js";
import { blocks, edgeBounds, floorAt, getWallBounds, heightsApply, managesDoc, pushFactor, sweepSpan } from "./heights.js";
import { doorSightCover, hasMural, muralsActive } from "./murals.js";
import { LIGHT_TAG, REVEAL_TAG } from "./panel.js";
import { debugEnabled, log } from "./settings.js";
import { wallDocOf } from "./walls.js";

const REVEAL_FAR_REACH = 1e5; // px a far line is stretched each way in a viewer's own sweep (the wedge trims it)

// A piece's or lintel's band { bottom, top, frame?, lintel?, risen? }: its frame, lintel and risen marks from its door's
// record, its bottom and top as Wall Profile holds them. undefined for any other edge.
export function pieceBand(edge) {
  const own = doors.edge(edge?.id)?.band;
  return own && { ...own, ...edgeBounds(edge) };
}

// A sight sweep leaves out a door's pieces, and its shut wall's own edge, while Murals says its eye shadow draws that
// door for this sweep's viewer. Asked once per door per sweep and never kept. The eye shadow only darkens, so nothing
// is seen that the door would hide.
function dropMuralSightPieces(sweep, edges, muralDraws) {
  if (senseOf(sweep) !== "sight") return;
  const covers = doorSightCover();
  if (!covers) return;
  const viewer = sweep.config?.source?.object ?? sweep.origin?.object ?? null;
  // On a type whose pieces Murals cannot draw it casts nothing, so those pieces stay whatever it answers.
  const drawn = oncePerWall(doc => hasMural(doc) && muralDraws(doc) && covers(doc.id, viewer));
  for (const e of [...edges]) {
    const wallId = sightWallId(e);
    if (wallId && drawn(wallId)) edges.delete(e);
  }
}

const senseOf = sweep => sweep?.config?.type ?? "sight";

function oncePerWall(test) {
  const asked = new Map();
  return wallId => {
    if (!asked.has(wallId)) {
      const doc = wallDocOf(wallId);
      asked.set(wallId, !!doc && test(doc));
    }
    return asked.get(wallId);
  };
}

// The door whose sight this edge carries: a door piece (not a lintel, a reveal boundary or a light copy), found by id
// because a sweep may hold a copy of the edge, or the shut door's own wall.
function sightWallId(e) {
  const placed = doors.edge(e?.id);
  if (placed?.piece) return placed.door.id;
  if (isSyntheticEdgeId(e?.id)) return null;
  const doc = edgeWallDoc(e);
  return managesDoc(doc) ? doc.id : null;
}

function applyRules(view, e, managed) {
  const band = pieceBand(e);
  if (!band) {
    if (!(managed && seeUnderShutWall(view, e))) fitReveal(view, e);
    return;
  }
  if (!hasEnds(e)) return fitReveal(view, e);
  if (passesThreshold(e, view.sweep)) return;
  if (band.lintel) seePastLintel(view, e, band);
  else seeUnderPiece(view, e, band);
}

const hasEnds = e => !!e?.a && !!e?.b;

// The polygon is built from crossings: those of a moved, clipped or dropped edge are redone.
function redoCrossings(sweep, edges) {
  try {
    const EdgeClass = [...edges][0]?.constructor;
    EdgeClass?.identifyEdgeIntersections?.(edges, sweep.level?.id);
  } catch (err) { log(`crossings not redone: ${err?.message ?? err}`); }
}

// The WRAPPER on ClockwiseSweepPolygon#_identifyEdges. `muralDraws(doc)`: whether Wall Murals can draw the pieces of
// this door's type. The rules apply in this order: mural pieces over the whole set, then per edge the shut door wall,
// the lintel or the piece, and the reveal.
export function identifyEdgesWith(muralDraws) {
  return function revealIdentifyEdges(wrapped, ...args) {
    const result = wrapped(...args);
    const origin = this.origin, edges = this.edges;
    if (!origin || !(edges instanceof Set)) return result;
    if (muralsActive()) dropMuralSightPieces(this, edges, muralDraws);
    const managed = heightsApply();
    if (!doors.edgeCount && !managed) return result;
    const view = { sweep: this, edges, origin, changed: false, span: undefined, eye: undefined, ground: undefined };
    for (const e of [...edges]) applyRules(view, e, managed);
    if (view.changed) redoCrossings(this, edges);
    return result;
  };
}

const spanOfSweep = sweep => sweepSpan(sweep);
const spanWhereHeightsApply = sweep => (heightsApply() ? sweepSpan(sweep) : null);

// The sweep's eye and ground, read once per sweep by the first edge that asks.
function readEye(view, spanOf) {
  if (view.eye !== undefined) return;
  view.span ??= spanOf(view.sweep);
  view.eye = sweepEye(view.span);
  view.ground = floorAt(view.sweep);
}

// A Slow Doors door's own wall, shut, is seen under by its Wall Bottom like its pieces, so the closed door matches the
// end of its swing: Wall Profile leaves see-under on these walls to this module. Answers whether the edge was one.
function seeUnderShutWall(view, e) {
  // Found by its Wall: in Foundry the edge's id can differ from the Wall's.
  const doc = edgeWallDoc(e);
  if (!hasEnds(e) || isSyntheticEdgeId(e.id) || !managesDoc(doc)) return false;
  if (passesThreshold(e, view.sweep)) return true;
  // The wall's own bottom and top alone: doorBand reads every door flag, too slow for every shut door in every sweep.
  const bounds = getWallBounds(doc);
  const bottom = Number(bounds.bottom), top = Number(bounds.top);
  readEye(view, spanOfSweep);
  const { eye, ground } = view;
  const k = eye > top ? null : pushFactor(eye, ground, bottom);
  const moved = k ? pushEdge(view, e, k) : null;
  debugShutPush(doc, e, { eye, ground, bottom, top, k, pushed: !!moved });
  if (moved) dropOutsideBox(view, moved);
  return true;
}

// Pushed right out of the sweep's box: nothing of it to see.
function dropOutsideBox({ sweep, edges }, moved) {
  const box = sweep.config?.boundingBox ?? sweep.bounds;
  if (box && Number.isFinite(box.width) && !segmentMeetsRect(moved, box)) edges.delete(moved);
}

// The wall above an open doorway, for an eye within it: looking down through the opening, the floor beyond shows out
// to where the line of sight under the lintel's bottom meets it.
function seePastLintel(view, e, band) {
  pushUnder(view, e, { frame: band.frame, bottom: band.bottom });
}

// The bottom a piece in the door's line is seen under: the wall's, or the piece's own once it has risen off the floor.
function lineBottom(band) {
  const wallBottom = band.frame?.wallBottom;
  return band.risen ? Math.max(Number(wallBottom ?? -Infinity), band.bottom) : wallBottom;
}

// A piece is seen under to where the line of sight under what is open beneath it meets the ground. Out of the door's
// line that is the piece's own bottom.
function seeUnderPiece(view, e, band) {
  const frame = band.frame;
  if (onDoorLine(frame, e)) pushUnder(view, e, { frame, bottom: lineBottom(band), line: frame });
  else pushUnder(view, e, { frame, bottom: band.bottom });
}

// A roof on the viewer's side of the wall is in front of the doorway: there is nothing to look down through.
const nothingToSeeUnder = (view, frame) => view.eye > frame?.wallTop || onRoofSide(frame?.roof, view.origin);

// Pushes the edge away from the viewer by (eye - ground) / (eye - bottom), Wall Profile's rule for walls.
function pushUnder(view, e, { frame, bottom, line = null }) {
  readEye(view, spanWhereHeightsApply);
  if (nothingToSeeUnder(view, frame)) return;
  const k = pushFactor(view.eye, view.ground, bottom);
  if (k) pushEdge(view, e, k, line);
}

const edgeAlong = (e, [ax, ay, bx, by]) => new e.constructor(new PIXI.Point(ax, ay), new PIXI.Point(bx, by), {
  id: e.id, type: e.type, object: e.object, direction: e.direction, threshold: e.threshold,
  light: e.light, sight: e.sight, sound: e.sound, move: e.move
});

const stretched = ([ax, ay, bx, by], reach) => {
  const len = Math.hypot(bx - ax, by - ay) || 1;
  const ex = (bx - ax) / len * reach, ey = (by - ay) / len * reach;
  return [ax - ex, ay - ey, bx + ex, by + ey];
};

const sameSegment = (seg, e) => seg[0] === e.a.x && seg[1] === e.a.y && seg[2] === e.b.x && seg[3] === e.b.y;

// The part of a reveal edge inside the wedge from `o` through the doorway's ends, or null. `sB`: the side of o->A that B is on.
function wedgePart(e, tag, o, sB) {
  let seg = [e.a.x, e.a.y, e.b.x, e.b.y];
  if (tag.role === "far") seg = stretched(seg, REVEAL_FAR_REACH); // the far line runs right across the wedge
  seg = clipHalfPlane(seg, o.x, o.y, tag.ax, tag.ay, sB);
  if (seg) seg = clipHalfPlane(seg, o.x, o.y, tag.bx, tag.by, -sB);
  return seg && Math.hypot(seg[2] - seg[0], seg[3] - seg[1]) >= 1 ? seg : null;
}

function swapEdge(view, e, segment) {
  try {
    const next = edgeAlong(e, segment);
    view.edges.delete(e); view.edges.add(next);
    view.changed = true;
    return next;
  } catch { return false; }
}

// A reveal edge is fitted to the wedge from the viewer through the doorway's two ends.
function fitReveal(view, e) {
  const tag = e?.[REVEAL_TAG] ?? doors.edge(e?.id)?.tag;
  if (!tag || !hasEnds(e)) return;
  const o = view.origin;
  const sB = Math.sign((tag.ax - o.x) * (tag.by - o.y) - (tag.ay - o.y) * (tag.bx - o.x));
  // The wedge bounds a viewer's own sweep, and a flat reveal's funnel sides could cut across a slanted view.
  const seg = sB && tag.role !== "side" ? wedgePart(e, tag, o, sB) : null;
  if (!seg) {
    view.edges.delete(e);
    view.changed = true;
  } else if (!sameSegment(seg, e)) swapEdge(view, e, seg);
}

// Whether the edge lets this sweep's viewer through by its Proximity threshold. Then it is not there for them, and
// there is no seeing under it to work out.
function passesThreshold(e, poly) {
  const type = senseOf(poly);
  if (!thresholdApplies(e, type)) return false;
  try { return !!e.applyThreshold(type, poly.origin, poly.config?.externalRadius ?? 0); } catch { return false; }
}

function thresholdApplies(e, type) {
  if (!e?.threshold?.[type] || typeof e.applyThreshold !== "function") return false;
  return Number(e[type]) >= CONST.EDGE_SENSE_TYPES.PROXIMITY;
}

// The WallDocument an Edge belongs to. A wall's Edge carries it as `object`; older paths hand the Wall placeable.
function edgeWallDoc(e) {
  const o = e?.object;
  if (!o) return null;
  if (o.documentName === "Wall") return o;
  return o.document?.documentName === "Wall" || o.document?.door !== undefined ? o.document : null;
}

const shutPushLogged = new Map(); // by wall id: any wall, not doors alone

// With the debug setting on: what the shut-wall push did, at most twice a second per wall.
function debugShutPush(doc, e, info) {
  if (!debugEnabled() || !Number.isFinite(info.bottom)) return;   // walls standing on the ground: nothing to tell
  const now = Date.now();
  if (now - (shutPushLogged.get(doc.id) ?? 0) < 500) return;
  shutPushLogged.set(doc.id, now);
  const f = v => (Number.isFinite(v) ? Number(v).toFixed(3) : String(v));
  log(`shut wall ${doc.id} (edge ${e.id}): eye=${f(info.eye)} ground=${f(info.ground)} bottom=${f(info.bottom)} top=${f(info.top)} k=${f(info.k)} pushed=${info.pushed}`);
}

// A piece counted as standing in the door's line is pushed from its spot on that line: a leaf just starting to swing
// is a pixel or two off it, and pushed from there its free end lands short of the wall's see-under line for a frame.
function onLine(p, line) {
  const dx = line.bx - line.ax, dy = line.by - line.ay, len2 = dx * dx + dy * dy || 1;
  const t = ((p.x - line.ax) * dx + (p.y - line.ay) * dy) / len2;
  return { x: line.ax + dx * t, y: line.ay + dy * t };
}

// Replaces an edge in a sweep's set by its line pushed away from the viewer by k. Answers the moved edge, or false.
function pushEdge(view, e, k, line = null) {
  if (!(k > 1)) return false;
  const o = view.origin;
  const a = line ? onLine(e.a, line) : e.a, b = line ? onLine(e.b, line) : e.b;
  return swapEdge(view, e, [o.x + (a.x - o.x) * k, o.y + (a.y - o.y) * k, o.x + (b.x - o.x) * k, o.y + (b.y - o.y) * k]);
}

// A source on a reveal Edge's own side of the door line ignores it.
function onOwnSide(tag, o) {
  if (!o) return true;
  const cross = (tag.bx - tag.ax) * (o.y - tag.ay) - (tag.by - tag.ay) * (o.x - tag.ax);
  return Math.sign(cross) !== -tag.side;
}

// A piece stops a token while its feet are within the piece's band, bottom included, top excluded.
function stopsFeet(poly, band) {
  const feet = moveFeet(poly);
  if (feet === null) return !band.lintel;
  return feet >= band.bottom && feet < band.top;
}

function blocksSense(poly, edge, band) {
  const span = sweepSpan(poly);
  if (!span) return !band.lintel;
  return blocks(band.lintel ? span : spanThroughDoorway(span, band.frame, poly.origin, edge), band);
}

// The MIXED wrapper on ClockwiseSweepPolygon#_testEdgeInclusion. A reveal Edge is ignored by a source on its own side
// of the door line, so each viewer is limited only by the boundary in the far room.
export function revealEdgeInclusion(wrapped, edge, ...args) {
  if (edge?.[LIGHT_TAG]) return false; // light blockers with heights: Penumbra's, never Foundry's sweep
  const tag = edge?.[REVEAL_TAG];
  if (tag && onOwnSide(tag, this.origin)) return false;
  const included = wrapped(edge, ...args);
  const band = pieceBand(edge);
  if (!included || !band) return included;
  // Without height-aware sight Foundry's rule holds: a piece blocks at every height, and a lintel never, the doorway being open.
  if (!heightsApply()) return !band.lintel;
  return this.config?.type === "move" ? stopsFeet(this, band) : blocksSense(this, edge, band);
}

const sweepObject = poly => poly?.config?.source?.object ?? poly?.origin?.object ?? poly?.object;

// A movement sweep's token feet: the origin's elevation, else the token's own, else Wall Profile's span bottom. null
// when none is known.
function moveFeet(poly) {
  const fromOrigin = Number(poly?.origin?.elevation);
  if (Number.isFinite(fromOrigin)) return fromOrigin;
  const object = sweepObject(poly);
  const own = Number(object?.document?.elevation ?? object?.elevation);
  if (Number.isFinite(own)) return own;
  const span = sweepSpan(poly);
  return Number.isFinite(span?.b) ? span.b : null;
}
