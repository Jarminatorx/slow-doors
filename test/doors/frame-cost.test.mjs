// 1.47.16 Per-frame cost: door flags kept for the frame (and dropped on updateWall),
// door icon answers kept while tokens stand still, no extra token hiding per frame.
import fs from "fs";
let src = fs.readFileSync(new URL("../../slow-doors.js", import.meta.url), "utf8").replace(/^import .*$/gm, "").replace("installWallConfigUI(", "(()=>{})(");
globalThis.performance = { now: () => 0 };
class C { constructor() { this.children = []; } addChild() {} }
globalThis.PIXI = { Point: class { constructor(x, y) { this.x = x; this.y = y; } }, UPDATE_PRIORITY: { HIGH: 25 }, Graphics: C, Container: C, Sprite: C };
globalThis.CONST = { EDGE_SENSE_TYPES: { NONE: 0, NORMAL: 20 }, WALL_DOOR_STATES: { CLOSED: 0, OPEN: 1 }, WALL_DOOR_TYPES: { NONE: 0, DOOR: 1 } };
const hooks = {}; globalThis.Hooks = { on: (n, f) => (hooks[n] ??= []).push(f), once() {}, callAll() {} };
globalThis.game = { settings: { settings: new Map(), get: () => false, register() {} }, modules: new Map([["slow-doors", {}]]), user: { isGM: true }, i18n: { localize: k => k } };
const ticker = { lastTime: 100, add() {}, remove() {} };
globalThis.canvas = { ready: true, app: { ticker, renderer: {} }, edges: new Map(), walls: { placeables: [] }, scene: {}, dimensions: { size: 100 } };
globalThis.foundry = { canvas: { groups: { PrimaryCanvasGroup: { SORT_LAYERS: { WEATHER: 1000 } } } } };
const getWallBounds = () => ({}), wallBoundsProvider = () => "flag", libWrapperCompat = { register: () => false };
const wallHeightCompat = { heightsApply: () => false, sourceSpan: () => null, blocksSpan: () => true, eyeOf: () => null };
globalThis.perceptiveCompat = { isActive: () => false, touches: () => false, peek: () => null }; globalThis.penumbraCompat = { isActive: () => false, readsHeightBounds: () => false, wantsLightThrottle: () => false };
eval(src + "\nglobalThis.SD = { doorFlags, iconAnswers, refreshOptions };");
let fail = 0; const ok = (c, m) => { if (!c) { console.log("FAIL", m); fail++; } };
const flags = { enabled: true, bars: 2 };
const doc = { id: "d", door: 1, getFlag: (_, k) => flags[k] };

const a = SD.doorFlags(doc);
ok(SD.doorFlags(doc) === a && a.bars === 2, "flags: read once per frame");
flags.bars = 4;
ok(SD.doorFlags(doc).bars === 2, "flags: same frame, same answer");
hooks.updateWall.forEach(f => f(doc, {}));
ok(SD.doorFlags(doc).bars === 4, "flags: updateWall drops the kept answer");
flags.bars = 5; ticker.lastTime = 117;
ok(SD.doorFlags(doc).bars === 5, "flags: a new frame reads again");
ticker.lastTime = undefined; flags.bars = 6;
ok(SD.doorFlags(doc).bars === 6 && SD.doorFlags(doc) !== SD.doorFlags(doc), "flags: no ticker, nothing kept");

const tok = { id: "t", x: 100, y: 100, document: { elevation: 0 } };
const refresh = t => hooks.refreshToken.forEach(f => f(t));
refresh(tok); SD.iconAnswers.set("d", { at: 0, v: true });
refresh(tok); refresh(tok);
ok(SD.iconAnswers.has("d"), "icons: a token refreshed in place keeps the answers");
tok.x = 150; refresh(tok);
ok(!SD.iconAnswers.has("d"), "icons: a token that moved drops them");
SD.iconAnswers.set("d", { at: 0, v: true }); tok.document.elevation = 10; refresh(tok);
ok(!SD.iconAnswers.has("d"), "icons: a token that rose drops them");
SD.iconAnswers.set("d", { at: 0, v: true }); refresh(undefined);
ok(!SD.iconAnswers.has("d"), "icons: an unknown refresh drops them");

ok(SD.refreshOptions.tickRestrictVisibility === false, "no extra token hiding each frame");
console.log(fail ? `${fail} failed` : "all passed"); process.exitCode = fail ? 1 : 0;
