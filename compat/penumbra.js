// compat/penumbra.js — the only file that asks about the Penumbra module.
// Penumbra is a soft dependency (module.json relationships.recommends). Slow
// Doors registers a light-only Edge's heights with Wall Profile (role "light";
// absolute elevations, top Infinity = as tall as its wall) and keeps the Edge
// out of Foundry's own sweeps. Penumbra's Soft Shadows reads the heights from
// Wall Profile for finite shadows.

export const MODULE = "penumbra";

export function isActive() {
  return !!game.modules?.get?.(MODULE)?.active;
}

// Whether anything draws light-only edges with heights (today: Penumbra). Door Height
// and Light Through Moving Doors only matter then — a data question.
export function readsHeightBounds() {
  return isActive();
}

// Penumbra 0.11+ sets api.handlesMovingEdges (from its init hook) when it
// copes with edges moving every frame on its own. Read live each time, never
// cached: older builds lack it, and the flag may appear after we load.
export function handlesMovingEdges() {
  return game.modules?.get?.(MODULE)?.api?.handlesMovingEdges === true;
}

// Whether lights should follow a moving door at a capped rate: only for a
// Penumbra that rebuilds every light's shadows each time an edge moves.
export function wantsLightThrottle() {
  return isActive() && !handlesMovingEdges();
}
