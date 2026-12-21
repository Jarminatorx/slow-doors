import { onDoorLine, spanThroughDoorway, sweepEye } from "../core/heights.js";
import { clipHalfPlane, onRoofSide, segmentMeetsRect } from "../core/segment.js";
import { doors } from "./doors.js";
import { SYNTHETIC_EDGE_PREFIX } from "./edges.js";
import { blocks, edgeBounds, floorAt, getWallBounds, heightsApply, managesDoc, pushFactor, sweepSpan } from "./heights.js";
import { doorSightCover, hasMural, muralsActive } from "./murals.js";
import { LIGHT_TAG, REVEAL_TAG } from "./panel.js";
import { debugEnabled, log } from "./settings.js";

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
  if ((sweep.config?.type ?? "sight") !== "sight") return;
  const covers = doorSightCover();
  if (!covers) return;
  const viewer = sweep.config?.source?.object ?? sweep.origin?.object ?? null;
  const asked = new Map();
  const ask = wallId => {
    if (!asked.has(wallId)) {
      const doc = canvas.walls?.get?.(wallId)?.document;
      // On a type whose pieces Murals cannot draw it casts nothing, so those pieces stay whatever it answers.
      asked.set(wallId, !!doc && hasMural(doc) && muralDraws(doc) && covers(wallId, viewer));
    }
    return asked.get(wallId);
  };
  for (const e of [...edges]) {
    // A door piece (not a lintel, a reveal boundary or a light copy), found by id: a sweep may hold a copy of the edge.
    const placed = doors.edge(e?.id);
    let wallId = placed?.piece ? placed.door.id : null;
    if (!wallId && !String(e?.id ?? "").startsWith(SYNTHETIC_EDGE_PREFIX)) {
      const doc = edgeWallDoc(e);   // the shut door's own wall
      if (doc?.door && managesDoc(doc)) wallId = doc.id;
    }
    if (wallId && ask(wallId)) edges.delete(e);
  }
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
    for (const e of [...edges]) {
      const band = pieceBand(e);
      if (!band && managed && seeUnderShutWall(view, e)) continue;
      if (band && e?.a && e?.b) {
        if (passesThreshold(e, this)) continue;
        if (band.lintel) seePastLintel(view, e, band);
        else seeUnderPiece(view, e, band);
        continue;
      }
      fitReveal(view, e);
    }
    // The polygon is built from crossings: those of a moved, clipped or dropped edge are redone.
    if (view.changed) {
      try {
        const EdgeClass = [...edges][0]?.constructor;
        EdgeClass?.identifyEdgeIntersections?.(edges, this.level?.id);
      } catch (err) { log(`crossings not redone: ${err?.message ?? err}`); }
    }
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
  if (!doc?.door || !e.a || !e.b || String(e.id ?? "").startsWith(SYNTHETIC_EDGE_PREFIX) || !managesDoc(doc)) return false;
  const { sweep, edges } = view;
  if (passesThreshold(e, sweep)) return true;
  // The wall's own bottom and top alone: doorBand reads every door flag, too slow for every shut door in every sweep.
  const bounds = getWallBounds(doc);
  const bottom = Number(bounds.bottom), top = Number(bounds.top);
  readEye(view, spanOfSweep);
  const { eye, ground } = view;
  const k = eye > top ? null : pushFactor(eye, ground, bottom);
  const moved = k ? pushEdge(edges, e, view.origin, k) : null;
  debugShutPush(doc, e, { eye, ground, bottom, top, k, pushed: !!moved });
  if (moved) {
    view.changed = true;
    // Pushed right out of the sweep's box: nothing of it to see.
    const box = sweep.config?.boundingBox ?? sweep.bounds;
    if (box && Number.isFinite(box.width) && !segmentMeetsRect(moved, box)) edges.delete(moved);
  }
  return true;
}

// The wall above an open doorway, for an eye within it: looking down through the opening, the floor beyond shows out
// to where the line of sight under the lintel's bottom meets it.
function seePastLintel(view, e, band) {
  pushUnder(view, e, band.frame, band.bottom, null);
}

// A piece is seen under to where the line of sight under what is open beneath it meets the ground. In the door's line
// that is the wall's bottom, or the piece's own once it has risen off the floor; out of the line, the piece's own.
function seeUnderPiece(view, e, band) {
  const frame = band.frame;
  const inLine = onDoorLine(frame, e);
  const bottom = !inLine ? band.bottom
    : band.risen ? Math.max(Number(frame?.wallBottom ?? -Infinity), band.bottom) : frame?.wallBottom;
  pushUnder(view, e, frame, bottom, inLine ? frame : null);
}

// Pushes the edge away from the viewer by (eye - ground) / (eye - bottom), Wall Profile's rule for walls.
function pushUnder(view, e, frame, bottom, line) {
  readEye(view, spanWhereHeightsApply);
  // A roof on the viewer's side of the wall is in front of the doorway: there is nothing to look down through.
  const k = view.eye > frame?.wallTop || onRoofSide(frame?.roof, view.origin) ? null : pushFactor(view.eye, view.ground, bottom);
  if (k && pushEdge(view.edges, e, view.origin, k, line)) view.changed = true;
}

