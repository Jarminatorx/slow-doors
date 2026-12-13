import fs from "fs";
let src = fs.readFileSync(new URL("../../slow-doors.js", import.meta.url), "utf8")
  .replace(/^import .*$/gm, "")
  .replace("installWallConfigUI(", "(()=>{})(");
// --- mocks
let now = 0; globalThis.performance = { now: () => now };
const tickers = new Set();
class Edge { constructor(a, b, o) { Object.assign(this, o); this.a = a; this.b = b; } }
const edges = new Map(); edges.level = { id: "L1" };
globalThis.PIXI = { Point: class { constructor(x, y) { this.x = x; this.y = y; } }, UPDATE_PRIORITY: { HIGH: 25 } };
globalThis.CONST = { EDGE_SENSE_TYPES: { NONE: 0, NORMAL: 20 }, WALL_DOOR_STATES: { CLOSED: 0, OPEN: 1 }, WALL_DOOR_TYPES: { NONE: 0 } };
const hooks = {}; globalThis.firedEvents = []; globalThis.Hooks = { on: (n, f) => (hooks[n] ??= []).push(f), once: (n, f) => (hooks[n] ??= []).push(f), callAll: (n, ...a) => firedEvents.push(n) };
globalThis.game = { settings: { settings: new Map(), get: () => false, register() {} }, modules: new Map([["slow-doors", {}]]), user: { isGM: true }, i18n: { localize: k => k } };
const flags = { enabled: true };
const wallDoc = { id: "door1", c: [0, 0, 100, 0], ds: 0, door: 1, dir: 0, threshold: {}, move: 20, sight: 20, light: 20, sound: 20,
  animation: { type: "iris", duration: 1000, strength: 1, direction: 1 }, getFlag: (_, k) => flags[k], flags: {} };
wallDoc.object = { edge: new Edge({ x: 0, y: 0 }, { x: 100, y: 0 }, { id: "door1", move: 20, sight: 20, light: 20, sound: 20 }) };
wallDoc.parent = { walls: new Map([["door1", wallDoc]]) };
edges.set("door1", wallDoc.object.edge);
globalThis.canvas = { ready: true, edges, get scene() { const p = globalThis.wallDoc?.parent ?? (typeof wallDoc !== "undefined" ? wallDoc.parent : null); if (p) { p.levels ??= []; return p; } return { levels: [] }; }, dimensions: { size: 100 },
  app: { ticker: { add: f => tickers.add(f), remove: f => tickers.delete(f), addOnce() {} } },
  perception: { update() {}, initialize() {}, applyRenderFlags() {} }, visibility: {}, tokens: { placeables: [] },
  walls: { placeables: [], get: () => null } };
const getWallBounds = () => ({ bottom: -Infinity, top: Infinity }), wallBoundsProvider = () => "flag", libWrapperCompat = { register: () => false };
const wallHeightCompat = globalThis.wallHeightCompat ?? { heightsApply: () => !!globalThis.WALL_HEIGHT_ON, sourceSpan: p => { const o = p?.config?.source?.object ?? p?.origin?.object ?? p?.object; if (!o) return null; const e = o.elevation ?? o.document?.elevation; return { b: o.b ?? e ?? -Infinity, t: o.t ?? e ?? Infinity }; }, blocksSpan: (s, b, t) => s.b >= b && s.t <= t, eyeOf: t => (Number.isFinite(Number(t?.losHeight)) ? Number(t.losHeight) : null) };
globalThis.perceptiveCompat = { isActive: () => false, touches: () => false, peek: () => null }; globalThis.penumbraCompat = { isActive: () => false, readsHeightBounds: () => false, wantsLightThrottle: () => false };
eval(src + "\nglobalThis.SD = { animateDoorEdges, activeAnimations };");
const { animateDoorEdges, activeAnimations } = SD;
const step = ms => { now += ms; for (const f of [...tickers]) f(); };
// the leaf's free end tells us how open a swing door is: angle from the doorway
const angle = () => { const halves = ["slow-doors-door1-leafB", "slow-doors-door1-leafC"].filter(k => edges.has(k)); if (halves.length) return Math.round(halves.reduce((a, k) => a + Math.abs(edges.get(k).b.x - edges.get(k).a.x), 0)); return edges.has("slow-doors-door1-leafA") || !edges.has("slow-doors-door1-leafA-move") && edges.get("door1").sight ? 100 : 0; };
let fail = 0; const ok = (c, m) => { if (!c) { console.log("FAIL", m); fail++; } };

animateDoorEdges(wallDoc, 1, 1000, 1, "iris", 1);         // open
const trace = [`start ${angle()}°`];
for (let i = 0; i < 4; i++) { step(100); trace.push(`${now}ms ${angle()}°`); }
const before = activeAnimations.get("door1").openness;
const angleBefore = angle();
animateDoorEdges(wallDoc, 0, 1000, 1, "iris", 1);         // clicked again at 400ms: close
const angleAfter = angle();
trace.push(`CLICK ${angleAfter}°`);
ok(angleAfter === angleBefore, `no jump on interrupt (${angleBefore}° -> ${angleAfter}°)`);
ok(Math.abs(activeAnimations.get("door1").openness - before) < 1e-9, "reversal starts at the interrupted openness");
let prev = angleAfter, monotonic = true;
for (let i = 0; i < 10; i++) { step(100); const a = angle(); trace.push(`${now}ms ${a ?? "gone"}°`); if (a !== null && a < prev) monotonic = false; if (a !== null) prev = a; }
ok(monotonic, "closes steadily, coverage only grows back");
await new Promise(r => setTimeout(r, 0));
ok(!activeAnimations.has("door1") && edges.get("door1").sight === 20, "ends closed after the full duration, real edge blocking again");
console.log(trace.join(" | "));
console.log(fail ? `${fail} failed` : "all passed"); process.exitCode = fail ? 1 : 0;
