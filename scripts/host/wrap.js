import { MODULE_ID } from "./settings.js";

export function wrap(target, fn, type = "WRAPPER", options = {}) {
  libWrapper.register(MODULE_ID, target, fn, type, options);
}
