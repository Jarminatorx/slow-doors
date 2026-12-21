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
      // Only types whose pieces Murals can draw (doorPieces maps their u): on
      // Slow Doors' own types (Iris, Curtains…) it casts nothing, so their
      // pieces always stay, whatever it answers.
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
// this door's type.
export function identifyEdgesWith(muralDraws) {
  return function revealIdentifyEdges(wrapped, ...args) {
    const result = wrapped(...args);
    const o = this.origin, edges = this.edges;
    if (!o || !(edges instanceof Set)) return result;
    if (muralsActive()) dropMuralSightPieces(this, edges, muralDraws);   // Murals draws the door's sight
    const managed = heightsApply();   // shut door walls are seen under
    if (!doors.edgeCount && !managed) return result;
    let span;   // this sweep's Wall Profile span, looked up once if needed
    let changed = false;   // edges moved or clipped: their crossings are redone below
    let eyeOnce, groundOnce;
    for (const e of [...edges]) {
      // The wall above an open doorway, for an eye above the doorway's top (it's
      // only here when it blocks this eye, Wall Profile's rule): looking down
      // through the opening, the floor beyond shows out to where that line of
      // sight meets it. The lintel moves there: its line pushed away from the
      // viewer by (eye - floor) / (eye - doorway top), the door's own reveal
      // trick.
      const pb = pieceBand(e);
      // Under a raised wall: when the wall's bottom is above the
      // ground and the eye is within the wall, everything standing in the
      // doorway's line (lintels, a shut or sliding leaf) is seen under like the
      // wall itself, by Wall Profile's eye and its rule for walls:
      // pushed by (eye - ground) / (eye - Wall Bottom).
      // One see-under rule for every piece and lintel, on the ground
      // Wall Profile uses (its floorAt): an eye within a piece's
      // band, above the ground, sees under it to where its line of sight under
      // the piece's bottom meets the ground: the edge is pushed away by
      // (eye - ground) / (eye - bottom). The bottom is what's open beneath it:
      //  - the wall above the doorway: its own bottom (Door Top): looking down
      //    through the opening;
      //  - pieces standing in the door's line: the wall's bottom (the wall
      //    below the doorway fills in under them);
      //  - the wall below a raised doorway: its own bottom (the wall's);
      //  - pieces out of the line (a swung leaf, fragments): their own bottom.
      // A Slow Doors door's own wall, shut:
      // seen under by its Wall Bottom like its pieces, so the closed door
      // matches the end of its swing (Wall Profile leaves see-under on these
      // walls to us: api.managesWall). While the
      // door moves or stands open its real edge doesn't block sight, so it
      // isn't here; its pieces and lintels are.
      // Found by its Wall (any of the wall's own edges): in Foundry the edge's
      // id can differ from the Wall's.
      const wdoc = !pb && managed ? edgeWallDoc(e) : null;
      if (wdoc?.door && e.a && e.b && !String(e.id ?? "").startsWith("slow-doors-") && managesDoc(wdoc)) {
        if (passesThreshold(e, this)) continue;
        // Only the wall's own bottom and top: doorBand reads every door flag,
        // too slow for every shut door in every sweep.
        const wb = getWallBounds(wdoc);
        const band = { wallBottom: Number(wb.bottom), wallTop: Number(wb.top) };
        if (eyeOnce === undefined) {
          span ??= sweepSpan(this);
          eyeOnce = sweepEye(span); groundOnce = floorAt(this);
        }
        const eye = eyeOnce, ground = groundOnce, bottom = band.wallBottom;
        const k = eye > band.wallTop ? null : pushFactor(eye, ground, bottom);
        const moved = k ? pushEdge(edges, e, o, k) : null;
        debugShutPush(wdoc, e, { eye, ground, bottom, top: band.wallTop, k, pushed: !!moved });
        if (moved) {
          changed = true;
          // Pushed right out of the sweep's box: nothing of it to see.
          const b = this.config?.boundingBox ?? this.bounds;
          if (b && Number.isFinite(b.width) && !segmentMeetsRect(moved, b)) edges.delete(moved);
        }
        continue;
      }
      if (pb && e?.a && e?.b) {
        if (passesThreshold(e, this)) continue;
        const f = pb.frame;
        const inLine = !pb.lintel && onDoorLine(f, e);
        // In the door's line: the wall's bottom (it stands in the doorway), or
        // its own once it has risen off the floor (a rising door's bars).
        const bottom = pb.lintel || !inLine ? pb.bottom : (pb.risen ? Math.max(Number(f?.wallBottom ?? -Infinity), pb.bottom) : f?.wallBottom);
        if (eyeOnce === undefined) {   // once per sweep: every piece edge asks
          span ??= heightsApply() ? sweepSpan(this) : null;
          eyeOnce = sweepEye(span); groundOnce = floorAt(this);
        }
        const eye = eyeOnce, ground = groundOnce;
        // A roof on your side of the wall is in front of the doorway: nothing
        // to look down through (rule 4), so what's in the doorway blocks there.
        const k = eye > f?.wallTop || onRoofSide(f?.roof, o) ? null : pushFactor(eye, ground, bottom);
        if (k && pushEdge(edges, e, o, k, inLine ? f : null)) changed = true;
        continue;
      }
      const tag = e?.[REVEAL_TAG] ?? doors.edge(e?.id)?.tag;
      if (!tag || !e.a || !e.b) continue;
      // Wedge from the viewer through the doorway's two ends.
      const sB = Math.sign((tag.ax - o.x) * (tag.by - o.y) - (tag.ay - o.y) * (tag.bx - o.x)); // B left of o->A?
      if (!sB) { edges.delete(e); changed = true; continue; }
      // A flat reveal's funnel sides aren't needed in a viewer's own sweep (the
      // wedge bounds it) and could cut across a slanted view: dropped. Its far
      // line runs right across the wedge instead.
      if (tag.role === "side") { edges.delete(e); changed = true; continue; }
      let seg = [e.a.x, e.a.y, e.b.x, e.b.y];
      if (tag.role === "far") {
        const len = Math.hypot(seg[2] - seg[0], seg[3] - seg[1]) || 1;
        const ex = (seg[2] - seg[0]) / len * REVEAL_FAR_REACH, ey = (seg[3] - seg[1]) / len * REVEAL_FAR_REACH;
        seg = [seg[0] - ex, seg[1] - ey, seg[2] + ex, seg[3] + ey];
      }
      seg = clipHalfPlane(seg, o.x, o.y, tag.ax, tag.ay, sB);
      if (seg) seg = clipHalfPlane(seg, o.x, o.y, tag.bx, tag.by, -sB);
      if (!seg || Math.hypot(seg[2] - seg[0], seg[3] - seg[1]) < 1) { edges.delete(e); changed = true; continue; }
      if (seg[0] === e.a.x && seg[1] === e.a.y && seg[2] === e.b.x && seg[3] === e.b.y) continue;
      try {
        const clipped = new e.constructor(new PIXI.Point(seg[0], seg[1]), new PIXI.Point(seg[2], seg[3]), {
          id: e.id, type: e.type, object: e.object, direction: e.direction, threshold: e.threshold,
          light: e.light, sight: e.sight, sound: e.sound, move: e.move
        });
        edges.delete(e); edges.add(clipped);
        changed = true;
      } catch { /* keep the unclipped copy */ }
    }
    // Moved, clipped or dropped edges: redo this sweep's crossings, or the
    // polygon is built from crossings of edges that aren't where it thinks.
    if (changed) {
      try {
        const EdgeClass = [...edges][0]?.constructor;
        EdgeClass?.identifyEdgeIntersections?.(edges, this.level?.id);
      } catch (err) { log(`crossings not redone: ${err?.message ?? err}`); }
    }
    return result;
  };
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
  // A piece counted as standing in the door's line (within DOOR_LINE_TOL)
  // is pushed from its spot on that line: a leaf just starting to swing is a
  // pixel or two off it, and pushed from there its free end lands short of
  // the wall's see-under line for a frame.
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
  // A fragment with its own height band: seen and lit under or over,
  // like Wall Profile does for walls (the viewer's eye must be within it).
  const band = pieceBand(edge);
  if (!included || !band) return included;
  // Heights only where Wall Profile does height-aware sight, by its own rule.
  // Otherwise Foundry's: a piece blocks at every height; a lintel doesn't
  // (the doorway is open). See "Door heights" for the rules.
  if (!heightsApply()) return !band.lintel;
  // Movement: a token is stopped by a piece while its feet are within the
  // piece's band, bottom included, top excluded. A 10 ft Closed Ring holds a
  // token at 5 ft; at 10 ft the token hovers over it.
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
