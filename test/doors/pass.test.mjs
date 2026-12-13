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
eval(src + "\nglobalThis.SD = { animateDoorEdges, doorImages, restoreDoorPanels, api, hooks, passSwing, activeAnimations };");
hooks.init.forEach(f => f());
const { animateDoorEdges, doorImages } = SD;
const step = ms => { now += ms; for (const f of [...tickers]) f(); };
let fail = 0, checks = 0; const ok = (c, m) => { checks++; if (!c) { console.log("FAIL", m); fail++; } };
canvas.walls = { placeables: [{ isDoor: true, id: "door1", document: wallDoc }], get: id => id === "door1" ? { document: wallDoc } : null };
canvas.scene.grid = { distance: 5 }; canvas.dimensions = { size: 100, distance: 5, distancePixels: 20 };
wallDoc.parent = canvas.scene; canvas.scene.walls = new Map([["door1", wallDoc]]);
const real = wallDoc.object.edge;
const synth = () => [...edges.values()].filter(e => String(e.id).startsWith("slow-doors-") && !String(e.id).includes("-lintel"));
const token = { name: "T", width: 1, height: 1, parent: canvas.scene, getCenterPoint: p => ({ x: p.x + 50, y: p.y + 50 }), object: { center: { x: 50, y: 0 } } };
const cross = (x = 0) => SD.hooks.moveToken.forEach(f => f(token, { origin: { x: x - 50, y: -150 }, destination: { x: x - 50, y: 50 }, passed: { waypoints: [{ x: x - 50, y: 50 }] } }, {}, { id: "u1" }));
const run = async ms => { for (let t = 0; t < ms; t += 50) step(50); await new Promise(r => setTimeout(r, 0)); };
const leafEndY = () => { const e = synth().find(e => e.id.includes("leafA")); return e ? Math.max(Math.abs(e.a.y), Math.abs(e.b.y)) * Math.sign(e.a.y + e.b.y) : 0; };

// passSwing: echo alternates and decays
const ys = [0, 100, 250, 400, 550, 700].map(t => SD.passSwing(t, 500, 2, 1, true).s.toFixed(2));
console.log("push then 2 echoes (500 ms first):", ys.join(" "));
ok(SD.passSwing(250, 500, 2, 1, true).s > 0.99 && SD.passSwing(650, 500, 2, 1, true).s < 0, "push one way, echo the other");
ok(SD.passSwing(500 + 400 + 320 + 1, 500, 2, 1, true).done && !SD.passSwing(500 + 400 + 300, 500, 2, 1, true).done, "push + 2 echoes, each quicker");
ok(SD.passSwing(650, 500, 2, 1, false).s > 0, "unsigned doors bounce the same way");

// --- a swing double door with Walk through and Echo 2 (saloon)
flags.passThrough = true; flags.echo = 2;
wallDoc.animation = { type: "swing", duration: 1000, strength: 1, direction: 1, double: true };
wallDoc.ds = 0;
SD.restoreDoorPanels();
ok(real.move === 0 && real.sight === 20, "closed, walk through: movement passes, sight still blocked");
cross(100);
step(50);                                  // token is at the doorway: starts
ok(real.sight === 0 && synth().length >= 2, "pushed: the leaves take over");
await run(250);
const pushed = leafEndY();
ok(pushed > 20, `leaves swing away from the token, to the side it walks to (${pushed.toFixed(0)})`);
ok(doorImages.has("door1") && mesh.renderable === false, "Foundry's image hidden, ours drawn while pushed");
ok(synth().every(e => e.move === 0), "nothing it places blocks movement");
await run(400);
const back = leafEndY();
ok(back < -5, `echo: swings back past closed (${back.toFixed(0)})`);
await run(2000);
ok(synth().length === 0 && !SD.activeAnimations.has("door1"), "settled: nothing left");
// 1.47.0: Use Elevation: a token flying over the doorway doesn't push it.
{
  globalThis.WALL_HEIGHT_ON = true; flags.doorTop = 8;
  token.elevation = 40; token.object.losHeight = 45.3;
  cross(100); step(50);
  ok(!SD.activeAnimations.has("door1") && real.sight === 20, "flying 40 ft over an 8 ft doorway: no push");
  token.elevation = 0; token.object.losHeight = 5.3;
  cross(100); step(50);
  ok(SD.activeAnimations.has("door1"), "on the floor: pushed");
  await run(3000);
  globalThis.WALL_HEIGHT_ON = false; delete flags.doorTop; delete token.elevation; delete token.object.losHeight;
}
ok(real.sight === 20 && real.move === 0, "real Edge back: sight blocked, movement still passes");
ok(doorImages.has("door1") && mesh.renderable === false && doorImages.get("door1").sprites.every(s => Math.abs(s.y) < 1e-6), "settled: our closed door drawn (takeover)");

