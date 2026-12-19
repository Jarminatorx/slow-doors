import fs from "fs";
const src = fs.readFileSync(new URL("../../../slow-doors.js", import.meta.url), "utf8");
const grab = name => { const i = src.indexOf(`\nfunction ${name}(`) + 1; return src.slice(i, src.indexOf("\n}\n", i) + 2); };
const lineOf = n => src.split("\n").find(l => l.startsWith(`const ${n} `)).replace(/^const (\w+) =/, "globalThis.$1 =");
eval(["REVOLVING_SEAL", "REVOLVING_DRUM_STEPS", "REVOLVING_DRUM_THICKNESS"].map(lineOf).join("\n"));
eval(src.split("\n").find(l => l.startsWith("const MIN_WINGS")).replace("const ", "globalThis.MIN_WINGS = 3, globalThis.MAX_WINGS = 6, globalThis.DEFAULT_WINGS = 4; //"));
eval(grab("revolvingShape") + "\nglobalThis.rs = revolvingShape;");
let fail = 0; const ok = (c, m) => { if (!c) { console.log("FAIL", m); fail++; } };
const cross = (ax, ay, bx, by, px, py) => (bx - ax) * (py - ay) - (by - ay) * (px - ax);
const hits = (p, q, s) => { const [a, b, c, d] = s; const d1 = cross(p[0], p[1], q[0], q[1], a, b), d2 = cross(p[0], p[1], q[0], q[1], c, d), d3 = cross(a, b, c, d, p[0], p[1]), d4 = cross(a, b, c, d, q[0], q[1]); return d1 * d2 <= 0 && d3 * d4 <= 0; };
const door = [0, 0, 200, 0]; // drum: centre (100,0), radius 100
for (const n of [3, 4, 5, 6]) {
  let leaks = 0, rays = 0;
  for (let turn = 0; turn <= 1.0001; turn += 0.05) {
    const segs = rs(door, n, turn).leaves.map(l => l.segment);
    // rays from one room (y < 0) to the other (y > 0): every straight line must hit a wing or the drum
    for (let i = 0; i < 40; i++) for (let j = 0; j < 40; j++) {
      const p = [-150 + i * 12.5, -160], q = [-150 + j * 12.5, 160];
      // only lines through the drum (others hit the real wall beside it, not modelled here)
      const t = (0 - p[1]) / (q[1] - p[1]), x = p[0] + t * (q[0] - p[0]);
      if (x <= 1 || x >= 199) continue;
      rays++;
      if (!segs.some(sg => hits(p, q, sg))) leaks++;
    }
  }
  ok(leaks === 0, `${n} wings: sealed at every point of the turn (${leaks}/${rays} lines got through)`);
  const sh = rs(door, n, 0);
  ok(sh.leaves.filter(l => !l.keepMove).length === n && sh.leaves.filter(l => l.keepMove).length === 12, `${n} wings + a 12-piece drum`);
  // resting poses match after a whole wing (open and closed look the same)
  const a = rs(door, n, 0).leaves.map(l => l.segment.map(v => v.toFixed(3)).join()).sort().join("|");
  const b = rs(door, n, 1).leaves.map(l => l.segment.map(v => v.toFixed(3)).join()).sort().join("|");
  ok(a === b, `${n} wings: one wing on looks the same`);
}
// drum touches the wall's ends
const drum = rs(door, 4, 0).leaves.filter(l => l.keepMove).map(l => l.segment);
const near = (pt, x, y) => Math.hypot(pt[0] - x, pt[1] - y) < 1e-6;
ok(drum.some(sg => near([sg[2], sg[3]], 200, 0) || near([sg[0], sg[1]], 200, 0)) || drum.some(sg => Math.abs(Math.hypot(sg[0] - 100, sg[1]) - 100) < 1e-6), "drum on the circle through the wall's ends");
console.log(fail ? `${fail} failed` : "all passed"); process.exitCode = fail ? 1 : 0;
