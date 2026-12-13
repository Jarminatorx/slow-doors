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
eval(src + "\nglobalThis.SD = { animateDoorEdges, activeAnimations, doorEvent, doorFlags, api, runListedMacro, seenDoorState };");
hooks.init.forEach(f => f());


const { animateDoorEdges, doorEvent, doorFlags } = SD;
const step = ms => { now += ms; for (const f of [...tickers]) f(); };
let fail = 0; const ok = (c, m) => { if (!c) { console.log("FAIL", m); fail++; } };
const flush = () => new Promise(r => setTimeout(r, 0));
canvas.dimensions = { size: 100, distance: 5, distancePixels: 20 };
hooks.canvasReady?.forEach(f => { try { f(); } catch {} });
// 1.47.17: api.setDoorState, locking a shut door, and door macros a player can't run from the hotbar.
const { api, runListedMacro, seenDoorState } = SD;
wallDoc.animation = { type: "swing", duration: 500, strength: 1, direction: 1 };
const settle = async () => { for (let i = 0; i < 8; i++) step(100); await flush(); await flush(); };

// ---------- closed <-> locked: nothing moves, no Closing / Closed
flags.macros = { closing: "Trap", closed: "Creak" };
seenDoorState.set("door1", 0);
wallDoc.ds = 2; firedEvents.length = 0; executed.length = 0;
hooks.updateWall.forEach(f => f(wallDoc, { ds: 2 }, {}, "me")); await flush(); await settle();
ok(!SD.activeAnimations.has("door1") && !firedEvents.includes("slowDoors.closing") && !executed.length, "locking a shut door doesn't replay its closing");
wallDoc.ds = 0;
hooks.updateWall.forEach(f => f(wallDoc, { ds: 0 }, {}, "me")); await flush(); await settle();
ok(!firedEvents.includes("slowDoors.closing") && !executed.length, "unlocking it doesn't either");
wallDoc.ds = 1;
hooks.updateWall.forEach(f => f(wallDoc, { ds: 1 }, {}, "me")); await flush();
ok(firedEvents.includes("slowDoors.opening"), "opening still animates");
await settle();
wallDoc.ds = 2; firedEvents.length = 0;
hooks.updateWall.forEach(f => f(wallDoc, { ds: 2 }, {}, "me")); await flush();
ok(firedEvents.includes("slowDoors.closing"), "open -> locked still closes");
await settle();
seenDoorState.delete("door1"); wallDoc.ds = 0; firedEvents.length = 0;
hooks.updateWall.forEach(f => f(wallDoc, { ds: 0 }, {}, "me")); await flush(); await settle();
ok(firedEvents.includes("slowDoors.closing") && seenDoorState.get("door1") === 0, "a door not seen yet acts as before, and is noted");
flags.macros = {};

// ---------- api.setDoorState
const updates = [], emitted = [], warned = [];
wallDoc.update = async d => { updates.push(d); Object.assign(wallDoc, d); };
let mayUpdate = true;
wallDoc.canUserModify = (u, a, d) => mayUpdate;
game.scenes = { get: id => id === "s1" ? { walls: { get: id => id === "door1" ? wallDoc : null } } : null };
Object.defineProperty(canvas, "scene", { get: () => ({ id: "s1", levels: [] }), configurable: true });
game.socket = { emit: (n, m) => emitted.push(m), on() {} };
globalThis.ui = { notifications: { warn: m => warned.push(m) } };
wallDoc.ds = 0;
ok(/Unknown state/.test(await api.setDoorState("door1", "ajar")), "setDoorState: unknown state");
ok(/No door/.test(await api.setDoorState("nope", "open")), "setDoorState: unknown door");
ok(/already/.test(await api.setDoorState("door1", "closed")) && !updates.length, "setDoorState: no write when nothing changes");
let r = await api.setDoorState("door1", "locked");
ok(updates[0]?.ds === 2 && /locked/.test(r), "setDoorState: the GM's change applies at once");
mayUpdate = false;
r = await api.setDoorState("door1", "closed");
ok(emitted[0]?.action === "setDoorState" && emitted[0].state === "closed" && emitted[0].doorId === "door1" && updates.length === 1 && /Asked the GM/.test(r), "setDoorState: a player's goes to the GM");
game.users.activeGM = null;
r = await api.setDoorState("door1", "closed");
ok(warned[0] === "SLOWDOORS.NeedsGM" && emitted.length === 1 && /No GM/.test(r), "setDoorState: warns with no GM connected");

