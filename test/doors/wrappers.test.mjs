// libWrapper: a WRAPPER must always call the wrapped function (libWrapper unregisters one that
// doesn't). Every wrapper Slow Doors registers is checked: one that can return without calling
// through must be MIXED. Regression for 1.32.1 (_testEdgeInclusion was WRAPPER and skipped).
import fs from "fs";
let src = fs.readFileSync(new URL("../../slow-doors.js", import.meta.url), "utf8").replace(/^import .*$/gm, "").replace("installWallConfigUI(", "(()=>{})(");
globalThis.performance = { now: () => 0 };
globalThis.PIXI = { Point: class { constructor(x, y) { this.x = x; this.y = y; } }, UPDATE_PRIORITY: { HIGH: 25 } };
globalThis.CONST = { EDGE_SENSE_TYPES: { NONE: 0, NORMAL: 20 }, WALL_DOOR_STATES: { CLOSED: 0, OPEN: 1 }, WALL_DOOR_TYPES: { NONE: 0, DOOR: 1, SECRET: 2 } };
globalThis.CONFIG = { Wall: { animationTypes: { slide: {}, ascend: {}, swivel: {} } } };
const hooks = {}; globalThis.Hooks = { on: (n, f) => (hooks[n] ??= []).push(f), once: (n, f) => (hooks[n] ??= []).push(f), callAll() {} };
globalThis.game = { settings: { get: () => false, register() {} }, modules: new Map([["slow-doors", {}]]), user: { isGM: true }, i18n: { localize: k => k } };
globalThis.canvas = { ready: true, edges: new Map(), visibility: { tokenVision: true }, walls: { placeables: [] } };
const getWallBounds = () => ({}), wallBoundsProvider = () => "flag";
const wallHeightCompat = globalThis.wallHeightCompat ?? { heightsApply: () => !!globalThis.WALL_HEIGHT_ON, sourceSpan: p => { const o = p?.config?.source?.object ?? p?.origin?.object ?? p?.object; if (!o) return null; const e = o.elevation ?? o.document?.elevation; return { b: o.b ?? e ?? -Infinity, t: o.t ?? e ?? Infinity }; }, blocksSpan: (s, b, t) => s.b >= b && s.t <= t, eyeOf: t => (Number.isFinite(Number(t?.losHeight)) ? Number(t.losHeight) : null) };
const registered = [];
const libWrapperCompat = { register: (id, target, fn, type) => { registered.push({ target, fn, type }); return true; } };
globalThis.perceptiveCompat = { isActive: () => false, touches: () => false }; globalThis.penumbraCompat = { isActive: () => false, readsHeightBounds: () => false, wantsLightThrottle: () => false };
eval(src + "\nglobalThis.SD = { LIGHT_TAG, REVEAL_TAG };");
hooks.init.forEach(f => f());
let fail = 0; const ok = (c, m) => { if (!c) { console.log("FAIL", m); fail++; } };
ok(registered.length >= 3, `wrappers registered (${registered.length})`);
// Feed each WRAPPER the edges that make ours answer early; it must still call through.
const self = { origin: { x: 50, y: -50 }, wall: null };
const probes = [
  { [SD.LIGHT_TAG]: true },
  { [SD.REVEAL_TAG]: { ax: 0, ay: 0, bx: 100, by: 0, side: 1 } },
  { [SD.REVEAL_TAG]: { ax: 0, ay: 0, bx: 100, by: 0, side: -1 } }
];
for (const { target, fn, type } of registered) {
  if (type !== "WRAPPER") continue;
  for (const edge of probes) {
    let called = false;
    try { fn.call({ ...self }, (...a) => { called = true; return true; }, edge); } catch { called = true; /* a throw is not a skipped call */ }
    ok(called, `${target}: WRAPPER returned without calling through (make it MIXED)`);
  }
}
const sweep = registered.find(r => r.target.endsWith("_testEdgeInclusion"));
ok(sweep?.type === "MIXED", `_testEdgeInclusion is MIXED (${sweep?.type})`);
console.log(fail ? `${fail} failed` : "all passed"); process.exitCode = fail ? 1 : 0;
