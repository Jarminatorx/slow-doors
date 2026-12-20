// compat/lib-wrapper.js — the only file that touches libWrapper's global
// (required in module.json, so always present).

export function register(moduleId, target, fn, type = "WRAPPER", options = {}) {
  globalThis.libWrapper.register(moduleId, target, fn, type, options);
}
