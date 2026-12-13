// 1.44: Door Bottom / Door Top, Piece Scale, Height Scatter, Airlock Ceiling.
import fs from "fs";
let src = fs.readFileSync(new URL("../../slow-doors.js", import.meta.url), "utf8").replace(/^import .*$/gm, "").replace("installWallConfigUI(", "(()=>{})(");
let now = 0; globalThis.performance = { now: () => now };
const tickers = new Set();
class Edge { constructor(a, b, o) { Object.assign(this, o); this.a = a; this.b = b; } }
const edges = new Map();
class Container { constructor() { this.children = []; this.parent = null; this.destroyed = false; }
  addChild(c) { c.parent?.removeChild?.(c); this.children.push(c); c.parent = this; return c; }
  removeChild(c) { this.children = this.children.filter(x => x !== c); c.parent = null; }
  destroy() { this.destroyed = true; for (const c of this.children) c.destroyed = true; } }
class Sprite extends Container { constructor(t) { super(); this.texture = t; this.visible = true; this.scale = { x: 1, y: 1 }; this.anchor = { set() {} }; this.position = { set: (x, y) => { this.x = x; this.y = y; } }; } }
class Texture { constructor(base, frame) { this.baseTexture = base; this.frame = frame; } updateUvs() { this.uvs = (this.uvs ?? 0) + 1; } destroy() { this.gone = true; } }
globalThis.PIXI = { Graphics: class extends Container { constructor() { super(); this.visible = true; this.destroyed = false; } clear() { this.poly = null; } lineStyle() {} beginFill() {} endFill() {} drawPolygon(p) { this.poly = p; } destroy() { this.destroyed = true; } }, Point: class { constructor(x, y) { this.x = x; this.y = y; } }, UPDATE_PRIORITY: { HIGH: 25 }, Container, Sprite, Texture, Rectangle: class { constructor(x, y, w, h) { Object.assign(this, { x, y, width: w, height: h }); } } };
globalThis.CONST = { EDGE_SENSE_TYPES: { NONE: 0, NORMAL: 20 }, WALL_DOOR_STATES: { CLOSED: 0, OPEN: 1 }, WALL_DOOR_TYPES: { NONE: 0, DOOR: 1, SECRET: 2 } };
globalThis.CONFIG = { Wall: { animationTypes: { slide: {}, ascend: {}, swivel: {} } } }; globalThis.foundry = { canvas: { groups: { PrimaryCanvasGroup: { SORT_LAYERS: { TOKENS: 700, WEATHER: 1000 } } } } };
const hooks = {}; globalThis.firedEvents = []; globalThis.Hooks = { on: (n, f) => (hooks[n] ??= []).push(f), once: (n, f) => (hooks[n] ??= []).push(f), callAll: (n, ...a) => firedEvents.push(n) };
globalThis.game = { settings: { settings: new Map(), get: (_, k) => k === "quality" ? (globalThis.QUALITY ?? "high") : false, register() {} }, modules: new Map([["slow-doors", {}], ["penumbra", { active: true }]]), user: { isGM: false }, i18n: { localize: k => k } };
const flags = { enabled: true, lockout: true };
const primary = new Container();
const base = { valid: true };
const mesh = new Container(); mesh.texture = { baseTexture: base, frame: { x: 0, y: 0, width: 400, height: 300 } }; mesh.scale = { x: 0.5, y: 0.1 }; mesh.renderable = true; mesh.elevation = 0; mesh.sort = 5;
primary.addChild(mesh);
const wallDoc = { id: "door1", c: [0, 0, 200, 0], ds: 0, door: 1, dir: 0, threshold: {}, move: 20, sight: 20, light: 20, sound: 20,
  animation: { type: "louvres", duration: 1000, strength: 1, direction: 1 }, getFlag: (_, k) => flags[k], flags: {} };
wallDoc.object = { document: wallDoc, edge: new Edge({ x: 0, y: 0 }, { x: 200, y: 0 }, { id: "door1", move: 20, sight: 20, light: 20, sound: 20 }), doorControl: { icon: { tint: 0xffffff } }, doorMeshes: [mesh] };
wallDoc.parent = { walls: new Map([["door1", wallDoc]]) };
edges.set("door1", wallDoc.object.edge);
globalThis.canvas = { ready: true, edges, primary, get scene() { const p = globalThis.wallDoc?.parent ?? (typeof wallDoc !== "undefined" ? wallDoc.parent : null); if (p) { p.levels ??= []; return p; } return { levels: [] }; }, dimensions: { size: 100 },
  app: { ticker: { add: f => tickers.add(f), remove: f => tickers.delete(f), addOnce() {} } },
  perception: { update() {}, initialize() {}, applyRenderFlags() {} }, tokens: { placeables: [], controlled: [] },
  visibility: { tokenVision: true, testVisibility: () => true }, walls: { placeables: [], get: () => null } };
let WB = { bottom: -Infinity, top: Infinity }; const getWallBounds = () => ({ ...WB }), wallBoundsProvider = () => "flag";
const wallHeightCompat = { sourceEye: p => { const o = p?.config?.source?.object ?? p?.origin?.object ?? p?.object; const v = Number(o?.losHeight); if (Number.isFinite(v)) return v; const b = o?.b, t = o?.t; return Number.isFinite(t) ? t : Number.isFinite(b) ? b : null; }, heightsApply: () => globalThis.WALL_HEIGHT_ON !== false, sourceSpan: p => { const o = p?.config?.source?.object ?? p?.origin?.object ?? p?.object; if (!o) return null; const e = o.elevation ?? o.document?.elevation; return { b: o.b ?? e ?? -Infinity, t: o.t ?? e ?? Infinity }; }, blocksSpan: (s, b, t) => s.b >= b && s.t <= t, eyeOf: t => (Number.isFinite(Number(t?.losHeight)) ? Number(t.losHeight) : null) };
const libWrapperCompat = { register: () => true }; globalThis.perceptiveCompat = { isActive: () => false, touches: () => false, peek: () => null }; const penumbraCompat = { isActive: () => !!game.modules.get("penumbra")?.active, readsHeightBounds: () => !!game.modules.get("penumbra")?.active, wantsLightThrottle: () => false };
eval(src + "\nglobalThis.SD = { ringPartInRoom, leafThreshold, makeLeafEdge, animateDoorEdges, doorImages, restoreDoorPanels, api, hooks, revealEdgeInclusion, doorLightBlockers, doorBand, doorPanelShape, irisBlades, scifiShape, blastShape, placeDoorPanel, doorFlags, refreshRestPanel, revealIdentifyEdges, roofs, showRoofs, doorHeightUnits, doorLintels, passThroughShape, syncRoof };");
hooks.init.forEach(f => f());
const { animateDoorEdges, doorImages } = SD;
const step = ms => { now += ms; for (const f of [...tickers]) f(); };
let fail = 0, checks = 0; const ok = (c, m) => { checks++; if (!c) { console.log("FAIL", m); fail++; } };
canvas.walls = { placeables: [{ isDoor: true, id: "door1", document: wallDoc }], get: id => id === "door1" ? { document: wallDoc } : null };
canvas.scene.grid = { distance: 5 }; canvas.dimensions = { size: 100, distance: 5, distancePixels: 20 };
const lights = () => [...edges.values()].filter(e => e.slowDoorsLight);
const NONE = 0;

