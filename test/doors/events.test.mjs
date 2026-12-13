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
globalThis.CONST = { EDGE_SENSE_TYPES: { NONE: 0, NORMAL: 20 }, WALL_DOOR_STATES: { CLOSED: 0, OPEN: 1, LOCKED: 2 }, WALL_DOOR_TYPES: { NONE: 0, DOOR: 1, SECRET: 2 } };
globalThis.CONFIG = { Wall: { animationTypes: { slide: {}, ascend: {}, swivel: {} } } }; globalThis.foundry = { canvas: { groups: { PrimaryCanvasGroup: { SORT_LAYERS: { TOKENS: 700, WEATHER: 1000 } } } } };
const hooks = {}; globalThis.firedEvents = []; globalThis.Hooks = { on: (n, f) => (hooks[n] ??= []).push(f), once: (n, f) => (hooks[n] ??= []).push(f), callAll: (n, ...a) => firedEvents.push(n) };
const executed = [];
const macros = { "Trap": { name: "Trap", documentName: "Macro", execute: ctx => executed.push(ctx) },
  "Creak": { name: "Creak", documentName: "Macro", execute: ctx => executed.push({ ...ctx, by: "Creak" }) },
  "Slow": { name: "Slow", documentName: "Macro", execute: ctx => new Promise(r => setTimeout(r, 200)).then(() => executed.push({ ...ctx, by: "Slow-done" })) } };
globalThis.fromUuid = async uuid => uuid === "Macro.abc" ? macros.Trap : null;
const me = { id: "me", isGM: true };
globalThis.game = { settings: { settings: new Map(), get: () => false, register() {} }, modules: new Map([["slow-doors", {}]]), user: me,
  users: { activeGM: me, get: id => ({ id }) }, i18n: { localize: k => k }, macros: { getName: n => macros[n] ?? null } };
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
eval(src + "\nglobalThis.SD = { animateDoorEdges, doorImages, placedEdges, applyDestroyedLook, activeAnimations, doorEvent, doorFlags };");
hooks.init.forEach(f => f());


const { animateDoorEdges, doorEvent, doorFlags } = SD;
const step = ms => { now += ms; for (const f of [...tickers]) f(); };
let fail = 0; const ok = (c, m) => { if (!c) { console.log("FAIL", m); fail++; } };
const flush = () => new Promise(r => setTimeout(r, 0));
canvas.dimensions = { size: 100, distance: 5, distancePixels: 20 };
hooks.canvasReady?.forEach(f => { try { f(); } catch {} });

// ---------- macros run once, where the change came from
wallDoc.animation = { type: "swing", duration: 500, strength: 1, direction: 1 };
flags.macros = { opening: "Trap", opened: "Macro.abc", closed: "Nope" };
wallDoc.ds = 1; firedEvents.length = 0;
hooks.updateWall.forEach(f => f(wallDoc, { ds: 1 }, {}, "me"));
await flush();
ok(executed.length === 1 && executed[0].event === "opening" && executed[0].door === wallDoc, "opening macro ran here, by name, with the door");
for (let i = 0; i < 6; i++) step(100); await flush(); await flush();
ok(executed.length === 2 && executed[1].event === "opened", "opened macro (by uuid) ran when the animation finished");
ok(firedEvents.includes("slowDoors.opening") && firedEvents.includes("slowDoors.opened"), "hooks fired for developers");
wallDoc.ds = 0; executed.length = 0;
hooks.updateWall.forEach(f => f(wallDoc, { ds: 0 }, {}, "someone-else"));
for (let i = 0; i < 6; i++) step(100); await flush(); await flush();
ok(executed.length === 0 && firedEvents.includes("slowDoors.closing") && firedEvents.includes("slowDoors.closed"), "another user's click: hooks fire here, macros don't");

// ---------- blast event once, at the explosion
flags.macros = { blast: "Trap" }; executed.length = 0;
wallDoc.animation = { type: "blast", duration: 2000, strength: 1, direction: 1 }; wallDoc.ds = 1;
hooks.updateWall.forEach(f => f(wallDoc, { ds: 1 }, {}, "me"));
let firedAt = null;
for (let t = 100; t <= 2100; t += 100) { step(100); await flush(); if (firedAt === null && executed.length) firedAt = t; }
ok(executed.length === 1 && executed[0].event === "blast" && firedAt === 1500, `blast macro once, as it explodes (at ${firedAt}ms of 2000)`);
wallDoc.ds = 0; hooks.updateWall.forEach(f => f(wallDoc, { ds: 0 }, {}, "me")); await flush();

