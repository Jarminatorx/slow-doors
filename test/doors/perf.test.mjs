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
eval(src + "\nglobalThis.SD = { animateDoorEdges, doorImages, restoreDoorPanels, api, hooks, sourcesReach, placedBox, activeAnimations };");
hooks.init.forEach(f => f());
let fail = 0; const ok = (c, m) => { if (!c) { console.log("FAIL", m); fail++; } };
canvas.dimensions = { size: 100, distance: 5, distancePixels: 20 }; canvas.scene.grid = { distance: 5 };
wallDoc.parent = canvas.scene; canvas.scene.walls = new Map([["door1", wallDoc]]);
canvas.walls = { placeables: [{ isDoor: true, id: "door1", document: wallDoc }], get: id => (id === "door1" ? { document: wallDoc } : null), get doors() { return this.placeables; } };
const calls = []; canvas.perception.update = f => calls.push(f);
canvas.effects = { lightSources: new Map([["far", { active: true, data: { x: 5000, y: 5000, radius: 300 } }]]), darknessSources: new Map() };
canvas.sounds = { placeables: [] };
// sourcesReach
ok(SD.sourcesReach([{ data: { x: 0, y: 0, radius: 10 } }], { minX: 5, minY: 5, maxX: 9, maxY: 9 }), "a light over the box reaches it");
ok(!SD.sourcesReach([{ data: { x: 100, y: 100, radius: 10 } }], { minX: 0, minY: 0, maxX: 9, maxY: 9 }), "a far one doesn't");
ok(!SD.sourcesReach([{ active: false, data: { x: 0, y: 0, radius: 99 } }], { minX: 0, minY: 0, maxX: 9, maxY: 9 }), "an inactive one doesn't");
ok(SD.sourcesReach([{ data: { x: 0, y: 0 } }], { minX: 50, minY: 50, maxX: 60, maxY: 60 }), "unknown radius: refresh to be safe");
ok(SD.sourcesReach(null, { minX: 0, minY: 0, maxX: 1, maxY: 1 }), "no source list: refresh to be safe");
// sci-fi door: many edges, paced; picture every frame; lands exactly
wallDoc.animation = { type: "scifi", duration: 500, strength: 1, direction: 1 }; wallDoc.c = [0, 0, 400, 0];
flags.blastRadius = 10; wallDoc.ds = 0; SD.restoreDoorPanels();
wallDoc.ds = 1; SD.animateDoorEdges(wallDoc, 1, 500, 1, "scifi", 1);
step(16); calls.length = 0;
const synthIds = () => [...edges.keys()].filter(k => k.startsWith("slow-doors-")).sort().join();
let edgeMoves = 0, picMoves = 0, prevEdges = synthIds(), prevPic = "";
const pic = () => SD.doorImages.get("door1")?.sprites.map(s => `${(s.x ?? 0).toFixed(1)},${(s.y ?? 0).toFixed(1)}`).join("|");
const edgeGeo = () => [...edges.values()].filter(e => String(e.id).startsWith("slow-doors-")).map(e => `${e.a.x.toFixed(1)},${e.a.y.toFixed(1)}`).join("|");
prevEdges = edgeGeo(); prevPic = pic();
for (let i = 0; i < 20; i++) { step(16.7); const g = edgeGeo(), p = pic(); if (g !== prevEdges) edgeMoves++; if (p !== prevPic) picMoves++; prevEdges = g; prevPic = p; }
ok(picMoves >= 19, `picture moves every frame (${picMoves}/20)`);
ok(edgeMoves >= 8 && edgeMoves <= 11, `edges move about every other frame (${edgeMoves}/20)`);
ok(calls.every(c => !c.initializeLightSources && !c.initializeSounds && !c.refreshOcclusion), "no light near: lights, sounds and occlusion left alone");
ok(calls.every(c => c.initializeVision), "sight rebuilt whenever edges move");
for (let i = 0; i < 40; i++) step(16.7);
await new Promise(r => setTimeout(r, 0));
ok(!SD.activeAnimations.has("door1"), "finished");
const at1 = edgeGeo();
SD.api.resetAllAnimations(); SD.restoreDoorPanels();
ok(edgeGeo() === at1, "the last frame placed exactly the open rest pose");
// a light near the door: lights follow
canvas.effects.lightSources.set("near", { active: true, data: { x: 100, y: 0, radius: 200 } });
wallDoc.ds = 0; SD.animateDoorEdges(wallDoc, 0, 500, 1, "scifi", 1); step(16); calls.length = 0;
for (let i = 0; i < 10; i++) step(16.7);
ok(calls.some(c => c.initializeLightSources), "a light near the door: lights rebuilt with the edges");
for (let i = 0; i < 40; i++) step(16.7);
// a plain swing door (one edge): about every other frame at Medium (1.47.16)
wallDoc.animation = { type: "swing", duration: 500, strength: 1, direction: 1 }; SD.api.resetAllAnimations(); wallDoc.ds = 0; SD.restoreDoorPanels();
wallDoc.ds = 1; SD.animateDoorEdges(wallDoc, 1, 500, 1, "swing", 1); step(16); calls.length = 0;
for (let i = 0; i < 10; i++) step(16.7);
ok(calls.length >= 4 && calls.length <= 6, `few edges: ~30/s at Medium (1.47.16; ${calls.length}/10)`);
console.log(fail ? `${fail} failed` : "all passed"); process.exitCode = fail ? 1 : 0;
