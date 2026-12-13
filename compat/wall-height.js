// compat/wall-height.js — the only file that touches Wall Height's flags,
// globals or settings.
//
// Read from Wall Height 4.1.2's source (github.com/theripper93/wall-height,
// main; still the public repo's version in Nov 2026):
//   - bounds live at flags["wall-height"].top / .bottom; unset means
//     +Infinity / -Infinity (it stores null for "no limit")
//   - public helper: globalThis.WallHeight.getWallBounds(wall) -> { top, bottom }
//   - it reads a wall's bounds for an Edge through edge.object in its
//     ClockwiseSweepPolygon#_testEdgeInclusion wrapper
// In use: Wall Height 7.0.8 (its source isn't in that repo). Checked in
// Foundry against 7.0.8, not read from its code:
//   - everything above still holds
//   - V14 hands a wall's Edge the WallDocument as edge.object (Slow Doors'
//     own leaf edges pass the Wall placeable); Wall Height copes with both
//   - a token's sweep span is b = t = its losHeight (2026-11-16)

const WALL_HEIGHT_ID = "wall-height";

export function isActive() {
  return game.modules.get(WALL_HEIGHT_ID)?.active === true;
}

// { bottom, top } for a WallDocument, as Wall Height sees it.
export function getBounds(wallDoc) {
  const helper = globalThis.WallHeight?.getWallBounds;
  const raw = typeof helper === "function"
    ? helper.call(globalThis.WallHeight, wallDoc)
    : wallDoc.flags?.[WALL_HEIGHT_ID] ?? {};
  return {
    bottom: Number.isFinite(raw?.bottom) ? raw.bottom : -Infinity,
    top: Number.isFinite(raw?.top) ? raw.top : Infinity
  };
}

// Update data for a Wall in Wall Height's format (non-finite -> null = no limit).
export function boundsData(bottom, top) {
  return {
    [`flags.${WALL_HEIGHT_ID}.bottom`]: Number.isFinite(bottom) ? bottom : null,
    [`flags.${WALL_HEIGHT_ID}.top`]: Number.isFinite(top) ? top : null
  };
}

// The section Wall Height adds to the Wall Config dialog (the fieldset around
// its top/bottom inputs), or null. Used only to reorder the dialog.
export function configSection(root) {
  if (!isActive() || !root) return null;
  const input = root.querySelector(`input[name="flags.${WALL_HEIGHT_ID}.top"], input[name="flags.${WALL_HEIGHT_ID}.bottom"]`);
  return input?.closest("fieldset") ?? null;
}

// --- Height-aware sight, as Wall Height does it (1.44.8) ---------------------
// Slow Doors' own edges with a height band (a doorway's lintels, fragments,
// a roofed door's pieces) follow Wall Height's rule exactly, and only where it
// applies: Wall Height active and the scene's Advanced Vision on (its
// flags["wall-height"].advancedVision, default true). Without that, Foundry
// has no heights: walls block at every height, an open doorway is open.

// Whether Wall Height is doing height-aware sight in this scene.
export function heightsApply(scene = globalThis.canvas?.scene) {
  if (!isActive()) return false;
  return scene?.flags?.[WALL_HEIGHT_ID]?.advancedVision ?? true;
}

// The sweep's source span { b, t }, as Wall Height reads it in its
// ClockwiseSweepPolygon#_testEdgeInclusion wrapper (it sets object.b / .t
// from a token's losHeight or a light's elevation); null with no object.
export function sourceSpan(poly) {
  const object = poly?.config?.source?.object ?? poly?.origin?.object ?? poly?.object;
  if (!object) return null;
  const e = object?.elevation ?? object?.document?.elevation;
  const b = object.b ?? e ?? -Infinity;
  const t = object.t ?? e ?? Infinity;
  return { b: Number(b), t: Number(t) };
}

// Whether an edge spanning [bottom, top] stops this sweep (Wall Height's test).
export function blocksSpan(span, bottom, top) {
  return span.b >= bottom && span.t <= top;
}

// The eye a sweep looks from, for geometry (seeing under, looking down): the
// sweep's token's losHeight when it has one (as Enhanced Wall Height uses),
// else the top of its span. Wall Height 7.0.8 sets the span to b = t =
// losHeight, so both give the same eye; losHeight stays first because older
// Wall Height set the span to the elevation alone (1.47.3).
export function sourceEye(poly) {
  const object = poly?.config?.source?.object ?? poly?.origin?.object ?? poly?.object;
  const eye = eyeOf(object);
  if (eye !== null) return eye;
  const span = sourceSpan(poly);
  if (!span) return null;
  return Number.isFinite(span.t) ? span.t : Number.isFinite(span.b) ? span.b : null;
}

// A token's eye level (Wall Height's Token#losHeight), or null.
export function eyeOf(token) {
  const v = Number(token?.losHeight);
  return Number.isFinite(v) ? v : null;
}

// A token's height in scene units (1.47.41, for ceilings that hold tokens):
// Wall Height's own token height when set (flag `tokenHeight`, as 4.1.2 stores
// it; not checked on 7.0.8), else V14's token depth (its Z size, in grid
// squares) × the grid distance, which Enhanced Wall Height's eye also follows;
// null when neither is known.
export function tokenHeight(tokenDoc) {
  const own = Number(tokenDoc?.getFlag?.("wall-height", "tokenHeight"));
  if (isActive() && Number.isFinite(own) && own > 0) return own;
  const depth = Number(tokenDoc?.depth);
  const dist = Number(tokenDoc?.parent?.grid?.distance ?? globalThis.canvas?.scene?.grid?.distance ?? globalThis.canvas?.grid?.distance);
  if (Number.isFinite(depth) && depth > 0 && Number.isFinite(dist) && dist > 0) return depth * dist;
  return null;
}
