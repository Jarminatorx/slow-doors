// Door Motion Quality: edge rate per level (pictures always every frame), and light through moving doors.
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
eval(src + "\nglobalThis.SD = { edgesDue, placedEdges, quality, forgetFrameTimes, irisBladeCount, airlockPieceCount, curtainFolds };");
const { edgesDue, placedEdges, quality, forgetFrameTimes, irisBladeCount, airlockPieceCount, curtainFolds } = SD;
let fail = 0; const ok = (c, m) => { if (!c) { console.log("FAIL", m); fail++; } };
// How many of 60 frames (16 ms apart) move the edges, for a door with `n` edges at `level`.
const moves = (level, n) => {
  globalThis.QUALITY = level; placedEdges.set("d", Array.from({ length: n }, (_, i) => `e${i}`)); forgetFrameTimes("d");
  let count = 0; for (let i = 0; i < 60; i++) { now += 16; if (edgesDue("d", now)) count++; } return count;
};
ok(moves("high", 1) === 60 && moves("high", 30) === 60, "High: every frame");
const medOne = moves("medium", 1); ok(medOne >= 25 && medOne <= 32, `Medium: an ordinary door ~30/s too (1.47.16; ${medOne} of 60)`);
const medMany = moves("medium", 30); ok(medMany >= 25 && medMany <= 32, `Medium: a many-edge door ~30/s (${medMany} of 60)`);
const lowOne = moves("low", 1), lowMany = moves("low", 30); ok(lowOne <= 21 && lowMany < lowOne && lowMany >= 8, `Low: fewer (${lowOne}, many-edge ${lowMany})`);
globalThis.QUALITY = "nonsense"; ok(quality().manyEdgeMs === 30, "unknown level falls back to Medium");
globalThis.QUALITY = "highest"; ok(quality().manyEdgeMs === 0, "1.31's Highest reads as High");
for (const [level, on] of [["low", false], ["medium", true], ["high", true]]) { globalThis.QUALITY = level; ok(quality().doorLight === on, `${level}: light through moving doors ${on ? "on" : "off"}`); }
globalThis.QUALITY = "low"; ok(quality().lightMs === 160 && quality().soundMs === Infinity && quality().detail === 2, "Low: lights ~6/s, sounds when the door stops, half the pieces");
const door = [0, 0, 400, 0];
const count = level => { globalThis.QUALITY = level; return { iris: irisBladeCount(door), air: airlockPieceCount(180, false), pleats: curtainFolds(door, 0.5, false, false, false, 1).length }; };
const med = count("medium"), low = count("low");
ok(low.iris <= med.iris / 2 + 1 && low.air <= med.air / 2 + 1 && low.pleats < med.pleats, `Low: about half the pieces (iris ${med.iris}->${low.iris}, airlock ${med.air}->${low.air}, curtain ${med.pleats}->${low.pleats})`);
console.log(fail ? `${fail} failed` : "all passed"); process.exitCode = fail ? 1 : 0;
