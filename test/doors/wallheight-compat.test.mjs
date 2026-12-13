// 1.44.8: height-aware sight follows Wall Height's own rule, only where it applies
// (Wall Height active, the scene's Advanced Vision on). Checked against Wall Height 4.1.2.
let fail = 0; const ok = (c, m) => { if (!c) { console.log("FAIL", m); fail++; } };
const mods = new Map();
globalThis.game = { modules: { get: id => mods.get(id) } };
globalThis.canvas = { scene: { flags: {} } };
const wh = await import("../../compat/wall-height.js");
ok(wh.heightsApply() === false, "Wall Height not active: no heights (Foundry's walls block at every height)");
mods.set("wall-height", { active: true });
ok(wh.heightsApply() === true, "active, Advanced Vision unset: on (its default)");
canvas.scene.flags["wall-height"] = { advancedVision: false };
ok(wh.heightsApply() === false, "Advanced Vision off for the scene: no heights");
canvas.scene.flags["wall-height"] = { advancedVision: true };
// The span Wall Height set on the sweep's object (token: b = t = losHeight).
const sweep = object => ({ config: { source: { object } } });
ok(JSON.stringify(wh.sourceSpan(sweep({ b: 5.3, t: 5.3 }))) === JSON.stringify({ b: 5.3, t: 5.3 }), "a token's span: Wall Height's b / t");
ok(wh.sourceSpan(sweep({ document: { elevation: 10 } })).b === 10, "nothing set: its elevation, as Wall Height falls back");
ok(wh.sourceSpan({ origin: {} }) === null, "no object: no span (Wall Height leaves such sweeps alone)");
const s = { b: 5.3, t: 5.3 };
ok(wh.blocksSpan(s, 0.5, 57) === true && wh.blocksSpan(s, 0, 0.5) === false, "blocks when the eye is within the band (Wall Height: b >= bottom && t <= top)");
ok(wh.eyeOf({ losHeight: 5.3 }) === 5.3 && wh.eyeOf({}) === null, "a token's eye: its losHeight, or none");
console.log(fail ? `${fail} failed` : "all passed"); process.exitCode = fail ? 1 : 0;
