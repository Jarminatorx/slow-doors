import { DOOR_HEIGHT_SQUARES, fullFlag, heightUnits, wallBelow } from "../core/heights.js";
import { doorFlags, slowDoorOn } from "./flags.js";
import { MODULE_ID, appliesWallChanges } from "./settings.js";

const WALL_PROFILE = "wall-profile";
const PENUMBRA = "penumbra";

// Asked for at each call: Wall Profile attaches its api at init, and this module may load first.
const call = name => (...args) => game.modules.get(WALL_PROFILE).api[name](...args);

export const heightsApply = call("heightsApply");
export const getWallBounds = call("getWallBounds");
export const edgeBounds = call("edgeBounds");
export const wallBoundsUpdate = call("wallBoundsUpdate");
export const heightsChanged = call("heightsChanged");
export const wallConfigSection = call("wallConfigSection");
export const sweepSpan = call("sweepSpan");
export const blocks = call("blocks");
export const pushFactor = call("pushFactor");
export const registerEdge = call("registerEdge");
export const unregisterEdge = call("unregisterEdge");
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

// Whether any module draws light edges with heights. Penumbra does; Wall Profile has no answer to give yet.
export function readsHeightBounds() {
  return !!game.modules?.get?.(PENUMBRA)?.active;
}

// Called at setup: Wall Profile attaches its api at init, before or after this module's own.
export function registerHeightsProvider() {
  registerProvider(MODULE_ID, {
    seesUnder: managesWall,
    appliesWallChanges,
    ownsConfigField: el => !!el?.closest?.(".sd-section, .slow-doors-config-fieldset")
  });
}

// The walls whose see-under this module applies, in every state: its doors. Asked of the wall each time, since a kept
// list would miss walls drawn after it was built.
export function managesDoc(doc) {
  return !!(doc?.door && slowDoorOn(doc));
}

export function managesWall(wallId) {
  if (!wallId) return false;
  return managesDoc(canvas?.walls?.get?.(wallId)?.document);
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
  const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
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

export function doorElevations(doorDoc) {
  const { bottom, wallTop, wallBottom } = doorBand(doorDoc);
  return { floor: bottom, wallTop, wallBottom };
}

// The height a rising door or a fragment moves by.
export function doorHeightUnits(doorDoc) {
  return heightUnits(doorBand(doorDoc), doorFlags(doorDoc).doorHeight, gridDistance());
}

// The heights every edge of a door reads, and the door's line. `roofOf()` answers the roof of a type that has a ceiling.
// A piece reaches down with its wall unless a raised Door Bottom leaves wall under it.
export function doorFrame(doorDoc, coords, roofOf = null) {
  const band = doorBand(doorDoc);
  const [ax, ay, bx, by] = coords;
  const frame = {
    ax, ay, bx, by,
    wallBottom: band.wallBottom, wallTop: band.wallTop, doorBottom: band.bottom, doorTop: band.top,
    pieceBottom: wallBelowDoor(doorDoc) ? band.bottom : -Infinity,
    roof: null
  };
  if (roofOf && doorFlags(doorDoc).ceiling && Number.isFinite(band.top)) frame.roof = roofOf();
  return frame;
}

// The wall above and below the doorway, [{ segment, bottom, top }]: it blocks whenever the door's own Edge does not.
export function doorLintels(doorDoc, coords) {
  const band = doorBand(doorDoc);
  const out = [];
  if (band.wallTop - band.top > 1e-3) out.push({ segment: [...coords], bottom: band.top, top: band.wallTop });
  const below = wallBelowDoor(doorDoc);
  if (below) out.push({ segment: [...coords], ...below });
  return out;
}

// The wall under a raised doorway, { bottom, top }, or null.
export function wallBelowDoor(doorDoc) {
  return wallBelow(doorBand(doorDoc));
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
  if (!span || !doorFlags(doc).useElevation || !heightsApply()) return 0;
  const { bottom, top } = doorBand(doc);
  return Math.max(bottom - span.t, span.b - top, 0);
}
