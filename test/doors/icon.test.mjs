import fs from "fs";
let src = fs.readFileSync(new URL("../../slow-doors.js", import.meta.url), "utf8").replace(/^import .*$/gm, "").replace("installWallConfigUI(", "(()=>{})(");
let now = 0; globalThis.performance = { now: () => now };
const tickers = new Set();
class Edge { constructor(a, b, o) { Object.assign(this, o); this.a = a; this.b = b; } }
const edges = new Map();
globalThis.PIXI = { Point: class { constructor(x, y) { this.x = x; this.y = y; } }, UPDATE_PRIORITY: { HIGH: 25 }, ColorMatrixFilter: class { constructor() { this.isBusy = true; } brightness(b) { this.b = b; } } };
globalThis.CONST = { EDGE_SENSE_TYPES: { NONE: 0, NORMAL: 20 }, WALL_DOOR_STATES: { CLOSED: 0, OPEN: 1 }, WALL_DOOR_TYPES: { NONE: 0, DOOR: 1, SECRET: 2 } };
globalThis.CONFIG = { Wall: { animationTypes: { slide: {}, ascend: {} } } };
const hooks = {}; globalThis.firedEvents = []; globalThis.Hooks = { on: (n, f) => (hooks[n] ??= []).push(f), once: (n, f) => (hooks[n] ??= []).push(f), callAll: (n, ...a) => firedEvents.push(n) };
globalThis.game = { settings: { settings: new Map(), get: () => false, register() {} }, modules: new Map([["slow-doors", {}]]), user: { isGM: false }, i18n: { localize: k => k } };
const flags = { enabled: true, lockout: true };
const wallDoc = { id: "door1", c: [0, 0, 100, 0], ds: 0, door: 1, dir: 0, threshold: {}, move: 20, sight: 20, light: 20, sound: 20,
  animation: { type: "swivel", duration: 1000, strength: 1, direction: 1 }, getFlag: (_, k) => flags[k], flags: {} };
wallDoc.object = { edge: new Edge({ x: 0, y: 0 }, { x: 100, y: 0 }, { id: "door1", move: 20, sight: 20, light: 20, sound: 20 }), doorControl: { icon: { tint: 0xffffff } } };
wallDoc.object.document = wallDoc;
wallDoc.parent = { walls: new Map([["door1", wallDoc]]) };
edges.set("door1", wallDoc.object.edge);
let visiblePoints = () => false;
globalThis.canvas = { ready: true, edges, get scene() { const p = globalThis.wallDoc?.parent ?? (typeof wallDoc !== "undefined" ? wallDoc.parent : null); if (p) { p.levels ??= []; return p; } return { levels: [] }; }, dimensions: { size: 100 },
  app: { ticker: { add: f => tickers.add(f), remove: f => tickers.delete(f), addOnce() {} } },
  perception: { update() {}, initialize() {}, applyRenderFlags() {} }, tokens: { placeables: [] },
  visibility: { tokenVision: true, testVisibility: p => visiblePoints(p) }, walls: { placeables: [], get: () => null } };
const wrappers = {};
globalThis.WALL_BOUNDS = {};
const getWallBounds = w => globalThis.WALL_BOUNDS[(w?.document ?? w)?.id] ?? { bottom: -Infinity, top: Infinity }, wallBoundsProvider = () => "flag";
const wallHeightCompat = globalThis.wallHeightCompat ?? { heightsApply: () => !!globalThis.WALL_HEIGHT_ON, sourceSpan: p => { const o = p?.config?.source?.object ?? p?.origin?.object ?? p?.object; if (!o) return null; const e = o.elevation ?? o.document?.elevation; return { b: o.b ?? e ?? -Infinity, t: o.t ?? e ?? Infinity }; }, blocksSpan: (s, b, t) => s.b >= b && s.t <= t, eyeOf: t => (Number.isFinite(Number(t?.losHeight)) ? Number(t.losHeight) : null) };
const libWrapperCompat = { register: (id, target, fn) => { wrappers[target.split(".").pop()] = fn; return true; } };
globalThis.perceptiveCompat = { isActive: () => false, touches: () => false, peek: () => null }; globalThis.penumbraCompat = { isActive: () => false, readsHeightBounds: () => false, wantsLightThrottle: () => false };
eval(src + "\nglobalThis.SD = { animateDoorEdges, activeAnimations, placedEdges, iconAnswers };");
hooks.init.forEach(f => f());
const { animateDoorEdges } = SD;
const step = ms => { now += ms; for (const f of [...tickers]) f(); };
let fail = 0; const ok = (c, m) => { if (!c) { console.log("FAIL", m); fail++; } };
const icon = wallDoc.object.doorControl.icon;

