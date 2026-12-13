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
const libWrapperCompat = { register: () => true }; const penumbraCompat = { isActive: () => false, readsHeightBounds: () => false, wantsLightThrottle: () => false };
globalThis.perceptiveCompat = await import(new URL("../../compat/perceptive.js", import.meta.url));
const step = ms => { now += ms; for (const f of [...tickers]) f({ deltaMS: ms }); };
// A fake Perceptive: its API, as 6.0.9 publishes it.
const peekers = new Set(); let peekAt = 0.3, peekSize = 0.1;
game.modules.set("perceptive", { active: true, api: { PerceptiveFlags: {
  isLockpeekedby: (wall, id) => wall.id === "door1" && peekers.has(id),
  LockPeekingPosition: () => peekAt, LockPeekingSize: () => peekSize } } });
eval(src + "\nglobalThis.SD = { doorImages, restoreDoorPanels, api, hooks, activeAnimations, peekLooks, drawRestImages };");
hooks.init.forEach(f => f()); const { doorImages } = SD;
let fail = 0; const ok = (c, m) => { if (!c) { console.log("FAIL", m); fail++; } };
canvas.dimensions = { size: 100, distance: 5, distancePixels: 20 }; canvas.scene.grid = { distance: 5 };
const token = { id: "tok1", center: { x: 60, y: -120 } };   // on the -y side of the door
canvas.scene.tokens = new Map([["tok1", { id: "tok1" }]]);
canvas.tokens = { placeables: [token], controlled: [], get: id => (id === "tok1" ? token : null) };
wallDoc.parent = canvas.scene; canvas.scene.walls = new Map([["door1", wallDoc]]);
canvas.walls = { placeables: [{ isDoor: true, id: "door1", document: wallDoc }], get: () => ({ document: wallDoc }), get doors() { return this.placeables; } };
const spritePos = () => doorImages.get("door1").sprites.map(s => [s.x ?? 0, s.y ?? 0, s.rotation ?? 0]);
const peekChange = () => SD.hooks.updateWall.forEach(f => f(wallDoc, { flags: { perceptive: { LockpeekedbyFlag: [...peekers] } } }, {}, "gm"));

// ---- curtains
wallDoc.animation = { type: "curtains", duration: 500, strength: 1, direction: 1, double: false }; wallDoc.c = [0, 0, 200, 0]; wallDoc.ds = 0;
flags.passThrough = null; flags.bars = 0;
SD.restoreDoorPanels(); step(16);
const rest = JSON.stringify(spritePos());
peekers.add("tok1"); peekChange();
step(100);
ok(SD.peekLooks.get("door1")?.amount > 0 && SD.peekLooks.get("door1").amount < 1, "eases in");
for (let i = 0; i < 20; i++) step(16.7);
const peeked = spritePos();
ok(SD.peekLooks.get("door1")?.amount === 1, "fully peeked after ~0.3 s");
// the fabric parts at 30% (x = 60), one gap the peek's width (20 px), pulled toward the peeker (-y)
const xs = peeked.map(p => p[0]);
const gapLeft = Math.max(...xs.filter(x => x < 60)), gapRight = Math.min(...xs.filter(x => x > 60));
ok(JSON.stringify(peeked) !== rest, "the curtain changes");
ok(peeked.some(p => p[1] < -3) && !peeked.some(p => p[1] > 3), `pulled toward the peeker (${Math.min(...peeked.map(p => p[1])).toFixed(1)})`);
const pieceEnds = [...doorImages.get("door1").sprites].map(s => s);
ok(gapRight - gapLeft > 10, `a gap opens at the peek (${gapLeft.toFixed(0)}..${gapRight.toFixed(0)})`);
ok(edges.get("door1").sight === 20, "sight is Perceptive's: the door still blocks everyone else");
// a redraw from elsewhere keeps the peek look
SD.drawRestImages(wallDoc);
ok(JSON.stringify(spritePos()) === JSON.stringify(peeked), "a rest redraw keeps the peek");
peekers.clear(); peekChange();
for (let i = 0; i < 25; i++) step(16.7);
ok(!SD.peekLooks.has("door1") && JSON.stringify(spritePos()) === rest, "peek over: back exactly as it was");

// ---- louvres
wallDoc.animation = { type: "louvres", duration: 500, strength: 1, direction: 1, double: false };
SD.api.resetAllAnimations(); SD.restoreDoorPanels(); step(16);
peekAt = 0.55; peekSize = 0.1;
peekers.add("tok1"); peekChange();
for (let i = 0; i < 25; i++) step(16.7);
const rot = doorImages.get("door1").sprites.map(s => Math.abs(s.rotation ?? 0));
const count = rot.length, mid = Math.floor(0.55 * count);
ok(rot[mid] > 0.6 && rot[0] < 0.01 && rot[count - 1] < 0.01, `slats at the peek open, the rest stay shut (${rot.map(r => r.toFixed(2)).join(" ")})`);
// opening ends the look; the animation takes over
wallDoc.ds = 1; SD.hooks.updateWall.forEach(f => f(wallDoc, { ds: 1 }, {}, "gm"));
ok(!SD.peekLooks.has("door1"), "opening ends the peek look");
for (let i = 0; i < 40; i++) step(16.7);
// ---- a swing door: nothing to draw (a keyhole)
wallDoc.animation = { type: "swing", duration: 500, strength: 1, direction: 1, double: false }; wallDoc.ds = 0;
SD.api.resetAllAnimations(); SD.restoreDoorPanels(); peekChange();
ok(!SD.peekLooks.has("door1"), "swing door: no peek look");
// ---- no Perceptive: nothing
game.modules.get("perceptive").active = false; wallDoc.animation.type = "curtains"; peekChange();
ok(!SD.peekLooks.has("door1"), "Perceptive off: nothing");
console.log(fail ? `${fail} failed` : "all passed"); process.exitCode = fail ? 1 : 0;
