import fs from "fs";
const src = fs.readFileSync(new URL("../../../slow-doors.js", import.meta.url), "utf8");
const grab = name => { const i = src.indexOf(`\nfunction ${name}(`) + 1; return src.slice(i, src.indexOf("\n}\n", i) + 2); };
// A small Edge like Foundry's: intersections recorded on both, removable.
const cross = (p, q) => { const d = (q.b.x - q.a.x) * (p.b.y - p.a.y) - (q.b.y - q.a.y) * (p.b.x - p.a.x); if (!d) return null;
  const t = ((q.a.x - p.a.x) * (q.b.y - q.a.y) - (q.a.y - p.a.y) * (q.b.x - q.a.x)) / -d, u = ((q.a.x - p.a.x) * (p.b.y - p.a.y) - (q.a.y - p.a.y) * (p.b.x - p.a.x)) / -d;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? { x: p.a.x + t * (p.b.x - p.a.x), y: p.a.y + t * (p.b.y - p.a.y) } : null; };
class Edge { constructor(id, a, b) { Object.assign(this, { id, a, b, intersections: [] }); }
  recordIntersections(o) { const i = cross(this, o); if (!i) return; this.intersections.push({ edge: o, intersection: i }); o.intersections.push({ edge: this, intersection: i }); }
  removeIntersections() { for (const { edge } of this.intersections) edge.intersections = edge.intersections.filter(x => x.edge !== this); this.intersections = []; } }
const level = new Map();
globalThis.allEdgeCollections = () => [level];
eval(["deleteEdgeEverywhere", "linkEdgeCrossings", "shapeBox", "nearEdges"].map(grab).join("\n") + "\nglobalThis.T={deleteEdgeEverywhere,linkEdgeCrossings,shapeBox,nearEdges};");
let fail = 0; const ok = (c, m) => { if (!c) { console.log("FAIL", m); fail++; } };
const wall = new Edge("w", { x: 0, y: 0 }, { x: 100, y: 100 }); level.set("w", wall);
const far = new Edge("f", { x: 500, y: 500 }, { x: 600, y: 500 }); level.set("f", far);
for (let frame = 0; frame < 3; frame++) {
  T.deleteEdgeEverywhere("leaf");
  const leaf = new Edge("leaf", { x: 0, y: 100 }, { x: 100, y: frame * 5 }); level.set("leaf", leaf);
  T.linkEdgeCrossings(leaf, [level]);
}
const leaf = level.get("leaf");
ok(leaf.intersections.length === 1 && leaf.intersections[0].edge === wall, "the leaf knows where it crosses the wall");
ok(wall.intersections.length === 1 && wall.intersections[0].edge === leaf, "the wall knows too, and only of the current leaf (old frames cleared)");
ok(far.intersections.length === 0, "far walls untouched");
T.deleteEdgeEverywhere("leaf");
ok(wall.intersections.length === 0 && !level.has("leaf"), "removing the leaf clears the wall's record");

// 1.47.15: never through getEdges (V14 redoes every crossing in the scene on each call);
// the edges near the whole door are gathered once, and pieces of the same pass see each other.
{
  const lv = new Map(); let asked = 0; lv.getEdges = () => { asked++; return new Set(); };
  const w = new Edge("w", { x: 0, y: 0 }, { x: 100, y: 100 }); lv.set("w", w);
  const f = new Edge("f", { x: 900, y: 900 }, { x: 1000, y: 900 }); lv.set("f", f);
  const shape = { leaves: [{ segment: [0, 100, 100, 0] }, { segment: [0, 50, 100, 50] }] };
  const box = T.shapeBox(shape);
  ok(box && box.minX === -1 && box.maxY === 101, "shapeBox: the box round every piece");
  const near = T.nearEdges([lv], box);
  ok(near.get(lv).includes(w) && !near.get(lv).includes(f), "nearEdges: the wall near the door, not the far one");
  const a = new Edge("a", { x: 0, y: 100 }, { x: 100, y: 0 }); lv.set("a", a); T.linkEdgeCrossings(a, [lv], near);
  const b = new Edge("b", { x: 0, y: 50 }, { x: 100, y: 50 }); lv.set("b", b); T.linkEdgeCrossings(b, [lv], near);
  ok(asked === 0, "getEdges never asked");
  ok(a.intersections.some(x => x.edge === w), "piece a crosses the wall");
  ok(b.intersections.some(x => x.edge === a), "piece b crosses piece a (placed in the same pass)");
  ok(b.intersections.some(x => x.edge === w), "piece b crosses the wall");
  ok(f.intersections.length === 0, "far wall untouched");
  ok(b.intersections.filter(x => x.edge === a).length === 1, "each crossing recorded once");
}
console.log(fail ? `${fail} failed` : "all passed"); process.exitCode = fail ? 1 : 0;