// --- busy look: a darkening filter, never the tint (Perceptive resets tints every vision rebuild)
const busy = () => (icon.filters ?? []).some(f => f.isBusy);
const other = { other: true }; icon.filters = [other];
animateDoorEdges(wallDoc, 1, 1000, 1, "swivel", 1);
step(100);
ok(busy(), "darkened while moving with lockout on");
ok(icon.filters.includes(other), "keeps other modules' filters");
icon.tint = 0xffffff; step(100);                       // Perceptive resets the tint mid-move
ok(busy() && icon.tint === 0xffffff, "a tint reset doesn't undo it, and we leave the tint alone");
for (let i = 0; i < 10; i++) step(100);
await new Promise(r => setTimeout(r, 0));
ok(!busy() && icon.filters.length === 1 && icon.filters[0] === other, "back to normal when finished");
flags.lockout = false;
animateDoorEdges(wallDoc, 0, 1000, 1, "swivel", 1); step(100);
ok(!busy(), "not darkened when lockout is off");
for (let i = 0; i < 11; i++) step(100); await new Promise(r => setTimeout(r, 0));

// --- icon visibility (door open with a swivelled panel in place)
flags.lockout = true; wallDoc.ds = 1;
animateDoorEdges(wallDoc, 1, 1000, 1, "swivel", 1); for (let i = 0; i < 11; i++) step(100); await new Promise(r => setTimeout(r, 0));
const ctrl = { wall: wallDoc.object };
const coreHides = () => false;
visiblePoints = p => p.x > 55;           // viewer can see the region right of the middle, not the middle itself
ok((SD.iconAnswers.clear(), wrappers.isVisible).call(ctrl, coreHides) === true, "icon shown when a spot just off the panel is visible");
visiblePoints = () => false;
ok((SD.iconAnswers.clear(), wrappers.isVisible).call(ctrl, coreHides) === false, "still hidden when nothing near it is visible");
visiblePoints = p => p.x > 55; wallDoc.door = 2;
ok((SD.iconAnswers.clear(), wrappers.isVisible).call(ctrl, coreHides) === false, "secret doors stay hidden from players");
wallDoc.door = 1; edges.delete("door1");
ok((SD.iconAnswers.clear(), wrappers.isVisible).call(ctrl, coreHides) === false, "doors on another level stay hidden");
edges.set("door1", wallDoc.object.edge);
ok((SD.iconAnswers.clear(), wrappers.isVisible).call(ctrl, () => true) === true, "core's own yes is untouched");
// 1.47.2: a shut door with no panel (core hides its icon, e.g. judging it at the
// wall's elevation for a token above a low wall): retested as plain places.
for (let i = 0; i < 11; i++) step(100);
wallDoc.ds = 0; SD.placedEdges.delete("door1");   // shut, no panel
let seenWith = [];
canvas.visibility.testVisibility = (p, opts) => { seenWith.push(opts?.object); return p.y < 0; };
ok((SD.iconAnswers.clear(), wrappers.isVisible).call(ctrl, coreHides) === true && seenWith.every(o => o === undefined), "shut Slow Doors door: shown when the spot in front is visible, tested without the icon as object");
canvas.visibility.testVisibility = () => false;
ok((SD.iconAnswers.clear(), wrappers.isVisible).call(ctrl, coreHides) === false, "nothing near it visible: hidden");
canvas.visibility.testVisibility = p => p.y < 0; flags.enabled = false;
ok((SD.iconAnswers.clear(), wrappers.isVisible).call(ctrl, coreHides) === false, "a door Slow Doors doesn't run: core's answer stands");
globalThis.WALL_HEIGHT_ON = true;
ok((SD.iconAnswers.clear(), wrappers.isVisible).call(ctrl, coreHides) === false, "even with Wall Height's heights (plain doors are Enhanced Wall Height's)");
globalThis.WALL_HEIGHT_ON = false;
// 1.47.3: with heights, the door must be in sight at Door Top past other walls' heights.
{
  flags.enabled = true; flags.doorTop = 8;
  globalThis.WALL_HEIGHT_ON = true;
  canvas.visibility.testVisibility = () => true;   // the plain map spot is in view (seen over the low wall)
  canvas.effects = { visionSources: [{ x: 100, y: -400, active: true, object: { losHeight: 20, document: { elevation: 15 } } }] };
  canvas.walls.placeables = [{ document: { id: "low", c: [-200, -200, 400, -200], sight: 20, door: 0 } }];
  globalThis.WALL_BOUNDS.low = { bottom: 0, top: 10 };
  // From (100,-400) at 20 ft to the door (y=0) at 8 ft: at the low wall (halfway) the line is at 14 ft: over it.
  ok((SD.iconAnswers.clear(), wrappers.isVisible).call(ctrl, coreHides) === true, "the sight line to Door Top clears a 10 ft wall halfway: shown");
  globalThis.WALL_BOUNDS.low = { bottom: 0, top: 15 };
  ok((SD.iconAnswers.clear(), wrappers.isVisible).call(ctrl, coreHides) === false, "a 15 ft wall in the way of the line to Door Top: hidden");
  globalThis.WALL_HEIGHT_ON = false;
  ok((SD.iconAnswers.clear(), wrappers.isVisible).call(ctrl, coreHides) === true, "without heights: the plain test stands");
  canvas.walls.placeables = []; delete canvas.effects; delete flags.doorTop; globalThis.WALL_BOUNDS = {};
}
flags.enabled = true;
// 1.47.39: in line of sight counts, lit or not (a dark doorway with no light near).
{
  canvas.visibility.testVisibility = () => false;   // nothing lit
  canvas.effects = { visionSources: [{ active: true, los: { contains: (x, y) => y < 0 } }] };
  ok((SD.iconAnswers.clear(), wrappers.isVisible).call(ctrl, coreHides) === true, "dark doorway in a token's line of sight: shown");
  canvas.effects = { visionSources: [{ active: true, los: { contains: () => false } }] };
  ok((SD.iconAnswers.clear(), wrappers.isVisible).call(ctrl, coreHides) === false, "out of line of sight and unlit: hidden");
  canvas.effects = { visionSources: [{ active: false, los: { contains: () => true } }] };
  ok((SD.iconAnswers.clear(), wrappers.isVisible).call(ctrl, coreHides) === false, "an inactive vision source doesn't count");
  wallDoc.door = 2;
  canvas.effects = { visionSources: [{ active: true, los: { contains: () => true } }] };
  ok((SD.iconAnswers.clear(), wrappers.isVisible).call(ctrl, coreHides) === false, "secret doors still hidden from players");
  wallDoc.door = 1; delete canvas.effects;
}
// 1.47.3: the retest's answer is kept a moment (it ran for every door, every frame).
{
  let calls = 0; canvas.visibility.testVisibility = () => { calls++; return true; };
  SD.iconAnswers.clear();
  wrappers.isVisible.call(ctrl, coreHides); const first = calls;
  wrappers.isVisible.call(ctrl, coreHides);
  ok(first > 0 && calls === first, `kept: no second retest within ${200} ms (${first} then ${calls - first})`);
  hooks.refreshToken?.forEach?.(f => f());
}
console.log(fail ? `${fail} failed` : "all passed"); process.exitCode = fail ? 1 : 0;
