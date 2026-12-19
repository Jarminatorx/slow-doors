import fs from "fs";
const src = fs.readFileSync(new URL("../../../slow-doors.js", import.meta.url), "utf8");
const grab = name => { const i = src.indexOf(`\nfunction ${name}(`) + 1; return src.slice(i, src.indexOf("\n}\n", i) + 2); };
const CURTAIN_GATHER = 0.8, CURTAIN_PLEAT_PX = 40;
eval(["foldDepth","curtainGather","curtainFolds","barSegments"].map(grab).join("\n") + "\nglobalThis.T={curtainFolds,barSegments};");
const { curtainFolds, barSegments } = T; let fail = 0; const ok = (c, m) => { if (!c) { console.log("FAIL", m); fail++; } };
const L = s => s.reduce((a, [x1,y1,x2,y2]) => a + Math.hypot(x2-x1, y2-y1), 0);
const segs = f => f.map(x => x.segment);
const c = [0, 0, 400, 0];
for (const o of [0, 0.5, 1]) {
  const f = curtainFolds(c, o, false, false), xs = segs(f).flatMap(s => [s[0], s[2]]);
  ok(Math.abs(L(segs(f)) - 400) < 0.5 && f[0].segment[0] === 0 && Math.abs(Math.max(...xs) - 400*(1-0.8*o)) < 1e-6, `single at ${o}`);
  // windows cover the whole doorway, in order, proportional to fabric
  ok(Math.abs(f[0].window[0]) < 1e-9 && Math.abs(f.at(-1).window[1] - 1) < 1e-6, `single windows span doorway at ${o}`);
}
// reversed double: gathers to the middle
const rd = curtainFolds(c, 1, true, true), rx = segs(rd).flatMap(s => [s[0], s[2]]);
console.log(`reversed double, open: fabric between x=${Math.min(...rx).toFixed(0)} and ${Math.max(...rx).toFixed(0)} (doorway 0..400)`);
ok(Math.min(...rx) >= 160 - 1e-6 && Math.max(...rx) <= 240 + 1e-6, "reversed double bunches in the middle");
ok(Math.abs(L(segs(rd)) - 400) < 0.5, "reversed double keeps fabric");
const rdc = curtainFolds(c, 0, true, true);
ok(rdc.length === 2 && Math.abs(L(segs(rdc)) - 400) < 1e-6, "reversed double closed: two flat halves filling the doorway");
ok(rdc.every(f => Math.min(...f.window) >= 0 && Math.max(...f.window) <= 1) && rdc.map(f => f.window.join()).sort().join("|") === "0.5,0|0.5,1", "reversed double windows");
// ordinary double: gathers at both ends
const d = segs(curtainFolds(c, 1, true, false)).flatMap(s => [s[0], s[2]]);
ok(d.every(x => x <= 40 + 1e-6 || x >= 360 - 1e-6), "double gathers at both ends");
// bars as fabric gaps: closed curtain with bars = the bar layout exactly
const bars = [[0, 0.1], [0.3, 0.4], [0.6, 0.7], [0.9, 1]];
const flatBars = curtainFolds(c, 0, true, true).flatMap(f => barSegments(f, bars));
ok(Math.abs(L(flatBars) - 160) < 1e-6, "closed curtain with bars shows exactly the bars (both halves, reversed windows)");
// folded: fabric in bars stays 40% of the fabric
for (const [dbl, rev] of [[false,false],[false,true],[true,false],[true,true]]) {
  const got = L(curtainFolds(c, 0.7, dbl, rev).flatMap(f => barSegments(f, bars)));
  ok(Math.abs(got - 160) < 1e-6, `bars keep 40% of the fabric while folded (double=${dbl}, reversed=${rev}): ${got.toFixed(2)}`);
}
console.log(fail ? `${fail} failed` : "all passed"); process.exitCode = fail ? 1 : 0;
