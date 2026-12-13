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
globalThis.murals = { covers: null, light: false, draws: false, has: true };
globalThis.wallMuralsCompat = { isActive: () => true, hasMural: () => murals.has, drawsDoorSight: () => murals.draws, touchesMural: () => false, doorSightCover: () => murals.covers, tintsLight: () => false, glassKey: () => "", MODULE: "penumbra-wall-murals" };
const libWrapperCompat = { register: () => true }; globalThis.perceptiveCompat = { isActive: () => false, touches: () => false, peek: () => null }; const penumbraCompat = { isActive: () => false, readsHeightBounds: () => false, wantsLightThrottle: () => false };
eval(src + "\nglobalThis.SD = { animateDoorEdges, activeAnimations, doorEvent, doorFlags, doorBarLayout, placeRestPanel, placedEdges, pieceDoorById, revealIdentifyEdges, doorPieces, isGlassDoor, senseOf };");
hooks.init.forEach(f => f());



const step = ms => { now += ms; for (const f of [...tickers]) f(); };
let fail = 0; const ok = (c, m) => { if (!c) { console.log("FAIL", m); fail++; } };
canvas.dimensions = { size: 100, distance: 5, distancePixels: 20 };
hooks.canvasReady?.forEach(f => { try { f(); } catch {} });
// 1.47.27: while Wall Murals draws a door's sight for a token, every piece of
// that door (and its shut wall's own edge) leaves that token's sight sweep;
// a door whose mural draws its sight is never glass in the flat view.
CONFIG.Wall.animationTypes.swing = {};
wallDoc.animation = { type: "swing", duration: 1000, strength: 1, direction: 1 };
wallDoc.documentName = "Wall";
wallDoc.object.edge.object = wallDoc;
game.settings.get = (m, k) => (k === "quality" ? "medium" : false);
canvas.walls.get = id => (id === "door1" ? { document: wallDoc } : null);
const viewer = { id: "tok", losHeight: 4 };
const sweep = (type, covers) => {
  murals.covers = covers;
  const set = new Set(edges.values());
  const before = set.size;
  SD.revealIdentifyEdges.call({ origin: { x: 100, y: 200 }, config: { type, source: { object: viewer } }, edges: set }, () => null);
  return { before, after: set.size, set };
};

// ---------- a barred door: every piece is tagged and dropped together
Object.assign(flags, { bars: 3, barRatio: 0.5 });
const ids = SD.placeRestPanel(wallDoc);
const pieces = ids.filter(id => SD.pieceDoorById.get(id) === "door1");
ok(pieces.length >= 3 && pieces.length === ids.filter(id => !/lintel/.test(id)).length, "every piece of the door is tagged (lintels aren't): " + ids.join());
let r = sweep("sight", null);
ok(r.after === r.before, "no Murals call: nothing leaves");
const asked = [];
r = sweep("sight", (id, v) => { asked.push([id, v]); return true; });
ok(pieces.every(id => ![...r.set].some(e => e.id === id)) && asked.length === 1 && asked[0][0] === "door1" && asked[0][1] === viewer,
  "Murals covers this door for this viewer: all its pieces leave (asked once per door)");
r = sweep("sight", () => false);
ok(r.after === r.before, "Murals says no: everything stays (flat bars)");
r = sweep("light", () => true);
ok(r.after === r.before, "light sweeps never drop anything");
murals.has = false;
asked.length = 0;
r = sweep("sight", (id, v) => { asked.push(id); return true; });
ok(r.after === r.before && asked.length === 0, "no mural on the wall: Murals isn't even asked");
murals.has = true;

// ---------- Slow Doors' own types: Murals can't draw their pieces, so they always stay
wallDoc.animation.type = "iris";
SD.placeRestPanel(wallDoc);
asked.length = 0;
r = sweep("sight", (id, v) => { asked.push(id); return true; });
ok(r.after === r.before && asked.length === 0, "an Iris door: nothing leaves, Murals isn't asked");
// 1.47.42: Louvres (and Curtains, Airlock, Garage, Sci-fi, Blast) are drawn by Murals now.
wallDoc.animation.type = "louvres";
SD.placeRestPanel(wallDoc);
asked.length = 0;
r = sweep("sight", (id, v) => { asked.push(id); return true; });
ok(asked.length > 0 && r.after < r.before, `a Louvres door covered by Murals: its pieces leave (${r.before} → ${r.after})`);
r = sweep("sight", () => false);
ok(r.after === r.before, "a Louvres door not covered: everything stays");
wallDoc.animation.type = "swing";
SD.placeRestPanel(wallDoc);

// ---------- a plain shut door: its own wall edge goes while covered
flags.bars = 0;
SD.placeRestPanel(wallDoc);
r = sweep("sight", () => true);
ok(![...r.set].includes(wallDoc.object.edge), "a shut door with no pieces: its own wall edge leaves the covered sweep");
r = sweep("sight", () => false);
ok([...r.set].includes(wallDoc.object.edge), "not covered: the shut wall stays");

// ---------- flat view: a door whose mural draws its sight is never glass
wallMuralsCompat.tintsLight = () => true;   // the mural lets light through (1.47.32: the only way to be see-through)
murals.draws = false;
ok(SD.isGlassDoor(wallDoc) === true && SD.senseOf(wallDoc).sight === 0, "Murals' glass, no sight from the picture: see-through");
murals.draws = true;
ok(SD.isGlassDoor(wallDoc) === false && SD.senseOf(wallDoc).sight === 20, "the mural draws the door's sight: solid in the flat view (nothing more seen)");

// ---------- a mural change re-places any door (a shut glass door's own edge follows)
wallMuralsCompat.touchesMural = change => change?.flags?.["penumbra-wall-murals"] !== undefined;
murals.draws = false;
SD.placeRestPanel(wallDoc);
ok(wallDoc.object.edge.sight === 0, "shut glass door: its own edge lets sight through");
murals.draws = true;
hooks.updateWall.forEach(f => f(wallDoc, { flags: { "penumbra-wall-murals": { mural: { sight: true } } } }, {}, "me"));
ok(wallDoc.object.edge.sight === 20, "its mural now draws its sight: the shut edge blocks sight again (flat view), without a Slow Doors flag change");
wallMuralsCompat.tintsLight = () => false;

console.log(fail ? `${fail} failed` : "mural-sight: all passed");
process.exitCode = fail ? 1 : 0;
