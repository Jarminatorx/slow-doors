// compat/wall-profile.js: heights come only through Wall Profile's api, asked
// for at each call; without it, walls are full height and nothing has an eye.
let fail = 0; const ok = (c, m) => { if (!c) { console.log("FAIL", m); fail++; } };
const mods = new Map();
globalThis.game = { modules: { get: id => mods.get(id) } };
globalThis.canvas = { scene: {}, grid: { distance: 5 } };
const wp = await import("../../../compat/wall-profile.js");
const wall = { id: "w" };
const token = (eye, elevation = 0) => ({ eye, document: { documentName: "Token", elevation } });
const sweep = (object, type = "sight") => ({ config: { type, source: { object } } });

ok(wp.isActive() === false && wp.heightsApply() === false, "no Wall Profile: no heights (Foundry's walls block at every height)");
ok(wp.getWallBounds(wall).bottom === -Infinity && wp.getWallBounds(wall).top === Infinity, "no Wall Profile: full height");
ok(JSON.stringify(wp.wallBoundsData(0, 10)) === "{}", "no Wall Profile: nothing to save");
ok(wp.eyeOf(token(5.3)) === null && wp.sourceSpan(sweep(token(5.3))) === null && wp.floorAt({}) === null, "no Wall Profile: no eye, span or floor");
ok(wp.tokenHeight({ depth: 2 }) === 10 && wp.tokenHeight({}) === null, "no Wall Profile: a token's height from its depth, else none");
mods.set("wall-profile", { active: false, api: { heightsApply: () => true } });
ok(wp.heightsApply() === false, "installed but not active: no heights");

const asked = [];
let advancedVision = true;
const api = {
  heightsApply: scene => { asked.push(scene); return advancedVision; },
  getWallBounds: w => (w.id === "w" ? { bottom: 0, top: 12 } : { bottom: -Infinity, top: Infinity }),
  wallBoundsUpdate: (bottom, top) => ({ "flags.wall-profile.bottom": Number.isFinite(bottom) ? bottom : null, "flags.wall-profile.top": Number.isFinite(top) ? top : null }),
  eye: t => t.eye ?? t.document?.eye,
  sourceBounds: o => ({ bottom: o.document.elevation, top: o.document.rangeTop ?? o.document.elevation }),
  floorAt: ({ poly }) => poly.floor
};
mods.set("wall-profile", { active: true, api });
ok(wp.isActive() === true && wp.heightsApply() === true, "active, Advanced Vision on: heights");
advancedVision = false;
ok(wp.heightsApply() === false, "Advanced Vision off for the scene: no heights");
advancedVision = true;
const scene = {}; wp.heightsApply(scene);
ok(asked.at(-1) === scene, "a scene passed through");
ok(wp.getWallBounds(wall).bottom === 0 && wp.getWallBounds(wall).top === 12, "a wall's bounds: the api's");
ok(wp.getWallBounds({ id: "x" }).top === Infinity && wp.getWallBounds(null).bottom === -Infinity, "no limit, or no wall: full height");
const data = wp.wallBoundsData(2, Infinity);
ok(data["flags.wall-profile.bottom"] === 2 && data["flags.wall-profile.top"] === null, "saving bounds: the api's update data (no limit = null)");
ok(wp.touchesBounds({ flags: { "wall-profile": { top: 9 } } }) && wp.touchesBounds({ "flags.wall-profile.bottom": 1 }), "a change to the bounds is seen, nested or flat");
ok(!wp.touchesBounds({ flags: { "slow-doors": { name: "x" } } }) && !wp.touchesBounds(null), "other changes leave the bounds alone");

// The span Wall Profile tests a sweep with: a token's eye (feet to eye when it moves), a light's range.
ok(JSON.stringify(wp.sourceSpan(sweep(token(5.3)))) === JSON.stringify({ b: 5.3, t: 5.3 }), "a token's sight: b = t = its eye");
ok(JSON.stringify(wp.sourceSpan(sweep(token(15.3, 10), "move"))) === JSON.stringify({ b: 10, t: 15.3 }), "a token's move: its feet to its eye");
ok(JSON.stringify(wp.sourceSpan(sweep({ document: { elevation: 10, rangeTop: 30 } }))) === JSON.stringify({ b: 10, t: 30 }), "a light: its elevation to its Range top");
ok(wp.sourceSpan({ origin: {} }) === null, "no object: no span");
{
  const poly = sweep({ document: { elevation: 10, rangeTop: 30 } });
  const sweepSpan = globalThis.game.modules.get("wall-profile").api.sweepSpan;
  globalThis.game.modules.get("wall-profile").api.sweepSpan = p => (p === poly ? { b: 7, t: 7 } : null);
  ok(JSON.stringify(wp.sourceSpan(poly)) === JSON.stringify({ b: 7, t: 7 }), "the span Wall Profile recorded for the sweep wins");
  globalThis.game.modules.get("wall-profile").api.sweepSpan = sweepSpan;
}
ok(wp.sourceSpan(sweep(token(undefined))) === null, "a token with no eye: no span");
const s = { b: 5.3, t: 5.3 };
ok(wp.blocksSpan(s, 0.5, 57) === true && wp.blocksSpan(s, 0, 0.5) === false, "blocks when the eye is within the band (b >= bottom && t <= top)");
ok(wp.eyeOf(token(5.3)) === 5.3 && wp.eyeOf({ document: { eye: 7 } }) === 7 && wp.eyeOf(null) === null, "a token's eye: the api's, from a Token or its document");
ok(wp.floorAt({ floor: 3 }) === 3 && wp.floorAt({}) === null, "the floor: the api's, or none");
ok(wp.tokenHeight({ eye: 17, elevation: 10, depth: 2 }) === 7, "a token's height: its eye above its feet");
ok(wp.tokenHeight({ elevation: 10, depth: 2 }) === 10, "no eye: its depth");

// The wall window: Wall Profile's section is found by its update data's field names.
const box = name => ({ closest: sel => (sel === "fieldset" ? { name } : null) });
const root = { querySelector: sel => (sel.includes('input[name="flags.wall-profile.top"]') ? box("theirs") : null) };
ok(wp.configSection(root)?.name === "theirs", "Wall Profile's fieldset, by its boxes");
ok(wp.configSection(null) === null, "no window: none");

// Asked for at each call: a broken or missing function falls back.
api.getWallBounds = () => { throw new Error("boom"); };
ok(wp.getWallBounds(wall).top === Infinity, "an error in the api: full height");
delete api.floorAt;
ok(wp.floorAt({ floor: 3 }) === null, "no floorAt: none");
mods.delete("wall-profile");
ok(wp.heightsApply() === false && wp.configSection(root) === null, "turned off later: no heights, no section");
console.log(fail ? `${fail} failed` : "all passed"); process.exitCode = fail ? 1 : 0;
