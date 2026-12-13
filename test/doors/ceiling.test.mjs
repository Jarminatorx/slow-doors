// 1.47.40: ceilings that hold tokens (Ring Roof, Ceiling Holds Tokens).
import fs from "fs";
const src = fs.readFileSync(new URL("../../slow-doors.js", import.meta.url), "utf8");
const grab = name => { const i = src.indexOf(`\nfunction ${name}(`) + 1; if (i < 1) throw new Error(`no function ${name}`); return src.slice(i, src.indexOf("\n}\n", i) + 2); };
const MODULE_ID = "slow-doors", PIECE_BOUNDS = "slowDoorsPieceBounds", SCIFI = "scifi", AIRLOCK = "airlock", REVOLVING = "revolving";
const CEILING_TYPES = [AIRLOCK, REVOLVING], CEILING_GAP_SHARE = 0.02;
const WAYPOINT_KEYS = ["x", "y", "elevation", "width", "height", "shape", "action", "snapped", "explicit", "checkpoint"];
const placedEdges = new Map();
const wallHeightCompat = { tokenHeight: d => (d?.depth ? d.depth * 5 : null) };
let FLAGS = {}, TYPE = "scifi", BAND = { top: 10 };
const slowDoorOn = () => true, doorFlags = () => FLAGS, doorAnimation = () => ({ animType: TYPE }), doorBand = () => BAND;
const doorRoof = (doc, c, type, band) => ({ polygon: [[0, -100], [200, -100], [200, 0], [0, 0]], top: band.top });
const warnings = [], moves = [];
globalThis.ui = { notifications: { warn: m => warnings.push(m) }, controls: { controls: { tokens: { tools: { unconstrainedMovement: { active: false } } } } } };
globalThis.game = { user: { isGM: false }, i18n: { format: (k, d) => `${k}:${d.name}` } };
const edgesMap = new Map();
globalThis.canvas = { scene: null, edges: edgesMap, grid: { distance: 5, size: 100 }, dimensions: { size: 100 } };
globalThis.setTimeout = f => f();
eval(["pointInPolygon", "ringFootprint", "heldCeilings", "tokenCenterAt", "ceilingStop", "movesUnconstrained", "ceilingPath", "onPreMoveToken"].map(grab).join("\n")
  + "\nglobalThis.C = { pointInPolygon, ringFootprint, heldCeilings, ceilingStop, movesUnconstrained, ceilingPath, onPreMoveToken };");
let fail = 0; const ok = (c, m) => { if (!c) { console.log("FAIL", m); fail++; } };

// A door 0..200 on y=0; a ring of 8 edges round its middle (100, 0), radius 150, top 10 ft.
const door = { id: "d1", door: 1, c: [0, 0, 200, 0] };
const ringEdges = [];
for (let k = 0; k < 8; k++) {
  const a0 = (k / 8) * 2 * Math.PI, a1 = ((k + 0.7) / 8) * 2 * Math.PI;
  const e = { id: `slow-doors-d1-ring${k}`, a: { x: 100 + 150 * Math.cos(a0), y: 150 * Math.sin(a0) }, b: { x: 100 + 150 * Math.cos(a1), y: 150 * Math.sin(a1) }, [PIECE_BOUNDS]: { bottom: -Infinity, top: 10 } };
  ringEdges.push(e); edgesMap.set(e.id, e);
}
const fp = C.ringFootprint(door, ringEdges);
ok(fp && fp.top === 10 && C.pointInPolygon(fp.polygon, 100, 0) && !C.pointInPolygon(fp.polygon, 100, 300), "ring footprint: the ring's inside, its top");
ok(C.ringFootprint(door, []) === null, "no ring standing: no footprint");
ok(C.ringFootprint(door, ringEdges.map(e => ({ ...e, [PIECE_BOUNDS]: { bottom: 0, top: Infinity } }))) === null, "a ring with no finite top: no ceiling (its sides reach any height)");

// heldCeilings: only with the flags on and the ring placed.
const scene = { walls: [door] };
FLAGS = { fragmentRing: true, ringRoof: false };
ok(C.heldCeilings(scene).length === 0, "Ring Roof off: none");
FLAGS = { fragmentRing: true, ringRoof: true };
ok(C.heldCeilings(scene).length === 0, "Ring Roof on but the ring not landed (no ring edges placed): none");
placedEdges.set("d1", ringEdges.map(e => e.id));
const held = C.heldCeilings(scene);
ok(held.length === 1 && held[0].top === 10, "landed ring with Ring Roof: one ceiling at the ring's top");
TYPE = "airlock"; FLAGS = { ceiling: true, ceilingHolds: true };
ok(C.heldCeilings(scene).length === 1 && C.heldCeilings(scene)[0].top === 10, "Airlock with Ceiling and Ceiling Holds Tokens: one ceiling at Door Top");
FLAGS = { ceiling: true, ceilingHolds: false };
ok(C.heldCeilings(scene).length === 0, "Ceiling without Ceiling Holds Tokens: none");
BAND = { top: Infinity }; FLAGS = { ceiling: true, ceilingHolds: true };
ok(C.heldCeilings(scene).length === 0, "no finite Door Top: none");
TYPE = "scifi"; FLAGS = { fragmentRing: true, ringRoof: true }; BAND = { top: 10 };