const coords = [0, 0, 200, 0];
// --- Door Bottom / Door Top: Auto, set, clamped to the wall
let band = SD.doorBand(wallDoc);
ok(band.bottom === 0 && band.top === 8, `auto band 0..8 on an unbounded wall (${band.bottom}..${band.top})`);
WB = { bottom: 2, top: 12 };
band = SD.doorBand(wallDoc);
ok(band.bottom === 2 && band.top === 10, `auto follows the wall's bottom: 2..10 (${band.bottom}..${band.top})`);
flags.doorBottom = 4; flags.doorTop = 30;
band = SD.doorBand(wallDoc);
ok(band.bottom === 4 && band.top === 12, `set values clamped to the wall's top (${band.bottom}..${band.top})`);
flags.doorBottom = -5; flags.doorTop = 1;
band = SD.doorBand(wallDoc);
ok(band.bottom === 2 && band.top === 2, `below the wall's bottom: clamped, top never under bottom (${band.bottom}..${band.top})`);
ok(SD.doorBand(wallDoc, { wallTop: 6, doorTop: 9, doorBottom: 3 }).top === 6, "unsaved slider values stand in");
delete flags.doorBottom; delete flags.doorTop;
flags.doorHeight = 7; ok(SD.doorBand(wallDoc).top === 9, "old Door Height still read: bottom + 7");
delete flags.doorHeight;
// --- the wall under a raised doorway still stops light (Penumbra)
WB = { bottom: 0, top: 12 }; flags.doorBottom = 3; flags.doorTop = 9;
let L = SD.doorLightBlockers(wallDoc, coords, "ascend", 1).sort((a, b) => a.bottom - b.bottom);
ok(L.length === 2 && L[0].bottom === 0 && L[0].top === 3 && L[1].bottom === 9 && L[1].top === 12, `ascend open: under 3 ft and over 9 ft (${JSON.stringify(L.map(l => [l.bottom, l.top]))})`);
wallDoc.animation = { type: "swing", duration: 1000, strength: 1, direction: 1 };
let shape = SD.doorPanelShape(wallDoc, coords, 0.5, 1, { animType: "swing", strength: 1, direction: 1, isDoubleDoor: false, duration: 1000 }, []);
ok(shape.doorLight?.bottom === 3 && shape.doorLight?.top === 9, "swing: the leaf stops light from Door Bottom to Door Top");
ok(shape.lights?.some(l => l.bottom === 0 && l.top === 3) && shape.lights?.some(l => l.bottom === 9 && l.top === 12), "and the wall below and above keeps stopping it");
delete flags.doorBottom; delete flags.doorTop; WB = { bottom: -Infinity, top: Infinity };
shape = SD.doorPanelShape(wallDoc, coords, 0.5, 1, { animType: "swing", strength: 1, direction: 1, isDoubleDoor: false, duration: 1000 }, []);
ok(!shape.lights?.some(l => l.top === 0), "no wall-below blocker on an unbounded wall at Auto");
// --- Piece Scale: Iris
const size = p => Math.hypot(p.segment[2] - p.segment[0], p.segment[3] - p.segment[1]);
const closed = SD.irisBlades(coords, 0, 8, 1, 3).pieces[0];
const open3 = SD.irisBlades(coords, 1, 8, 1, 3).pieces[0];
ok(Math.abs(size(open3) / size(closed) - 3) < 1e-6 && open3.thickness === 3, `iris x3: blades three times their size open (${(size(open3) / size(closed)).toFixed(2)})`);
const open1 = SD.irisBlades(coords, 1, 8, 1, 1).pieces[0];
ok(Math.abs(size(open1) - size(closed)) < 1e-6 && open1.thickness === 1, "iris x1: no growth");
const auto = SD.irisBlades(coords, 1, 8, 1, null).pieces[0];
ok(size(auto) > size(closed) * 4 && auto.thickness === 2, "iris Auto: as before (ring-filling blades, twice as thick)");
// --- Piece Scale: Sci-fi (pieces and what blocks)
wallDoc.animation = { type: "scifi", duration: 1000, strength: 1, direction: 1 };
flags.blastRadius = 10; flags.pieceScale = 0.5;
const leafCfg = { animType: "scifi", direction: 1, duration: 1000 };
shape = SD.scifiShape(wallDoc, coords, 1, leafCfg, []);
const s0 = SD.scifiShape(wallDoc, coords, 0, leafCfg, []).images.pieces[0];
ok(Math.abs(size(shape.images.pieces[0]) / size(s0) - 0.5) < 1e-6 && shape.images.pieces[0].thickness === 0.5, "sci-fi x0.5: half size when open");
ok(shape.particleBounds?.length === shape.particles.length && shape.particleBounds.every(b => b.bottom === 0 && Math.abs(b.top - 4) < 1e-6), "scaled pieces are half the doorway's height too");
flags.pieceScale = 0.1;
shape = SD.scifiShape(wallDoc, coords, 1, leafCfg, []);
ok(shape.images.pieces[0].thickness < 0.11, "sci-fi down to 10%");
delete flags.pieceScale;
shape = SD.scifiShape(wallDoc, coords, 1, leafCfg, []);
ok(!shape.particleBounds, "sci-fi Auto, no scatter: full-height pieces as before");
// --- 1.47.31: Density and Closed Ring
{
  const n1 = SD.scifiShape(wallDoc, coords, 1, leafCfg, []).images.pieces.length;
  flags.fragmentDensity = 2;
  const n2 = SD.scifiShape(wallDoc, coords, 1, leafCfg, []).images.pieces.length;
  ok(n2 === 2 * n1, `Density 200%: twice the fragments (${n1} -> ${n2})`);
  flags.fragmentDensity = 9;
  ok(SD.scifiShape(wallDoc, coords, 1, leafCfg, []).images.pieces.length === 4 * n1, "Density held to 400%");
  flags.fragmentDensity = 0.5;
  ok(SD.scifiShape(wallDoc, coords, 1, leafCfg, []).images.pieces.length === Math.max(2, Math.round(n1 / 2)), "Density 50%: half the fragments (1.47.33)");
  flags.fragmentDensity = 0.01;
  ok(SD.scifiShape(wallDoc, coords, 1, leafCfg, []).images.pieces.length === Math.max(2, Math.round(n1 / 4)), "Density held to 25%");
  delete flags.fragmentDensity;
  let r = SD.scifiShape(wallDoc, coords, 1, leafCfg, []);
  ok(!r.ringGaps, "Closed Ring off: no ring gaps (as before)");
  flags.fragmentRing = true;
  r = SD.scifiShape(wallDoc, coords, 1, leafCfg, []);
  const shownN = r.images.pieces.filter(p => !p.hidden).length;
  ok(r.ringGaps?.length === 2 * shownN, `landed ring: each piece and each gap to its neighbour, all round (${r.ringGaps?.length} of ${2 * shownN})`);
  const ends = r.images.pieces.flatMap(p => [[p.segment[0], p.segment[1]], [p.segment[2], p.segment[3]]]);
  const atEnd = (x, y) => ends.some(([ex, ey]) => Math.hypot(ex - x, ey - y) < 1e-6);
  ok(r.ringGaps.every(g => atEnd(g[0], g[1]) && atEnd(g[2], g[3])), "each ring edge runs between pieces' ends");
  SD.placeDoorPanel(Edge, wallDoc, r, { move: 20, sight: 20, light: 20, sound: 20 });
  const ringEdges = [...edges.values()].filter(e => /-ring\d+$/.test(e.id));
  ok(ringEdges.length > 0 && ringEdges.every(e => e.move === 20 && e.sight === 0 && e.light === 0 && e.sound === 0), `placed: the ring stops movement only, sight, light and sound pass (1.47.33) (${ringEdges.length})`);
  { // 1.47.39: movement by the token's feet within the ring's band (a 10 ft ring let a token at 5 ft out).
    SD.placeDoorPanel(Edge, wallDoc, SD.doorPanelShape(wallDoc, coords, 1, 1, leafCfg, []), { move: 20, sight: 20, light: 20, sound: 20 });
    const framed = [...edges.values()].filter(e => /-ring\d+$/.test(e.id));
    ringEdges.splice(0, ringEdges.length, ...framed);
    const rb = ringEdges[0]?.slowDoorsPieceBounds;
    ok(rb && Number.isFinite(rb.top), `ring edges carry the doorway's band (${JSON.stringify(rb)})`);
    const midH = (rb.bottom + rb.top) / 2;
    const tall = { b: midH, t: rb.top + 6 };   // its top pokes out above the ring
    const move = (origin, object) => SD.revealEdgeInclusion.call({ origin, config: { type: "move", source: { object } } }, () => true, ringEdges[0]);
    ok(move({ x: 0, y: 0, elevation: midH }, tall) === true, "move: feet inside the band, head above it: blocked");
    ok(move({ x: 0, y: 0, elevation: rb.bottom }, tall) === true, "move: feet at the band's bottom: blocked");
    ok(move({ x: 0, y: 0, elevation: rb.top }, tall) === false, "move: feet at the band's top: hovers over");
    ok(move({ x: 0, y: 0 }, { document: { elevation: midH } }) === true, "move: no elevated origin, the token's elevation");
    ok(move({ x: 0, y: 0 }, { document: { elevation: rb.top + 1 } }) === false, "move: token above the ring passes");
    ok(SD.revealEdgeInclusion.call({ origin: { x: 0, y: 0 }, config: { type: "sight", source: { object: tall } } }, () => true, ringEdges[0]) === false, "sight sweeps keep Wall Height's span rule");
    globalThis.WALL_HEIGHT_ON = false;
    ok(move({ x: 0, y: 0, elevation: rb.top + 5 }, tall) === true, "move without heights: blocks at every height");
    globalThis.WALL_HEIGHT_ON = true;
  }
  const mid = SD.scifiShape(wallDoc, coords, 0.6, leafCfg, []);
  ok(!mid.ringGaps, "pieces still flying: no ring yet");
  flags.pieceScale = 2;
  ok(!SD.scifiShape(wallDoc, coords, 1, leafCfg, []).ringGaps, "pieces floating overhead (Piece Scale 200%): no ring");
  delete flags.pieceScale;
  flags.fragmentLift = 1;
  const lifted = SD.scifiShape(wallDoc, coords, 1, leafCfg, []);
  ok(lifted.ringGapBounds?.length === lifted.ringGaps.length && lifted.ringGapBounds.every(b => b && b.top > b.bottom), "Height Scatter: each gap stands from the lower piece's bottom to the higher one's top");
  delete flags.fragmentLift;
  // 1.47.34: a ring edge crossing a nearby wall is cut at the wall, not dropped (the hole by zigzag walls).
  const room = { mx: 0, my: 0, walls: [[50, -100, 50, 100]] };   // a wall at x = 50
  const keep = SD.ringPartInRoom(room, [10, 0, 40, 0]);
  ok(keep && keep[2] === 40, "a ring edge in the door's room: kept whole");
  const cut = SD.ringPartInRoom(room, [30, 0, 80, 0]);
  ok(cut && cut[0] === 30 && Math.abs(cut[2] - 50) < 1e-6, `a ring edge crossing the wall: cut at it (${cut})`);
  const cutB = SD.ringPartInRoom(room, [80, 10, 30, 10]);
  ok(cutB && Math.abs(cutB[0] - 50) < 1e-6 && cutB[2] === 30, "the same from its other end");
  ok(SD.ringPartInRoom(room, [60, 0, 90, 0]) === null, "a ring edge wholly past the wall: none (as fragments)");
  delete flags.fragmentRing;
}
// --- Height Scatter
flags.fragmentLift = 1;
shape = SD.scifiShape(wallDoc, coords, 1, leafCfg, []);
const bands = shape.particleBounds;
ok(bands.some(b => b.bottom === 0) && bands.some(b => b.bottom > 1), `some pieces on the floor, some floating (${bands.map(b => b.bottom.toFixed(1)).join(" ")})`);
ok(bands.every(b => b.bottom <= 8 + 1e-6 && Math.abs(b.top - b.bottom - 8) < 1e-6), "each lifts at most a doorway's height, keeping its own height");
{ // 1.47.0: raised pieces know their lift and elevation; By height keeps grown pieces in the world.
  const lifted = shape.images.pieces.filter(p => p.liftUnits > 1);
  ok(lifted.length && lifted.every(p => Math.abs(p.elevation - (p.liftUnits + 8)) < 1e-6), "raised pieces carry their lift, and their top as the elevation they're drawn at (1.47.3)");
  ok(lifted.every(p => Math.abs(p.liftShare - p.liftUnits / 8) < 1e-9), "and their lift as a share of the doorway's height (the picture grows a third per doorway height, 1.47.6)");
  flags.pieceScale = 3;
  const bh = SD.scifiShape(wallDoc, coords, 1, leafCfg, []);
  ok(!bh.overheadPieces && bh.images.byHeight && bh.particleBounds?.length === bh.particles.length, "1.47.3: Piece Scale 300% too: each piece by its own elevation, blocking within its band (no By size)");
  delete flags.pieceScale;
}
const same = SD.scifiShape(wallDoc, coords, 1, leafCfg, []).particleBounds;
ok(JSON.stringify(same) === JSON.stringify(bands), "the same on every call (seeded)");
const flat = { ...shape }; delete flags.fragmentLift;
const plain = SD.scifiShape(wallDoc, coords, 1, leafCfg, []);
ok(JSON.stringify(plain.particles) === JSON.stringify(flat.particles), "scatter doesn't move pieces sideways");
flags.fragmentLift = 1;
const half = SD.scifiShape(wallDoc, coords, 0.25, leafCfg, []).particleBounds;
ok(Math.max(...half.map(b => b.bottom)) < Math.max(...bands.map(b => b.bottom)), "they rise as they fly out");
WB = { bottom: 0, top: 10 };
ok(SD.scifiShape(wallDoc, coords, 1, leafCfg, []).particleBounds.every(b => b.top <= 10 + 1e-6), "never through the wall's top");
{ // 1.47.6: in a low room the picture still grows by the throw (looks only)
  const low = SD.scifiShape(wallDoc, coords, 1, leafCfg, []).images.pieces.filter(p => !p.hidden);
  const free = shape.images.pieces.filter(p => !p.hidden);
  ok(low.some(p => p.liftShare > p.liftUnits / 8 + 0.1), "held down by the wall's top, drawn by how high it was thrown");
  ok(low.every((p, i) => Math.abs(p.liftShare - free[i].liftShare) < 1e-9), "same picture size as with no wall top");
  ok(low.every(p => p.elevation <= 10 + 1e-6), "but drawn among tokens at its real height");
}
WB = { bottom: -Infinity, top: Infinity };
flags.blastRadius = 10;
const blast = SD.blastShape(wallDoc, coords, 0.9, { animType: "blast", direction: 1, duration: 1000 }, []);
ok(blast.particleBounds?.length === blast.particles.length, "blast fragments scatter in height too");
// edges carry their band; sight passes under a floating piece
shape = SD.doorPanelShape(wallDoc, coords, 1, 1, leafCfg, []);
ok(shape.doorLight && shape.particleBounds, "through doorPanelShape with Penumbra: door light and bands");
SD.placeDoorPanel(Edge, wallDoc, shape, { move: 20, sight: 20, light: 20, sound: 20 });
const bits = [...edges.values()].filter(e => e.id?.includes("-bit") && !e.id.endsWith("-lit"));
const floating = bits.find(e => e.slowDoorsPieceBounds?.bottom > 3);
ok(floating, "fragment edges carry their height band");
const eyeSweep = eye => ({ origin: { x: 0, y: 50 }, config: { source: { object: { b: eye, t: eye } } } });   // Wall Height's span on the token
const look = elev => SD.revealEdgeInclusion.call(eyeSweep(elev), () => true, floating);
ok(look(0) === false && look(floating.slowDoorsPieceBounds.bottom + 0.5) === true, "seen under from the floor, blocked at its height");
ok(SD.revealEdgeInclusion.call({ origin: { x: 0, y: 50 } }, () => true, floating) === true, "no elevation known: blocks as before");
ok(SD.revealEdgeInclusion.call({ origin: { x: 0, y: 50 }, config: { source: { object: { document: { elevation: 0 } } } } }, () => true, floating) === false, "no span set: the token's elevation, as Wall Height reads it");
globalThis.WALL_HEIGHT_ON = false;
ok(look(0) === true, "Wall Height off (or Advanced Vision off): a floating piece blocks at every height, as in Foundry");
globalThis.WALL_HEIGHT_ON = true;
const lit = [...edges.values()].filter(e => e.id?.includes("-bit") && e.id.endsWith("-lit"));
ok(lit.length > 0 && lit.some(e => e.heightBounds.bottom > 3), "with Penumbra, each piece's light copy carries its own band");
delete flags.fragmentLift;
// --- Ceiling: any type; edges with no Wall behind them
wallDoc.animation = { type: "airlock", duration: 1000, strength: 1, direction: 1 };
const alCfg = { animType: "airlock", direction: 1, duration: 1000, isDoubleDoor: false };
flags.airlockCeiling = true;   // 1.44.0-1.44.2 flag, no longer read (1.47.42)
ok(SD.doorFlags(wallDoc).ceiling === false, "old Airlock Ceiling flag no longer read (1.47.42)");
delete flags.airlockCeiling; flags.ceiling = true;
shape = SD.doorPanelShape(wallDoc, coords, 0, 1, alCfg, []);
ok(shape.ceiling === true, "airlock with Ceiling");
SD.placeDoorPanel(Edge, wallDoc, shape, { move: 20, sight: 20, light: 20, sound: 20 });
let shell = [...edges.values()].filter(e => e.id?.includes("door1-leaf"));
ok(shell.length > 0 && shell.every(e => e.object === null), "capped: no Wall object (Wall Height can't see over it)");
shape = SD.doorPanelShape(wallDoc, coords, 0.5, 1, alCfg, []);
ok(!shape.doorLight && !shape.lights, "capped: moving pieces stop light at every height");
// 1.44.13: Ceiling only roofs a footprint (Airlock, Revolving). On a Swing it does nothing:
// shut, the wall's own Edge blocks as for any door ("every height" on a Swing is Door Top at ∞).
wallDoc.animation = { type: "swing", duration: 1000, strength: 1, direction: 1 };
wallDoc.ds = 0;
SD.refreshRestPanel(wallDoc);
ok(![...edges.values()].some(e => e.id === "slow-doors-door1-leafA") && wallDoc.object.edge.sight === 20, "Swing with Ceiling, shut: the wall's own Edge, no panel");
const swingCfg = { animType: "swing", strength: 1, direction: 1, isDoubleDoor: false, duration: 1000 };
shape = SD.doorPanelShape(wallDoc, coords, 0.5, 1, swingCfg, []);
ok(!shape.roof && !shape.ceiling, "Swing with Ceiling: no roof (nothing to roof)");
flags.ceiling = false;
wallDoc.animation = { type: "airlock", duration: 1000, strength: 1, direction: 1 };
SD.placeDoorPanel(Edge, wallDoc, SD.doorPanelShape(wallDoc, coords, 0, 1, alCfg, []), { move: 20, sight: 20, light: 20, sound: 20 });
shell = [...edges.values()].filter(e => e.id?.includes("door1-leaf") && !e.id.endsWith("-lit"));
ok(shell.every(e => e.object === null && e.slowDoorsPieceBounds?.top === 8), "no Ceiling: the shell still stands in the doorway's band (8 ft), not its wall's height (1.44.13)");
{
  const lit = [...edges.values()].filter(e => e.id?.includes("door1-leaf") && e.id.endsWith("-lit"));
  ok(!penumbraCompat.readsHeightBounds() || (lit.length && lit.every(e => e.heightBounds?.top === 8)), "shut panel: its light copies carry heights, never endless (1.47.0)");
}
// --- Lintels (1.44.6): the wall above / below an open doorway stops sight for eyes there.
{
  const ascendCfg = { animType: "ascend", strength: 1, direction: 1, isDoubleDoor: false, duration: 1000 };
  wallDoc.animation = { type: "ascend", duration: 1000, strength: 1, direction: 1 };
  const lintels = () => [...edges.values()].filter(e => e.id?.includes("door1-lintel"));
  const sees = (edge, eye) => SD.revealEdgeInclusion.call(eye === undefined ? { origin: { x: 100, y: 300 } } : { origin: { x: 100, y: 300 }, config: { source: { object: { b: eye, t: eye } } } }, () => true, edge) === false;
  const place = openness => SD.placeDoorPanel(Edge, wallDoc, SD.doorPanelShape(wallDoc, coords, openness, 1, ascendCfg, []), { move: 20, sight: 20, light: 20, sound: 20 });
  // Screenshot 1: wall 0..57 ft, doorway 0..0.5 ft, open.
  WB = { bottom: 0, top: 57 }; flags.doorTop = 0.5; delete flags.doorBottom;
  place(1);
  let L = lintels();
  ok(L.length === 1 && L[0].slowDoorsPieceBounds.bottom === 0.5 && L[0].slowDoorsPieceBounds.top === 57 && L[0].sight === 20 && L[0].light === 0 && L[0].move === 0,
    `0.5 ft doorway: a sight-only blocker from 0.5 to 57 ft (${JSON.stringify(L.map(l => l.slowDoorsPieceBounds))})`);
  ok(!sees(L[0], 5.3) && sees(L[0], 0), "a standing eye (5.3 ft) is blocked; an eye on the floor sees through");
  ok(sees(L[0]), "no source object: the doorway counts as open");
  globalThis.WALL_HEIGHT_ON = false;
  ok(sees(L[0], 5.3), "Wall Height off (or Advanced Vision off): an open doorway is open, whatever Door Top says (Foundry has no heights)");
  globalThis.WALL_HEIGHT_ON = true;
  // Screenshot 2: wall 0..∞, doorway 32..60 ft, open.
  WB = { bottom: 0, top: Infinity }; flags.doorBottom = 32; flags.doorTop = 60;
  place(1);
  L = lintels().sort((a, b) => a.slowDoorsPieceBounds.bottom - b.slowDoorsPieceBounds.bottom);
  ok(L.length === 2 && L[0].slowDoorsPieceBounds.bottom === 0 && L[0].slowDoorsPieceBounds.top === 32 && L[1].slowDoorsPieceBounds.bottom === 60 && L[1].slowDoorsPieceBounds.top === Infinity,
    `32-60 ft doorway: blockers under 32 and over 60 ft (${JSON.stringify(L.map(l => l.slowDoorsPieceBounds))})`);
  const blocked = eye => L.some(l => !sees(l, eye));
  ok(blocked(0) && !blocked(40) && blocked(70), "a token on the floor (and one at 70 ft) can't see through; one at 40 ft can");
  // Moving counts too; shut, the door's own Edge blocks (no lintels).
  place(0.4); ok(lintels().length === 2, "moving: blockers too");
  place(0); ok(lintels().length === 2, "a panel placed shut keeps them too (an Airlock's or barred door's; a plain shut door uses its wall's Edge)");
  // An unbounded wall at Auto: as before, nothing.
  delete flags.doorBottom; delete flags.doorTop;
  place(1); ok(lintels().length === 1 && lintels()[0].slowDoorsPieceBounds.bottom === 8 && lintels()[0].slowDoorsPieceBounds.top === Infinity,
    "a wall with no top, Door Top at Auto: the wall above the 8 ft doorway goes up for ever (1.44.13: one rule for every wall)");
  WB = { bottom: 0, top: 12 }; place(1);
  ok(lintels().length === 1 && lintels()[0].slowDoorsPieceBounds.bottom === 8, "a 12 ft wall at Auto: blocked over the 8 ft doorway");
  WB = { bottom: -Infinity, top: Infinity };
}
// --- 1.44.7: Door Top / Bottom ∞ ends; Ceiling as a roof at Door Top; grown Sci-fi overhead.
{
  const FULL = 99999;
  wallDoc.animation = { type: "swing", duration: 1000, strength: 1, direction: 1 };
  const swingCfg2 = { animType: "swing", strength: 1, direction: 1, isDoubleDoor: false, duration: 1000 };
  WB = { bottom: 0, top: 57 }; flags.doorTop = FULL; flags.doorBottom = -FULL;
  let band = SD.doorBand(wallDoc);
  ok(band.top === 57 && band.bottom === 0, `∞ ends: as tall and as low as the wall (${band.bottom}..${band.top})`);
  ok(SD.doorLintels(wallDoc, coords).length === 0, "and nothing above or below the doorway blocks");
  WB = { bottom: -Infinity, top: Infinity };
  band = SD.doorBand(wallDoc);
  ok(band.top === Infinity && band.bottom === 0, "on a wall with no top or bottom: from the floor up, no top");
  ok(SD.doorHeightUnits(wallDoc) === 8, "things that move by the door's height use the Auto height then");
  let sh = SD.doorPanelShape(wallDoc, coords, 0.5, 1, swingCfg2, []);
  ok(sh.doorLight?.top === Infinity && !(sh.lights ?? []).length && !(sh.lintels ?? []).length, "everything ∞: a plain door (light stopped full height, no extra blockers)");
  ok(SD.doorFlags(wallDoc).doorTop === Infinity && SD.doorFlags(wallDoc).doorBottom === -Infinity, "read as ±Infinity");
  delete flags.doorTop; delete flags.doorBottom;
  // Ceiling: a roof at Door Top.
  wallDoc.animation = { type: "airlock", duration: 1000, strength: 1, direction: 1 };
  const alCfg2 = { animType: "airlock", direction: 1, duration: 1000, isDoubleDoor: false };
  WB = { bottom: 0, top: Infinity }; flags.doorTop = 13.5; flags.ceiling = true;
  sh = SD.doorPanelShape(wallDoc, coords, 0, 1, alCfg2, []);
  ok(sh.roof && sh.roof.top === 13.5 && sh.roof.polygon.length > 10, "a roofed Airlock gets a roof over its pod at Door Top");
  SD.placeDoorPanel(Edge, wallDoc, sh, { move: 20, sight: 20, light: 20, sound: 20 });
  const shellEdges = [...edges.values()].filter(e => e.id?.includes("door1-leaf"));
  const look2 = (edge, eye) => SD.revealEdgeInclusion.call({ origin: { x: 100, y: 300 }, config: { source: { object: { b: eye, t: eye } } } }, () => true, edge);
  ok(shellEdges.length && shellEdges.every(e => e.object === null && e.slowDoorsPieceBounds?.top === 13.5), "shell: no Wall behind it, blocking up to the roof");
  ok(shellEdges.every(e => look2(e, 5) === true && look2(e, 30) === false), "a standing token is blocked; one on the roof (eye 30 ft) looks over the shell");
  const lin = [...edges.values()].filter(e => e.id?.includes("door1-lintel"));
  ok(lin.length === 1 && lin[0].slowDoorsPieceBounds.bottom === 13.5 && lin[0].slowDoorsPieceBounds.top === Infinity && look2(lin[0], 30) === true,
    "shut, the wall above the doorway blocks the token on the roof (no view into the room beyond)");
  const roof = SD.roofs.get("door1");
  ok(roof && roof.g.poly?.length > 20, "the roof is drawn");
  { // 1.47.0: Roof Image, cut to the roof and covering it.
    foundry.canvas.loadTexture = async src => ({ src });
    flags.roofImage = "room.webp"; SD.syncRoof(wallDoc, roof.roof); await new Promise(r => setTimeout(r, 0));
    ok(roof.image?.sprite?.texture?.src === "room.webp" && roof.image.sprite.mask === roof.image.mask && roof.image.sprite.width > 50, `roof image laid over the roof (${roof.image?.sprite?.width})`);
    delete flags.roofImage; SD.syncRoof(wallDoc, roof.roof);
    ok(!roof.image, "cleared: plain roof again");
  }
  SD.showRoofs([{ losHeight: 30, document: { elevation: 25 } }]); ok(roof.g.visible === true, "shown for a token at 25 ft (Wall Height eye 30 ft, above the roof)");
  ok(roof.g.elevation < 25, "and drawn under that token");
  SD.showRoofs([{ losHeight: 30, center: { x: 100, y: -60 }, document: { elevation: 25 } }]);
  ok(roof.g.visible === false, "a token on the room side, even high up: no roof (it sees under it through the doorway)");
  SD.showRoofs([{ losHeight: 30, center: { x: 100, y: 60 }, document: { elevation: 25 } }]);
  ok(roof.g.visible === true, "on the pod's side: the roof");
  SD.showRoofs([{ losHeight: 15.3, document: { elevation: 10 } }]);
  ok(roof.g.visible === true && roof.g.elevation < 10 && roof.g.elevation > 0, `a token at 10 ft (eye 15.3 ft, above the 13.5 ft roof): roof shown, drawn under the token (roof at ${roof.g.elevation}), over the pod's floor`);
  SD.showRoofs([{ losHeight: 5.3, document: { elevation: 0 } }]); ok(roof.g.visible === false, "hidden for a token on the floor (it's under it)");
  SD.showRoofs([{ document: { elevation: 25 } }]); ok(roof.g.visible === false, "no Wall Height eye: hidden (no made-up eye height)");
  { // 1.47.1: Roof Overhead, like an overhead tile.
    flags.roofOverhead = true; SD.syncRoof(wallDoc, roof.roof);
    SD.showRoofs([{ losHeight: 5.3, center: { x: 100, y: -200 }, document: { elevation: 0 } }]);
    ok(roof.g.visible === true && roof.g.alpha === 1 && roof.g.elevation === roof.roof.top, "Overhead: a token on the floor outside sees the roof, at Door Top");
    const inside = roof.roof.polygon.reduce((a, [x, y]) => [a[0] + x / roof.roof.polygon.length, a[1] + y / roof.roof.polygon.length], [0, 0]);
    SD.showRoofs([{ losHeight: 5.3, center: { x: inside[0], y: inside[1] }, document: { elevation: 0 } }]);
    ok(roof.g.visible === true && Math.abs(roof.g.alpha - 0.25) < 1e-9, "faded while your token is under it (Overhead Opacity, 25% by default)");
    flags.overheadOpacity = 0.4; SD.syncRoof(wallDoc, roof.roof);
    SD.showRoofs([{ losHeight: 5.3, center: { x: inside[0], y: inside[1] }, document: { elevation: 0 } }]);
    ok(Math.abs(roof.g.alpha - 0.4) < 1e-9, "Overhead Opacity 40%: that much stays while you're under it");
    delete flags.overheadOpacity; flags.roofFade = 0; SD.syncRoof(wallDoc, roof.roof);
    SD.showRoofs([{ losHeight: 5.3, center: { x: inside[0], y: inside[1] }, document: { elevation: 0 } }]);
    ok(Math.abs(roof.g.alpha - 0.25) < 1e-9, "the earlier Roof Opacity is no longer read: the default 25% (1.47.42)");
    delete flags.roofFade; SD.syncRoof(wallDoc, roof.roof);
    SD.showRoofs([{ losHeight: 30, document: { elevation: 25 } }]);
    ok(roof.g.alpha === 1 && roof.g.elevation < 25, "above it: shown under your token, as before");
    delete flags.roofOverhead; SD.syncRoof(wallDoc, roof.roof);
  }
  globalThis.WALL_HEIGHT_ON = false; SD.showRoofs([{ losHeight: 30 }]); ok(roof.g.visible === false, "Advanced Vision off: hidden"); globalThis.WALL_HEIGHT_ON = true;
  SD.showRoofs([]); ok(roof.g.visible === false, "hidden with no viewing token");
  flags.doorTop = FULL;
  sh = SD.doorPanelShape(wallDoc, coords, 0, 1, alCfg2, []);
  SD.placeDoorPanel(Edge, wallDoc, sh, { move: 20, sight: 20, light: 20, sound: 20 });
  ok(!sh.roof && !SD.roofs.has("door1"), "Door Top ∞: no roof (the shell goes all the way up)");
  ok([...edges.values()].filter(e => e.id?.includes("door1-leaf")).every(e => !e.slowDoorsPieceBounds), "and it blocks at every height, as before");
  delete flags.doorTop; flags.ceiling = false; WB = { bottom: -Infinity, top: Infinity };
  // Sci-fi grown past its size (1.47.3): by height like any piece, blocking within its band.
  wallDoc.animation = { type: "scifi", duration: 1000, strength: 1, direction: 1 };
  const sfCfg = { animType: "scifi", direction: 1, duration: 1000 };
  flags.pieceScale = 3; flags.blastRadius = 10;
  sh = SD.scifiShape(wallDoc, coords, 0.8, sfCfg, []);
  ok(!sh.overheadPieces && sh.images.byHeight && sh.particleBounds?.length, "grown Sci-fi pieces: each by its own height");
  SD.placeDoorPanel(Edge, wallDoc, sh, { move: 20, sight: 20, light: 20, sound: 20 });
  ok([...edges.values()].some(e => e.id?.includes("door1-bit") && e.sight === 20), "and block sight again (within their band, with heights)");
  flags.pieceScale = 0.5;
  ok(!SD.scifiShape(wallDoc, coords, 0.8, sfCfg, []).overheadPieces, "shrunk pieces stay on the floor and block as before");
  delete flags.pieceScale;
}
// --- 1.44.10: looking down through an open doorway from above its top.
{
  wallDoc.animation = { type: "ascend", duration: 1000, strength: 1, direction: 1 };
  const cfg = { animType: "ascend", strength: 1, direction: 1, isDoubleDoor: false, duration: 1000 };
  WB = { bottom: 0, top: 30 }; flags.doorTop = 12; delete flags.doorBottom;
  SD.placeDoorPanel(Edge, wallDoc, SD.doorPanelShape(wallDoc, coords, 1, 1, cfg, []), { move: 20, sight: 20, light: 20, sound: 20 });
  const lin = [...edges.values()].find(e => e.id?.includes("door1-lintel"));
  ok(lin && lin.slowDoorsPieceBounds.lintel === true && !("floor" in lin.slowDoorsPieceBounds), "the wall above the doorway: a lintel, no unused floor field (1.47.26)");
  const viewer = { x: 100, y: -300 };
  const sweep = eye => { const set = new Set([lin]); SD.revealIdentifyEdges.call({ origin: viewer, config: { source: { object: { b: eye, t: eye } } }, edges: set }, () => null); return [...set][0]; };
  const moved = sweep(15.3), k = 15.3 / (15.3 - 12);
  const expect = p => [viewer.x + (p.x - viewer.x) * k, viewer.y + (p.y - viewer.y) * k];
  ok(Math.abs(moved.a.x - expect(lin.a)[0]) < 1e-6 && Math.abs(moved.a.y - expect(lin.a)[1]) < 1e-6 && Math.abs(moved.b.y - expect(lin.b)[1]) < 1e-6,
    `eye 15.3 ft over a 12 ft doorway: you see the floor beyond out to ${k.toFixed(1)}x your distance to the door (${moved.a.y.toFixed(0)} px)`);
  const higher = sweep(25);
  ok(higher.a.y < moved.a.y, "higher up, less of the floor beyond shows");
  globalThis.WALL_HEIGHT_ON = false;
  ok(sweep(15.3) === lin, "without Wall Height's heights: left alone (it doesn't block then anyway)");
  globalThis.WALL_HEIGHT_ON = true;
  delete flags.doorTop; WB = { bottom: -Infinity, top: Infinity };
}
// --- 1.47.1: a wall raised off the ground (7.5-94 ft), Door 11-29 ft, eye at 40 ft:
// the shut leaf in the doorway's line is seen under like the wall (no flash of a
// wall at the door's line as it starts to open or finishes closing).
{
  wallDoc.animation = { type: "swing", duration: 1000, strength: 1, direction: 1 };
  const cfg = { animType: "swing", strength: 1, direction: 1, isDoubleDoor: false, duration: 1000 };
  WB = { bottom: 7.5, top: 94 }; flags.doorTop = 29; flags.doorBottom = 11;
  SD.placeDoorPanel(Edge, wallDoc, SD.doorPanelShape(wallDoc, coords, 0, 1, cfg, []), { move: 20, sight: 20, light: 20, sound: 20 });
  const viewer = { x: 100, y: -300 };
  const sweep = (e, eye) => { const set = new Set([e]); SD.revealIdentifyEdges.call({ origin: viewer, config: { source: { object: { b: eye, t: eye } } }, edges: set }, () => null); return [...set][0]; };
  const kUnder = 40 / (40 - 7.5);
  const leaf = [...edges.values()].find(e => e.id?.includes("door1-leaf") && !e.id.endsWith("-lit"));
  const ml = sweep(leaf, 40.3 - 0.3);
  ok(ml !== leaf && Math.abs((ml.a.y - viewer.y) / (leaf.a.y - viewer.y) - kUnder) < 1e-6, `shut leaf seen under the raised wall: pushed ${kUnder.toFixed(2)}x, like the wall`);
  { // 1.47.12: a leaf just starting to swing (1.5 px off the line at its free end) is pushed from the line: no wedge
    const f = leaf.slowDoorsPieceBounds.frame;
    const len = Math.hypot(f.bx - f.ax, f.by - f.ay), nx = -(f.by - f.ay) / len, ny = (f.bx - f.ax) / len;
    const toward = Math.sign((viewer.x - f.ax) * nx + (viewer.y - f.ay) * ny) || 1;
    const nudged = new leaf.constructor(new PIXI.Point(f.ax, f.ay), new PIXI.Point(f.bx + nx * 1.5 * toward, f.by + ny * 1.5 * toward), { id: "slow-doors-door1-nudge", object: leaf.object });
    nudged.slowDoorsPieceBounds = leaf.slowDoorsPieceBounds;
    const m = sweep(nudged, 40);
    const want = { x: viewer.x + (f.bx - viewer.x) * kUnder, y: viewer.y + (f.by - viewer.y) * kUnder };
    ok(m !== nudged && Math.hypot(m.b.x - want.x, m.b.y - want.y) < 1e-6, `free end lands on the wall's see-under line (off by ${Math.hypot(m.b.x - want.x, m.b.y - want.y).toFixed(3)} px)`);
  }
  { // 1.47.23: a barred Ascend door's bar, on the door's line and risen off the floor (bottom 15): seen under by its own bottom, not the wall's.
    const f = leaf.slowDoorsPieceBounds.frame;
    const bar = new leaf.constructor(new PIXI.Point(f.ax, f.ay), new PIXI.Point(f.bx, f.by), { id: "slow-doors-door1-leafA-bar0", object: leaf.object });
    bar.slowDoorsPieceBounds = { bottom: 15, top: 19.5, frame: f, risen: true };
    const m = sweep(bar, 40);
    const want = 40 / (40 - Math.max(15, f.wallBottom));
    const k = Math.hypot(m.b.x - viewer.x, m.b.y - viewer.y) / Math.hypot(f.bx - viewer.x, f.by - viewer.y);
    ok(Math.abs(k - want) < 1e-6, `risen bar pushed by its own bottom: ${k.toFixed(3)}x (want ${want.toFixed(3)})`);
    const flat = new leaf.constructor(new PIXI.Point(f.ax, f.ay), new PIXI.Point(f.bx, f.by), { id: "slow-doors-door1-leafA-bar1", object: leaf.object });
    flat.slowDoorsPieceBounds = { bottom: 15, top: 19.5, frame: f };
    const m2 = sweep(flat, 40);
    const k2 = Math.hypot(m2.b.x - viewer.x, m2.b.y - viewer.y) / Math.hypot(f.bx - viewer.x, f.by - viewer.y);
    ok(Math.abs(k2 - 40 / (40 - f.wallBottom)) < 1e-6, "a piece standing in the doorway (not risen) keeps the wall's bottom, as before");
  }
  { // 1.47.2: from a token's span (elevation 25 .. eye 30.3) the eye is its top, as Enhanced Wall Height uses.
    const set = new Set([leaf]);
    SD.revealIdentifyEdges.call({ origin: viewer, config: { source: { object: { b: 25, t: 30.3 } } }, edges: set }, () => null);
    const m = [...set][0], want = 30.3 / (30.3 - 7.5);
    ok(Math.abs((m.a.y - viewer.y) / (leaf.a.y - viewer.y) - want) < 1e-6, `seen under from the eye (losHeight), not the token's feet (${want.toFixed(3)})`);
  }
  { // 1.47.3: Wall Height's span on the token can be its elevation alone (b = t = 25): the eye is still losHeight.
    const set = new Set([leaf]);
    SD.revealIdentifyEdges.call({ origin: viewer, config: { source: { object: { b: 25, t: 25, losHeight: 30.3 } } }, edges: set }, () => null);
    const m = [...set][0], want = 30.3 / (30.3 - 7.5);
    ok(Math.abs((m.a.y - viewer.y) / (leaf.a.y - viewer.y) - want) < 1e-6, `span 25..25, losHeight 30.3: pushed ${want.toFixed(3)}x like Enhanced Wall Height's wall`);
  }
  { // 1.47.18 (EWH 0.5.0): the ground is the sweep's own level's base, not the viewed level's.
    const set = new Set([leaf]);
    const was = canvas.level; canvas.level = { elevation: { base: 0 } };
    SD.revealIdentifyEdges.call({ origin: viewer, level: { elevation: { base: 5 } }, config: { source: { object: { b: 25, t: 25, losHeight: 30.3 } } }, edges: set }, () => null);
    const m = [...set][0], want = (30.3 - 5) / (30.3 - 7.5);
    ok(Math.abs((m.a.y - viewer.y) / (leaf.a.y - viewer.y) - want) < 1e-6, `ground from the sweep's level (base 5): pushed ${want.toFixed(3)}x`);
    const set2 = new Set([leaf]);
    SD.revealIdentifyEdges.call({ origin: viewer, level: { elevation: { bottom: 2 } }, config: { source: { object: { losHeight: 30.3 } } }, edges: set2 }, () => null);
    const m2 = [...set2][0], want2 = (30.3 - 2) / (30.3 - 7.5);
    ok(Math.abs((m2.a.y - viewer.y) / (leaf.a.y - viewer.y) - want2) < 1e-6, "a level with only a bottom: its bottom");
    canvas.level = was;
  }
  { // 1.47.30 (EWH's answer to our flag): with EWH running, its api.floorAt({ poly }) is the ground.
    const asked = [];
    globalThis.ewhCompat = { floorAt: poly => { asked.push(poly); return 3; } };
    const set = new Set([leaf]);
    const sweepThis = { origin: viewer, level: { elevation: { base: 5 } }, config: { source: { object: { losHeight: 30.3 } } }, edges: set };
    SD.revealIdentifyEdges.call(sweepThis, () => null);
    const m = [...set][0], want = (30.3 - 3) / (30.3 - 7.5);
    ok(Math.abs((m.a.y - viewer.y) / (leaf.a.y - viewer.y) - want) < 1e-6 && asked[0] === sweepThis, `EWH's floorAt (3) wins over the level's base (5): pushed ${want.toFixed(3)}x`);
    globalThis.ewhCompat = { floorAt: () => null };
    const set2 = new Set([leaf]);
    SD.revealIdentifyEdges.call({ ...sweepThis, edges: set2 }, () => null);
    const m2 = [...set2][0], want2 = (30.3 - 5) / (30.3 - 7.5);
    ok(Math.abs((m2.a.y - viewer.y) / (leaf.a.y - viewer.y) - want2) < 1e-6, "no answer from EWH: the level's base, as before");
    delete globalThis.ewhCompat;
  }
  { // 1.47.18 (EWH 0.5.0): a Proximity piece the viewer sees through by its threshold isn't pushed; one that blocks is.
    const prox = pass => { const p = new leaf.constructor(leaf.a, leaf.b, { id: leaf.id, object: leaf.object, sight: 30, threshold: { sight: 10 } });
      p.slowDoorsPieceBounds = leaf.slowDoorsPieceBounds; p.applyThreshold = (type, o, r) => { p.asked = [type, o, r]; return pass; }; return p; };
    const run = e => { const set = new Set([e]); SD.revealIdentifyEdges.call({ origin: viewer, config: { type: "sight", externalRadius: 7, source: { object: { losHeight: 30.3 } } }, edges: set }, () => null); return [...set][0]; };
    const through = prox(true), m = run(through);
    ok(m === through && through.asked?.[0] === "sight" && through.asked[1] === viewer && through.asked[2] === 7, "Proximity piece seen through: not pushed, threshold asked with the sweep's origin and radius");
    const blocks = prox(false);
    ok(run(blocks) !== blocks, "Proximity piece that blocks for this viewer: pushed as before");
    const plain = new leaf.constructor(leaf.a, leaf.b, { id: leaf.id, object: leaf.object, sight: 20, threshold: { sight: 10 } });
    plain.slowDoorsPieceBounds = leaf.slowDoorsPieceBounds; plain.applyThreshold = () => true;
    ok(run(plain) !== plain, "a Normal piece ignores a stray threshold");
  }
  { // 1.47.2: a token whose feet are below Door Top but eye above it: a piece beyond the doorway blocks.
    const beyond = { id: "bx", a: { x: 20, y: 60 }, b: { x: 80, y: 60 }, slowDoorsPieceBounds: leaf.slowDoorsPieceBounds };
    const res = SD.revealEdgeInclusion.call({ origin: viewer, config: { source: { object: { b: 25, t: 30.3 } } } }, () => true, beyond);
    ok(res === true, "feet 25, eye 30.3, Door Top 29: the piece beyond is reached through the doorway, so it blocks");
  }
  { // 1.47.8: a piece out of the door's line (a swung leaf) with its bottom above the ground is seen under by its own bottom
    const f = leaf.slowDoorsPieceBounds.frame;
    const offAt = { x: (f.ax + f.bx) / 2 - 40, y: (f.ay + f.by) / 2 + 60 };   // well off the door's line
    const mk = (id, bottom) => { const e = new leaf.constructor(new PIXI.Point(offAt.x - 30, offAt.y), new PIXI.Point(offAt.x + 30, offAt.y), { id }); e.slowDoorsPieceBounds = { bottom, top: 19.5, frame: f }; return e; };
    const swung = mk("swung", 11.5);
    const m = sweep(swung, 18);
    ok(m !== swung && Math.abs((m.a.y - viewer.y) / (swung.a.y - viewer.y) - 18 / (18 - 11.5)) < 1e-6, "swung leaf 11.5–19.5, eye 18: seen under to 18 / 6.5 of its distance, as EWH's wall rule");
    const grounded = mk("g", 0);
    ok(sweep(grounded, 18) === grounded, "a piece standing on the ground: nothing to see under");
  }
  { // 1.47.9 (EWH 0.4.8): the shut door's own wall is seen under by Wall Bottom too; api.managesWall says so
    ok(SD.api.managesWall("door1") === true && SD.api.managesWall("nope") === false, "api.managesWall: true for Slow Doors' door, false otherwise");
    const f = leaf.slowDoorsPieceBounds.frame;
    const real = new leaf.constructor(new PIXI.Point(f.ax, f.ay), new PIXI.Point(f.bx, f.by), { id: wallDoc.object?.edge?.id ?? wallDoc.id, object: { document: wallDoc } });
    const m = sweep(real, 40);
    ok(m !== real && Math.abs((m.a.y - viewer.y) / (real.a.y - viewer.y) - kUnder) < 1e-6, `shut door wall, eye 40: seen under like its pieces (${kUnder.toFixed(3)}x), so the swing's end matches`);
    ok(sweep(real, 5) === real, "eye below Wall Bottom: Wall Height's own result");
    // 1.47.10: found by its Wall, whatever the edge's id (a level's copy), and asked fresh each sweep.
    const copy = new leaf.constructor(new PIXI.Point(f.ax, f.ay), new PIXI.Point(f.bx, f.by), { id: "door1.level2", object: { document: wallDoc } });
    ok(sweep(copy, 40) !== copy, "the wall's edge under another id is pushed too");
    // 1.47.11: V14's wall Edge carries the WallDocument itself as its object.
    const v14 = new leaf.constructor(new PIXI.Point(f.ax, f.ay), new PIXI.Point(f.bx, f.by), { id: "wall.door1", object: Object.assign(Object.create(wallDoc), { documentName: "Wall" }) });
    ok(sweep(v14, 40) !== v14, "V14: the wall's Edge with the WallDocument as its object is pushed");
    const ours = new leaf.constructor(new PIXI.Point(f.ax, f.ay), new PIXI.Point(f.bx, f.by), { id: "slow-doors-door1-x", object: { document: wallDoc } });
    ok(sweep(ours, 40) === ours, "our own edges aren't taken for the wall");
    const far = { ...{}, origin: viewer, config: { source: { object: { b: 40, t: 40 } }, boundingBox: { x: viewer.x - 5, y: viewer.y - 5, width: 10, height: 10 } } };
    const set = new Set([real]); SD.revealIdentifyEdges.call({ ...far, edges: set }, () => null);
    ok(set.size === 0, "pushed right out of the sweep's box: dropped");
  }
  const below = [...edges.values()].find(e => e.id?.includes("door1-lintel") && e.slowDoorsPieceBounds?.top === 11);
  ok(below && sweep(below, 40) !== below, "the wall below the raised doorway: seen under too");
  const above = [...edges.values()].find(e => e.id?.includes("door1-lintel") && e.slowDoorsPieceBounds?.bottom === 29);
  const ma = sweep(above, 40), kDown = (40 - 0) / (40 - 29);   // 1.47.8: down to the ground (EWH's), not Door Bottom
  ok(Math.abs((ma.a.y - viewer.y) / (above.a.y - viewer.y) - kDown) < 1e-6, "the wall above: looking down through the doorway to the ground, as EWH's strips");
  ok(kDown > kUnder, "which is always further than seeing under the wall");
  WB = { bottom: 0, top: 94 };
  SD.placeDoorPanel(Edge, wallDoc, SD.doorPanelShape(wallDoc, coords, 0, 1, cfg, []), { move: 20, sight: 20, light: 20, sound: 20 });
  const leaf0 = [...edges.values()].find(e => e.id?.includes("door1-leaf") && !e.id.endsWith("-lit"));
  ok(sweep(leaf0, 40) === leaf0, "a wall standing on the ground: nothing to see under");
  delete flags.doorTop; delete flags.doorBottom; WB = { bottom: -Infinity, top: Infinity };
}
// --- 1.44.11: from the pod's side of a roofed Airlock, no look-down through its doorway.
{
  wallDoc.animation = { type: "airlock", duration: 1000, strength: 1, direction: 1 };
  const alCfg3 = { animType: "airlock", direction: 1, duration: 1000, isDoubleDoor: false };
  WB = { bottom: 0, top: 30 }; flags.doorTop = 12; flags.ceiling = true;
  SD.placeDoorPanel(Edge, wallDoc, SD.doorPanelShape(wallDoc, coords, 0, 1, alCfg3, []), { move: 20, sight: 20, light: 20, sound: 20 });
  const lin = [...edges.values()].find(e => e.id?.includes("door1-lintel"));
  ok(lin?.slowDoorsPieceBounds?.frame?.roof?.outward, "a roofed Airlock's lintel knows its roof (and so the pod's side)");
  const sweepFrom = (viewer, eye) => { const set = new Set([lin]); SD.revealIdentifyEdges.call({ origin: viewer, config: { source: { object: { b: eye, t: eye } } }, edges: set }, () => null); return [...set][0]; };
  ok(sweepFrom({ x: 100, y: 150 }, 15.3) === lin, "token on the pod's side at 10 ft (eye 15.3): the wall above the doorway still blocks the room beyond");
  ok(sweepFrom({ x: 100, y: -150 }, 15.3) !== lin, "from the room side it still looks down through the doorway");
  const shell = [...edges.values()].filter(e => e.id?.includes("door1-leaf"));
  const incl = (viewer, eye) => SD.revealEdgeInclusion.call({ origin: viewer, config: { source: { object: { b: eye, t: eye } } } }, () => true, shell[0]);
  ok(shell.length && shell.every(e => e.slowDoorsPieceBounds?.frame?.doorTop === 12), "the shell knows its door's frame");
  ok(incl({ x: 100, y: -150 }, 20.3) === true, "from the doorway side, eye above the roof: the shell still blocks (you only reach it under the roof)");
  ok(incl({ x: 100, y: 150 }, 20.3) === false, "from outside it, eye above the roof: you look over the shell");
  ok(incl({ x: 100, y: 150 }, 5.3) === true, "from outside it, below the roof: it blocks");
  flags.ceiling = false; delete flags.doorTop; WB = { bottom: -Infinity, top: Infinity };
}
// --- 1.44.13: one height model for every door type.
{
  const sense = { move: 20, sight: 20, light: 20, sound: 20 };
  const piecesOf = () => [...edges.values()].filter(e => String(e.id).startsWith("slow-doors-door1-") && !e.id.includes("-lintel") && !e.id.includes("-reveal") && !e.slowDoorsLight);
  const blocks = (edge, viewer, eye) => SD.revealEdgeInclusion.call({ origin: viewer, config: { source: { object: { b: eye, t: eye } } } }, () => true, edge);
  const room = { x: 100, y: -150 }, pod = { x: 100, y: 150 };   // the door runs along y = 0; pods / leaves bulge to +y
  WB = { bottom: 0, top: 31 }; flags.doorTop = 12; delete flags.doorBottom;
  // Airlock, no Ceiling, shut (it keeps a panel).
  wallDoc.animation = { type: "airlock", duration: 1000, strength: 1, direction: 1 };
  const al = { animType: "airlock", direction: 1, duration: 1000, isDoubleDoor: false };
  SD.placeDoorPanel(Edge, wallDoc, SD.doorPanelShape(wallDoc, coords, 0, 1, al, []), sense);
  let shell = piecesOf();
  ok(shell.length && shell.every(e => e.object === null && e.slowDoorsPieceBounds.top === 12), "the shell stands 12 ft (Door Top), not 31 (its wall)");
  ok(shell.every(e => blocks(e, room, 95.3) === false), "the screenshot: a token at 90 ft (above the 31 ft wall) sees over the shell");
  ok(shell.every(e => blocks(e, room, 20.3) === true), "at 15 ft on the room side it's reached through the doorway, under the wall above it: it blocks");
  ok(shell.every(e => blocks(e, pod, 20.3) === false), "at 15 ft outside it, you look over it");
  ok(shell.every(e => blocks(e, pod, 5.3) === true && blocks(e, room, 5.3) === true), "standing, from either side: it blocks");
  // Swing, open: the leaf swings to +y.
  wallDoc.animation = { type: "swing", duration: 1000, strength: 1, direction: 1 };
  const sw = { animType: "swing", strength: 1, direction: 1, isDoubleDoor: false, duration: 1000 };
  SD.placeDoorPanel(Edge, wallDoc, SD.doorPanelShape(wallDoc, coords, 1, 1, sw, []), sense);
  const leaf = piecesOf()[0];
  ok(leaf && blocks(leaf, pod, 20.3) === false, "an open leaf in your own room, your eye above it: you see over it");
  ok(blocks(leaf, room, 20.3) === true, "the same leaf beyond the doorway, eye above the doorway: reached under the wall above, so it blocks");
  ok(blocks(leaf, room, 40) === false, "and from above the whole wall: over it");
  // Curtains, shut: folds stand in the doorway's own line.
  wallDoc.animation = { type: "curtains", duration: 1000, strength: 1, direction: 1 };
  const cu = { animType: "curtains", strength: 1, direction: 1, isDoubleDoor: false, duration: 1000 };
  SD.placeDoorPanel(Edge, wallDoc, SD.doorPanelShape(wallDoc, coords, 0.2, 1, cu, []), sense);
  const folds = piecesOf();
  ok(folds.length && folds.every(e => e.slowDoorsPieceBounds?.top === 12), "curtain folds stand in the doorway's band too");
  ok(folds.some(e => blocks(e, room, 20.3) === true), "seen through the doorway from above it, a fold still blocks");
  // Revolving with Ceiling: its drum is roofed, both sides; no looking down through it.
  wallDoc.animation = { type: "revolving", duration: 1000, strength: 1, direction: 1 };
  flags.ceiling = true;
  const rv = { animType: "revolving", strength: 1, direction: 1, isDoubleDoor: false, duration: 1000 };
  const rvShape = SD.doorPanelShape(wallDoc, coords, 0, 1, rv, []);
  ok(rvShape.roof?.both && rvShape.roof.polygon.length >= 16, "a roofed Revolving door: its drum roofed, straddling the wall");
  SD.placeDoorPanel(Edge, wallDoc, rvShape, sense);
  const rlin = [...edges.values()].find(e => e.id?.includes("door1-lintel"));
  const look = viewer => { const set = new Set([rlin]); SD.revealIdentifyEdges.call({ origin: viewer, config: { source: { object: { b: 20.3, t: 20.3 } } }, edges: set }, () => null); return [...set][0]; };
  ok(look(room) === rlin && look(pod) === rlin, "no looking down through a roofed drum from either side");
  const rroof = SD.roofs.get("door1");
  SD.showRoofs([{ losHeight: 20.3, center: room, document: { elevation: 15 } }]); ok(rroof.g.visible === true, "its roof shows from either side above it");
  // Airlock roof from the room side: only once you're above the whole wall.
  wallDoc.animation = { type: "airlock", duration: 1000, strength: 1, direction: 1 };
  SD.placeDoorPanel(Edge, wallDoc, SD.doorPanelShape(wallDoc, coords, 0, 1, al, []), sense);
  const aroof = SD.roofs.get("door1");
  SD.showRoofs([{ losHeight: 20.3, center: room, document: { elevation: 15 } }]); ok(aroof.g.visible === false, "Airlock roof from the room side at 15 ft: hidden (behind the wall)");
  SD.showRoofs([{ losHeight: 95.3, center: room, document: { elevation: 90 } }]); ok(aroof.g.visible === true, "from the room side above the 31 ft wall: shown");
  // 1.47.0: pieces standing in the doorway (louvre slats turning on their
  // middles, a sliding leaf) are reached through it from either side, at any
  // eye above Door Top; rounding no longer decides.
  wallDoc.animation = { type: "louvres", duration: 1000, strength: 1, direction: 1 };
  for (const t of [0.13, 0.37, 0.5, 0.81]) {
    SD.placeDoorPanel(Edge, wallDoc, SD.doorPanelShape(wallDoc, coords, t, 1, { animType: "louvres", strength: 1, direction: 1, isDoubleDoor: false, duration: 1000 }, []), sense);
    const slats = piecesOf().filter(e => e.id.includes("-slat"));
    ok(slats.length > 2 && slats.every(e => blocks(e, room, 20.3) === true && blocks(e, pod, 20.3) === true), `louvres at ${t}: every slat blocks an eye at 15 ft, from either side (${slats.length})`);
  }
  {
    const pb = piecesOf().find(e => e.slowDoorsPieceBounds)?.slowDoorsPieceBounds;
    const fake = { id: "x", a: { x: 10, y: 1e-9 }, b: { x: 90, y: 1e-9 }, slowDoorsPieceBounds: pb };
    const fake2 = { ...fake, a: { x: 10, y: -1e-9 }, b: { x: 90, y: -1e-9 } };
    ok(pb && [fake, fake2].every(f => blocks(f, room, 20.3) === true && blocks(f, pod, 20.3) === true), "a leaf on the door's line blocks whatever the rounding");
  }
  // 1.47.0: a Revolving door pushed round by a walking token keeps its roof.
  flags.ceiling = true;
  wallDoc.animation = { type: "revolving", duration: 1000, strength: 1, direction: 1 };
  const pushed = SD.passThroughShape(wallDoc, coords, 0.4, 1, { animType: "revolving", strength: 1, direction: 1, isDoubleDoor: false, duration: 1000 }, [], 0.7, 30);
  ok(pushed.roof && pushed.frame && pushed.lintels, "walk-through Revolving: framed and roofed like a clicked one");
  flags.ceiling = false; delete flags.doorTop; WB = { bottom: -Infinity, top: Infinity };
}
// 1.47.37: door pieces carry the wall Edge's Proximity distances (pixels), not the document's feet.
{
  const doc = { ...wallDoc, sight: 30, threshold: { sight: 14, light: null, sound: null, attenuation: false } };
  doc.object = { edge: { id: "wall.door1", threshold: { sight: 14 * 20, light: null, sound: null, attenuation: false } } };
  const realBefore = canvas.edges.get?.("wall.door1");
  const t = SD.leafThreshold(doc);
  ok(t.sight === 280, `a piece's threshold is the wall Edge's (pixels): ${t.sight}`);
  delete doc.object;
  const t2 = SD.leafThreshold({ ...doc, object: null, id: "nowhere" });
  ok(t2.sight === 280 && t2.light === null && t2.attenuation === false, `no real Edge: the document's 14 ft as pixels (${t2.sight})`);
  const piece = SD.makeLeafEdge(Edge, { ...doc, object: { edge: { id: "wall.door1", threshold: { sight: 280 } } } }, "slow-doors-door1-leafA", [0, 0, 100, 0], { sight: 30 }, true);
  ok(piece.threshold?.sight === 280, "makeLeafEdge: the piece's threshold in pixels");
}
console.log(fail ? `${fail} failed` : "all passed"); process.exitCode = fail ? 1 : 0;
