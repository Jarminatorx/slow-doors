import fs from "fs";
globalThis.AIRLOCK = "airlock"; globalThis.MIN_AIRLOCK_ARC = 10; globalThis.MAX_AIRLOCK_ARC = 180; globalThis.DEFAULT_AIRLOCK_ARC = 90;
const src = fs.readFileSync(new URL("../../../slow-doors.js", import.meta.url), "utf8");
const grab = name => { const i = src.indexOf(`\nfunction ${name}(`) + 1; if (i < 1) throw name; return src.slice(i, src.indexOf("\n}\n", i) + 2); };
const lineOf = n => src.split("\n").find(l => l.startsWith(`const ${n} `)).replace(/^const (\w+) =/, "globalThis.$1 =");
globalThis.MODULE_ID = "slow-doors";
globalThis.REVOLVING = "revolving"; globalThis.MIN_WINGS = 3; globalThis.MAX_WINGS = 6; globalThis.DEFAULT_WINGS = 4;
globalThis.DOOR_EVENTS = ["opening", "opened", "closing", "closed", "passThrough", "proximity", "blast"];
eval(["MAX_ECHO","MAX_BARS","DEFAULT_REVEAL_DISTANCE","MAX_REVEAL_DISTANCE","GRAPHIC_MODES","DEFAULT_BLAST_RADIUS","MAX_BLAST_RADIUS","DEFAULT_PROXIMITY_DISTANCE","MAX_PROXIMITY_DISTANCE","MAX_DOOR_HEIGHT","MIN_PIECE_SCALE","MAX_PIECE_SCALE","MAX_FRAGMENT_LIFT","MIN_FRAGMENT_DENSITY","MAX_FRAGMENT_DENSITY","DOOR_FULL","CURTAIN_GATHER","CURTAIN_PLEAT_PX"].map(lineOf).join("\n"));
globalThis.allDoorsDefault = true; globalThis.OVERHEAD_FADED_ALPHA = 0.25;
eval(["slowDoorOn","echoFlag","finiteFlag","fullFlag","unitFlag","doorFlags", "readDoorFlags","doorMacroList","louvreSlats","louvrePart","curtainGather","curtainFolds","foldDepth"].map(grab).join("\n") + "\nglobalThis.T={doorFlags,louvreSlats,curtainFolds,louvrePart};");
const { doorFlags, louvreSlats, curtainFolds, louvrePart } = T;
globalThis.LOUVRE_PART_FAR = 0.2;
let fail = 0; const ok = (c, m) => { if (!c) { console.log("FAIL", m); fail++; } };
const doc = fl => ({ getFlag: (m, k) => fl[k] });
// 1.47.2: Slow Doors for Every Door (world setting, on by default)
{
  const d = (fl, door = 1) => ({ door, getFlag: (m, k) => fl[k] });
  ok(doorFlags(d({})).enabled === true, "a door never ticked: on (every door)");
  ok(doorFlags(d({ enabled: false })).enabled === false && doorFlags(d({ enabled: true })).enabled === true, "its own tick wins");
  ok(doorFlags(d({}, 0)).enabled === false, "a plain wall isn't a door");
  globalThis.allDoorsDefault = false;
  ok(doorFlags(d({})).enabled === false && doorFlags(d({ enabled: true })).enabled === true, "setting off: only ticked doors (as before)");
  globalThis.allDoorsDefault = true;
}
// randomness: fragments fall back to bars, then separate
let f = doorFlags(doc({ barRandomness: 0.4, barSeed: 9 }));
ok(f.fragmentRandomness === 0 && f.fragmentSeed === 0, "fragments no longer fall back to bar values (1.47.42)");
f = doorFlags(doc({ barRandomness: 0.4, barSeed: 9, fragmentRandomness: 0, fragmentSeed: 0 }));
ok(f.fragmentRandomness === 0 && f.fragmentSeed === 0 && f.barSeed === 9, "fragment values of 0 are their own");
// echoes
ok(doorFlags(doc({})).closingEcho === 0 && doorFlags(doc({})).echo === null, "defaults: closing off, walk-through by type");
ok(doorFlags(doc({ closeEcho: true, echo: 3 })).closingEcho === 0, "old checkbox no longer read (1.47.42)");
ok(doorFlags(doc({ closingEcho: 2 })).closingEcho === 2, "Closing Echo read as itself");
ok(doorFlags(doc({ closeEcho: true, echo: 3, closingEcho: 0 })).closingEcho === 0, "new value wins");
ok(doorFlags(doc({ echo: 9, closingEcho: 6 })).echo === 6 && doorFlags(doc({ closingEcho: 6 })).closingEcho === 6, "up to 6");
// louvres
const c = [0, 0, 200, 0];
const ang = s => Math.atan2(s[3] - s[1], s[2] - s[0]);
const half = louvreSlats(c, 1, 10, false, false, 0.5);
ok(Math.abs(ang(half[0]) - Math.PI / 4) < 1e-9, "strength 0.5 turns them 45°");
{ const a = ang(louvreSlats(c, 1, 10, false, false, 1.5)[0]); ok(Math.abs(Math.abs(a) - Math.PI * 3 / 4) < 1e-9, `strength 1.5 spins past a quarter turn, to 135° (${(a * 180 / Math.PI).toFixed(0)})`); }
{ const part = f => (f < 0.3 ? 1 : 0.2); const sl = louvreSlats(c, part, 10, false, false, 1, 0.5); ok(Math.abs(ang(sl[0]) - Math.PI / 2) < 1e-9 && Math.abs(ang(sl[9]) + Math.PI * 0.1) < 1e-9, "per-slat openness"); }
const split = louvreSlats(c, 0.6, 10, false, false, 1, 0.27);
const signs = split.map(s => Math.sign(ang(s)));
ok(signs.slice(0, 3).every(v => v === signs[0]) && signs.slice(3).every(v => v === -signs[0]), "split at the crossing: 3 one way, 7 the other");
// curtains
const span = (o, st) => { const fo = curtainFolds(c, o, false, false, false, st); const xs = fo.flatMap(p => [p.segment[0], p.segment[2]]); return Math.max(...xs) - Math.min(...xs); };
ok(Math.abs(span(1, 1) - 40) < 1, `strength 1: bunches to 20% (${span(1, 1).toFixed(1)})`);
ok(Math.abs(span(1, 0.5) - 80) < 1, `strength 0.5: 40% (${span(1, 0.5).toFixed(1)})`);
ok(Math.abs(span(1, 2) - 20) < 1, `strength 2: 10% (${span(1, 2).toFixed(1)})`);
ok(Math.abs(span(1, 10) - 10) < 1, `never tighter than 5% (${span(1, 10).toFixed(1)})`);
ok(louvrePart(0, 35, 200) === 1 && louvrePart(20, 35, 200) === 1 && Math.abs(louvrePart(200, 35, 200) - 0.2) < 1e-9, "louvres part: full at the token, 20% far off");
console.log(fail ? `${fail} failed` : "all passed"); process.exitCode = fail ? 1 : 0;
