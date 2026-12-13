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
eval(src + "\nglobalThis.SD = { animateDoorEdges, doorImages, restoreDoorPanels, api, hooks, activeAnimations, fadeOverheadDoors, checkProximityDoors, drawRestImages };");
hooks.init.forEach(f => f());
const { animateDoorEdges, doorImages } = SD;
const step = ms => { now += ms; for (const f of [...tickers]) f(); };
let fail = 0, checks = 0; const ok = (c, m) => { checks++; if (!c) { console.log("FAIL", m); fail++; } };
canvas.walls = { placeables: [{ isDoor: true, id: "door1", document: wallDoc }], get: id => id === "door1" ? { document: wallDoc } : null };
canvas.scene.grid = { distance: 5 }; canvas.dimensions = { size: 100, distance: 5, distancePixels: 20 };
wallDoc.parent = canvas.scene; canvas.scene.walls = new Map([["door1", wallDoc]]);
const real = wallDoc.object.edge;
const run = async ms => { for (let t = 0; t < ms; t += 50) step(50); await new Promise(r => setTimeout(r, 0)); };
const sp = () => doorImages.get("door1")?.sprites[0];
const deg = r => Math.round(r * 180 / Math.PI);

// --- swing door: drawn by Slow Doors, at rest and moving
wallDoc.animation = { type: "swing", duration: 1000, strength: 1, direction: 1 };
wallDoc.ds = 0; SD.restoreDoorPanels();
ok(sp() && mesh.renderable === false && deg(sp().rotation) === 0 && Math.abs(sp().x - 100) < 1e-6, "closed swing door: ours, in place of Foundry's");
wallDoc.ds = 1; animateDoorEdges(wallDoc, 1, 1000, 1, "swing", 1); await run(500);
ok(deg(sp().rotation) === 45, `half open: the image turns with the leaf (${deg(sp().rotation)}°)`);
await run(700);
ok(deg(sp().rotation) === 90 && mesh.renderable === false, "open: stays ours");
wallDoc.ds = 0; animateDoorEdges(wallDoc, 0, 1000, 1, "swing", 1); await run(1200);
ok(deg(sp().rotation) === 0, "closed again");

// --- ascend: copies Foundry's own (hidden) image as Foundry animates it
wallDoc.animation.type = "ascend"; mesh.position = { x: 100, y: 0 }; mesh.anchor = { x: 0.5, y: 0.5 }; mesh.alpha = 0.4; mesh.rotation = 0; mesh.scale = { x: 0.6, y: 0.12 };
SD.api.resetAllAnimations(); SD.restoreDoorPanels();
ok(sp() && sp().alpha === 0.4 && sp().scale.x === 0.6 && sp().scale.y === 0.12 && sp().x === 100, "ascend: Foundry's look, exactly");
mesh.scale = { x: 0.5, y: 0.1 }; mesh.alpha = 1;

// --- opt-outs
flags.graphic = "core"; SD.api.resetAllAnimations(); SD.restoreDoorPanels();
ok(!doorImages.has("door1") && mesh.renderable === true, "Door image Foundry: Foundry draws it");
delete flags.graphic; wallDoc.animation.type = "spin"; SD.api.resetAllAnimations(); SD.restoreDoorPanels();
ok(!doorImages.has("door1") && mesh.renderable === true, "another module's animation type: left to Foundry");
wallDoc.animation.type = "swing"; SD.restoreDoorPanels();

// --- levels: hidden where Foundry hides the door
mesh.visible = false; for (let k = 0; k < 6; k++) SD.fadeOverheadDoors();
ok(doorImages.get("door1").container.visible === true, "Foundry's own visibility test failing (our panel on its test points): still shown");
const realEdge = edges.get("door1"); edges.delete("door1");
for (let k = 0; k < 6; k++) SD.fadeOverheadDoors();
ok(doorImages.get("door1").container.visible === false, "door on another level: hidden");
edges.set("door1", realEdge);
mesh.visible = true; for (let k = 0; k < 6; k++) SD.fadeOverheadDoors();
ok(doorImages.get("door1").container.visible === true, "and back");

// --- destroyed: blocks nothing until unticked
flags.destroyed = true; SD.api.resetAllAnimations(); SD.restoreDoorPanels();
ok(real.move === 0 && real.sight === 0 && real.light === 0 && !doorImages.has("door1"), "destroyed: blocks nothing, no image");
wallDoc.ds = 1; SD.hooks.updateWall.forEach(f => f(wallDoc, { ds: 1 }, {}, "u")); step(50);
ok(!SD.activeAnimations.has("door1"), "destroyed: opening it animates nothing");
wallDoc.ds = 0; SD.hooks.updateWall.forEach(f => f(wallDoc, { ds: 0 }, {}, "u"));
ok(real.sight === 0 && real.move === 0, "still blocks nothing when shut");
flags.destroyed = false; SD.hooks.updateWall.forEach(f => f(wallDoc, { flags: { "slow-doors": { destroyed: false } } }, {}, "u"));
ok(real.sight === 20 && real.move === 20, "unticked: blocks again");

