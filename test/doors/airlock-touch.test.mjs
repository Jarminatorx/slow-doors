// Airlock (1.33): walk-through and proximity go by the curved shell, not the doorway line.
import fs from "fs";
let src = fs.readFileSync(new URL("../../slow-doors.js", import.meta.url), "utf8").replace(/^import .*$/gm, "").replace("installWallConfigUI(", "(()=>{})(");
let now = 0; globalThis.performance = { now: () => now };
globalThis.PIXI = { Point: class { constructor(x, y) { this.x = x; this.y = y; } }, UPDATE_PRIORITY: { HIGH: 25 } };
globalThis.CONST = { EDGE_SENSE_TYPES: { NONE: 0, NORMAL: 20 }, WALL_DOOR_STATES: { CLOSED: 0, OPEN: 1 }, WALL_DOOR_TYPES: { NONE: 0 } };
globalThis.Hooks = { on() {}, once() {}, callAll() {} };
globalThis.QUALITY = "high";
globalThis.game = { settings: { get: (_, k) => (k === "quality" ? globalThis.QUALITY : false), register() {} }, modules: new Map([["slow-doors", {}]]), user: { isGM: true }, i18n: { localize: k => k } };
globalThis.canvas = { ready: true };
const getWallBounds = () => ({}), wallBoundsProvider = () => "flag", libWrapperCompat = { register: () => false };
const wallHeightCompat = globalThis.wallHeightCompat ?? { heightsApply: () => !!globalThis.WALL_HEIGHT_ON, sourceSpan: p => { const o = p?.config?.source?.object ?? p?.origin?.object ?? p?.object; if (!o) return null; const e = o.elevation ?? o.document?.elevation; return { b: o.b ?? e ?? -Infinity, t: o.t ?? e ?? Infinity }; }, blocksSpan: (s, b, t) => s.b >= b && s.t <= t, eyeOf: t => (Number.isFinite(Number(t?.losHeight)) ? Number(t.losHeight) : null) };
globalThis.perceptiveCompat = { isActive: () => false }; globalThis.penumbraCompat = { isActive: () => false, readsHeightBounds: () => false, wantsLightThrottle: () => false };
eval(src + "\nglobalThis.SD = { firstDoorContact, doorTouchSegments, distanceToSegment };");
const { firstDoorContact, doorTouchSegments, distanceToSegment } = SD;
let fail = 0; const ok = (c, m) => { if (!c) { console.log("FAIL", m); fail++; } };
const flags = { enabled: true, airlockArc: 180 };
// Door from (0,0) to (200,0); the shell bulges to +y (side +1): a half circle, apex at (100, 100).
const doc = { id: "a", c: [0, 0, 200, 0], door: 1, animation: { type: "airlock", direction: 1 }, getFlag: (_, k) => flags[k] };
const P = (...pts) => pts.map(([x, y]) => ({ x, y }));
const shell = doorTouchSegments(doc);
ok(shell.length > 4 && Math.max(...shell.flatMap(s => [s[1], s[3]])) > 95, "touch geometry is the shell");
let c = firstDoorContact(P([100, 250], [100, 50]), doc);
ok(c && Math.abs(c.at.y - 100) < 3 && c.side === -1, `from the bulge side: meets the shell at its apex, heading for side -1 (${JSON.stringify(c)})`);
ok(!firstDoorContact(P([100, -100], [100, 50]), doc), "from the flat side, stopping inside the alcove: hasn't reached the door yet");
c = firstDoorContact(P([100, -100], [100, 250]), doc);
ok(c && Math.abs(c.at.y - 100) < 3 && c.side === 1, "from the flat side, walking on through: meets the shell, heading for side +1");
ok(!firstDoorContact(P([-50, 50], [250, 50]).slice(0, 2).map((p, i) => i ? { x: -10, y: 50 } : p), doc), "walking alongside, outside: nothing");
// Other types: still the doorway line.
doc.animation.type = "slide";
c = firstDoorContact(P([100, 250], [100, 50]), doc);
ok(!c, "a slide door: the doorway line, not reached");
c = firstDoorContact(P([100, 250], [100, -50]), doc);
ok(c && Math.abs(c.at.y) < 0.01, "a slide door: met at the doorway line");
// Proximity reach: near the apex counts for an airlock.
doc.animation.type = "airlock";
const apex = { x: 100, y: 150 };
ok(doorTouchSegments(doc).some(s => distanceToSegment(apex, s) <= 60) && distanceToSegment(apex, doc.c) > 60, "proximity: 50px from the shell's apex is near, though 150px from the doorway line");
console.log(fail ? `${fail} failed` : "all passed"); process.exitCode = fail ? 1 : 0;