// ceilingStop: a 1x1 token (top-left = centre - 50).
const tok = { width: 1, height: 1, name: "Ogre" };
const at = (cx, cy, elevation) => ({ x: cx - 50, y: cy - 50, elevation });
const ceilings = C.heldCeilings(scene);
const gap = 0.1;
let s = C.ceilingStop(tok, [at(100, 0, 0), at(100, 0, 20)], ceilings, gap);
ok(s && s.index === 1 && Math.abs(s.waypoint.elevation - 9.9) < 1e-9 && s.waypoint.x === 50, "rising out of the ring: stopped just under the roof, in place");
s = C.ceilingStop(tok, [at(100, 0, 20), at(100, 0, 0)], ceilings, gap);
ok(s && s.waypoint.elevation === 10, "dropping in from above: lands on the roof");
ok(C.ceilingStop(tok, [at(100, 0, 0), at(100, 0, 8)], ceilings, gap) === null, "rising under the roof: free");
ok(C.ceilingStop(tok, [at(100, 400, 0), at(100, 400, 30)], ceilings, gap) === null, "outside the ring: free");
ok(C.ceilingStop(tok, [at(100, 0, 9.9), at(100, 0, 10)], ceilings, gap)?.waypoint.elevation === 9.9, "already at the roof, pushing up: held there");
// 1.47.41: by the token's height (Jarminator: a 5 ft token under an 8 ft roof rises 3 ft).
s = C.ceilingStop(tok, [at(100, 0, 0), at(100, 0, 20)], ceilings, gap, 5);
ok(s && s.waypoint.elevation === 5, "5 ft token under a 10 ft roof: its feet stop at 5 ft (head at the roof)");
ok(C.ceilingStop(tok, [at(100, 0, 0), at(100, 0, 5)], ceilings, gap, 5) === null, "rising until the head touches: free");
ok(C.ceilingStop(tok, [at(100, 0, 0), at(100, 0, 4)], ceilings, gap, 5) === null, "rising with the head under it: free");
s = C.ceilingStop(tok, [at(100, 0, 6), at(100, 0, 8)], ceilings, gap, 5);
ok(s && s.waypoint.elevation === 6, "head already past the roof: doesn't rise");
s = C.ceilingStop(tok, [at(100, 0, 20), at(100, 0, 0)], ceilings, gap, 5);
ok(s && s.waypoint.elevation === 10, "coming down: still lands on the roof");
ok(C.ceilingStop(tok, [at(100, 0, 0), at(100, 0, 3)], ceilings, gap, 12) !== null, "a token taller than the room can't rise at all");
ok(C.ceilingStop(tok, [at(100, 0, 10), at(300, 0, 10)], ceilings, gap) === null, "walking on the roof: no ceiling crossed (its sides are the ring's)");
s = C.ceilingStop(tok, [at(100, 0, 0), at(100, 0, 5), at(100, 0, 30), at(100, 300, 30)], ceilings, gap);
ok(s && s.index === 2, "several waypoints: cut at the segment that crosses");

// onPreMoveToken: warns, refuses, moves to the stop; ghost lets the GM through.
const tokenDoc = { ...tok, depth: 1, x: 50, y: -50, elevation: 0, move: (wps, o) => { moves.push({ wps, o }); return Promise.resolve(); } };
const movement = { origin: at(100, 0, 0), passed: { waypoints: [at(100, 0, 20)] }, pending: { waypoints: [] }, method: "dragging" };
canvas.scene = scene;
ok(C.onPreMoveToken(tokenDoc, movement) === false && warnings.length === 1 && warnings[0] === "SLOWDOORS.CeilingStop:Ogre", "a player rising out: refused with a warning");
ok(moves.length === 1 && moves[0].wps.at(-1).elevation === 5 && moves[0].o.method === "dragging", "then moved until its head (depth 1 = 5 ft) meets the 10 ft roof");
game.user.isGM = true;
ok(C.onPreMoveToken(tokenDoc, movement) === false, "the GM is held too");
ui.controls.controls.tokens.tools.unconstrainedMovement.active = true;
ok(C.onPreMoveToken(tokenDoc, movement) === undefined, "the GM with unconstrained movement (ghost) passes");
ok(C.movesUnconstrained({ constrainOptions: { ignoreWalls: true } }), "an unconstrained movement passes");
game.user.isGM = false;
ok(!C.movesUnconstrained({}), "a player's tool state doesn't count");
ui.controls.controls.tokens.tools.unconstrainedMovement.active = false;
moves.length = 0; warnings.length = 0;
ok(C.onPreMoveToken({ ...tokenDoc, depth: undefined, elevation: 9.9 }, { origin: at(100, 0, 9.9), passed: { waypoints: [at(100, 0, 15)] } }) === false && moves.length === 0 && warnings.length === 1, "already at the roof: refused, nothing to move");
ok(C.onPreMoveToken(tokenDoc, { origin: at(100, 0, 0), passed: { waypoints: [at(100, 0, 4)] } }) === undefined, "a 5 ft token rising to 4 ft under a 10 ft roof: allowed");
console.log(fail ? `${fail} failed` : "all passed"); process.exitCode = fail ? 1 : 0;
