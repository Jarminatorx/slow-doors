import { pointInPolygon } from "../core/segment.js";
import { typeOf } from "../types/registry.js";
import { SceneEnv, settingsNow } from "../host/door-shapes.js";
import { doorAnimation } from "../host/door-state.js";
import { doors } from "../host/doors.js";
import { doorFlags, slowDoorOn } from "../host/flags.js";
import { doorBand, edgeBounds, tokenHeight } from "../host/heights.js";
import { RING_TAG } from "../host/panel.js";
import { MODULE_ID } from "../host/settings.js";
import { tokenCenterAt } from "../host/tokens.js";

// Foundry checks sideways moves against edges and never a change of elevation, so no edge can be a ceiling. Before a token
// moves, on the mover's client, a path that crosses a held ceiling is cancelled and the token moved as far as the ceiling.
// A Sci-fi door's landed ring holds with Ring Roof on, an Airlock's or Revolving door's roof with Ceiling Holds Tokens on.
const CEILING_GAP_SHARE = 0.02; // of a grid square, kept under a ceiling by a token of unknown height

// A landed ring's footprint, its edges' ends in order of angle round the doorway's middle, and its top. null: no ring
// stands, or it has no finite top.
export function ringFootprint(doc, ringEdges) {
  if (!ringEdges?.length) return null;
  const [x1, y1, x2, y2] = doc.c;
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
  const pts = [];
  let top = -Infinity;
  for (const e of ringEdges) {
    if (e?.a && e?.b) pts.push([e.a.x, e.a.y], [e.b.x, e.b.y]);
    const t = e ? edgeBounds(e).top : NaN;
    if (Number.isFinite(t)) top = Math.max(top, t);
  }
  if (pts.length < 6 || !Number.isFinite(top)) return null;
  pts.sort((p, q) => Math.atan2(p[1] - my, p[0] - mx) - Math.atan2(q[1] - my, q[0] - mx));
  return { polygon: pts, top };
}

// The held ceilings on this client's scene: [{ doorId, polygon, top }].
export function heldCeilings(scene = canvas?.scene) {
  const out = [];
  for (const doc of scene?.walls ?? []) {
    if (!doc?.door || !slowDoorOn(doc)) continue;
    const f = doorFlags(doc);
    const type = doorAnimation(doc).animType;
    if (typeOf(type).ring && f.fragmentRing && f.ringRoof) {
      const ids = doors.get(doc.id)?.edges ?? [];
      const ring = ids.map(id => canvas.edges?.get?.(id)).filter(e => e?.[RING_TAG]);
      const fp = ringFootprint(doc, ring);
      if (fp) out.push({ doorId: doc.id, ...fp });
    } else if (typeOf(type).ceiling && f.ceiling && f.ceilingHolds) {
      const band = doorBand(doc);
      if (!Number.isFinite(band.top)) continue;
      const roof = typeOf(type).roof(settingsNow(doc, doc.c), new SceneEnv(doc, doc.c));
      if (roof?.polygon?.length >= 3) out.push({ doorId: doc.id, polygon: roof.polygon, top: band.top });
    }
  }
  return out;
}

