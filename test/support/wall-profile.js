// Wall Profile for the door tests: an active module whose api is stubbed.
// Heights apply while globalThis.WALL_HEIGHT_ON is set; walls take
// globalThis.WALL_BOUNDS[id] (else full height); a token made by token(eye)
// has that eye, every other token none.
const EYE = Symbol("eye");

export function token(eye, elevation = 0, more = {}) {
  const t = { ...more, document: { documentName: "Token", elevation, ...more.document } };
  t[EYE] = eye;
  t.document[EYE] = eye;
  return t;
}

export function setEye(tok, eye) {
  tok[EYE] = eye;
  if (tok.document) tok.document[EYE] = eye;
  if (tok.object) tok.object[EYE] = eye;
}

const nullable = v => (Number.isFinite(v) ? v : null);

const sweepObject = poly => poly?.config?.source?.object ?? poly?.origin?.object ?? poly?.object ?? null;
const eyeOf = t => t?.[EYE] ?? NaN;

// A token with an eye sweeps at it (from its feet when it moves); any other source at its elevation.
function sweepSpan(poly) {
  const object = sweepObject(poly);
  if (!object) return null;
  const doc = object.document ?? object;
  if (doc.documentName === "Token") {
    const eye = eyeOf(object);
    if (!Number.isFinite(eye)) return null;
    return { b: poly?.config?.type === "move" ? Number(doc.elevation ?? 0) : eye, t: eye };
  }
  return { b: Number(doc.elevation ?? -Infinity), t: Number(doc.elevation ?? Infinity) };
}

function floorAt(context) {
  for (const level of [context?.level ?? context?.poly?.level, globalThis.canvas?.level]) {
    const base = Number(level?.elevation?.base ?? level?.elevation?.bottom);
    if (level?.elevation && Number.isFinite(base)) return base;
  }
  return 0;
}

// What Slow Doors registered: edge id -> { bottom, top, role, wallId }, and module id -> its answers.
export const registered = new Map();
export const providers = new Map();

export function lightBounds(edge) {
  const entry = registered.get(edge.id);
  return entry?.role === "light" ? entry : undefined;
}

// As Wall Profile does: wallProfile.edgesChanged once a tick, however many edges changed in it.
let announced = false;
function edgesChanged() {
  if (announced) return;
  announced = true;
  queueMicrotask(() => {
    announced = false;
    globalThis.Hooks.callAll("wallProfile.edgesChanged");
  });
}

export const api = {
  heightsApply: () => !!globalThis.WALL_HEIGHT_ON,
  getWallBounds: w => ({ bottom: -Infinity, top: Infinity, ...globalThis.WALL_BOUNDS?.[(w?.document ?? w)?.id] }),
  wallBoundsUpdate: (bottom, top) => ({ "flags.wall-profile.bottom": nullable(bottom), "flags.wall-profile.top": nullable(top) }),
  heightsChanged: change => change?.flags?.["wall-profile"] !== undefined || Object.keys(change ?? {}).some(k => k.startsWith("flags.wall-profile")),
  wallConfigSection: root => root?.querySelector?.('[name="flags.wall-profile.top"]')?.closest?.("fieldset") ?? null,
  edgeBounds: edge => {
    const own = registered.get(edge.id);
    if (!own || own.role === "other") return edge.object && api.heightsApply() ? api.getWallBounds(edge.object) : { bottom: -Infinity, top: Infinity };
    return { bottom: nullable(own.bottom) ?? -Infinity, top: nullable(own.top) ?? Infinity };
  },
  eye: eyeOf,
  sweepSpan,
  blocks: (span, bounds) => !(span.b < bounds.bottom || span.t > bounds.top),
  pushFactor: (eye, floor, h) => (Number.isFinite(eye) && Number.isFinite(floor) && Number.isFinite(h) && eye > h && h > floor ? (eye - floor) / (eye - h) : null),
  floorAt,
  registerEdge: (id, entry) => { registered.set(id, { wallId: null, ...entry }); edgesChanged(); },
  unregisterEdge: id => { if (registered.delete(id)) edgesChanged(); },
  registerProvider: (moduleId, answers) => { providers.set(moduleId, answers); },
  edgesChanged,
  // An active Penumbra stands for a provider that answers readsLightEdges.
  lightEdgesRead: () => !!globalThis.game.modules.get("penumbra")?.active
};

// Puts the module in game.modules and returns host/heights.js.
export async function installWallProfile(modules = globalThis.game.modules) {
  modules.set("wall-profile", { active: true, api });
  return import("../../scripts/host/heights.js");
}
