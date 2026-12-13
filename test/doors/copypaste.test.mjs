// 1.44.3: copy one door's settings and paste them onto others.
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
let WB = { bottom: -Infinity, top: Infinity }; const getWallBounds = () => ({ ...WB }), wallBoundsProvider = () => "flag";
const wallHeightCompat = { heightsApply: () => globalThis.WALL_HEIGHT_ON !== false, sourceSpan: p => { const o = p?.config?.source?.object ?? p?.origin?.object ?? p?.object; if (!o) return null; const e = o.elevation ?? o.document?.elevation; return { b: o.b ?? e ?? -Infinity, t: o.t ?? e ?? Infinity }; }, blocksSpan: (s, b, t) => s.b >= b && s.t <= t, eyeOf: t => (Number.isFinite(Number(t?.losHeight)) ? Number(t.losHeight) : null) };
const libWrapperCompat = { register: () => true }; globalThis.perceptiveCompat = { isActive: () => false, touches: () => false, peek: () => null }; const penumbraCompat = { isActive: () => !!game.modules.get("penumbra")?.active, readsHeightBounds: () => !!game.modules.get("penumbra")?.active, wantsLightThrottle: () => false };
eval(src + "\nglobalThis.SD = { animateDoorEdges, doorImages, restoreDoorPanels, api, hooks, revealEdgeInclusion, doorLightBlockers, doorBand, doorPanelShape, irisBlades, scifiShape, blastShape, placeDoorPanel, doorFlags, refreshRestPanel };");
hooks.init.forEach(f => f());
const { animateDoorEdges, doorImages } = SD;
const step = ms => { now += ms; for (const f of [...tickers]) f(); };
let fail = 0, checks = 0; const ok = (c, m) => { checks++; if (!c) { console.log("FAIL", m); fail++; } };
canvas.walls = { placeables: [{ isDoor: true, id: "door1", document: wallDoc }], get: id => id === "door1" ? { document: wallDoc } : null };
canvas.scene.grid = { distance: 5 }; canvas.dimensions = { size: 100, distance: 5, distancePixels: 20 };
const lights = () => [...edges.values()].filter(e => e.slowDoorsLight);
const NONE = 0;


const mk = (id, type, f = {}, extra = {}) => {
  const d = { id, door: 1, ds: 0, c: [0, 0, 100, 0], animation: { type, duration: 1000, strength: 1, direction: 1, double: false, texture: `t-${type}` },
    doorSound: "", flags: { "slow-doors": { ...f } }, ...extra };
  d.getFlag = (_, k) => d.flags["slow-doors"][k];
  return d;
};
const origin = mk("origin", "scifi", { enabled: true, name: "Vault Gate", blastRadius: 7, pieceScale: 0.5, fragmentLift: 1, ceiling: true, destroyed: false,
  macroList: [{ macro: "Macro.x", events: ["opened"] }], wallBounds: { bottom: 0, top: 10 } }, { doorSound: "futuristicFast" });
const a = mk("a", "swing", { enabled: false, bars: 3 });
const b = mk("b", "swing", { enabled: true, name: "Front Door" });
const c = mk("c", "slide", { enabled: true, name: "Slide door 02" });
const plain = { id: "p", door: 0, flags: {}, getFlag: () => undefined };
const updates = [];
const scene = { walls: [origin, a, b, c, plain], updateEmbeddedDocuments: async (type, list, opts) => { updates.push({ type, list, opts }); } };
for (const d of scene.walls) d.parent = scene;
const lookup = new Map(scene.walls.map(d => [d.id, { document: d }]));
canvas.walls = { placeables: [], get: id => lookup.get(id) ?? null, controlled: [] };
game.user = { isGM: true, id: "gm" };
const copied = SD.api.copyDoorSettings(origin);
ok(copied.from === "Vault Gate", "copied, named by the door's name");
ok(!("name" in copied.flags) && !("destroyed" in copied.flags) && !("wallBounds" in copied.flags), "name, Destroyed and the wall's height aren't copied");
ok(copied.flags.pieceScale === 0.5 && copied.flags.ceiling === true && copied.flags.macroList.length === 1, "everything else is");
ok(copied.animation.type === "scifi" && copied.animation.texture === "t-scifi" && copied.doorSound === "futuristicFast", "and the door's animation and sound");
copied.flags.macroList[0].events.push("closed");
ok(origin.flags["slow-doors"].macroList[0].events.length === 1, "a copy, not the door's own objects");
copied.flags.macroList[0].events.pop();
ok(await SD.api.pasteDoorSettings([]) === 0, "nothing to paste onto: 0");
// Paste onto the selected doors (a plain wall in the selection is skipped).
canvas.walls.controlled = [{ document: a }, { document: b }, { document: c }, { document: plain }];
const n = await SD.api.pasteDoorSettings();
ok(n === 3 && updates.length === 1 && updates[0].type === "Wall" && updates[0].opts.slowDoorsPaste === true, `one batch per scene (${n})`);
const byId = Object.fromEntries(updates[0].list.map(u => [u._id, u]));
ok(byId.a.animation.type === "scifi" && byId.a.doorSound === "futuristicFast" && byId.a["flags.slow-doors.blastRadius"] === 7, "settings and animation pasted");
ok(byId.a["flags.slow-doors.-=bars"] === null, "settings the source doesn't have are removed");
ok(byId.b["flags.slow-doors.name"] === undefined, "a typed name stays");
ok(byId.a["flags.slow-doors.name"] && byId.c["flags.slow-doors.name"] && byId.a["flags.slow-doors.name"] !== byId.c["flags.slow-doors.name"],
  `unnamed and automatic names get distinct new numbers (${byId.a["flags.slow-doors.name"]}, ${byId.c["flags.slow-doors.name"]})`);
ok(!("flags.slow-doors.destroyed" in byId.a) && !("flags.slow-doors.-=destroyed" in byId.a), "Destroyed untouched");
// The automatic rename on a type change stays out of a paste.
const before = updates.length;
for (const f of hooks.updateWall) f(a, { animation: { type: "scifi" } }, { slowDoorsPaste: true }, "gm");
await new Promise(r => setTimeout(r, 0));
ok(updates.length === before, "no rename hook after a paste");
// Not GM: nothing.
game.user = { isGM: false, id: "pl" };
ok(await SD.api.pasteDoorSettings([a]) === 0, "players can't paste");
console.log(fail ? `${fail} failed` : "all passed"); process.exitCode = fail ? 1 : 0;
