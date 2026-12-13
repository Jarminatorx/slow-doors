// Door names: type + number, numbered per scene and type; automatic names follow type changes.
import fs from "fs";
let src = fs.readFileSync(new URL("../../slow-doors.js", import.meta.url), "utf8").replace(/^import .*$/gm, "").replace("installWallConfigUI(", "(()=>{})(");
globalThis.performance = { now: () => 0 };
globalThis.PIXI = { Point: class { constructor(x, y) { this.x = x; this.y = y; } }, UPDATE_PRIORITY: { HIGH: 25 } };
globalThis.CONST = { EDGE_SENSE_TYPES: { NONE: 0, NORMAL: 20 }, WALL_DOOR_STATES: { CLOSED: 0, OPEN: 1 }, WALL_DOOR_TYPES: { NONE: 0 } };
const hooks = {}; globalThis.Hooks = { on: (n, f) => (hooks[n] ??= []).push(f), once() {}, callAll() {} };
const labels = { "WALL.Swing": "Swing", "WALL.Slide": "Slide", "SLOWDOORS.AnimationTypes.Garage": "Garage Door", "SLOWDOORS.AnimationTypes.Scifi": "Sci-fi" };
globalThis.CONFIG = { Wall: { animationTypes: { swing: { label: "WALL.Swing" }, slide: { label: "WALL.Slide" }, garage: { label: "SLOWDOORS.AnimationTypes.Garage" }, scifi: { label: "SLOWDOORS.AnimationTypes.Scifi" } } } };
globalThis.game = { settings: { get: () => false, register() {} }, modules: new Map([["slow-doors", {}]]), user: { isGM: true, id: "me" }, i18n: { localize: k => labels[k] ?? k } };
const walls = [];
const scene = { walls };
globalThis.canvas = { ready: true, scene, walls: { get: id => ({ document: walls.find(w => w.id === id) }) } };
const wall = (id, type, flags = {}) => {
  const w = { id, parent: scene, animation: { type }, flags: { "slow-doors": { enabled: true, ...flags } }, writes: [],
    getFlag(_, k) { return this.flags["slow-doors"][k]; },
    update(d) { this.writes.push(d); for (const [k, v] of Object.entries(d)) { if (k.startsWith("flags.slow-doors.")) this.flags["slow-doors"][k.slice(17)] = v; if (k === "animation.texture") this.animation.texture = v; } } };
  walls.push(w); return w;
};
const getWallBounds = () => ({}), wallBoundsProvider = () => "flag", libWrapperCompat = { register: () => false };
const wallHeightCompat = globalThis.wallHeightCompat ?? { heightsApply: () => !!globalThis.WALL_HEIGHT_ON, sourceSpan: p => { const o = p?.config?.source?.object ?? p?.origin?.object ?? p?.object; if (!o) return null; const e = o.elevation ?? o.document?.elevation; return { b: o.b ?? e ?? -Infinity, t: o.t ?? e ?? Infinity }; }, blocksSpan: (s, b, t) => s.b >= b && s.t <= t, eyeOf: t => (Number.isFinite(Number(t?.losHeight)) ? Number(t.losHeight) : null) };
globalThis.perceptiveCompat = { isActive: () => false, touches: () => false }; globalThis.penumbraCompat = { isActive: () => false, readsHeightBounds: () => false, wantsLightThrottle: () => false };
eval(src + "\nglobalThis.SD = { autoDoorName, isAutoDoorName, findDoorByName, api, typeTexture };");
const { autoDoorName, isAutoDoorName, findDoorByName, api, typeTexture } = SD;
let fail = 0; const ok = (c, m) => { if (!c) { console.log("FAIL", m); fail++; } };

const a = wall("a", "slide");
ok(autoDoorName(a) === "Slide door 01", `first slide door: ${autoDoorName(a)}`);
a.flags["slow-doors"].name = "Slide door 01";
const b = wall("b", "slide", { name: "Slide door 07" });
const c = wall("c", "slide");
ok(autoDoorName(c) === "Slide door 08", `next number after the highest: ${autoDoorName(c)}`);
const g = wall("g", "garage");
ok(autoDoorName(g) === "Garage Door 01", `a label that already says door: ${autoDoorName(g)}`);
ok(autoDoorName(wall("s", "scifi")) === "Sci-fi door 01", "Sci-fi");
ok(isAutoDoorName("Slide door 01") && isAutoDoorName("garage door 12") && !isAutoDoorName("Vault") && isAutoDoorName(null), "recognises automatic names");
ok(findDoorByName("slide DOOR 07", scene) === b && findDoorByName("nope", scene) === null, "found by name, any case");
ok(api.findDoor("Slide door 01") === a && api.doorName("b") === "Slide door 07", "API");

// Type change: automatic name follows, a typed one stays; only the user who changed it writes.
const typeHook = hooks.updateWall.find(f => /animation\?\.type/.test(f.toString()));
a.animation.type = "garage"; typeHook(a, { animation: { type: "garage" } }, {}, "me");
ok(a.flags["slow-doors"].name === "Garage Door 01", `renamed with the new type: ${a.flags["slow-doors"].name}`);
const v = wall("v", "swing", { name: "Vault" }); v.animation.type = "slide"; typeHook(v, { animation: { type: "slide" } }, {}, "me");
ok(v.flags["slow-doors"].name === "Vault", "a typed name stays");
const o = wall("o", "swing", { name: "Swing door 01" }); o.animation.type = "slide"; typeHook(o, { animation: { type: "slide" } }, {}, "someone-else");
ok(o.writes.length === 0, "another user's change: they write it, not us");

// 1.33: the door image follows the type while it is one of the module's own.
const t1 = wall("t1", "swing", { name: "Vault" }); t1.animation.texture = "modules/slow-doors/assets/door.webp";
t1.animation.type = "curtains"; typeHook(t1, { animation: { type: "curtains" } }, {}, "me");
ok(t1.animation.texture === "modules/slow-doors/assets/samples/curtains-velvet.webp", `module image follows the type: ${t1.animation.texture}`);
t1.animation.type = "garage"; typeHook(t1, { animation: { type: "garage" } }, {}, "me");
ok(t1.animation.texture.endsWith("samples/garage-steel.webp"), "and again");
const t2 = wall("t2", "swing"); t2.animation.texture = "worlds/mine/my-door.webp";
t2.animation.type = "slide"; typeHook(t2, { animation: { type: "slide" } }, {}, "me");
ok(t2.animation.texture === "worlds/mine/my-door.webp", "the user's own image stays");
const t3 = wall("t3", "swing"); t3.animation.texture = "";
t3.animation.type = "airlock"; typeHook(t3, { animation: { type: "airlock" } }, {}, "me");
ok(t3.animation.texture.endsWith("samples/airlock-hull.webp"), "no image yet: the type's own");
const t4 = wall("t4", "swing"); t4.flags["slow-doors"].enabled = false; t4.animation.texture = "modules/slow-doors/assets/door.webp";
t4.animation.type = "iris"; typeHook(t4, { animation: { type: "iris" } }, {}, "me");
ok(t4.writes.length === 0, "not a Slow Doors door: left alone");
for (const type of ["swing","swivel","slide","ascend","descend","curtains","louvres","iris","garage","blast","scifi","revolving","airlock"])
  ok(fs.existsSync(new URL(`../../${typeTexture(type).replace("modules/slow-doors/", "")}`, import.meta.url)), `${type}: its image exists`);
console.log(fail ? `${fail} failed` : "all passed"); process.exitCode = fail ? 1 : 0;
