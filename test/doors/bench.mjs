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
globalThis.game = { settings: { settings: new Map(), get: () => false, register() {} }, modules: new Map([["slow-doors", {}]]), user: { isGM: false }, i18n: { localize: k => k } };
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
globalThis.canvas = { ready: true, edges, primary, scene: { levels: [] }, dimensions: { size: 100 },
  app: { ticker: { add: f => tickers.add(f), remove: f => tickers.delete(f), addOnce() {} } },
  perception: { update() {}, initialize() {}, applyRenderFlags() {} }, tokens: { placeables: [], controlled: [] },
  visibility: { tokenVision: true, testVisibility: () => true }, walls: { placeables: [], get: () => null } };
const getWallBounds = () => ({ bottom: -Infinity, top: Infinity }), wallBoundsProvider = () => "flag";
const wallHeightCompat = globalThis.wallHeightCompat ?? { heightsApply: () => !!globalThis.WALL_HEIGHT_ON, sourceSpan: p => { const o = p?.config?.source?.object ?? p?.origin?.object ?? p?.object; if (!o) return null; const e = o.elevation ?? o.document?.elevation; return { b: o.b ?? e ?? -Infinity, t: o.t ?? e ?? Infinity }; }, blocksSpan: (s, b, t) => s.b >= b && s.t <= t, eyeOf: t => (Number.isFinite(Number(t?.losHeight)) ? Number(t.losHeight) : null) };
const libWrapperCompat = { register: () => true }; globalThis.perceptiveCompat = { isActive: () => false, touches: () => false, peek: () => null }; const penumbraCompat = { isActive: () => false, readsHeightBounds: () => false, wantsLightThrottle: () => false };
const step = ms => { now += ms; for (const f of [...tickers]) f({ deltaMS: ms }); };
// ---- big scene
const N_WALLS = 3000, N_DOORS = 150;
Edge.prototype.recordIntersections = function (o) { (this.intersections ??= []); (o.intersections ??= []); };
Edge.prototype.removeIntersections = function () { this.intersections = []; };
let rnd = 3; const R = () => (rnd = (rnd * 16807) % 2147483647) / 2147483647;
for (let i = 0; i < N_WALLS; i++) { const x = R() * 8000, y = R() * 8000; edges.set(`w${i}`, new Edge({ x, y }, { x: x + 100, y }, { id: `w${i}`, move: 20, sight: 20, light: 20, sound: 20 })); }
// a crude spatial query like the quadtree's
edges.getEdges = () => new Set();
const perceptionCalls = [];
eval(src + "\nglobalThis.SD = { animateDoorEdges, doorImages, restoreDoorPanels, api, hooks, keepDoorImagesCurrent, fadeOverheadDoors, checkProximityDoors, activeAnimations, placeDoorPanel };");
hooks.init.forEach(f => f());
const docs = [wallDoc];
for (let i = 1; i < N_DOORS; i++) {
  const d = { ...wallDoc, id: `door${i}`, c: [i * 50, 4000, i * 50 + 100, 4000], flags: {}, getFlag: wallDoc.getFlag };
  const m = new Container(); m.texture = mesh.texture; m.scale = { x: 0.5, y: 0.1 }; m.renderable = true; primary.addChild(m);
  d.object = { document: d, edge: new Edge({ x: d.c[0], y: d.c[1] }, { x: d.c[2], y: d.c[3] }, { id: d.id, move: 20, sight: 20, light: 20, sound: 20 }), doorControl: { icon: {} }, doorMeshes: [m] };
  edges.set(d.id, d.object.edge); docs.push(d);
}
canvas.dimensions = { size: 100, distance: 5, distancePixels: 20 };
canvas.scene.grid = { distance: 5 };
const sceneWalls = new Map(docs.map(d => [d.id, d]));
wallDoc.parent = canvas.scene; canvas.scene.walls = sceneWalls; for (const d of docs) d.parent = canvas.scene;
const placeables = docs.map(d => ({ isDoor: true, id: d.id, document: d, destroyed: false }));
for (let i = 0; i < N_WALLS; i++) placeables.push({ isDoor: false, id: `w${i}`, document: { id: `w${i}`, door: 0, getFlag: () => undefined, c: [0, 0, 1, 1] } });
canvas.walls = { placeables, get: id => placeables.find(p => p.id === id), get doors() { return placeables.filter(p => p.isDoor); } };
canvas.tokens = { placeables: Array.from({ length: 30 }, (_, i) => ({ center: { x: i * 200, y: 3900 }, document: { hidden: false } })), controlled: [] };
canvas.perception.update = f => perceptionCalls.push(f);
const farLights = Array.from({ length: 40 }, (_, i) => ({ active: true, data: { x: 6000 + i * 20, y: 6000, radius: 300 } }));
canvas.effects = { lightSources: new Map(farLights.map((l, i) => [i, l])), darknessSources: new Map() };
canvas.sounds = { placeables: Array.from({ length: 10 }, (_, i) => ({ source: { active: true, data: { x: 7000, y: 7000 + i, radius: 400 } } })) };
game.user = { isGM: true, id: "gm" }; game.users = { activeGM: game.user };
flags.enabled = true;
SD.restoreDoorPanels(); for (let i = 0; i < 20; i++) step(16);  // draw everything at rest
const time = (label, fn, n) => { const t0 = process.hrtime.bigint(); for (let i = 0; i < n; i++) fn(); const ms = Number(process.hrtime.bigint() - t0) / 1e6 / n; console.log(`${label.padEnd(44)} ${ms.toFixed(3)} ms`); return ms; };
time("idle: keep images current (per frame avg)", () => SD.keepDoorImagesCurrent(), 300);
time("idle: fade overhead doors (per frame)", () => SD.fadeOverheadDoors(), 300);
time("idle: proximity check (per check, every 200ms)", () => SD.checkProximityDoors({ deltaMS: 250 }), 50);
// sci-fi door opening
wallDoc.animation = { type: "scifi", duration: 2000, strength: 1, direction: 1 };
flags.blastRadius = 10;
for (const [kind, near] of [["scifi", false], ["scifi", true], ["swing", false], ["curtains", false]]) {
  canvas.effects.lightSources.set("near", { active: near, data: { x: 200, y: 50, radius: 300 } });
  wallDoc.animation.type = kind; wallDoc.c = [0, 0, 400, 0];
  SD.api.resetAllAnimations(); wallDoc.ds = 0; SD.restoreDoorPanels();
  wallDoc.ds = 1; SD.animateDoorEdges(wallDoc, 1, 2000, 1, kind, 1);
  step(16);
  perceptionCalls.length = 0;
  const anim = [...tickers].pop();
  const ms = time(`moving ${kind} door${near ? " (a light nearby)" : ""}: our work`, () => { now += 16; anim(); }, 60);
  const synth = [...edges.keys()].filter(k => k.startsWith("slow-doors-")).length;
  const n = k => perceptionCalls.filter(c => c[k]).length;
  console.log(`   edges: ${synth}; of 60 frames: sight rebuilt ${n("initializeVision")}, lights ${n("initializeLightSources")}, sounds ${n("initializeSounds")}, occlusion ${n("refreshOcclusion")}`);
}
// 1.44: Height Scatter / Piece Scale on a sci-fi door, with Penumbra reading heights.
penumbraCompat.readsHeightBounds = () => true;
let benchQuality = "medium";
game.settings.get = (_, k) => (k === "quality" ? benchQuality : false);
for (const q of ["high", "medium", "low"]) for (const [label, lift, scale] of [["plain", 0, null], ["Height Scatter 100%", 1, null], ["Scatter + Piece Scale 50%", 1, 0.5]]) {
  benchQuality = q; flags.fragmentLift = lift; flags.pieceScale = scale;
  canvas.effects.lightSources.set("near", { active: true, data: { x: 200, y: 50, radius: 300 } });
  wallDoc.animation.type = "scifi"; wallDoc.c = [0, 0, 400, 0];
  SD.api.resetAllAnimations(); wallDoc.ds = 0; SD.restoreDoorPanels();
  wallDoc.ds = 1; SD.animateDoorEdges(wallDoc, 1, 2000, 1, "scifi", 1);
  step(16);
  const anim = [...tickers].pop();
  time(`scifi ${q}, ${label}`, () => { now += 16; anim(); }, 60);
  const synth = [...edges.keys()].filter(k => k.startsWith("slow-doors-"));
  console.log(`   edges: ${synth.length} (${synth.filter(k => k.endsWith("-lit")).length} light-only)`);
}
flags.fragmentLift = 0; flags.pieceScale = null;
