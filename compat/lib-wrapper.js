// compat/lib-wrapper.js — the only file that touches libWrapper's global.
// libWrapper is a soft dependency (module.json relationships.recommends):
// without it, register() returns false and the caller degrades.

export function isActive() {
  return typeof globalThis.libWrapper?.register === "function";
}

// Returns true if the wrapper was registered.
export function register(moduleId, target, fn, type = "WRAPPER", options = {}) {
  if (!isActive()) return false;
  globalThis.libWrapper.register(moduleId, target, fn, type, options);
  return true;
}
