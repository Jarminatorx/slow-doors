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
globalThis.canvas = { ready: true, edges, primary, get scene() { const p = globalThis.wallDoc?.parent ?? (typeof wallDoc !== "undefined" ? wallDoc.parent : null); if (p) { p.levels ??= []; return p; } return { levels: [] }; }, dimensions: { size: 100 },
  app: { ticker: { add: f => tickers.add(f), remove: f => tickers.delete(f), addOnce() {} } },
  perception: { update() {}, initialize() {}, applyRenderFlags() {} }, tokens: { placeables: [], controlled: [] },
  visibility: { tokenVision: true, testVisibility: () => true }, walls: { placeables: [], get: () => null } };
const getWallBounds = () => ({ bottom: -Infinity, top: Infinity }), wallBoundsProvider = () => "flag";
const wallHeightCompat = globalThis.wallHeightCompat ?? { heightsApply: () => !!globalThis.WALL_HEIGHT_ON, sourceSpan: p => { const o = p?.config?.source?.object ?? p?.origin?.object ?? p?.object; if (!o) return null; const e = o.elevation ?? o.document?.elevation; return { b: o.b ?? e ?? -Infinity, t: o.t ?? e ?? Infinity }; }, blocksSpan: (s, b, t) => s.b >= b && s.t <= t, eyeOf: t => (Number.isFinite(Number(t?.losHeight)) ? Number(t.losHeight) : null) };
const libWrapperCompat = { register: () => true }; globalThis.perceptiveCompat = { isActive: () => false, touches: () => false, peek: () => null }; const penumbraCompat = { isActive: () => false, readsHeightBounds: () => false, wantsLightThrottle: () => false };
eval(src + "\nglobalThis.SD = { animateDoorEdges, doorImages, restoreDoorPanels, api, hooks };");
hooks.init.forEach(f => f());
const { animateDoorEdges, doorImages } = SD;
const step = ms => { now += ms; for (const f of [...tickers]) f(); };
let fail = 0, checks = 0; const ok = (c, m) => { checks++; if (!c) { console.log("FAIL", m); fail++; } };
canvas.walls = { placeables: [{ isDoor: true, id: "door1", document: wallDoc }], get: id => id === "door1" ? { document: wallDoc } : null };
wallDoc.object.isDoor = true; wallDoc.object.id = "door1";
const snap = () => { const i = doorImages.get("door1"); return i ? i.sprites.map(s => s.visible ? [s.x, s.y, s.width, s.height, s.rotation].map(v => v.toFixed(2)).join("/") : "-").join(" ") : "none"; };

for (const type of ["louvres", "curtains", "iris", "garage", "blast", "scifi"]) {
  for (const graphic of ["tile", "slice"]) {
    SD.api.resetAllAnimations();
    flags.graphic = graphic; wallDoc.ds = 0;
    wallDoc.animation = { type, duration: 1000, strength: 1, direction: 1 };
    canvas.dimensions = { size: 100, distance: 5, distancePixels: 20 };
    SD.restoreDoorPanels();
    const rest = snap();
    ok(rest !== "none" && mesh.renderable === false, `${type}/${graphic}: pieces drawn while closed at rest`);
    wallDoc.ds = 1; animateDoorEdges(wallDoc, 1, 1000, 1, type, 1);
    ok(snap() === rest, `${type}/${graphic}: first frame of opening looks exactly like the resting door`);
    for (let i = 0; i < 12; i++) step(100); await new Promise(r => setTimeout(r, 0));
    ok(doorImages.has("door1") && mesh.renderable === false, `${type}/${graphic}: still ours when open (no Foundry ghost)`);
    const openRest = snap();
    SD.restoreDoorPanels();
    ok(snap() === openRest, `${type}/${graphic}: open at rest redraws the same`);
    if (type !== "blast") {
      wallDoc.ds = 0; animateDoorEdges(wallDoc, 0, 1000, 1, type, 1);
      ok(snap() === openRest, `${type}/${graphic}: closing starts from the open picture`);
      for (let i = 0; i < 12; i++) step(100); await new Promise(r => setTimeout(r, 0));
      ok(snap() === rest, `${type}/${graphic}: closed again looks like it started`);
    }
  }
}
// Foundry mode: nothing of ours
flags.graphic = "core"; SD.api.resetAllAnimations(); wallDoc.ds = 0; SD.restoreDoorPanels();
ok(!doorImages.has("door1") && mesh.renderable === true, "Foundry mode: Foundry's image at rest");
// Foundry redraws the door (new mesh): ours follow
delete flags.graphic; wallDoc.animation = { type: "louvres", duration: 1000, strength: 1, direction: 1 };
SD.restoreDoorPanels();
const before = doorImages.get("door1");
const mesh3 = new Container(); mesh3.texture = mesh.texture; mesh3.scale = mesh.scale; mesh3.renderable = true; primary.addChild(mesh3);
wallDoc.object.doorMeshes = [mesh3];
SD.hooks.refreshWall.forEach(f => f(wallDoc.object));
ok(doorImages.get("door1") !== before && doorImages.get("door1").meshes[0] === mesh3 && mesh3.renderable === false, "redrawn door: pieces rebuilt on the new image, which stays hidden");
mesh3.renderable = true; SD.hooks.refreshWall.forEach(f => f(wallDoc.object));
ok(mesh3.renderable === false, "a refresh that shows Foundry's image again is undone");
// disabled door: Foundry's image
flags.enabled = false; SD.hooks.refreshWall.forEach(f => f(wallDoc.object)); SD.api.resetAllAnimations(); SD.restoreDoorPanels();
ok(!doorImages.has("door1") && mesh3.renderable === true, "Slow Doors off for the door: Foundry's image");
flags.enabled = true;
// openness API
wallDoc.ds = 1; animateDoorEdges(wallDoc, 1, 1000, 1, "louvres", 1); step(500);
const o = SD.api.doorOpenness("door1");
ok(o > 0.3 && o < 0.7 && SD.api.isDoorMoving("door1"), `doorOpenness mid-way: ${o.toFixed(2)}`);
for (let i = 0; i < 6; i++) step(100); await new Promise(r => setTimeout(r, 0));
ok(SD.api.doorOpenness("door1") === 1 && !SD.api.isDoorMoving("door1"), "doorOpenness at rest open = 1");
console.log(checks, "checks"); console.log(fail ? `${fail} failed` : "all passed"); process.exitCode = fail ? 1 : 0;
