import { TYPES } from "../types/registry.js";
import { MODULE_ID } from "../host/settings.js";

// The image of a type that snaps shut: closing applies Foundry's targets at once and animates nothing.
function snapShutAnimate(animate) {
  return function (open, ...rest) {
    const attributes = animate.call(this, open, ...rest);
    if (open || !Array.isArray(attributes)) return attributes;
    for (const a of attributes) {
      try { if (a?.parent && a.attribute) a.parent[a.attribute] = a.to; } catch { /* leave it to Foundry */ }
    }
    return [];
  };
}

// The types this module adds to Door Configuration. The door's image borrows a core type's movement.
function addAnimationTypes() {
  const types = CONFIG.Wall?.animationTypes;
  for (const { key, imageFrom, label, snapsShut } of TYPES) {
    if (!imageFrom) continue;
    if (!types?.[imageFrom]) {
      console.warn(`${MODULE_ID} | CONFIG.Wall.animationTypes.${imageFrom} not found; the ${key} animation type is unavailable.`);
      continue;
    }
    if (!types[key]) types[key] = { ...types[imageFrom], label };
    if (snapsShut && types[key].animate && types[imageFrom].animate) types[key].animate = snapShutAnimate(types[imageFrom].animate);
  }
}

export const animationTypes = {
  id: "animation-types",
  init: addAnimationTypes
};
