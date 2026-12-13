import fs from "fs";
let src = fs.readFileSync(new URL("../../slow-doors.js", import.meta.url), "utf8").replace(/^import .*$/gm, "").replace("installWallConfigUI(", "(()=>{})(");
let now = 0; globalThis.performance = { now: () => now };
const tickers = new Set();
class Edge { constructor(a, b, o) { Object.assign(this, o); this.a = a; this.b = b; } }
const edges = new Map();
class Container { constructor() { this.children = []; this.parent = null; this.destroyed = false; }
  addChild(c) { c.parent?.removeChild?.(c); this.children.push(c); c.parent = this; return c; }
  removeChild(c) { this.children = this.children.filter(x => x !== c); c.parent = null; }
  destroy() { this.destroyed = true; for (const c of this.children) c.destroyed = true; } }
class Sprite extends Container { constructor(t) { super(); this.texture = t; this.visible = true; this.scale = { x: 1, y: 1 }; this.anchor = { set() {} }; this.position = { set: (x, y) => { this.x = x; this.y = y; } }; } }
class Texture { constructor(base, frame) { this.baseTexture = base; this.frame = frame; } updateUvs() { this.uvs = (this.uvs ?? 0) + 1; } destroy() { this.gone = true; } }
globalThis.PIXI = { Point: class { constructor(x, y) { this.x = x; this.y = y; } }, UPDATE_PRIORITY: { HIGH: 25 }, Container, Sprite, Texture, Rectangle: class { constructor(x, y, w, h) { Object.assign(this, { x, y, width: w, height: h }); } } };
globalThis.CONST = { EDGE_SENSE_TYPES: { NONE: 0, NORMAL: 20 }, WALL_DOOR_STATES: { CLOSED: 0, OPEN: 1 }, WALL_DOOR_TYPES: { NONE: 0, DOOR: 1, SECRET: 2 } };
globalThis.CONFIG = { Wall: { animationTypes: { slide: {}, ascend: {}, swivel: {} } } };
// Airlock end to end: rest panels, a full open and close, single and double. Penumbra off. globalThis.foundry = { canvas: { groups: { PrimaryCanvasGroup: { SORT_LAYERS: { TOKENS: 700, WEATHER: 1000 } } } } };
const hooks = {}; globalThis.firedEvents = []; globalThis.Hooks = { on: (n, f) => (hooks[n] ??= []).push(f), once: (n, f) => (hooks[n] ??= []).push(f), callAll: (n, ...a) => firedEvents.push(n) };
globalThis.game = { settings: { settings: new Map(), get: (_, k) => k === "quality" ? (globalThis.QUALITY ?? "high") : false, register() {} }, modules: new Map([["slow-doors", {}], ["penumbra", { active: true }]]), user: { isGM: false }, i18n: { localize: k => k } };
const flags = { enabled: true, lockout: true };
const primary = new Container();
const base = { valid: true };
const mesh = new Container(); mesh.texture = { baseTexture: base, frame: { x: 0, y: 0, width: 400, height: 300 } }; mesh.scale = { x: 0.5, y: 0.1 }; mesh.renderable = true; mesh.elevation = 0; mesh.sort = 5;
primary.addChild(mesh);
const wallDoc = { id: "door1", c: [0, 0, 200, 0], ds: 0, door: 1, dir: 0, threshold: {}, move: 20, sight: 20, light: 20, sound: 20,
  animation: { type: "louvres", duration: 1000, strength: 1, direction: 1 }, getFlag: (_, k) => flags[k], flags: {} };
wallDoc.object = { document: wallDoc, edge: new Edge({ x: 0, y: 0 }, { x: 200, y: 0 }, { id: "door1", move: 20, sight: 20, light: 20, sound: 20 }), doorControl: { icon: { tint: 0xffffff } }, doorMeshes: [mesh] };
wallDoc.parent = { walls: new Map([["door1", wallDoc]]) };
edges.set("door1", wallDoc.object.edge);
globalThis.canvas = { ready: true, edges, primary, get scene() { const p = globalThis.wallDoc?.parent ?? (typeof wallDoc !== "undefined" ? wallDoc.parent : null); if (p) { p.levels ??= []; return p; } return { levels: [] }; }, dimensions: { size: 100 },
  app: { ticker: { add: f => tickers.add(f), remove: f => tickers.delete(f), addOnce() {} } },
  perception: { update() {}, initialize() {}, applyRenderFlags() {} }, tokens: { placeables: [], controlled: [] },
  visibility: { tokenVision: true, testVisibility: () => true }, walls: { placeables: [], get: () => null } };
