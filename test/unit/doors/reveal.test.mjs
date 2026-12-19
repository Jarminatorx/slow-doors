import fs from "fs";
globalThis.PIECE_BOUNDS = "slowDoorsPieceBounds"; globalThis.pieceBoundsById = new Map();
const src = fs.readFileSync(new URL("../../../slow-doors.js", import.meta.url), "utf8")
  + "\n" + fs.readFileSync(new URL("../../fixtures/old-reveal.js", import.meta.url), "utf8");   // revealBoundary / revealCircle (1.47.26)
globalThis.LIGHT_TAG = "slowDoorsLight"; globalThis.doorLightsWanted = () => false; globalThis.doorLightBlockers = () => []; globalThis.mirrorPieces = () => [];
const grab = name => { const i = src.indexOf(`\nfunction ${name}(`) + 1; return src.slice(i, src.indexOf("\n}\n", i) + 2); };
const REVEAL_ARC_STEPS = 8, REVEAL_TAG = "slowDoorsReveal";
eval(["revealBoundary","revealEdgeInclusion"].map(grab).join("\n") + "\nglobalThis.T={revealBoundary,revealEdgeInclusion};");
const { revealBoundary, revealEdgeInclusion } = T;
let fail = 0; const ok = (c, m) => { if (!c) { console.log("FAIL", m); fail++; } };
const cross = (ax,ay,bx,by,px,py) => (bx-ax)*(py-ay)-(by-ay)*(px-ax);
const hits = (p, q, s) => { const [a,b,c,d]=s; const d1=cross(p[0],p[1],q[0],q[1],a,b), d2=cross(p[0],p[1],q[0],q[1],c,d), d3=cross(a,b,c,d,p[0],p[1]), d4=cross(a,b,c,d,q[0],q[1]); return d1*d2<0 && d3*d4<0; };
let rnd = 1; const rand = () => (rnd = (rnd*16807)%2147483647)/2147483647;

for (const door of [[0,0,100,0],[300,200,300,380],[10,10,80,90]]) {
  const [x1,y1,x2,y2] = door, R = 250;
  const bound = revealBoundary(door, R);
  // which edges does a source include? emulate the wrapper
  const included = (o) => bound.filter(({tag}) => revealEdgeInclusion.call({ origin: {x:o[0],y:o[1]} }, () => true, { [REVEAL_TAG]: tag }));
  let leaks = 0, ownBlocked = 0, nearBlocked = 0, tries = 0;
  for (let i = 0; i < 4000; i++) {
    const t = rand(); const dp = [x1+(x2-x1)*t, y1+(y2-y1)*t];           // point in doorway
    const ang = rand()*Math.PI*2, dist = 5 + rand()*400;
    const o = [dp[0]+Math.cos(ang)*dist, dp[1]+Math.sin(ang)*dist];      // viewer
    const cs = Math.sign(cross(x1,y1,x2,y2,o[0],o[1])); if (!cs) continue;
    const dir = [dp[0]-o[0], dp[1]-o[1]], L = Math.hypot(...dir);
    const edges = included(o).map(e => e.segment);
    // far target along the ray through the door, well beyond R
    const far = [dp[0]+dir[0]/L*(R*3), dp[1]+dir[1]/L*(R*3)];
    if (!edges.some(s => hits(o, far, s))) leaks++;
    // a target just past the door (5px beyond) must be visible
    const near = [dp[0]+dir[0]/L*5, dp[1]+dir[1]/L*5];
    if (edges.some(s => hits(o, near, s))) nearBlocked++;
    // anything on the viewer's own side is never limited
    const own = [o[0]+(rand()-0.5)*800, o[1]+(rand()-0.5)*800];
    if (Math.sign(cross(x1,y1,x2,y2,own[0],own[1])) === cs && edges.some(s => hits(o, own, s))) ownBlocked++;
    tries++;
  }
  ok(leaks === 0, `door ${door}: ${leaks} leaks past the boundary`);
  ok(nearBlocked === 0, `door ${door}: ${nearBlocked} near targets hidden`);
  ok(ownBlocked === 0, `door ${door}: ${ownBlocked} own-room lines blocked`);
  // boundary distance: every boundary vertex is R from the door segment
  const segDist = (px,py) => { const dx=x2-x1, dy=y2-y1; let t=((px-x1)*dx+(py-y1)*dy)/(dx*dx+dy*dy); t=Math.max(0,Math.min(1,t)); return Math.hypot(px-x1-t*dx, py-y1-t*dy); };
  ok(bound.every(({segment:[a,b]}) => Math.abs(segDist(a,b)-R) < 1e-6), `door ${door}: boundary sits at radius`);
  console.log(`door ${door}: ${tries} sight lines, ${bound.length} boundary edges, leaks=${leaks}`);
}
console.log(fail ? `${fail} failed` : "all passed"); process.exitCode = fail ? 1 : 0;
