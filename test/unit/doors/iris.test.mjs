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
const IRIS_CIRCLE_POWER = 3, IRIS = "iris", CURTAINS = "curtains", REVEAL_ARC_STEPS = 8, MIN_REVEAL_PX = 8, REVEAL_TAG = "slowDoorsReveal";
let revealAvailable = true, R = 300;
const lineOf = n => src.split("\n").find(l => l.startsWith(`const ${n} `)).replace(/^const (\w+) =/, "globalThis.$1 =");
globalThis.REVOLVING = "revolving"; globalThis.MIN_WINGS = 3; globalThis.MAX_WINGS = 6; globalThis.DEFAULT_WINGS = 4;
globalThis.REVEAL_MAX_LEAN_IN = 1.2; globalThis.REVEAL_WALL_SNAP_PX = 3; globalThis.REVEAL_WALL_MARGIN = 0.03; globalThis.revealLimitCache = new Map();
eval(["REVEAL_FUNNEL","REVEAL_END_FROM","REVEAL_END_ANGLE","GARAGE_REACH_FT","GARAGE_PANELS","GARAGE_STRIP_FADE","IRIS_BLADE_PX","IRIS_RING","IRIS_BLADE_OVERLAP","IRIS_BLADE_TILT","IRIS_BLADE_THICKEN"].map(lineOf).join("\n")); globalThis.canvas = { dimensions: { size: 100, distance: 5 } };
const revealRadiusPx = () => R, doorLeaves = () => [], curtainFolds = () => [];
eval(["revealSlope","clipAtWall","revealLimits","segmentLength","openSide","garagePanels","irisBlades","irisBladeCount","irisAperture","revealCircle","revealIris","visibleParts","clipAtWall","revealFlat","revealOpening","revealEndBlend","revealBoundary","isRevealDoor","doorPanelShape","framedShape","doorShapeBase","revealEdgeInclusion"].map(grab).join("\n") + "\nglobalThis.T={irisAperture,revealCircle,doorPanelShape,revealEdgeInclusion};");
const { irisAperture, revealCircle, doorPanelShape, revealEdgeInclusion } = T;
let fail = 0; const ok = (c, m) => { if (!c) { console.log("FAIL", m); fail++; } };
const cross = (ax,ay,bx,by,px,py) => (bx-ax)*(py-ay)-(by-ay)*(px-ax);
const hits = (p, q, s) => { const [a,b,c,d]=s; const d1=cross(p[0],p[1],q[0],q[1],a,b), d2=cross(p[0],p[1],q[0],q[1],c,d), d3=cross(a,b,c,d,p[0],p[1]), d4=cross(a,b,c,d,q[0],q[1]); return d1*d2<0 && d3*d4<0; };
let rnd = 7; const rand = () => (rnd = (rnd*16807)%2147483647)/2147483647;
const c = [0, 0, 200, 0];
const rows = [];
for (const o of [0.1, 0.25, 0.5, 0.75, 0.9]) { const a = irisAperture(c, o, R); rows.push(`${o}: opening ${(200*o).toFixed(0)}px wide, circle r=${a.radius.toFixed(0)}px`); }
console.log(rows.join(" | "));
ok(irisAperture(c, 0.25, 300).radius < 30, "circle hugs the opening early");
ok(irisAperture(c, 0.9, 300).radius > 250, "circle accelerates late");
// leak test: rays from a viewer through the opening must not see past the circle
for (const o of [0.1, 0.3, 0.6, 0.95]) {
  const { leaves, radius } = irisAperture(c, o, R);
  const circle = revealCircle(c, radius);
  let leaks = 0, hidden = 0, lines = 0;
  for (let i = 0; i < 3000; i++) {
    const vx = rand()*800-300, vy = -(20 + rand()*300);       // viewer on the y<0 side
    const tx = rand()*1200-500, ty = 5 + rand()*800;           // target on the far side
    const blockers = [...leaves.map(l => l.segment),
      ...circle.filter(({tag}) => revealEdgeInclusion.call({ origin: {x:vx,y:vy} }, () => true, { slowDoorsReveal: tag })).map(e => e.segment)];
    // does the sight line pass through the doorway line within the door at all?
    const t = -vy / (ty - vy), x = vx + (tx - vx) * t;
    if (x < 0 || x > 200) continue;                            // goes through solid wall: not our concern
    lines++;
    const seen = !blockers.some(s => hits([vx,vy],[tx,ty],s));
    const dist = Math.hypot(tx - 100, ty), inside = dist < radius - 3; // chords sit up to ~2px inside the circle
    if (seen && dist > radius + 1) leaks++;
    if (!seen && inside && Math.abs(x - 100) < 200*o/2 - 1) hidden++;
  }
  ok(leaks === 0, `openness ${o}: ${leaks} sight lines see outside the circle`);
  ok(hidden === 0, `openness ${o}: ${hidden} points inside the circle hidden through the opening`);
  console.log(`openness ${o}: ${lines} sight lines through the doorway, leaks=${leaks}, wrongly hidden=${hidden}`);
}
// shape
const cfg = { animType: "iris" };
const mid = doorPanelShape({}, c, 0.5, 1, cfg, []);
ok(mid.leaves.length === 3 && mid.leaves[0].moveOnly && mid.reveal.length === 32, "mid: movement block, two sliding halves, circle");
ok(doorPanelShape({}, c, 0, 1, cfg, []).leaves.length === 1 && doorPanelShape({}, c, 1, 1, cfg, []).leaves.length === 0, "closed solid, open nothing");
console.log(fail ? `${fail} failed` : "all passed"); process.exitCode = fail ? 1 : 0;