// Where a path of [origin, ...waypoints] first meets a held ceiling: { index, waypoint, doorId }, or null. The waypoints
// before `index` stand and the path ends at `waypoint`. A rising token's head stops at the ceiling; a token coming down
// lands on it.
export function ceilingStop(tokenDoc, path, ceilings, gap, height = null) {
  if (!ceilings?.length || !(path?.length >= 2)) return null;
  const tall = Number.isFinite(height) && height > 0 ? height : null;
  for (let i = 1; i < path.length; i++) {
    const p = path[i - 1], q = path[i];
    const e0 = Number(p.elevation ?? 0), e1 = Number(q.elevation ?? e0);
    if (!Number.isFinite(e0) || !Number.isFinite(e1) || e0 === e1) continue;
    let best = null;
    for (const c of ceilings) {
      let stopAt;
      if (e1 > e0 && e0 < c.top) {                       // rising from under it
        const limit = tall !== null ? c.top - tall : c.top - gap;
        if (e1 <= limit + 1e-6) continue;                 // stays under it
        stopAt = Math.max(e0, limit);
      } else if (e1 < e0 && e0 >= c.top && e1 < c.top) {  // coming down through it
        stopAt = c.top;
      } else continue;
      const t = Math.min(Math.max((stopAt - e0) / (e1 - e0), 0), 1);
      const x = Number(p.x) + (Number(q.x) - Number(p.x)) * t, y = Number(p.y) + (Number(q.y) - Number(p.y)) * t;
      const centre = tokenCenterAt(tokenDoc, { ...q, x, y });   // the walk-through's helper
      if (!centre || !pointInPolygon(c.polygon, centre.x, centre.y)) continue;
      if (!best || t < best.t) best = { t, waypoint: { ...q, x, y, elevation: stopAt }, doorId: c.doorId };
    }
    if (best) return { index: i, waypoint: best.waypoint, doorId: best.doorId };
  }
  return null;
}

// The GM's unconstrained movement (the ghost tool in the token controls).
export function movesUnconstrained(movement) {
  if (movement?.constrainOptions?.ignoreWalls === true) return true;
  if (!game.user?.isGM) return false;
  const controls = ui?.controls?.controls;
  const tokens = controls?.tokens ?? (Array.isArray(controls) ? controls.find(c => c.name === "tokens" || c.name === "token") : null);
  const tools = tokens?.tools;
  const tool = tools?.unconstrainedMovement ?? (Array.isArray(tools) ? tools.find(t => t.name === "unconstrainedMovement") : null);
  return tool?.active === true;
}

function ceilingPath(tokenDoc, movement) {
  const origin = movement?.origin ?? { x: tokenDoc.x, y: tokenDoc.y, elevation: tokenDoc.elevation, width: tokenDoc.width, height: tokenDoc.height };
  const wps = [...(movement?.passed?.waypoints ?? []), ...(movement?.pending?.waypoints ?? [])];
  if (!wps.length && movement?.destination) wps.push(movement.destination);
  return [origin, ...wps];
}

const WAYPOINT_KEYS = ["x", "y", "elevation", "width", "height", "shape", "action", "snapped", "explicit", "checkpoint"];

export function onPreMoveToken(tokenDoc, movement) {
  if (movesUnconstrained(movement)) return;
  if (tokenDoc?.parent && canvas?.scene && tokenDoc.parent !== canvas.scene) return;
  const ceilings = heldCeilings();
  if (!ceilings.length) return;
  const path = ceilingPath(tokenDoc, movement);
  const size = Number(canvas?.grid?.distance ?? tokenDoc?.parent?.grid?.distance) || 5;
  const stop = ceilingStop(tokenDoc, path, ceilings, size * CEILING_GAP_SHARE, tokenHeight(tokenDoc));
  if (!stop) return;
  ui.notifications?.warn(game.i18n.format("SLOWDOORS.CeilingStop", { name: tokenDoc.name ?? "" }));
  const keep = wp => Object.fromEntries(WAYPOINT_KEYS.filter(k => wp[k] !== undefined).map(k => [k, wp[k]]));
  const waypoints = [...path.slice(1, stop.index), stop.waypoint].map(keep);
  const o = path[0], last = waypoints[waypoints.length - 1];
  const moves = last.x !== o.x || last.y !== o.y || last.elevation !== o.elevation;
  if (moves) setTimeout(() => {
    const go = typeof tokenDoc.move === "function"
      ? tokenDoc.move(waypoints, { method: movement?.method ?? "api" })
      : tokenDoc.update({ x: last.x, y: last.y, elevation: last.elevation });
    Promise.resolve(go).catch(err => console.warn(`${MODULE_ID} | moving to the ceiling failed:`, err));
  }, 0);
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
