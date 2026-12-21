import { MODULE_ID } from "./settings.js";

const FIRES_ONCE = new Set(["setup", "ready"]);

// Foundry guards each listener by itself. One listener now stands for many features, so each is guarded here.
function guarded(hook, { id }, react) {
  return (...args) => {
    try { return react(...args); }
    catch (err) {
      Hooks.onError(MODULE_ID, err, { msg: `The ${id} feature failed in "${hook}"`, hook, log: "error" });
      return undefined;
    }
  };
}

function oneListener(reactions) {
  return (...args) => {
    const answers = reactions.map(react => react(...args));
    return answers.includes(false) ? false : undefined;
  };
}

function reactionsByHook(features) {
  const table = new Map();
  for (const feature of features) {
    for (const [hook, react] of Object.entries(feature.hooks ?? {})) {
      if (!table.has(hook)) table.set(hook, []);
      table.get(hook).push(guarded(hook, feature, react));
    }
  }
  return table;
}

/**
 * Runs at `init`: every feature registers its settings before any of them runs its `init`. A feature is
 * `{ id, registerSettings, init, hooks }`, the last three as it needs them.
 */
export function startFeatures(features) {
  for (const part of ["registerSettings", "init"]) {
    for (const feature of features) if (feature[part]) guarded("init", feature, () => feature[part]())();
  }
}

/** Registers each hook once and calls the features in list order. */
export function registerHooks(features) {
  for (const [hook, reactions] of reactionsByHook(features)) {
    const listen = FIRES_ONCE.has(hook) ? "once" : "on";
    Hooks[listen](hook, oneListener(reactions));
  }
}
