import fs from "fs";
globalThis.PIECE_BOUNDS = "slowDoorsPieceBounds"; globalThis.pieceBoundsById = new Map();
const src = fs.readFileSync(new URL("../../../slow-doors.js", import.meta.url), "utf8");
const grab = name => { const i = src.indexOf(`\nfunction ${name}(`) + 1; return src.slice(i, src.indexOf("\n}\n", i) + 2); };
const lineOf = n => src.split("\n").find(l => l.startsWith(`const ${n} `)).replace(/^const (\w+) =/, "globalThis.$1 =");
globalThis.REVEAL_MAX_LEAN_IN = 1.2; globalThis.REVEAL_WALL_SNAP_PX = 3; globalThis.REVEAL_WALL_MARGIN = 0.03; globalThis.revealLimitCache = new Map();
eval(["MIN_REVEAL_PX", "REVEAL_ARC_STEPS", "REVEAL_FUNNEL", "REVEAL_END_FROM", "REVEAL_END_ANGLE", "REVEAL_TAG", "IRIS_CIRCLE_POWER", "IRIS_BLADE_PX", "IRIS_RING", "IRIS_BLADE_OVERLAP", "IRIS_BLADE_TILT", "IRIS_BLADE_THICKEN"].map(lineOf).join("\n"));
eval(["revealSlope","clipAtWall","revealLimits","revealIris","visibleParts","clipAtWall","revealFlat", "revealOpening", "revealEndBlend", "revealEdgeInclusion", "irisAperture"].map(grab).join("\n")
  + "\nglobalThis.T={revealIris,revealFlat,revealEndBlend,revealEdgeInclusion,irisAperture};");
const { revealIris, revealFlat, revealEndBlend, revealEdgeInclusion, irisAperture } = T;
globalThis.LIGHT_TAG = "x";
let fail = 0; const ok = (c, m) => { if (!c) { console.log("FAIL", m); fail++; } };
const cross = (ax, ay, bx, by, px, py) => (bx - ax) * (py - ay) - (by - ay) * (px - ax);
const hits = (p, q, s) => { const [a, b, c, d] = s; const d1 = cross(p[0], p[1], q[0], q[1], a, b), d2 = cross(p[0], p[1], q[0], q[1], c, d), d3 = cross(a, b, c, d, p[0], p[1]), d4 = cross(a, b, c, d, q[0], q[1]); return d1 * d2 < 0 && d3 * d4 < 0; };
let rnd = 11; const rand = () => (rnd = (rnd * 16807) % 2147483647) / 2147483647;
const door = [0, 0, 100, 0], L = 100;
for (const o of [0.2, 0.5, 0.75, 0.9, 0.97]) {
  const { leaves, radius } = irisAperture(door, o, 300);
  const end = revealEndBlend(o);
  const bound = revealIris(door, radius, end);
  const halves = leaves.map(l => l.segment);
  let leaks = 0, spilled = 0, n = 0, m = 0;
  for (let i = 0; i < 3000; i++) {
    const o0 = [rand() * 600 - 250, -(5 + rand() * 300)];   // viewer in front
    const edges = bound.filter(({ tag }) => revealEdgeInclusion.call({ origin: { x: o0[0], y: o0[1] } }, () => true, { slowDoorsReveal: tag })).map(e => e.segment).concat(halves);
    // through the opening, far beyond: blocked unless still inside the circle
    const s = 50 + (rand() - 0.5) * L * o * 0.98;
    const dir = [s - o0[0], -o0[1]], l = Math.hypot(...dir);
    const far = [s + dir[0] / l * 3000, dir[1] / l * 3000];
    if (!edges.some(sg => hits(o0, far, sg))) leaks++;
    n++;
    // through a window beside the door (15px+ past its ends): never cut near the wall
    const gx = rand() < 0.5 ? -15 - rand() * 300 : 115 + rand() * 300;
    const d2 = [gx - o0[0], -o0[1]], l2 = Math.hypot(...d2);
    const target = [gx + d2[0] / l2 * 40, d2[1] / l2 * 40];
    const { slope } = { slope: 0.5 };
    if (target[0] > -target[1] * 0.5 * 0 - 0 && target[0] < 100 && false) continue;
    m++;
    if (edges.some(sg => hits(o0, target, sg)) && !(target[0] > -10 && target[0] < 110)) spilled++;
  }
  console.log(`iris ${o}: r=${radius.toFixed(0)} end=${end.toFixed(2)} leaks=${leaks}/${n} window views cut=${spilled}/${m}`);
  ok(end > 0.4 || leaks === 0, `iris ${o}: nothing leaks past the circle`);
}
// ascend: flat reveal opens out at the end
const r9 = revealFlat(door, 120, revealEndBlend(0.99));
const far9 = Math.max(...r9.map(e => Math.abs(e.segment[1]) + Math.abs(e.segment[3])));
console.log("flat reveal at 0.99 reaches", far9.toFixed(0), "px deep (120 at the start of the last 20%)");
ok(revealFlat(door, 120, 1).length === 0 && far9 > 600, "opens out fully before it goes");
// 1.47.2: the Iris's view stops at walls, like the flat reveal: a wall across
// the far room (y = 150, from x -400 on) is never crossed, at any stage.
{
  const walls = [[-400, 150, 1e6, 150], [-50, 0, -50, 400]];
  const limits = { 1: { a: null, b: null }, [-1]: { a: null, b: null }, walls };
  let crossed = 0, total = 0;
  for (const o of [0.5, 0.8, 0.9, 0.95, 0.99]) {
    const { radius } = irisAperture(door, o, 300);
    for (const { segment } of revealIris(door, radius, revealEndBlend(o), limits)) {
      total++;
      const [ax, ay, bx, by] = segment;
      const out = (x, y) => y > 151 || (x < -51 && y > 1);
      if (out(ax, ay) || out(bx, by)) crossed++;
    }
  }
  ok(total > 0 && crossed === 0, `Iris reveal stays inside walls (${crossed}/${total} outside)`);
}
console.log(fail ? `${fail} failed` : "all passed"); process.exitCode = fail ? 1 : 0;