// --- curtains: the fabric bulges around the token
flags.echo = 0; delete flags.graphic;
wallDoc.animation = { type: "curtains", duration: 1000, strength: 1, direction: 1, double: false };
SD.restoreDoorPanels();
cross(60);
step(50); await run(250);
const folds = synth().filter(e => e.id.includes("fold"));
const apex = folds.map(e => [e.a, e.b]).flat().reduce((m, p) => (p.y > m.y ? p : m), { y: -1 });
ok(folds.length === 2 && apex.y > 30 && Math.abs(apex.x - 60) < 1, `curtain pushed into a V at the token (apex ${apex.x.toFixed(0)},${apex.y.toFixed(0)})`);
ok(doorImages.get("door1")?.sprites.length === 10, `the image keeps its 10 resting pleat pieces (${doorImages.get("door1")?.sprites.length})`);
await run(1000);
ok(synth().length === 0, "curtain falls back flat");

// --- louvres: slats part where the token hits, and turn
flags.echo = 0; flags.passThrough = null;
wallDoc.animation = { type: "louvres", duration: 1000, strength: 1, direction: 1, double: false };
SD.restoreDoorPanels();
const slatSprites = () => doorImages.get("door1")?.sprites.map(s => (s.rotation ?? 0).toFixed(2)).join(" ");
cross(60);
step(50); await run(250);
const slats = synth().filter(e => e.id.includes("slat"));
const rot = doorImages.get("door1").sprites.map(s => Math.abs(s.rotation));
ok(slats.length === 10 && rot[2] > 1.4 && rot[9] < rot[2] * 0.5, `slats part around the token: near ones edge-on, far ones less (${rot.map(r => r.toFixed(2)).join(" ")})`);
{ const xs = doorImages.get("door1").sprites.map(s => s.x); const rest = [10, 30, 50, 70, 90, 110, 130, 150, 170, 190];
  ok(xs[2] < rest[2] - 5 && xs[3] > rest[3] + 5 && Math.abs(xs[0] - rest[0]) < Math.abs(xs[2] - rest[2]) && xs.every(x => x >= 0 && x <= 200), `slats slide apart from the token, most beside it (${xs.map(x => x.toFixed(0)).join(" ")})`); }
