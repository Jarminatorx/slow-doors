// compat/penumbra.js — the only file that asks about the Penumbra module.
// Penumbra is a soft dependency (module.json relationships.recommends). What
// the two share is a convention on Edges, not a mode: an Edge may carry
// `heightBounds = { bottom, top }` (absolute elevations; top Infinity = as
// tall as its wall). Penumbra's Soft Shadows reads it for finite shadows; the
// module placing such an Edge keeps it out of Foundry's own sweeps.

export const MODULE = "penumbra";

export function isActive() {
  return !!game.modules?.get?.(MODULE)?.active;
}

// Whether anything reads `edge.heightBounds` (today: Penumbra). Door Height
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