// ---------- proximity (GM decides, any token)
flags.macros = { proximity: "Trap" }; executed.length = 0;
wallDoc.animation = { type: "scifi", duration: 500, strength: 1, direction: 1 };
wallDoc.ds = 0; canvas.walls.placeables = [wallDoc.object]; wallDoc.object.isDoor = true;
const writes = [];
canvas.scene.updateEmbeddedDocuments = async (type, updates, options) => { writes.push({ updates, options });
  for (const u of updates) { wallDoc.ds = u.ds; hooks.updateWall.forEach(f => f(wallDoc, { ds: u.ds }, options, "me")); } };
const token = { center: { x: 100, y: 1000 } };
canvas.tokens.placeables = [token];
step(250); await flush();                                   // first look: nobody near, nothing to do
ok(writes.length === 0, "first check just notes who is near");
token.center = { x: 100, y: 150 }; step(250); await flush();   // 10ft = 200px: now within reach
ok(writes.length === 1 && writes[0].updates[0].ds === 1 && writes[0].options.slowDoorsProximity, "token arrives: door opened for everyone");
await flush();
ok(executed.some(c => c.event === "proximity"), "proximity macro ran on the GM");
for (let i = 0; i < 6; i++) step(100); await flush();
token.center = { x: 100, y: 800 }; step(250); await flush();
ok(writes.length === 2 && writes[1].updates[0].ds === 0, "last token leaves: door closes");
for (let i = 0; i < 6; i++) step(100); await flush();
wallDoc.ds = 1; step(250); await flush();                   // opened by hand while nobody is near
ok(writes.length === 2, "a hand-opened door isn't fought");
wallDoc.ds = 2; token.center = { x: 100, y: 150 }; step(250); await flush();
ok(writes.length === 2, "locked doors stay shut");
wallDoc.ds = 0; token.center = { x: 100, y: 900 }; step(250); flags.proximity = false; token.center = { x: 100, y: 150 }; step(250); await flush();
ok(writes.length === 2, "proximity off: nothing happens");
game.user = { id: "player", isGM: false }; game.users.activeGM = me; flags.proximity = true; token.center = { x: 100, y: 900 }; step(250); token.center = { x: 100, y: 150 }; step(250); await flush();
ok(writes.length === 2, "players never write");
// ---------- a door on a level nobody here is viewing jumps to its end state
game.user = me; flags.proximity = false; flags.macros = { opened: "Trap" }; executed.length = 0;
wallDoc.animation = { type: "swing", duration: 300, strength: 1, direction: 1 };
wallDoc.ds = 0; edges.delete("door1");
const before = tickers.size;
wallDoc.ds = 1; hooks.updateWall.forEach(f => f(wallDoc, { ds: 1 }, {}, "me")); await flush();
ok(tickers.size === before, "off-level door: no per-frame animation");
ok(!executed.some(e => e.event === "opened"), "opened waits for the animation's length");
await new Promise(r => setTimeout(r, 350)); await flush();
ok(executed.some(e => e.event === "opened"), "then opened fires");
edges.set("door1", wallDoc.object.edge);
// ---------- 1.32: several macros per event, in list order; none waits for the one before
delete flags.macros;
flags.macroList = [{ macro: "Slow", events: ["opening"] }, { macro: "Trap", events: ["opening", "closed"] }, { macro: "Creak", events: ["opening"] }, { macro: "", events: ["opening"] }];
executed.length = 0;
doorEvent(wallDoc, "opening", { runHere: true, userId: "me" }); await flush();
ok(executed.length === 2 && executed[0].event === "opening" && !executed[0].by && executed[1].by === "Creak", "both quick macros ran on Opening, in order, without waiting for the slow one (an empty slot is skipped)");
await new Promise(r => setTimeout(r, 250));
ok(executed.some(e => e.by === "Slow-done"), "the slow one finishes on its own");
executed.length = 0; doorEvent(wallDoc, "closed", { runHere: true, userId: "me" }); await flush();
ok(executed.length === 1 && !executed[0].by, "only the macro ticked for Closed");
// The pre-1.32 flag reads as entries, one per macro with its events merged.
delete flags.macroList; flags.macros = { opening: "Trap", closed: "Trap", opened: "Creak" };
ok(JSON.stringify(doorFlags(wallDoc).macroList) === JSON.stringify([{ macro: "Trap", events: ["opening", "closed"] }, { macro: "Creak", events: ["opened"] }]), "old one-per-event macros read as a list");
console.log(fail ? `${fail} failed` : "all passed"); process.exitCode = fail ? 1 : 0;
