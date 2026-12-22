import { clamp01, pointInPolygon } from "../core/segment.js";
import { doors } from "../host/doors.js";
import { doorFlags } from "../host/flags.js";
import { doorBand, edgeBounds, managesDoc, tokenHeight } from "../host/heights.js";
import { RING_TAG } from "../host/panel.js";
import { MODULE_ID } from "../host/settings.js";
import { tokenCenterAt } from "../host/tokens.js";
import { doorNow, typeRoof } from "../doors/door-shapes.js";
import { doorType } from "../doors/door-state.js";

// Foundry checks sideways moves against edges and never a change of elevation, so no edge can be a ceiling. Before a token
// moves, on the mover's client, a path that crosses a held ceiling is cancelled and the token moved as far as the ceiling.
// A Sci-fi door's landed ring holds with Ring Roof on, an Airlock's or Revolving door's roof with Ceiling Holds Tokens on.
const CEILING_GAP_SHARE = 0.02; // of a grid square, kept under a ceiling by a token of unknown height

// A landed ring's footprint, its edges' ends in order of angle round the doorway's middle, and its top. null: no ring
// stands, or it has no finite top.
export function ringFootprint(doc, ringEdges) {
  const edges = (ringEdges ?? []).filter(Boolean);
  const pts = edges.filter(e => e.a && e.b).flatMap(e => [[e.a.x, e.a.y], [e.b.x, e.b.y]]);
  const top = Math.max(-Infinity, ...edges.map(e => edgeBounds(e).top).filter(Number.isFinite));
  if (pts.length < 6 || !Number.isFinite(top)) return null;
  const [x1, y1, x2, y2] = doc.c;
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
  pts.sort((p, q) => Math.atan2(p[1] - my, p[0] - mx) - Math.atan2(q[1] - my, q[0] - mx));
  return { polygon: pts, top };
}

function ringCeiling(doc) {
  const ids = doors.get(doc.id)?.edges ?? [];
  return ringFootprint(doc, ids.map(id => canvas.edges?.get?.(id)).filter(e => e?.[RING_TAG]));
}

function roofCeiling(doc) {
  const { top } = doorBand(doc);
  if (!Number.isFinite(top)) return null;
  const polygon = typeRoof(doorNow(doc))?.polygon;
  return polygon?.length >= 3 ? { polygon, top } : null;
}

const holdsRing = (type, flags) => type.ring && flags.fragmentRing && flags.ringRoof;
const holdsRoof = (type, flags) => type.ceiling && flags.ceiling && flags.ceilingHolds;

function ceilingOf(doc) {
  if (!managesDoc(doc)) return null;
  const flags = doorFlags(doc), type = doorType(doc);
  if (holdsRing(type, flags)) return ringCeiling(doc);
  return holdsRoof(type, flags) ? roofCeiling(doc) : null;
}

// The held ceilings on this client's scene: [{ doorId, polygon, top }].
export function heldCeilings(scene = canvas?.scene) {
  const out = [];
  for (const doc of scene?.walls ?? []) {
    const held = ceilingOf(doc);
    if (held) out.push({ doorId: doc.id, ...held });
  }
  return out;
}

// The elevation at which a step from `e0` to `e1` meets a ceiling, or null. A rising token's head stops at the ceiling; a
// token coming down lands on it.
function stopElevation(e0, e1, top, headroom) {
  if (e1 > e0 && e0 < top) {
    const limit = top - headroom;
    return e1 <= limit + 1e-6 ? null : Math.max(e0, limit);
  }
  return e1 < e0 && e0 >= top && e1 < top ? top : null;
}

// A step that changes elevation: { p, q, e0, e1 }, or null.
function risingStep(p, q) {
  const e0 = Number(p.elevation ?? 0), e1 = Number(q.elevation ?? e0);
  return Number.isFinite(e0) && Number.isFinite(e1) && e0 !== e1 ? { p, q, e0, e1 } : null;
}

