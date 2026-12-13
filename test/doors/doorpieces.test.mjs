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
globalThis.wallMuralsCompat = await import("../../compat/wall-murals.js");
const libWrapperCompat = { register: () => true }; globalThis.perceptiveCompat = { isActive: () => false, touches: () => false, peek: () => null }; const penumbraCompat = { isActive: () => !!game.modules.get("penumbra")?.active, readsHeightBounds: () => !!game.modules.get("penumbra")?.active, wantsLightThrottle: () => false };
eval(src + "\nglobalThis.SD = { isGlassDoor, onMuralGlassChanged, seeThroughSeen, animateDoorEdges, doorImages, restoreDoorPanels, api, hooks, revealEdgeInclusion, doorLightBlockers };");
hooks.init.forEach(f => f());
const { animateDoorEdges, doorImages } = SD;
const step = ms => { now += ms; for (const f of [...tickers]) f(); };
let fail = 0, checks = 0; const ok = (c, m) => { checks++; if (!c) { console.log("FAIL", m); fail++; } };
canvas.walls = { placeables: [{ isDoor: true, id: "door1", document: wallDoc }], get: id => id === "door1" ? { document: wallDoc } : null };
canvas.scene.grid = { distance: 5 }; canvas.dimensions = { size: 100, distance: 5, distancePixels: 20 };
// Wall Murals: api.doorPieces, and a glass mural takes over the door's glass.
game.modules.get("penumbra").active = false;
const dp = () => SD.api.doorPieces(wallDoc);
let r0 = dp();
ok(r0 && r0.live === false && r0.state === "closed" && r0.pieces.length === 1 && r0.pieces[0].u?.[0] === 0 && r0.pieces[0].u?.[1] === 1, `nothing placed yet (louvres): the closed doorway at rest, the whole picture (1.47.42) (${JSON.stringify(r0)})`);
ok(SD.api.doorPieces({ door: 0, c: [0, 0, 1, 1] }) === null, "not a door: null");
ok(r0.doorway && r0.doorway.bottom === 0 && r0.doorway.top === 8, `doorway at rest: Auto 0–8 (${JSON.stringify(r0.doorway)})`);
flags.doorBottom = 2; flags.doorTop = 9;
ok(dp().doorway.bottom === 2 && dp().doorway.top === 9, `doorway follows Door Bottom / Top (${JSON.stringify(dp().doorway)})`);
flags.doorTop = 99999;
ok(dp().doorway.top === Infinity, "Door Top full on a wall with no top: Infinity");
delete flags.doorBottom; delete flags.doorTop;
// Swing, double: two leaves, u halves.
wallDoc.animation.type = "swing"; wallDoc.animation.double = true;
wallDoc.ds = 1; animateDoorEdges(wallDoc, 1, 1000, 1, "swing", 1); step(400);
let r = dp();
ok(r && r.state === "moving" && r.open > 0 && r.open < 1, `swing moving (${JSON.stringify(r && { s: r.state, o: r.open })})`);
ok(r && r.pieces.length >= 1 && r.pieces.every(p => Array.isArray(p.u) && p.segment.length === 4), `swing pieces mapped (${JSON.stringify(r?.pieces)})`);
ok(r.doorway && r.doorway.top === 8, "doorway while moving");
for (let i = 0; i < 10; i++) step(100); await new Promise(x => setTimeout(x, 0));
r = dp(); ok(r && r.state === "open" && r.live && r.pieces.length === 2 && r.pieces.every(p => Array.isArray(p.u)), `swing open: the swung leaves still cast (${JSON.stringify(r)})`);
const swungEnd = r.pieces[0].segment;
ok(Math.abs(swungEnd[2] - swungEnd[0]) < 1e-6 && Math.abs(swungEnd[3] - swungEnd[1]) > 50, "the leaf stands at right angles to the wall");
// A door Slow Doors doesn't run: its leaves at rest, from its animation settings.
flags.enabled = false;
const r1 = dp();
ok(r1 && r1.live === true, "a panel is still placed until it's rebuilt");
SD.api.reapplyEdges?.();
flags.enabled = true;
// Louvres: unmapped, u null.
wallDoc.animation.type = "louvres"; wallDoc.animation.double = false;
wallDoc.ds = 0; animateDoorEdges(wallDoc, 0, 1000, 1, "louvres", 1); step(400);
r = dp(); ok(r && r.pieces.length > 0 && r.pieces.every(p => Array.isArray(p.u) && p.u[1] > p.u[0]), `louvres (1.47.42): each slat its slice (${JSON.stringify(r?.pieces?.slice(0, 2))})`);
{ const us = r.pieces.map(p => p.u).sort((a, b) => a[0] - b[0]); ok(Math.abs(us[0][0]) < 1e-9 && Math.abs(us.at(-1)[1] - 1) < 1e-9, "louvres: the slats' slices run 0 to 1"); }
ok(r.pieces.every(p => p.bottom === undefined), "louvres: full-height slats carry no bottom / top (the doorway's)");
for (let i = 0; i < 10; i++) step(100); await new Promise(x => setTimeout(x, 0));
// 1.47.42: the other own types Murals now draws.
for (const type of ["curtains", "airlock"]) {
  wallDoc.animation.type = type;
  wallDoc.ds = 1; animateDoorEdges(wallDoc, 1, 1000, 1, type, 1); step(400);
  r = dp(); ok(r && r.live && r.pieces.length > 0 && r.pieces.every(p => Array.isArray(p.u)), `${type}: every drawn piece has its slice (${JSON.stringify(r?.pieces?.slice(0, 2))})`);
  for (let i = 0; i < 10; i++) step(100); await new Promise(x => setTimeout(x, 0));
  wallDoc.ds = 0; animateDoorEdges(wallDoc, 0, 1000, 1, type, 1); for (let i = 0; i < 12; i++) step(100); await new Promise(x => setTimeout(x, 0));
}
wallDoc.animation.type = "scifi"; flags.fragmentLift = 1;
wallDoc.ds = 1; animateDoorEdges(wallDoc, 1, 1000, 1, "scifi", 1); for (let i = 0; i < 12; i++) step(100); await new Promise(x => setTimeout(x, 0));
r = dp(); ok(r && r.pieces.length > 1 && r.pieces.every(p => Array.isArray(p.u)), `scifi: every fragment has its slice (${r?.pieces?.length})`);
ok(r.pieces.every(p => Number.isFinite(p.bottom) && Number.isFinite(p.top) && p.top > p.bottom), `scifi with Height Scatter: each fragment's own band (${JSON.stringify(r.pieces.slice(0, 2))})`);
ok(r.pieces.some(p => p.bottom > 0), "scifi: some fragments lifted");
flags.pieceScale = 2; wallDoc.ds = 0; animateDoorEdges(wallDoc, 0, 1000, 1, "scifi", 1); step(100); wallDoc.ds = 1; animateDoorEdges(wallDoc, 1, 1000, 1, "scifi", 1); for (let i = 0; i < 12; i++) step(100); await new Promise(x => setTimeout(x, 0));
r = dp(); ok(r && r.pieces.every(p => p.u === null), "scifi grown to float overhead (Piece Scale 200%): unmapped (u null)");
delete flags.pieceScale; delete flags.fragmentLift;
wallDoc.ds = 0; animateDoorEdges(wallDoc, 0, 1000, 1, "scifi", 1); for (let i = 0; i < 12; i++) step(100); await new Promise(x => setTimeout(x, 0));
wallDoc.animation.type = "iris";
wallDoc.ds = 1; animateDoorEdges(wallDoc, 1, 1000, 1, "iris", 1); step(400);
r = dp(); ok(r && r.pieces.every(p => p.u === null), "iris: not mapped yet (u null)");
for (let i = 0; i < 10; i++) step(100); await new Promise(x => setTimeout(x, 0));
wallDoc.ds = 0; animateDoorEdges(wallDoc, 0, 1000, 1, "iris", 1); for (let i = 0; i < 12; i++) step(100); await new Promise(x => setTimeout(x, 0));
// Garage: one rising panel, like Ascend.
wallDoc.animation.type = "garage"; flags.doorHeight = 10;
wallDoc.ds = 1; animateDoorEdges(wallDoc, 1, 1000, 1, "garage", 1); step(500);
r = dp(); { const g = r?.pieces?.[0]; ok(r.pieces.length === 1 && g.u[0] === 0 && g.u[1] === 1 && g.bottom > 0 && Math.abs(g.top - g.bottom - 10) < 0.05, `garage: one panel rising (${JSON.stringify(r)})`); }
for (let i = 0; i < 10; i++) step(100); await new Promise(x => setTimeout(x, 0));
delete flags.doorHeight; wallDoc.ds = 0; wallDoc.animation.type = "louvres";
// Ascend: one piece, heights rise.
wallDoc.animation.type = "ascend"; flags.doorHeight = 10;
wallDoc.ds = 1; animateDoorEdges(wallDoc, 1, 1000, 1, "ascend", 1); step(500);
r = dp(); const p = r?.pieces?.[0];
ok(p && p.u[0] === 0 && p.u[1] === 1 && p.bottom > 0 && Math.abs(p.top - p.bottom - 10) < 0.05, `ascend heights (${JSON.stringify(r)})`);
for (let i = 0; i < 10; i++) step(100); await new Promise(x => setTimeout(x, 0));
ok(dp().doorway.top === 10, "doorway: the old Door Height as Auto");
// Mural glass (1.47.29: every look is Murals'; Slow Doors keeps only what blocks).
Object.assign(flags, { glass: true, glassColor: "#ff0000", glassStrength: 0.5, glassFrost: 0.25 });
const murals = { active: true };
game.modules.set("penumbra-wall-murals", murals);
let tints = true;
murals.api = { tintsLight: w => w === wallDoc && tints };
wallDoc.flags = {};
wallDoc.animation.type = "swing";
wallDoc.ds = 0; animateDoorEdges(wallDoc, 0, 1000, 1, "swing", 1); step(300);
ok([...edges.values()].every(e => !("lightFilter" in e)), "no lightFilter of ours, ever");
ok(SD.api.leavesGlassViewToMurals === true, "the handshake: api.leavesGlassViewToMurals (every door now)");
ok(SD.api.glassTest === undefined, "the old glass test switch is gone");
ok(hooks["penumbraWallMurals.glassChanged"]?.includes(SD.onMuralGlassChanged), "listens to penumbraWallMurals.glassChanged");
// 1.47.32: see-through only by Murals (tintsLight); the old tick does nothing.
ok(SD.isGlassDoor(wallDoc) === true, "the mural lets light through: see-through");
tints = false;
ok(SD.isGlassDoor(wallDoc) === false, "the mural lets no light through: solid, old glass flag or not");
// glassChanged re-places a door only when its see-through answer changed.
canvas.walls.placeables[0].document.object = wallDoc.object;
SD.seeThroughSeen.clear();
SD.onMuralGlassChanged(wallDoc);
ok(SD.seeThroughSeen.get("door1") === false, "glassChanged (wall given): answer noted");
tints = true;
SD.onMuralGlassChanged("door1");
ok(SD.seeThroughSeen.get("door1") === true, "glassChanged (wall id): the new answer");
tints = false;
SD.onMuralGlassChanged();
ok(SD.seeThroughSeen.get("door1") === false, "glassChanged (no wall): every door checked");
// 1.47.27: a mural that draws the door's sight makes it solid in the flat view, even ticked.
flags.glass = true; murals.api.drawsDoorSight = w => w === wallDoc;
ok(SD.isGlassDoor(wallDoc) === false, "drawsDoorSight: never see-through in the flat view");
delete murals.api.drawsDoorSight;
tints = false;
ok(SD.isGlassDoor(wallDoc) === false, "no Murals glass, old glass flag set: solid (the tick is gone, 1.47.32)");
ok(!hooks["penumbraWallMurals.doorLightChanged"], "no doorLightChanged listener any more (picture bars are Murals' own, 1.47.28)");
step(100);
game.modules.delete("penumbra-wall-murals");
// Core door (Slow Doors off for it): open swing at rest, slide tucked away.
{
  const core = { id: "core1", door: 1, ds: 1, c: [0, 0, 200, 0], animation: { type: "swing", strength: 1, direction: 1, double: false }, getFlag: () => undefined, flags: {} };
  let c = SD.api.doorPieces(core);
  ok(c.live === false && c.state === "open" && c.pieces.length === 1 && Math.abs(c.pieces[0].segment[3] - 200) < 1e-6, `core swing open: leaf swung 90° (${JSON.stringify(c)})`);
  core.animation.type = "slide"; c = SD.api.doorPieces(core);
  ok(c.pieces.every(p => p.u[1] - p.u[0] < 1e-6), "core slide open: tucked into the wall (empty u)");
  core.ds = 0; core.animation.type = "swing"; core.animation.double = true; c = SD.api.doorPieces(core);
  ok(c.state === "closed" && c.pieces.length === 2 && c.pieces[0].u[1] === 0.5, "core double, closed: two halves along the wall");
  core.ds = 1; core.animation.type = "descend"; c = SD.api.doorPieces(core);
  ok(c.pieces[0].bottom < 0, "core descend open: sunk below the floor");
}
console.log(fail ? `${fail} of ${checks} failed` : `all passed (${checks} checks)`); process.exitCode = fail ? 1 : 0;
