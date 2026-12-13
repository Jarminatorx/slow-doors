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
globalThis.CONFIG = { Wall: { animationTypes: { slide: {}, ascend: {}, swivel: {} } } }; globalThis.foundry = { canvas: { groups: { PrimaryCanvasGroup: { SORT_LAYERS: { TOKENS: 700, WEATHER: 1000 } } } } };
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
const lights = () => [...edges.values()].filter(e => e.slowDoorsLight);
const NONE = 0;
// --- ascend
wallDoc.animation = { type: "ascend", duration: 1000, strength: 1, direction: 1 };
wallDoc.ds = 1; animateDoorEdges(wallDoc, 1, 1000, 1, "ascend", 1); step(500);
let L = lights();
ok(L.length === 1 && Math.abs(L[0].heightBounds.bottom - 4) < 0.01 && L[0].heightBounds.top === Infinity, `ascend half open: bottom at half of 8 ft (${L[0]?.heightBounds.bottom})`);
ok(L[0].light === 20 && L[0].sight === NONE && L[0].move === NONE && L[0].sound === NONE, "light only");
ok(SD.revealEdgeInclusion.call({ origin: { x: 0, y: 50 } }, () => true, L[0]) === false, "never in Foundry's sweep");
for (let i = 0; i < 6; i++) step(100); await new Promise(r => setTimeout(r, 0));
L = lights();
ok(L.length === 1 && L[0].heightBounds.bottom === 8, "open: the wall above the doorway still blocks (from 8 ft)");
wallDoc.ds = 0; animateDoorEdges(wallDoc, 0, 1000, 1, "ascend", 1);
for (let i = 0; i < 12; i++) step(100); await new Promise(r => setTimeout(r, 0));
ok(lights().length === 0, "closed: no light blockers (the door's own Edge blocks)");
// --- descend
wallDoc.animation.type = "descend"; wallDoc.ds = 1; animateDoorEdges(wallDoc, 1, 1000, 1, "descend", 1); step(500);
L = lights().map(e => e.heightBounds).sort((a, b) => a.bottom - b.bottom);
ok(L.length === 2 && L[0].bottom === 0 && Math.abs(L[0].top - 4) < 0.01 && L[1].bottom === 8, "descend: sinking door up to 4 ft, and above the doorway");
for (let i = 0; i < 6; i++) step(100); await new Promise(r => setTimeout(r, 0));
wallDoc.ds = 0; animateDoorEdges(wallDoc, 0, 1000, 1, "descend", 1); for (let i = 0; i < 12; i++) step(100); await new Promise(r => setTimeout(r, 0));
// --- garage: the early solid phase lets light through the gap
wallDoc.animation.type = "garage"; wallDoc.ds = 1; animateDoorEdges(wallDoc, 1, 1000, 1, "garage", 1); step(100);
const leaf = [...edges.values()].find(e => e.id?.includes("leafA"));
ok(lights().length === 1 && (!leaf || leaf.light === NONE), "garage early: the solid leaf leaves light to the blocker");
for (let i = 0; i < 10; i++) step(100); await new Promise(r => setTimeout(r, 0));
wallDoc.ds = 0; animateDoorEdges(wallDoc, 0, 1000, 1, "garage", 1); for (let i = 0; i < 12; i++) step(100); await new Promise(r => setTimeout(r, 0));
// --- iris
const b = o => SD.doorLightBlockers(wallDoc, [0, 0, 200, 0], "iris", o);
const half = b(0.5);
console.log("iris half open:", half.map(p => `${p.segment[0].toFixed(0)}-${p.segment[2].toFixed(0)}:${p.bottom.toFixed(1)}..${p.top === Infinity ? "∞" : p.top.toFixed(1)}`).join(" "));
ok(half.some(p => p.bottom === 0 && p.top === Infinity) && half.some(p => p.top < 4) && half.some(p => p.bottom > 4 && p.bottom <= 8), "iris: full strips at the sides, a hole in the middle");
const full = b(1);
ok(full.length === 1 && full[0].bottom === 8 && full[0].segment[0] === 0 && full[0].segment[2] === 200, "iris open: one merged blocker above the doorway");
ok(b(0.01).length >= 1, "iris nearly closed still blocks");
// --- door height flag, finite wall
flags.doorHeight = 7; ok(SD.doorLightBlockers(wallDoc, [0, 0, 200, 0], "ascend", 1)[0].bottom === 7, "Door Height flag used");
delete flags.doorHeight;
// --- off without Penumbra or with the setting off
game.modules.get("penumbra").active = false;
wallDoc.animation.type = "ascend"; wallDoc.ds = 1; animateDoorEdges(wallDoc, 1, 1000, 1, "ascend", 1); step(500);
ok(lights().length === 0, "no Penumbra: no light blockers");
for (let i = 0; i < 6; i++) step(100); await new Promise(r => setTimeout(r, 0));
game.modules.get("penumbra").active = true; globalThis.QUALITY = "low";
wallDoc.ds = 0; animateDoorEdges(wallDoc, 0, 1000, 1, "ascend", 1); step(500);
ok(lights().length === 0, "Low quality: no light blockers");
for (let i = 0; i < 6; i++) step(100); await new Promise(r => setTimeout(r, 0));
globalThis.QUALITY = "medium";
wallDoc.ds = 1; animateDoorEdges(wallDoc, 1, 1000, 1, "ascend", 1); step(500);
ok(lights().length > 0, "Medium quality: light blockers again");
console.log(fail ? `${fail} failed` : "all passed"); process.exitCode = fail ? 1 : 0;