// Where a step meets ceiling `c` under the token's centre: { t, waypoint, doorId }, or null.
function stepStop(tokenDoc, { p, q, e0, e1 }, c, headroom) {
  const stopAt = stopElevation(e0, e1, c.top, headroom);
  if (stopAt === null) return null;
  const t = clamp01((stopAt - e0) / (e1 - e0));
  const x = Number(p.x) + (Number(q.x) - Number(p.x)) * t, y = Number(p.y) + (Number(q.y) - Number(p.y)) * t;
  const centre = tokenCenterAt(tokenDoc, { ...q, x, y });
  if (!centre || !pointInPolygon(c.polygon, centre.x, centre.y)) return null;
  return { t, waypoint: { ...q, x, y, elevation: stopAt }, doorId: c.doorId };
}

function firstStop(tokenDoc, step, ceilings, headroom) {
  const stops = ceilings.map(c => stepStop(tokenDoc, step, c, headroom)).filter(Boolean);
  return stops.length ? stops.reduce((best, stop) => (stop.t < best.t ? stop : best)) : null;
}

// Where a path of [origin, ...waypoints] first meets a held ceiling: { index, waypoint, doorId }, or null. The waypoints
// before `index` stand and the path ends at `waypoint`. `gap` is kept under a ceiling by a token of unknown `height`.
export function ceilingStop(tokenDoc, path, ceilings, { gap, height = null }) {
  const headroom = height > 0 && Number.isFinite(height) ? height : gap;
  for (let i = 1; i < path.length; i++) {
    const step = risingStep(path[i - 1], path[i]);
    const stop = step && firstStop(tokenDoc, step, ceilings, headroom);
    if (stop) return { index: i, waypoint: stop.waypoint, doorId: stop.doorId };
  }
  return null;
}

const ghostToolOn = () => ui.controls?.controls?.tokens?.tools?.unconstrainedMovement?.active === true;

// The GM's unconstrained movement (the ghost tool in the token controls).
export function movesUnconstrained(movement) {
  return movement?.constrainOptions?.ignoreWalls === true || (game.user.isGM && ghostToolOn());
}

function waypointsOf({ passed, pending, destination }) {
  const waypoints = [...(passed?.waypoints ?? []), ...(pending?.waypoints ?? [])];
  if (waypoints.length || !destination) return waypoints;
  return [destination];
}

function ceilingPath(tokenDoc, movement) {
  const { x, y, elevation, width, height } = tokenDoc;
  return [movement.origin ?? { x, y, elevation, width, height }, ...waypointsOf(movement)];
}

const WAYPOINT_KEYS = ["x", "y", "elevation", "width", "height", "shape", "action", "snapped", "explicit", "checkpoint"];
const keptKeys = wp => Object.fromEntries(WAYPOINT_KEYS.filter(k => wp[k] !== undefined).map(k => [k, wp[k]]));
const samePlace = (a, b) => a.x === b.x && a.y === b.y && a.elevation === b.elevation;
const onOtherScene = tokenDoc => !!tokenDoc?.parent && !!canvas?.scene && tokenDoc.parent !== canvas.scene;

function moveTo(tokenDoc, waypoints, method = "api") {
  setTimeout(() => {
    tokenDoc.move(waypoints, { method }).catch(err => console.warn(`${MODULE_ID} | moving to the ceiling failed:`, err));
  }, 0);
}

export function onPreMoveToken(tokenDoc, movement) {
  if (movesUnconstrained(movement) || onOtherScene(tokenDoc)) return;
  const ceilings = heldCeilings();
  if (!ceilings.length) return;
  const path = ceilingPath(tokenDoc, movement);
  const stop = ceilingStop(tokenDoc, path, ceilings, { gap: canvas.grid.distance * CEILING_GAP_SHARE, height: tokenHeight(tokenDoc) });
  if (!stop) return;
  ui.notifications?.warn(game.i18n.format("SLOWDOORS.CeilingStop", { name: tokenDoc.name ?? "" }));
  const waypoints = [...path.slice(1, stop.index), stop.waypoint].map(keptKeys);
  if (!samePlace(waypoints.at(-1), path[0])) moveTo(tokenDoc, waypoints, movement?.method);
  return false;
}

function holdToken(tokenDoc, movement) {
  try { return onPreMoveToken(tokenDoc, movement); }
  catch (err) { console.warn(`${MODULE_ID} | ceiling check failed:`, err); }
}

export const ceilings = {
  id: "ceilings",
  hooks: { preMoveToken: holdToken }
};