ok(Math.sign(doorImages.get("door1").sprites[0].rotation) !== Math.sign(doorImages.get("door1").sprites[9].rotation), "each side turns its own way");
await run(1500);
ok(synth().length === 0, "louvres settle back");
// --- echoes: the first bounce is the biggest; Loop doesn't echo
{
  const peak = (from, to) => { let m = 0; for (let t = from; t < to; t += 5) m = Math.max(m, Math.abs(SD.passSwing(t, 500, 3, 1, true).s)); return m; };
  const e1 = peak(500, 900), e2 = peak(900, 1220);
  ok(Math.abs(e1 - 0.45 * 1.4) < 0.01 && Math.abs(e2 - 0.45 * 0.45 * 1.4) < 0.01, `first echo 40% bigger, then decays (${e1.toFixed(2)}, ${e2.toFixed(2)})`);
  flags.passThrough = false; flags.closingEcho = 2; delete flags.graphic;
  wallDoc.animation = { type: "swing", duration: 300, strength: 1, direction: 1, double: false };
  wallDoc.ds = 1; SD.api.resetAllAnimations(); SD.restoreDoorPanels();
  wallDoc.ds = 0; SD.hooks.updateWall.forEach(f => f(wallDoc, { ds: 0 }, { slowDoorsLoop: true }, "u1"));
  await run(400);
  ok(!SD.activeAnimations.has("door1"), "closed by Loop: no echo");
  wallDoc.ds = 1; SD.hooks.updateWall.forEach(f => f(wallDoc, { ds: 1 }, {}, "u1")); await run(400);
  wallDoc.ds = 0; SD.hooks.updateWall.forEach(f => f(wallDoc, { ds: 0 }, {}, "u1")); await run(350);
  ok(SD.activeAnimations.has("door1"), "closed by hand: echoes");
  await run(2000); flags.closingEcho = 0;
}
// --- revolving door: wings + drum, walked through it turns one wing
{
  flags.passThrough = null; flags.echo = 0; flags.closingEcho = 0; delete flags.graphic; flags.wings = 4;
  wallDoc.animation = { type: "revolving", duration: 800, strength: 1, direction: 1, double: false };
  for (const ds of [0, 1]) {
    wallDoc.ds = ds; SD.api.resetAllAnimations(); SD.restoreDoorPanels();
    const e = synth();
    const wings = e.filter(x => x.a.x === 100 || x.b.x === 100 ? Math.abs(x.a.y) < 1e-9 && x.a.x === 100 : false);
    ok(e.length === 16, `${ds ? "open" : "closed"}: 4 wings + 12 drum pieces at rest (${e.length})`);
    ok(e.filter(x => x.move === 0).length === 4 && e.filter(x => x.move === 20).length === 12, `${ds ? "open" : "closed"}: wings let tokens through, the drum doesn't`);
    ok(ds === 1 || (real.sight === 0 && real.move === 0), "closed: the wall itself blocks nothing; the drum and wings do");
  }
  wallDoc.ds = 0; SD.api.resetAllAnimations(); SD.restoreDoorPanels();
  const wingAngle = () => { const w = synth().filter(x => Math.abs(x.a.x - 100) < 1e-6 && Math.abs(x.a.y) < 1e-6); return w.map(x => Math.atan2(x.b.y, x.b.x - 100)).sort((p, q) => p - q)[0]; };
  const before = wingAngle();
  token.object.center = { x: 150, y: 0 }; cross(150); // token crosses on the c[2] half, toward +y
  step(50); await run(400);
  const mid = wingAngle();
  ok(SD.activeAnimations.has("door1") && Math.abs(mid - before) > 0.2, `pushed: it turns (${before.toFixed(2)} -> ${mid.toFixed(2)})`);
  await run(1000);
  ok(!SD.activeAnimations.has("door1") && synth().length === 16, "after one wing: back at rest, drum and wings in place");
  ok(synth().filter(x => x.move === 0).length === 4, "still walkable");
  // opened by a click it turns too, and stays walkable
  wallDoc.ds = 1; SD.hooks.updateWall.forEach(f => f(wallDoc, { ds: 1 }, {}, "u1")); await run(1000);
  ok(synth().length === 16 && synth().filter(x => x.move === 0).length === 4, "after a click: at rest, walkable");
  // locked: the wings block
  wallDoc.ds = 2; CONST.WALL_DOOR_STATES.LOCKED = 2; SD.api.resetAllAnimations(); SD.restoreDoorPanels();
  ok(synth().every(x => x.move === 20), "locked: wings block movement too");
  wallDoc.ds = 0; delete flags.wings;
}
// --- solid bars and fragments
{
  wallDoc.animation = { type: "swing", duration: 300, strength: 1, direction: 1, double: false };
  flags.passThrough = false; flags.bars = 4; wallDoc.ds = 0; SD.api.resetAllAnimations(); SD.restoreDoorPanels();
  ok(synth().some(x => x.id.endsWith("-move") && x.move === 20), "bars solid by default: a movement blocker across the doorway");
  flags.barsSolid = false; SD.api.resetAllAnimations(); SD.restoreDoorPanels();
  ok(!synth().some(x => x.move === 20), "bars not solid: tokens slip between them");
  delete flags.barsSolid; flags.bars = 0;
  wallDoc.animation = { type: "scifi", duration: 300, strength: 1, direction: 1, double: false };
  flags.passThrough = null; flags.blastRadius = 5;
  wallDoc.ds = 1; SD.api.resetAllAnimations(); SD.restoreDoorPanels();
  const bits = () => synth().filter(x => x.id.includes("-bit"));
  ok(bits().length > 0 && bits().every(x => x.move === 0), "sci-fi ring: pieces let tokens through");
  flags.fragmentsSolid = true; SD.api.resetAllAnimations(); SD.restoreDoorPanels();
  ok(bits().length > 0 && bits().every(x => x.move === 0), "the old Solid fragments flag does nothing (removed 1.47.35)");
  delete flags.fragmentsSolid;
  wallDoc.ds = 0; SD.api.resetAllAnimations(); SD.restoreDoorPanels();
  ok(real.move === 0, "a shut Sci-fi door, no Closed Ring: walked through as before");
  flags.fragmentRing = true; SD.api.resetAllAnimations(); SD.restoreDoorPanels();
  ok(real.move === 20, "Closed Ring: the shut Sci-fi door can't be walked through either (a cage; was Solid fragments)");
  delete flags.fragmentRing; delete flags.blastRadius;
}
// --- off: Walk through unticked
flags.passThrough = false;
wallDoc.animation = { type: "swing", duration: 1000, strength: 1, direction: 1, double: true };
SD.restoreDoorPanels(); SD.api.resetAllAnimations(); SD.restoreDoorPanels();
ok(real.move === 20, "Walk through off: the door blocks movement");
cross(100); step(50);
ok(!SD.activeAnimations.has("door1"), "and nothing plays");
// --- blast never, locked never
flags.passThrough = true; wallDoc.animation.type = "blast"; SD.api.resetAllAnimations(); SD.restoreDoorPanels();
ok(real.move === 20, "Blast: never walk through");
wallDoc.animation.type = "swing"; wallDoc.ds = 2; CONST.WALL_DOOR_STATES.LOCKED = 2; SD.api.resetAllAnimations(); SD.restoreDoorPanels();
ok(real.move === 20, "locked: blocks");
console.log(fail ? `${fail} failed` : "all passed"); process.exitCode = fail ? 1 : 0;
