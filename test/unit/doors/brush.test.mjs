import fs from "fs";
const src = fs.readFileSync(new URL("../../../slow-doors.js", import.meta.url), "utf8");
const grab = name => { const i = src.indexOf(`\nfunction ${name}(`) + 1; return src.slice(i, src.indexOf("\n}\n", i) + 2); };
globalThis.canvas = { dimensions: { size: 100 } };
eval(["segmentsCross","crossingPoint","tokenCenterAt","movementPath"].map(grab).join("\n") + "\nglobalThis.T={segmentsCross,crossingPoint,movementPath};");
const { segmentsCross, crossingPoint, movementPath } = T; let fail = 0; const ok = (c, m) => { if (!c) { console.log("FAIL", m); fail++; } };
const door = [500, 400, 500, 600];                     // vertical doorway at x=500
const tok = { width: 1, height: 1, getCenterPoint: p => ({ x: p.x + 50, y: p.y + 50 }) };
// straight walk through
let path = movementPath(tok, { origin: { x: 300, y: 450 }, destination: { x: 700, y: 450 }, passed: { waypoints: [{ x: 700, y: 450 }] } });
ok(path.length === 2 && segmentsCross([path[0].x, path[0].y, path[1].x, path[1].y], door), "straight walk crosses");
const at = crossingPoint([path[0].x, path[0].y, path[1].x, path[1].y], door);
ok(Math.abs(at.x - 500) < 1e-9 && Math.abs(at.y - 500) < 1e-9, "crossing point in the doorway");
// bent path: start and end both on the left, but a waypoint goes through the door and back
path = movementPath(tok, { origin: { x: 300, y: 450 }, destination: { x: 300, y: 350 }, passed: { waypoints: [{ x: 650, y: 450 }, { x: 650, y: 150 }, { x: 300, y: 350 }] } });
const crosses = path.slice(1).some((p, i) => segmentsCross([path[i].x, path[i].y, p.x, p.y], door));
ok(crosses, "detours through the doorway are caught even when start and end are on the same side");
// walking past, not through
path = movementPath(tok, { origin: { x: 300, y: 650 }, destination: { x: 700, y: 650 }, passed: { waypoints: [{ x: 700, y: 650 }] } });
ok(!segmentsCross([path[0].x, path[0].y, path[1].x, path[1].y], door), "walking past the doorway is ignored");
// no getCenterPoint: fallback centre
path = movementPath({ width: 2, height: 2 }, { origin: { x: 0, y: 0 }, destination: { x: 100, y: 0 }, passed: { waypoints: [] } });
ok(path[0].x === 100 && path[0].y === 100 && path[1].x === 200, "fallback centre for large tokens");
// the part/close curve
const curve = [0, 0.25, 0.5, 0.75, 1].map(t => (0.5 * Math.sin(Math.PI * t)).toFixed(2));
console.log("openness over the brush:", curve.join(" -> "));
console.log(fail ? `${fail} failed` : "all passed"); process.exitCode = fail ? 1 : 0;