// --- secret doors never walk-through
flags.passThrough = true; wallDoc.door = 2; SD.api.resetAllAnimations(); SD.restoreDoorPanels();
ok(real.move === 20, "secret door with Walk through: still blocks");
wallDoc.door = 1; SD.api.resetAllAnimations(); SD.restoreDoorPanels();
ok(real.move === 0, "normal door with Walk through: passes");
flags.passThrough = false; SD.api.resetAllAnimations(); SD.restoreDoorPanels();

// --- proximity: GM-hidden tokens don't open doors
game.user.isGM = true; game.users = { activeGM: null };
CONST.WALL_DOOR_STATES.LOCKED = 2;
const updates = [];
canvas.scene.updateEmbeddedDocuments = async (_, u) => updates.push(...u);
flags.proximity = true; flags.proximityDistance = 10;
const tok = { center: { x: 500, y: 500 }, document: { hidden: true } };
canvas.tokens.placeables = [tok];
SD.checkProximityDoors({ deltaMS: 300 });              // first look: far away
tok.center = { x: 100, y: 20 }; SD.checkProximityDoors({ deltaMS: 300 });
ok(updates.length === 0, "a GM-hidden token near the door: nothing");
tok.document.hidden = false; SD.checkProximityDoors({ deltaMS: 300 });
ok(updates.length === 1 && updates[0].ds === 1, "visible (or player-hidden) token: opens");
// 1.47.0: Use Elevation (on by default) with Wall Height's heights: 3D reach.
{
  const dims = canvas.dimensions; canvas.dimensions = { size: 100, distance: 5, distancePixels: 20 };
  globalThis.WALL_HEIGHT_ON = true; flags.doorTop = 8;
  const near = (elev, eye) => { updates.length = 0; tok.center = { x: 500, y: 500 }; SD.checkProximityDoors({ deltaMS: 300 });
    tok.document.elevation = elev; tok.document.object = { losHeight: eye }; tok.center = { x: 100, y: 20 }; SD.checkProximityDoors({ deltaMS: 300 });
    return updates.some(u => u.ds === 1); };
  ok(!near(40, 45.3), "a token 40 ft up beside an 8 ft door, Proximity 10 ft: nothing");
  ok(near(0, 5.3), "on the floor: opens");
  ok(near(12, 17.3), "4 ft above the doorway (within 10 ft in 3D): opens");
  flags.useElevation = false;
  ok(near(40, 45.3), "Use Elevation off: as before, flat distance");
  delete flags.useElevation; globalThis.WALL_HEIGHT_ON = false;
  ok(near(40, 45.3), "without Wall Height's heights: flat distance");
  delete flags.doorTop; canvas.dimensions = dims; tok.document.elevation = 0;
}
delete flags.proximity; canvas.tokens.placeables = []; game.user.isGM = false;

// --- echo when closing: the door swings on through to the other side
flags.closingEcho = 2;   // 1.47.42: was the old closeEcho + echo pair
wallDoc.ds = 1; animateDoorEdges(wallDoc, 1, 1000, 1, "swing", 1); await run(1200);
wallDoc.ds = 0; animateDoorEdges(wallDoc, 0, 1000, 1, "swing", 1); await run(1050);
ok(SD.activeAnimations.has("door1"), "closed: the echo starts");
let minRot = 0, maxRot = 0;
for (let i = 0; i < 40; i++) { step(25); const r = deg(sp().rotation); minRot = Math.min(minRot, r); maxRot = Math.max(maxRot, r); }
await run(1500);
console.log(`echo swing range: ${minRot}° .. ${maxRot}°`);
ok(minRot < -5 && maxRot > 0 && maxRot < 15, "swings through past closed to the other side, then back a little");
ok(!SD.activeAnimations.has("door1") && real.sight === 20 && deg(sp().rotation) === 0, "settles shut");
// 1.47.0: api.rattle shakes a shut (locked) door in its frame, without opening it.
{
  delete flags.closingEcho; flags.echo = 0;
  wallDoc.ds = 2;
  const said = SD.api.rattle("door1", { times: 2, strength: 0.25 });
  ok(said === "Rattled door1" && SD.activeAnimations.has("door1"), `rattle starts (${said})`);
  let maxR = 0; for (let i = 0; i < 20; i++) { step(25); maxR = Math.max(maxR, Math.abs(deg(sp()?.rotation ?? 0))); }
  await run(1500);
  ok(maxR > 1 && maxR < 30, `a small shake (${maxR}°)`);
  ok(!SD.activeAnimations.has("door1") && real.sight === 20 && wallDoc.ds === 2, "settles shut, still locked");
  wallDoc.ds = 1; ok(SD.api.rattle("door1").includes("open"), "an open door doesn't rattle");
  wallDoc.ds = 0;
  ok(SD.api.doorEvents.includes("locked"), "a Locked event for macros");
}
console.log(fail ? `${fail} failed` : "all passed"); process.exitCode = fail ? 1 : 0;
