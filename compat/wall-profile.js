// compat/wall-profile.js — Wall Profile's answers as Slow Doors asks for them.
// Wall Profile is required; every call goes through its vendored adapter.

import * as adapter from "./wall-profile-adapter.js";

export const {
  heightsApply, getWallBounds, edgeBounds, wallBoundsUpdate, heightsChanged, wallConfigSection,
  sweepSpan, blocks, pushFactor, registerEdge, unregisterEdge, registerProvider
} = adapter;

// A Token's or TokenDocument's eye height; null for no token.
export function eyeOf(token) {
  const eye = token ? adapter.eye(token) : NaN;
  return Number.isFinite(eye) ? eye : null;
}

// The ground behind a wall for a sweep's line of sight.
export function floorAt(poly) {
  return adapter.floorAt({ poly });
}

// A token's eye above its feet, in scene units; null when it has none.
export function tokenHeight(tokenDoc) {
  const eye = eyeOf(tokenDoc);
  const height = eye === null ? NaN : eye - Number(tokenDoc?.elevation ?? 0);
  return height > 0 ? height : null;
}
