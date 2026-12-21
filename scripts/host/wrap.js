import { MODULE_ID } from "./settings.js";

// Answers whether the wrapper was registered. A target this Foundry lacks is reported, and the rest still register.
export function wrap(target, fn, type = "WRAPPER", options = {}) {
  try {
    libWrapper.register(MODULE_ID, target, fn, type, options);
    return true;
  } catch (err) {
    console.error(`${MODULE_ID} | ${target} can't be wrapped in this Foundry version; that part of Slow Doors is off:`, err);
    return false;
  }
}
