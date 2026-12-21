import { MODULE_ID } from "./settings.js";

const reported = new Set();

// Answers whether the wrapper was registered. A target this Foundry lacks is reported once.
export function wrap(target, fn, type = "WRAPPER", options = {}) {
  try {
    libWrapper.register(MODULE_ID, target, fn, type, options);
    return true;
  } catch (err) {
    if (!reported.has(target)) console.error(`${MODULE_ID} | ${target} can't be wrapped in this Foundry version; that part of Slow Doors is off:`, err);
    reported.add(target);
    return false;
  }
}
