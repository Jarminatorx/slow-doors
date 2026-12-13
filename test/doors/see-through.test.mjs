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
// 1.47.32: Slow Doors has no See-through tick: a door is see-through only
// while Wall Murals says its mural lets light through (tintsLight), and which
// parts while barred, Murals says too (glassParts: "bars" | "gaps"). No light
// filter anywhere (1.47.29). slowDoors.edgesChanged still fires.
const murals = { tints: false, parts: undefined };
globalThis.wallMuralsCompat = { isActive: () => true, hasMural: () => murals.tints, tintsLight: () => murals.tints, drawsDoorSight: () => false,
  glassParts: () => (murals.parts === "gaps" ? "gaps" : "bars"), touchesMural: () => false, doorSightCover: () => null };
game.modules.get("penumbra").active = false;
Object.assign(flags, { glass: true, glassBars: "gaps", glassColor: "#ff0000" });   // old flags: ignored now
wallDoc.animation.type = "swing";
const changed = []; const realCallAll = Hooks.callAll; Hooks.callAll = (n, ...a) => { if (n === "slowDoors.edgesChanged") changed.push(a[0]); return realCallAll(n, ...a); };
wallDoc.ds = 1; animateDoorEdges(wallDoc, 1, 1000, 1, "swing", 1); step(300);
let placed = [...edges.entries()].filter(([id]) => id !== "door1" && !/lintel/.test(id)).map(([, e]) => e);
ok(placed.length > 0 && placed.every(e => e.sight === 20 && e.move === 20), "old glass tick, no Murals: the moving door blocks sight (the tick is gone)");
ok([...edges.values()].every(e => !("lightFilter" in e)), "no light filter on any edge");
await new Promise(r => setTimeout(r, 0));
ok(changed.length >= 1 && changed.every(d => d === wallDoc), `slowDoors.edgesChanged fired (${changed.length})`);
for (let i = 0; i < 8; i++) step(100); await new Promise(r => setTimeout(r, 0));
// A barred door, shut: classic bars block, whatever the old flags say.
wallDoc.ds = 0; flags.bars = 3; SD.restoreDoorPanels();
let bars = [...edges.values()].filter(e => /-bar\d/.test(e.id));
ok(bars.length === 3 && bars.every(e => e.sight === 20), `no Murals: the bars are bars (${bars.length})`);
// Murals' glass: see-through; its parts by Murals.
murals.tints = true; SD.restoreDoorPanels();
bars = [...edges.values()].filter(e => /-bar\d/.test(e.id));
ok(bars.length === 3 && bars.every(e => e.sight === 0 && e.light === 0), "Murals' glass, parts Bars (default): the bars see-through too");
murals.parts = "gaps"; SD.restoreDoorPanels();
bars = [...edges.values()].filter(e => /-bar\d/.test(e.id));
ok(bars.length === 3 && bars.every(e => e.sight === 20 && e.light === 20), "Murals' glass, parts Gaps: the bars solid, as the wall says");
ok(![...edges.values()].some(e => /-pane\d/.test(e.id)), "the gaps place nothing");
ok([...edges.values()].every(e => !("lightFilter" in e)), "still no light filter anywhere");
delete flags.bars; murals.parts = undefined;
hooks.updateWall.forEach(f => f(wallDoc, { flags: { "slow-doors": { bars: 0 } } }, {}, "me"));
ok(edges.get("door1").sight === 0 && edges.get("door1").move === 20, "shut, no bars, Murals' glass: the door's own edge lets sight through, stops movement");
murals.tints = false; hooks.updateWall.forEach(f => f(wallDoc, { flags: { "slow-doors": { name: "x" } } }, {}, "me"));
ok(edges.get("door1").sight === 20, "Murals' glass gone: the shut door blocks sight again");
console.log(fail ? `${fail} of ${checks} failed` : `all passed (${checks} checks)`); process.exitCode = fail ? 1 : 0;