const getWallBounds = () => ({ bottom: -Infinity, top: Infinity }), wallBoundsProvider = () => "flag";
const wallHeightCompat = globalThis.wallHeightCompat ?? { heightsApply: () => !!globalThis.WALL_HEIGHT_ON, sourceSpan: p => { const o = p?.config?.source?.object ?? p?.origin?.object ?? p?.object; if (!o) return null; const e = o.elevation ?? o.document?.elevation; return { b: o.b ?? e ?? -Infinity, t: o.t ?? e ?? Infinity }; }, blocksSpan: (s, b, t) => s.b >= b && s.t <= t, eyeOf: t => (Number.isFinite(Number(t?.losHeight)) ? Number(t.losHeight) : null) };
const libWrapperCompat = { register: () => true }; globalThis.perceptiveCompat = { isActive: () => false, touches: () => false, peek: () => null }; const penumbraCompat = { isActive: () => !!game.modules.get("penumbra")?.active, readsHeightBounds: () => !!game.modules.get("penumbra")?.active, wantsLightThrottle: () => false };
eval(src + "\nglobalThis.SD = { animateDoorEdges, doorImages, restoreDoorPanels, api, hooks, revealEdgeInclusion, doorLightBlockers };");
hooks.init.forEach(f => f());
const { animateDoorEdges, doorImages } = SD;
const step = ms => { now += ms; for (const f of [...tickers]) f(); };
let fail = 0, checks = 0; const ok = (c, m) => { checks++; if (!c) { console.log("FAIL", m); fail++; } };
canvas.walls = { placeables: [{ isDoor: true, id: "door1", document: wallDoc }], get: id => id === "door1" ? { document: wallDoc } : null };
canvas.scene.grid = { distance: 5 }; canvas.dimensions = { size: 100, distance: 5, distancePixels: 20 };
game.modules.get("penumbra").active = false;
const leaves = () => [...edges.entries()].filter(([id]) => id !== "door1" && !id.includes("-lintel")).map(([, e]) => e);
const R = (L, deg) => (L / 2) / Math.sin(deg * Math.PI / 360);
const bulge = (deg, L = 200) => R(L, deg) * (1 - Math.cos(deg * Math.PI / 360)); // apex height
for (const dbl of [false, true]) {
  const tag = dbl ? "double" : "single";
  Object.assign(flags, { airlockArc: 90 });
  wallDoc.animation = { type: "airlock", duration: 1000, strength: 1, direction: 1, double: dbl };
  wallDoc.ds = 0; SD.restoreDoorPanels();
  const closed = leaves();
  const far = Math.max(...closed.flatMap(e => [Math.abs(e.a.y), Math.abs(e.b.y)]));
  ok(closed.length >= 4 && closed.every(e => e.sight === 20 && e.move === 20), `${tag} closed at rest: a curved shell of blocking pieces (${closed.length})`);
  ok(Math.abs(far - bulge(90)) < 2, `${tag} closed: bulges ${far.toFixed(1)}px (want ${bulge(90).toFixed(1)})`);
  ok(edges.get("door1").sight === 0, `${tag} closed: the straight wall gives way to the curve`);
  wallDoc.ds = 1; animateDoorEdges(wallDoc, 1, 1000, 1, "airlock", 1);
  step(500);
  const mid = leaves();
  ok(mid.length > 0 && mid.length <= closed.length, `${tag} half open: part of the shell still in the doorway (${mid.length})`);
  const xs = mid.flatMap(e => [e.a.x, e.b.x]);
  if (dbl) ok(!xs.some(x => Math.abs(x - 100) < 3) && xs.some(x => x < 3) && xs.some(x => x > 197), `${tag} half open: split in the middle, halves at the ends`);
  else ok(Math.min(...xs) > 90, `${tag} half open: it has turned toward the c[2] end (from x=${Math.min(...xs).toFixed(0)})`);
  for (let i = 0; i < 8; i++) step(100); await new Promise(r => setTimeout(r, 0));
  ok(leaves().length === 0, `${tag} open: nothing left in the doorway`);
  wallDoc.ds = 0; animateDoorEdges(wallDoc, 0, 1000, 1, "airlock", 1);
  for (let i = 0; i < 12; i++) step(100); await new Promise(r => setTimeout(r, 0));
  ok(leaves().length === closed.length && edges.get("door1").sight === 0, `${tag} closed again: the whole shell back`);
}
// Flat end of the range and the other bulge side.
Object.assign(flags, { airlockArc: 10, airlockFlip: true }); wallDoc.animation.double = false; SD.restoreDoorPanels();
const ys = leaves().flatMap(e => [e.a.y, e.b.y]);
ok(Math.min(...ys) < -bulge(10) + 1 && Math.max(...ys) <= 0.01, `10°, flipped: a shallow curve to the other side (${Math.min(...ys).toFixed(1)})`);
console.log(fail ? `${fail} of ${checks} failed` : `all passed (${checks} checks)`); process.exitCode = fail ? 1 : 0;
