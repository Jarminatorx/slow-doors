import fs from "fs";
const src = fs.readFileSync(new URL("../../../slow-doors.js", import.meta.url), "utf8");
const grab = name => { const i = src.indexOf(`\nfunction ${name}(`) + 1; return src.slice(i, src.indexOf("\n}\n", i) + 2); };
const RANDOMNESS_SPREAD = 2.5, MAX_SHADOW_SPREAD = 5, MIN_VISIBLE_BAR_PX = 3;
eval(["seededRandom","minBarPx","barLayout","calculateLeafCoords","doorLeaves","barSegments","segmentLength"].map(grab).join("\n") + "\nglobalThis.T={barLayout,doorLeaves,barSegments,segmentLength};");
const { barLayout, doorLeaves, barSegments, segmentLength } = T;
let fail = 0; const ok = (c, m) => { if (!c) { console.log("FAIL", m); fail++; } };
const px = (b, L) => { const bars=[], gaps=[]; let prev=null; for (const [a,z] of b){ if(prev!==null) gaps.push((a-prev)*L); bars.push((z-a)*L); prev=z;} return {bars,gaps}; };
const L = 1000, e = 3;

// Bar Width runs from the thinnest visible bar to the widest that keeps gaps open, steadily
for (const [n, L2] of [[12, 200], [7, 200], [10, 1000], [4, 100]]) {
  const widths = [0.05, 0.25, 0.5, 0.75, 0.95].map(r => px(barLayout("d", n, r, 0, 0, L2, e), L2));
  const bar = widths.map(w => w.bars[0]);
  console.log(`${n} bars, ${L2}px: bar ${bar.map(b => b.toFixed(1)).join(" -> ")}px, narrowest gap at 95%: ${Math.min(...widths[4].gaps).toFixed(1)}px`);
  ok(Math.abs(bar[0] - 3) < 1e-6, `${n}/${L2}: 5% = thinnest visible bar`);
  ok(Math.abs(Math.min(...widths[4].gaps) - (2*e+1)) < 1e-6, `${n}/${L2}: 95% = gaps at their minimum`);
  ok(bar.every((b, k) => k === 0 || b > bar[k-1]), `${n}/${L2}: every step changes the bars`);
}
// sums and ends
const lay = barLayout("d", 10, 0.3, 1, 42, L, e);
ok(lay[0][0] === 0 && lay.at(-1)[1] === 1, "spans doorway");
const P = px(lay, L);
ok(P.bars.every(b => b >= 3 - 1e-9) && P.gaps.every(g => g >= 2*e + 1 - 1e-9), "minimums hold with randomness");
// seed
ok(JSON.stringify(barLayout("d",10,0.3,1,42,L,e)) === JSON.stringify(lay), "same seed same layout");
ok(JSON.stringify(barLayout("d",10,0.3,1,43,L,e)) !== JSON.stringify(lay), "new seed new layout");
ok(JSON.stringify(barLayout("d",10,0.5,0,7,L,e)) === JSON.stringify(barLayout("d",10,0.5,0,8,L,e)), "seed irrelevant at randomness 0");
// short door capping
const short = barLayout("d", 20, 0.5, 0, 0, 60, 3); // minGap 7 + bar 3 => fits floor(67/10)=6
ok(short.length === 6, `short door capped (${short.length})`);
ok(barLayout("d", 5, 0.5, 0, 0, 12, 3).length === 0, "too short -> solid");
// geometry still attaches (swing/slide/double)
const c=[0,0,100,0], cfg=(t,d)=>({strength:1,direction:1,animType:t,isDoubleDoor:d});
const b = barLayout("d", 5, 0.5, 0, 0, 100, 1);
const tot = b.reduce((s,[a,z])=>s+(z-a)*100,0);
for (const [t,d] of [["swing",false],["slide",false],["swing",true],["slide",true],["swivel",true]]) {
  const len = doorLeaves(c,1,0,cfg(t,d)).flatMap(l=>barSegments(l,b)).reduce((s,g)=>s+segmentLength(g),0);
  ok(Math.abs(len-tot)<1e-6, `${t} double=${d} closed`);
}
console.log(fail ? `${fail} failed` : "all passed");
process.exitCode = fail ? 1 : 0;
