import { DOOR_HEIGHT_SQUARES, fullFlag, heightUnits } from "../core/heights.js";
import { clamp } from "../core/segment.js";
import { doorFlags, slowDoorOn } from "./flags.js";
import { MODULE_ID } from "./settings.js";
import { wallDocOf } from "./walls.js";

const WALL_PROFILE = "wall-profile";

/** Wall Profile's heights in the wall window, which this module's own stand in for. */
export const WALL_PROFILE_HEIGHTS = { module: WALL_PROFILE, id: "heights" };

// Asked for at each call: Wall Profile attaches its api at init, and this module may load first.
const call = name => (...args) => game.modules.get(WALL_PROFILE).api[name](...args);

export const heightsApply = call("heightsApply");
export const getWallBounds = call("getWallBounds");
export const edgeBounds = call("edgeBounds");
export const wallBoundsUpdate = call("wallBoundsUpdate");
export const heightsChanged = call("heightsChanged");
export const sweepSpan = call("sweepSpan");
export const blocks = call("blocks");
export const pushFactor = call("pushFactor");
export const registerEdge = call("registerEdge");
export const unregisterEdge = call("unregisterEdge");
// For an edge changed in place, a door's own Edge held open or handed back: registering and unregistering say so themselves.
export const edgesChanged = call("edgesChanged");
// Whether any module draws light from edges registered as "light".
export const lightEdgesRead = call("lightEdgesRead");
const eye = call("eye");
const floor = call("floorAt");
const registerProvider = call("registerProvider");

// A Token's or TokenDocument's eye height; null for no token.
export function eyeOf(token) {
  const height = token ? eye(token) : NaN;
  return Number.isFinite(height) ? height : null;
}

// The ground behind a wall for a sweep's line of sight.
export function floorAt(poly) {
  return floor({ poly });
}

// A token's eye above its feet, in scene units; null when it has none.
export function tokenHeight(tokenDoc) {
  const eye = eyeOf(tokenDoc);
  const height = eye === null ? NaN : eye - Number(tokenDoc?.elevation ?? 0);
  return height > 0 ? height : null;
}

// Called at setup: Wall Profile attaches its api at init, before or after this module's own. The last two answers keep a
// Wall Profile from before the panel kit's host from saving the window's fields a second time.
export function registerHeightsProvider() {
  registerProvider(MODULE_ID, {
    seesUnder: managesWall,
    appliesWallChanges: () => true,
    ownsConfigField: () => true
  });
}

// The walls whose see-under this module applies, in every state: its doors. Asked of the wall each time, since a kept
// list would miss walls drawn after it was built.
export function managesDoc(doc) {
  return !!(doc?.door && slowDoorOn(doc));
}

export function managesWall(wallId) {
  if (!wallId) return false;
  return managesDoc(wallDocOf(wallId));
}

export const gridDistance = () => Number(canvas.scene?.grid?.distance ?? canvas.dimensions?.distance) || 5;

// The doorway's band within its wall, in absolute elevations: { wallBottom, wallTop, bottom, top, autoBottom, autoTop }.
// Door Bottom Auto is the wall's bottom, or 0 on a wall with none. Door Top Auto is the legacy Door Height above the
// bottom when one is set, else 1.6 grid squares above it, no taller than the wall. `over` stands in for saved values.
export function doorBand(doorDoc, over = null) {
  const bounds = getWallBounds(doorDoc);
  const pick = (key, fallback) => (over && key in over ? over[key] : fallback);
  const wallBottom = Number(pick("wallBottom", bounds.bottom)), wallTop = Number(pick("wallTop", bounds.top));
  const f = doorFlags(doorDoc);
  const lo = Number.isFinite(wallBottom) ? wallBottom : -Infinity;
  const autoBottom = Number.isFinite(wallBottom) ? wallBottom : 0;
  const given = v => v !== null && v !== undefined && v !== "" && !Number.isNaN(Number(v));
  const wantBottom = fullFlag(given(pick("doorBottom", f.doorBottom)) ? Number(pick("doorBottom", f.doorBottom)) : null);
  let bottom = clamp(wantBottom !== null ? wantBottom : autoBottom, lo, wallTop);
  if (!Number.isFinite(bottom)) bottom = autoBottom;   // -∞ on a wall with no bottom: the floor
  const autoH = f.doorHeight ?? DOOR_HEIGHT_SQUARES * gridDistance();
  const autoTop = Math.round(clamp(bottom + autoH, bottom, wallTop) * 10) / 10;
  const wantTop = fullFlag(given(pick("doorTop", f.doorTop)) ? Number(pick("doorTop", f.doorTop)) : null);
  const top = clamp(wantTop !== null ? wantTop : autoTop, bottom, wallTop);   // ∞: the wall's top (∞ on a wall with none)
  return { wallBottom, wallTop, bottom, top, autoBottom, autoTop };
}

// The height a rising door or a fragment moves by.
export function doorHeightUnits(doorDoc) {
  return heightUnits(doorBand(doorDoc), doorFlags(doorDoc).doorHeight, gridDistance());
}

// A token's span { b, t } from its elevation to its eye, at `elevation` when a move takes it there.
export function tokenSpan(tokenDoc, elevation = null) {
  const e0 = Number(tokenDoc?.elevation) || 0;
  const e = Number.isFinite(Number(elevation)) && elevation !== null ? Number(elevation) : e0;
  const eye = eyeOf(tokenDoc);
  const h = eye !== null ? Math.max(eye - e0, 0) : 0;
  return { b: e, t: e + h };
}

// How far a token's span is above or below the doorway, in scene units. 0 inside it, and 0 where heights do not count.
export function doorwayGap(doc, span) {
  if (!span || !heightsApply()) return 0;
  const { bottom, top } = doorBand(doc);
  return Math.max(bottom - span.t, span.b - top, 0);
}
