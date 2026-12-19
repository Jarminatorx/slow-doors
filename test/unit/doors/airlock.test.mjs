// Airlock: a curved shell that turns along its own circle into the wall.
import fs from "fs";
const src = fs.readFileSync(new URL("../../../slow-doors.js", import.meta.url), "utf8");
const grab = name => { const i = src.indexOf(`\nfunction ${name}(`) + 1; return src.slice(i, src.indexOf("\n}\n", i) + 2); };
const line = name => src.split("\n").find(l => l.startsWith(`const ${name} =`) || l.startsWith(`const MIN_${name}`));
eval([line("AIRLOCK_PIECE_DEG"), line("AIRLOCK_MIN_PIECES"), line("AIRLOCK_ARC"), ...["airlockArcGeometry", "airlockPieceCount", "airlockShape"].map(grab)].join("\n")
  + "\nglobalThis.T = { airlockShape, airlockArcGeometry, airlockPieceCount };");
const { airlockShape, airlockArcGeometry, airlockPieceCount } = T;
let fail = 0; const ok = (c, m) => { if (!c) { console.log("FAIL", m); fail++; } };
const near = (a, b, e = 0.5) => Math.hypot(a[0] - b[0], a[1] - b[1]) <= e;

for (const door of [[0, 0, 200, 0], [100, 300, 260, 180]]) {
  const [x1, y1, x2, y2] = door, L = Math.hypot(x2 - x1, y2 - y1), mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
  const nx = -(y2 - y1) / L, ny = (x2 - x1) / L;
  for (const arc of [10, 90, 180, 270, 300]) for (const flip of [false, true]) {
    const tag = `door ${door} arc ${arc}${flip ? " flipped" : ""}`;
    const g = airlockArcGeometry(door, arc, flip);
    const onCircle = p => Math.abs(Math.hypot(p[0] - g.cx, p[1] - g.cy) - g.R) < 0.01;
    // Closed: one chain of chords from the c[0] end to the c[2] end, bulging the right way by the sagitta.
    const closed = airlockShape(door, 0, arc, flip, false, 1);
    const pts = closed.leaves.flatMap(l => [[l.segment[0], l.segment[1]], [l.segment[2], l.segment[3]]]);
    ok(near(pts[0], [x1, y1]) && near(pts[pts.length - 1], [x2, y2]), `${tag}: closed shell runs end to end`);
    ok(closed.leaves.every((l, i) => i === 0 || near([closed.leaves[i - 1].segment[2], closed.leaves[i - 1].segment[3]], [l.segment[0], l.segment[1]], 0.01)), `${tag}: no gaps`);
    ok(pts.every(onCircle), `${tag}: on the circle`);
    const sag = Math.max(...pts.map(p => (p[0] - mx) * nx + (p[1] - my) * ny) .map(v => (flip ? -v : v)));
    const want = g.R * (1 - Math.cos(g.theta / 2));
    ok(Math.abs(sag - want) < want * 0.03 + 0.5, `${tag}: bulges ${sag.toFixed(1)}px (want ${want.toFixed(1)}) to the ${flip ? "other" : "chosen"} side`);
    const count = airlockPieceCount(arc, false);
    ok(closed.images.pieces.length === count, `${tag}: ${count} pieces`);
    // Every frame keeps the same number of pieces (sprites reused), and nothing leaves the doorway's arc.
    const doorway = u => g.point(u);
    for (const [dir, dbl] of [[1, false], [-1, false], [1, true]]) {
      for (let o = 0; o <= 1.0001; o += 0.1) {
        const s = airlockShape(door, o, arc, flip, dbl, dir);
        ok(s.images.pieces.length === airlockPieceCount(arc, dbl), `${tag} o=${o.toFixed(1)}: steady piece count`);
        ok(s.leaves.every(l => onCircle(l.segment.slice(0, 2)) && onCircle(l.segment.slice(2))), `${tag} o=${o.toFixed(1)}: on the circle`);
      }
      const half = airlockShape(door, 0.5, arc, flip, dbl, dir);
      const ends = half.leaves.flatMap(l => [l.segment.slice(0, 2), l.segment.slice(2)]);
      if (dbl) ok(!ends.some(p => near(p, doorway(0.5), 2)) && ends.some(p => near(p, [x1, y1])) && ends.some(p => near(p, [x2, y2])), `${tag}: double door splits in the middle, halves stay at the ends`);
      else if (dir > 0) ok(near(ends[0], doorway(0.5)) && near(ends[ends.length - 1], [x2, y2]) && !ends.some(p => near(p, [x1, y1], 2)), `${tag}: single, Open Direction +: clears from the c[0] end, shell into the c[2] wall`);
      else ok(near(ends[0], [x1, y1]) && near(ends[ends.length - 1], doorway(0.5)), `${tag}: single, Open Direction -: the other way`);
      ok(airlockShape(door, 1, arc, flip, dbl, dir).leaves.length === 0, `${tag}: fully open, nothing in the doorway`);
    }
  }
}
// Nearly open: the last sliver is still blocked by pieces long enough to count (1px+).
for (const dbl of [false, true]) {
  const s = airlockShape([0, 0, 200, 0], 0.97, 90, false, dbl, 1);
  ok(s.leaves.length > 0 && s.leaves.every(l => Math.hypot(l.segment[2] - l.segment[0], l.segment[3] - l.segment[1]) >= 1), `${dbl ? "double" : "single"} at 97% open: the sliver still blocks`);
}
console.log(fail ? `${fail} failed` : "all passed"); process.exitCode = fail ? 1 : 0;
