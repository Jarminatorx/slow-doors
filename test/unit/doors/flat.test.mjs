import fs from "fs";
globalThis.PIECE_BOUNDS = "slowDoorsPieceBounds"; globalThis.pieceBoundsById = new Map();
const src = fs.readFileSync(new URL("../../../slow-doors.js", import.meta.url), "utf8");
globalThis.LIGHT_TAG = "slowDoorsLight"; globalThis.doorLightsWanted = () => false; globalThis.doorLightBlockers = () => []; globalThis.mirrorPieces = () => [];
const grab = name => { const i = src.indexOf(`\nfunction ${name}(`) + 1; return src.slice(i, src.indexOf("\n}\n", i) + 2); };
const MIN_REVEAL_PX = 8, REVEAL_TAG = "slowDoorsReveal", REVEAL_FUNNEL = 0.5, REVEAL_END_FROM = 0.8, REVEAL_END_ANGLE = Math.PI / 2 - 0.02, REVEAL_ARC_STEPS = 8;
globalThis.REVEAL_MAX_LEAN_IN = 1.2; globalThis.REVEAL_WALL_SNAP_PX = 3; globalThis.REVEAL_WALL_MARGIN = 0.03; globalThis.revealLimitCache = new Map();
eval(["revealSlope","clipAtWall","revealLimits","revealFlat","revealOpening","revealEdgeInclusion"].map(grab).join("\n") + "\nglobalThis.T={revealFlat,revealEdgeInclusion};");
const { revealFlat, revealEdgeInclusion } = T; let fail = 0; const ok = (c, m) => { if (!c) { console.log("FAIL", m); fail++; } };
const cross = (ax,ay,bx,by,px,py) => (bx-ax)*(py-ay)-(by-ay)*(px-ax);
const hits = (p, q, s) => { const [a,b,c,d]=s; const d1=cross(p[0],p[1],q[0],q[1],a,b), d2=cross(p[0],p[1],q[0],q[1],c,d), d3=cross(a,b,c,d,p[0],p[1]), d4=cross(a,b,c,d,q[0],q[1]); return d1*d2<0 && d3*d4<0; };
let rnd = 3; const rand = () => (rnd = (rnd*16807)%2147483647)/2147483647;
for (const door of [[0,0,100,0],[300,200,300,380],[10,10,80,90]]) {
  const [x1,y1,x2,y2] = door, depth = 120, reach = 2 * 300;
  const bound = revealFlat(door, depth);
  const L = Math.hypot(x2-x1,y2-y1), ux=(x2-x1)/L, uy=(y2-y1)/L;
  let leaks = 0, nearHidden = 0, ownBlocked = 0, n = 0;
  for (let i = 0; i < 4000; i++) {
    const t = rand(), dp = [x1+(x2-x1)*t, y1+(y2-y1)*t];
    const ang = rand()*Math.PI*2, dist = 5 + rand()*400, o = [dp[0]+Math.cos(ang)*dist, dp[1]+Math.sin(ang)*dist];
    const cs = Math.sign(cross(x1,y1,x2,y2,o[0],o[1])); if (!cs) continue;
    const edges = bound.filter(({tag}) => revealEdgeInclusion.call({ origin: {x:o[0],y:o[1]} }, () => true, { slowDoorsReveal: tag })).map(e => e.segment);
    const dir = [dp[0]-o[0], dp[1]-o[1]], len = Math.hypot(...dir);
    // a far target along the ray: must be blocked once it is further than `depth` from the door line
    const far = [dp[0]+dir[0]/len*2000, dp[1]+dir[1]/len*2000];
    const farDepth = Math.abs(cross(x1,y1,x2,y2,far[0],far[1])) / L;
    if (farDepth > depth + 1 && !edges.some(s => hits(o, far, s))) leaks++;
    const near = [dp[0]+dir[0]/len*5, dp[1]+dir[1]/len*5];
    const tNear = ((near[0]-x1)*(x2-x1)+(near[1]-y1)*(y2-y1))/(L*L);
    if (tNear > 0 && tNear < 1 && edges.some(s => hits(o, near, s))) nearHidden++; // beside the door, the wall hides it anyway
    const own = [o[0]+(rand()-.5)*800, o[1]+(rand()-.5)*800];
    if (Math.sign(cross(x1,y1,x2,y2,own[0],own[1])) === cs && edges.some(s => hits(o, own, s))) ownBlocked++;
    n++;
  }
  // the front is a straight line parallel to the door at `depth`
  const front = bound[1].segment; const dFront = [Math.abs(cross(x1,y1,x2,y2,front[0],front[1]))/L, Math.abs(cross(x1,y1,x2,y2,front[2],front[3]))/L];
  ok(Math.abs(dFront[0]-depth) < 1e-6 && Math.abs(dFront[1]-depth) < 1e-6, `door ${door}: flat front at the reveal depth`);
  ok(leaks === 0 && nearHidden === 0 && ownBlocked === 0, `door ${door}: leaks=${leaks} nearHidden=${nearHidden} ownBlocked=${ownBlocked}`);
  console.log(`door ${door}: ${n} sight lines, leaks=${leaks}`);
}
// windows in the same wall: a view through a gap beside the door isn't cut by the reveal
{
  const door = [0, 0, 100, 0], bound = revealFlat(door, 200);
  let spilled = 0, n2 = 0;
  for (let i = 0; i < 3000; i++) {
    const gx = rand() < 0.5 ? -15 - rand() * 300 : 115 + rand() * 300;       // a window at least 15px past the door
    const o = [rand() * 600 - 250, -(10 + rand() * 300)];                  // viewer in front of the wall
    const dir = [gx - o[0], -o[1]], l = Math.hypot(...dir);
    const target = [gx + dir[0] / l * 40, dir[1] / l * 40];                // 40px on through the window
    const edges = bound.filter(({tag}) => revealEdgeInclusion.call({ origin: {x:o[0],y:o[1]} }, () => true, { slowDoorsReveal: tag })).map(e => e.segment);
    // only views that don't pass through the funnel itself count
    const sideAt = y => [-y * 0.5, 100 + y * 0.5];
    const [lo, hi] = sideAt(target[1]);
    if (target[0] > lo && target[0] < hi) continue;
    n2++;
    if (edges.some(sg => hits(o, target, sg))) spilled++;
  }
  ok(spilled === 0, `views through windows beside the door: ${spilled} of ${n2} cut by the reveal`);
}
console.log(fail ? `${fail} failed` : "all passed"); process.exitCode = fail ? 1 : 0;
