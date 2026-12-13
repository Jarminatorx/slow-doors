// 1.44.4/1.44.5: a viewer looking through a rising door at a slant sees the view cut
// only by the far line, never by a funnel side (the line Jarminator spotted
globalThis.muralsActive = () => false; globalThis.pieceBoundsById = new Map(); globalThis.PIECE_BOUNDS = "slowDoorsPieceBounds"; globalThis.wallHeightCompat = { heightsApply: () => false, sourceSpan: () => null };
// halfway through an Ascend door's movement).
import fs from "fs";
const src = fs.readFileSync(new URL("../../slow-doors.js", import.meta.url), "utf8");
const grab = name => { const i = src.indexOf(`\nfunction ${name}(`) + 1; if (i < 1) throw name; return src.slice(i, src.indexOf("\n}\n", i) + 2); };
const lineOf = n => src.split("\n").find(l => l.startsWith(`const ${n} `)).replace(/^const (\w+) =/, "globalThis.$1 =");
eval(["REVEAL_FUNNEL", "REVEAL_END_FROM", "REVEAL_END_ANGLE", "MIN_REVEAL_PX", "REVEAL_MAX_LEAN_IN", "REVEAL_WALL_SNAP_PX", "REVEAL_TAG", "REVEAL_FAR_REACH"].map(lineOf).join("\n"));
globalThis.revealTagById = new Map([["any", {}]]);
globalThis.PIXI = { Point: class { constructor(x, y) { this.x = x; this.y = y; } } };
eval(["revealOpening", "revealSlope", "revealFlat", "clipAtWall", "clipHalfPlane", "revealIdentifyEdges"].map(grab).join("\n")
  + "\nglobalThis.T = { revealFlat, revealIdentifyEdges };");
let fail = 0; const ok = (c, m) => { if (!c) { console.log("FAIL", m); fail++; } };
class E { constructor(a, b, o) { Object.assign(this, o); this.a = a; this.b = b; } }
// The Ascend door from the screenshot: tilted, the viewer below and well off to one side.
const door = [175, 130, 335, 215];
const viewer = { x: 360, y: 500 };
const depth = 120;
const bound = () => T.revealFlat(door, depth, 0, { 1: { a: null, b: null }, [-1]: { a: null, b: null }, walls: [] });
// A viewer's own sweep: the placed edges after revealIdentifyEdges, the far side's only.
const remaining = () => {
  const placed = bound();
  placed.forEach((p, i) => revealTagById.set(`r${i}`, p.tag));
  const edges = new Set(placed.map((p, i) => new E({ x: p.segment[0], y: p.segment[1] }, { x: p.segment[2], y: p.segment[3] }, { id: `r${i}`, slowDoorsReveal: p.tag })));
  T.revealIdentifyEdges.call({ origin: viewer, edges }, () => null);
  const counts = e => { const t = revealTagById.get(e.id); return Math.sign((t.bx - t.ax) * (viewer.y - t.ay) - (t.by - t.ay) * (viewer.x - t.ax)) === -t.side; };
  return [...edges].filter(counts).map(e => [e.a.x, e.a.y, e.b.x, e.b.y]);
};
const [x1, y1, x2, y2] = door, L = Math.hypot(x2 - x1, y2 - y1);
const far = (x, y) => Math.abs(((x2 - x1) * (y - y1) - (y2 - y1) * (x - x1)) / L);
const onFarLine = seg => Math.abs(far(seg[0], seg[1]) - depth) < 1 && Math.abs(far(seg[2], seg[3]) - depth) < 1;
// Where the viewer's sight lines through the door's ends meet the far line's line.
const cross = (o, p, q, r) => (p[0] - o[0]) * (r[1] - q[1]) - (p[1] - o[1]) * (r[0] - q[0]);
const meet = (end, farSeg) => {
  const [qx, qy, rx, ry] = farSeg, d = [end[0] - viewer.x, end[1] - viewer.y], f = [rx - qx, ry - qy];
  const den = d[0] * f[1] - d[1] * f[0];
  const t = ((qx - viewer.x) * f[1] - (qy - viewer.y) * f[0]) / den;
  return [viewer.x + d[0] * t, viewer.y + d[1] * t];
};
const check = label => {
  const segs = remaining();
  ok(segs.length === 1 && onFarLine(segs[0]), `${label}: only the far line is left in the viewer's view (${JSON.stringify(segs.map(s => s.map(Math.round)))})`);
  if (segs.length !== 1) return;
  const pa = meet([x1, y1], segs[0]), pb = meet([x2, y2], segs[0]);
  const ends = [[segs[0][0], segs[0][1]], [segs[0][2], segs[0][3]]];
  const near = p => ends.some(e => Math.hypot(e[0] - p[0], e[1] - p[1]) < 1);
  ok(near(pa) && near(pb), `${label}: and it spans the whole view through the doorway`);
};
check("at a slant");
// The placed edges (what an unclipped sweep sees) stay the narrow funnel: no
// side reaches out along the wall past the door's ends.
const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
const reach = Math.max(...bound().flatMap(p => [[p.segment[0], p.segment[1]], [p.segment[2], p.segment[3]]]).map(([x, y]) => Math.abs(((x - mx) * (x2 - x1) + (y - my) * (y2 - y1)) / L)));
ok(reach <= L / 2 + depth * REVEAL_FUNNEL + 1, `placed funnel stays narrow (reaches ${reach.toFixed(0)} px from the middle along the wall)`);
viewer.x = 255; viewer.y = 420;
check("straight on");
console.log(fail ? `${fail} failed` : "all passed"); process.exitCode = fail ? 1 : 0;
