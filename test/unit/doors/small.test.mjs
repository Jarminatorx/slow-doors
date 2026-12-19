import fs from "fs";
globalThis.PIECE_BOUNDS = "slowDoorsPieceBounds"; globalThis.pieceBoundsById = new Map();
globalThis.doorFrame = globalThis.doorFrame ?? (() => ({ roof: null }));
globalThis.doorLintels = globalThis.doorLintels ?? (() => []);
globalThis.doorFlags = globalThis.doorFlags ?? (() => ({ pieceScale: null }));
globalThis.AIRLOCK = "airlock"; globalThis.MIN_AIRLOCK_ARC = 10; globalThis.MAX_AIRLOCK_ARC = 180; globalThis.DEFAULT_AIRLOCK_ARC = 90;
const src = fs.readFileSync(new URL("../../../slow-doors.js", import.meta.url), "utf8")
  + "\n" + fs.readFileSync(new URL("../../fixtures/old-reveal.js", import.meta.url), "utf8");   // revealBoundary / revealCircle (1.47.26)
globalThis.LIGHT_TAG = "slowDoorsLight"; globalThis.doorLightsWanted = () => false; globalThis.doorLightBlockers = () => []; globalThis.mirrorPieces = () => [];
const grab = name => { const i = src.indexOf(`\nfunction ${name}(`) + 1; return src.slice(i, src.indexOf("\n}\n", i) + 2); };
const line = n => src.split("\n").find(l => l.startsWith(`const ${n} `));
globalThis.REVOLVING = "revolving"; globalThis.MIN_WINGS = 3; globalThis.MAX_WINGS = 6; globalThis.DEFAULT_WINGS = 4;
globalThis.REVEAL_MAX_LEAN_IN = 1.2; globalThis.REVEAL_WALL_SNAP_PX = 3; globalThis.REVEAL_WALL_MARGIN = 0.03; globalThis.revealLimitCache = new Map();
eval([line("MIN_REVEAL_PX"), line("REVEAL_ARC_STEPS"), line("IRIS_CIRCLE_POWER"), line("RANDOMNESS_SPREAD"), line("MAX_SHADOW_SPREAD"), line("MIN_VISIBLE_BAR_PX"), line("REVEAL_FUNNEL"), line("REVEAL_END_FROM"), line("REVEAL_END_ANGLE"), line("GARAGE_REACH_FT"), line("GARAGE_PANELS"), line("GARAGE_STRIP_FADE"), line("IRIS_BLADE_PX"), line("IRIS_RING"), line("IRIS_BLADE_OVERLAP"), line("IRIS_BLADE_TILT"), line("IRIS_BLADE_THICKEN")].map(l => l.replace(/^const (\w+) =/, "globalThis.$1 =")).join("\n"));
globalThis.IRIS = "iris"; globalThis.CURTAINS = "curtains"; globalThis.revealAvailable = true;
const revealRadiusPx = () => 300, doorLeaves = () => [], curtainFolds = () => [];
globalThis.canvas = { dimensions: { size: 100, distance: 5 } };
eval(["revealSlope","clipAtWall","revealLimits","segmentLength","openSide","garagePanels","irisBlades","irisBladeCount","irisAperture","revealCircle","revealIris","visibleParts","clipAtWall","revealFlat","revealOpening","revealEndBlend","revealBoundary","isRevealDoor","doorPanelShape","framedShape","doorShapeBase","seededRandom","minBarPx","barLayout"].map(grab).join("\n") + "\nglobalThis.T={doorPanelShape,revealCircle,revealBoundary,barLayout};");
const { doorPanelShape, revealCircle, revealBoundary, barLayout } = T; let fail = 0; const ok = (c, m) => { if (!c) { console.log("FAIL", m); fail++; } };
const len = s => Math.hypot(s[2]-s[0], s[3]-s[1]);
const c = [0, 0, 200, 0];
// every frame of an iris opening: either solid, or a circle whose every piece is >= 1px (none skipped)
let firstOpen = null;
for (let o = 0.001; o < 1; o += 0.001) {
  const sh = doorPanelShape({}, c, o, 1, { animType: "iris" }, []);
  if (!sh.reveal) { ok(sh.leaves.length === 1 && !sh.leaves[0].moveOnly, `solid at ${o.toFixed(3)}`); continue; }
  firstOpen ??= o;
  ok(sh.reveal.every(e => len(e.segment) >= 1), `circle whole at ${o.toFixed(3)}`);
}
console.log(`iris stays solid until ${(firstOpen*100).toFixed(1)}% open, then the circle is always whole`);
// ascend arcs whole from the first reveal frame
ok(revealBoundary(c, 8).every(e => len(e.segment) >= 1), "ascend arcs whole at the minimum radius");
// the user's door: 7 bars, spread 3, low Bar Width -> bars still there and >= visible minimum
const L = 200;
for (const r of [0.05, 0.15, 0.25, 0.4]) {
  const b = barLayout("d", 7, r, 0, 0, L, 3);
  const widths = b.map(([a, z]) => (z - a) * L);
  ok(b.length === 7 && widths.every(w => w >= 3 - 1e-9), `7 bars at ${r*100}% all visible`);
  if (r === 0.05 || r === 0.25) console.log(`7 bars, ${r*100}% width: bars ${widths[0].toFixed(1)}px each`);
}
ok(barLayout("d", 7, 0.5, 0, 0, L, 20).length === 7, "spread above 5 is capped (layout as at 5)");
console.log(fail ? `${fail} failed` : "all passed"); process.exitCode = fail ? 1 : 0;
