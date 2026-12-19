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

export const api = {
  heightsApply: () => !!globalThis.WALL_HEIGHT_ON,
  getWallBounds: w => ({ bottom: -Infinity, top: Infinity, ...globalThis.WALL_BOUNDS?.[(w?.document ?? w)?.id] }),
  wallBoundsUpdate: (bottom, top) => ({ "flags.wall-profile.bottom": nullable(bottom), "flags.wall-profile.top": nullable(top) }),
  eye: t => t?.[EYE] ?? NaN,
  sourceBounds: o => {
    const e = (o?.document ?? o)?.elevation;
    return { bottom: e ?? -Infinity, top: e ?? Infinity };
  }
};

// Puts the module in game.modules and returns compat/wall-profile.js.
export async function installWallProfile(modules = globalThis.game.modules) {
  modules.set("wall-profile", { active: true, api });
  return import("../../../compat/wall-profile.js");
}