// A reveal edge is fitted to the wedge from the viewer through the doorway's two ends.
function fitReveal(view, e) {
  const tag = e?.[REVEAL_TAG] ?? doors.edge(e?.id)?.tag;
  if (!tag || !e.a || !e.b) return;
  const { edges, origin: o } = view;
  const drop = () => { edges.delete(e); view.changed = true; };
  const sB = Math.sign((tag.ax - o.x) * (tag.by - o.y) - (tag.ay - o.y) * (tag.bx - o.x)); // B left of o->A?
  if (!sB) return drop();
  // The wedge bounds a viewer's own sweep, and a flat reveal's funnel sides could cut across a slanted view.
  if (tag.role === "side") return drop();
  let seg = [e.a.x, e.a.y, e.b.x, e.b.y];
  if (tag.role === "far") {   // the far line runs right across the wedge
    const len = Math.hypot(seg[2] - seg[0], seg[3] - seg[1]) || 1;
    const ex = (seg[2] - seg[0]) / len * REVEAL_FAR_REACH, ey = (seg[3] - seg[1]) / len * REVEAL_FAR_REACH;
    seg = [seg[0] - ex, seg[1] - ey, seg[2] + ex, seg[3] + ey];
  }
  seg = clipHalfPlane(seg, o.x, o.y, tag.ax, tag.ay, sB);
  if (seg) seg = clipHalfPlane(seg, o.x, o.y, tag.bx, tag.by, -sB);
  if (!seg || Math.hypot(seg[2] - seg[0], seg[3] - seg[1]) < 1) return drop();
  if (seg[0] === e.a.x && seg[1] === e.a.y && seg[2] === e.b.x && seg[3] === e.b.y) return;
  try {
    const clipped = new e.constructor(new PIXI.Point(seg[0], seg[1]), new PIXI.Point(seg[2], seg[3]), {
      id: e.id, type: e.type, object: e.object, direction: e.direction, threshold: e.threshold,
      light: e.light, sight: e.sight, sound: e.sound, move: e.move
    });
    edges.delete(e); edges.add(clipped);
    view.changed = true;
  } catch { /* keep the unclipped copy */ }
}

// Whether the edge lets this sweep's viewer through by its Proximity threshold. Then it is not there for them, and
// there is no seeing under it to work out.
function passesThreshold(e, poly) {
  const type = poly?.config?.type ?? "sight";
  if (!e?.threshold?.[type] || typeof e.applyThreshold !== "function") return false;
  if (!(Number(e[type]) >= (CONST.EDGE_SENSE_TYPES?.PROXIMITY ?? 30))) return false;
  try { return !!e.applyThreshold(type, poly.origin, poly.config?.externalRadius ?? 0); } catch { return false; }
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

// Replaces an edge in a sweep's set by its line pushed away from the viewer by k. Answers the moved edge, or false.
function pushEdge(edges, e, o, k, line = null) {
  if (!(k > 1)) return false;
  const push = p => [o.x + (p.x - o.x) * k, o.y + (p.y - o.y) * k];
  // A piece counted as standing in the door's line is pushed from its spot on that line: a leaf just starting to swing
  // is a pixel or two off it, and pushed from there its free end lands short of the wall's see-under line for a frame.
  const onLine = p => {
    if (!line) return p;
    const dx = line.bx - line.ax, dy = line.by - line.ay, len2 = dx * dx + dy * dy || 1;
    const t = ((p.x - line.ax) * dx + (p.y - line.ay) * dy) / len2;
    return { x: line.ax + dx * t, y: line.ay + dy * t };
  };
  try {
    const [ax, ay] = push(onLine(e.a)), [bx, by] = push(onLine(e.b));
    const moved = new e.constructor(new PIXI.Point(ax, ay), new PIXI.Point(bx, by), {
      id: e.id, type: e.type, object: e.object, direction: e.direction, threshold: e.threshold,
      light: e.light, sight: e.sight, sound: e.sound, move: e.move
    });
    edges.delete(e); edges.add(moved);
    return moved;   // truthy: it moved
  } catch { return false; }
}

// The MIXED wrapper on ClockwiseSweepPolygon#_testEdgeInclusion. A reveal Edge is ignored by a source on its own side
// of the door line, so each viewer is limited only by the boundary in the far room.
export function revealEdgeInclusion(wrapped, edge, ...args) {
  if (edge?.[LIGHT_TAG]) return false; // light blockers with heights: Penumbra's, never Foundry's sweep
  const tag = edge?.[REVEAL_TAG];
  if (tag) {
    const o = this.origin;
    if (!o) return false;
    const cross = (tag.bx - tag.ax) * (o.y - tag.ay) - (tag.by - tag.ay) * (o.x - tag.ax);
    if (Math.sign(cross) !== -tag.side) return false;
  }
  const included = wrapped(edge, ...args);
  const band = pieceBand(edge);
  if (!included || !band) return included;
  // Without height-aware sight Foundry's rule holds: a piece blocks at every height, and a lintel never, the doorway being open.
  if (!heightsApply()) return !band.lintel;
  // A piece stops a token while its feet are within the piece's band, bottom included, top excluded.
  if (this.config?.type === "move") {
    const feet = moveFeet(this);
    if (feet === null) return !band.lintel;
    return feet >= band.bottom && feet < band.top;
  }
  const span = sweepSpan(this);
  if (!span) return !band.lintel;
  const seen = band.lintel ? span : spanThroughDoorway(span, band.frame, this.origin, edge);
  return blocks(seen, band);
}

// A movement sweep's token feet: the origin's elevation, else the token's own, else Wall Profile's span bottom. null
// when none is known.
function moveFeet(poly) {
  const fromOrigin = Number(poly?.origin?.elevation);
  if (Number.isFinite(fromOrigin)) return fromOrigin;
  const object = poly?.config?.source?.object ?? poly?.origin?.object ?? poly?.object;
  const own = Number(object?.document?.elevation ?? object?.elevation);
  if (Number.isFinite(own)) return own;
  const span = sweepSpan(poly);
  return span && Number.isFinite(span.b) ? span.b : null;
}