// ---------- door macros a player can't run themselves
const ran = [];
const scriptMacro = { name: "Knock", type: "script", canUserExecute: () => false,
  command: "globalThis.ranWith = { door, event, token, actor, character, me: this.name, scope }; return 'done';",
  execute: () => { ran.push("core"); } };
globalThis.ChatMessage = { implementation: { getSpeaker: () => ({ alias: "Ann" }) } };
game.user = { id: "p1", isGM: false, character: { name: "Brisa" } };
const result = await runListedMacro(scriptMacro, { door: wallDoc, wall: null, event: "locked", token: null, user: game.user });
ok(result === "done" && !ran.length, "a listed Script macro runs for a player who can't run it");
ok(ranWith.door === wallDoc && ranWith.event === "locked" && ranWith.me === "Knock" && ranWith.character.name === "Brisa" && ranWith.scope.event === "locked", "with the same variables core gives");
const passer = { id: "t1", actor: { name: "Brisa" } };
await runListedMacro(scriptMacro, { door: wallDoc, event: "passThrough", token: passer });
ok(ranWith.token === passer && ranWith.actor === passer.actor, "a pass-through token as given");
scriptMacro.canUserExecute = () => true;
await runListedMacro(scriptMacro, { door: wallDoc, event: "locked" });
ok(ran.length === 1, "one the user may run goes through core");
await runListedMacro({ name: "Say", type: "chat", canUserExecute: () => false, command: "hi", execute: () => ran.push("chat") }, { door: wallDoc });
ok(ran[1] === "chat", "chat macros go through core");

// 1.47.31: setSolid asks with the change itself. V14 lets players update a
// door's ds, so a bare "update" check said yes and the flag write failed.
{
  const realFoundry = globalThis.foundry;
  globalThis.foundry = { ...realFoundry, utils: { expandObject: o => {
    const out = {};
    for (const [k, v] of Object.entries(o)) { const parts = k.split("."); let t = out; parts.slice(0, -1).forEach(p => t = t[p] ??= {}); t[parts.at(-1)] = v; }
    return out;
  } } };
  game.users.activeGM = { id: "gm" };
  const asked = [];
  // A player: may change ds, not flags (as V14's Wall rule).
  wallDoc.canUserModify = (u, a, d) => { asked.push(d); return !!d && Object.keys(d).every(k => k === "_id" || k === "ds"); };
  const before = updates.length, sent = emitted.length;
  const r0 = await api.setSolid("door1", { fragments: true });
  ok(/removed/.test(r0) && emitted.length === sent && updates.length === before, "setSolid { fragments }: removed (1.47.35), says so, changes nothing");
  const r2 = await api.setSolid("door1", { bars: true });
  ok(asked[0]?.flags?.["slow-doors"]?.barsSolid === true && asked[0]._id === "door1", "setSolid: permission asked with the flag change itself");
  ok(updates.length === before && emitted.length === sent + 1 && emitted.at(-1).action === "setSolid" && emitted.at(-1).bars === true && /Asked the GM/.test(r2),
    "setSolid: a Trusted player (or below) sends it to the GM instead of a refused write");
  await api.setSolid("door1", { ring: true });
  ok(emitted.at(-1).action === "setSolid" && emitted.at(-1).ring === true && asked.at(-1)?.flags?.["slow-doors"]?.fragmentRing === true, "setSolid { ring }: Closed Ring switched too, via the GM for a player (1.47.34)");
  wallDoc.canUserModify = () => true;   // the GM, or an Assistant
  await api.setSolid("door1", { bars: false });
  ok(updates.length === before + 1 && updates.at(-1)["flags.slow-doors.barsSolid"] === false, "setSolid: a user who may write it applies it at once");
  globalThis.foundry = realFoundry;
}

console.log(fail ? `${fail} failed` : "state: all passed");
process.exitCode = fail ? 1 : 0;
