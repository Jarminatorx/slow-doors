// compat/wall-profile.js — the only file that talks to Wall Profile (id
// "wall-profile"), through its api, asked for at each call. Without it, walls
// are full height and no token has an eye height.

const MODULE = "wall-profile";

function api() {
  const mod = globalThis.game?.modules?.get?.(MODULE);
  return mod?.active ? mod.api ?? null : null;
}

// A missing api, function or answer, or an error inside it, gives undefined:
// each caller then uses its own no-heights rule.
function call(name, ...args) {
  const a = api();
  if (typeof a?.[name] !== "function") return undefined;
  try { return a[name](...args); } catch { return undefined; }
}

const finite = v => (Number.isFinite(v) ? v : null);

export function isActive() {
  return api() !== null;
}

// Whether heights apply in the scene (its Advanced Vision; the viewed scene by default).
export function heightsApply(scene) {
  return !!call("heightsApply", scene);
}

// { bottom, top } of a Wall placeable or WallDocument, ±Infinity for no limit.
export function getWallBounds(wall) {
  const b = wall ? call("getWallBounds", wall) : undefined;
  return { bottom: finite(b?.bottom) ?? -Infinity, top: finite(b?.top) ?? Infinity };
}

// Update data for WallDocument#update that saves a wall's bounds; empty
// without Wall Profile.
export function wallBoundsData(bottom, top) {
  return call("wallBoundsUpdate", bottom, top) ?? {};
}

function boundsPaths() {
  return Object.keys(wallBoundsData(null, null));
}

// Whether an updateWall change sets a wall's bounds.
export function touchesBounds(change) {
  if (!change) return false;
  return boundsPaths().some(path => path in change
    || path.split(".").reduce((o, k) => o?.[k], change) !== undefined);
}

// The fieldset Wall Profile adds to the wall window around its top and
// bottom boxes (their names are the keys of its update data), or null.
export function configSection(root) {
  const names = boundsPaths();
  if (!root || !names.length) return null;
  const input = root.querySelector(names.map(n => `input[name="${n}"]`).join(", "));
  return input?.closest("fieldset") ?? null;
}

// A Token's or TokenDocument's eye height, or null.
export function eyeOf(token) {
  return token ? finite(call("eye", token)) : null;
}

function sweepObject(poly) {
  return poly?.config?.source?.object ?? poly?.origin?.object ?? poly?.object ?? null;
}

function isToken(object) {
  return (object?.document ?? object)?.documentName === "Token";
}

// The height span { b, t } Wall Profile tests a sweep's walls with: a
// token's eye (from its feet when it moves), a light's or sound's own range;
// null without Wall Profile or a source object.
export function sourceSpan(poly) {
  const object = sweepObject(poly);
  if (!object || !isActive()) return null;
  const recorded = call("sweepSpan", poly);
  if (Number.isFinite(recorded?.b) || Number.isFinite(recorded?.t)) return { b: recorded.b, t: recorded.t };
  // Wall Profile records a span when the sweep initialises; worked out here for a sweep it hasn't seen.
  if (isToken(object)) {
    const eye = eyeOf(object);
    if (eye === null) return null;
    const feet = Number((object.document ?? object).elevation ?? 0);
    return { b: poly?.config?.type === "move" ? feet : eye, t: eye };
  }
  const bounds = call("sourceBounds", object);
  return { b: Number(bounds?.bottom ?? -Infinity), t: Number(bounds?.top ?? Infinity) };
}

// Wall Profile's rule: an edge spanning [bottom, top] stops a sweep whose span lies within it.
export function blocksSpan(span, bottom, top) {
  return span.b >= bottom && span.t <= top;
}

// The ground behind a wall for a sweep's line of sight, or null.
export function floorAt(poly) {
  return finite(call("floorAt", { poly }));
}

// A token's height in scene units: its eye above its feet, else V14's token
// depth (its Z size, in grid squares) × the grid distance; null when neither
// is known.
export function tokenHeight(tokenDoc) {
  const eye = eyeOf(tokenDoc);
  const own = eye === null ? NaN : eye - Number(tokenDoc?.elevation ?? 0);
  if (own > 0) return own;
  const depth = Number(tokenDoc?.depth);
  const dist = Number(tokenDoc?.parent?.grid?.distance ?? globalThis.canvas?.scene?.grid?.distance ?? globalThis.canvas?.grid?.distance);
  if (Number.isFinite(depth) && depth > 0 && Number.isFinite(dist) && dist > 0) return depth * dist;
  return null;
}
