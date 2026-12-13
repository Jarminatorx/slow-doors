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
globalThis.PIXI = { Point: class { constructor(x, y) { this.x = x; this.y = y; } }, UPDATE_PRIORITY: { HIGH: 25 }, Container, Sprite, Texture, Rectangle: class { constructor(x, y, w, h) { Object.assign(this, { x, y, width: w, height: h }); } } };
globalThis.CONST = { EDGE_SENSE_TYPES: { NONE: 0, NORMAL: 20 }, WALL_DOOR_STATES: { CLOSED: 0, OPEN: 1 }, WALL_DOOR_TYPES: { NONE: 0, DOOR: 1, SECRET: 2 } };
globalThis.CONFIG = { Wall: { animationTypes: { slide: {}, ascend: {}, swivel: {} } } }; globalThis.foundry = { canvas: { groups: { PrimaryCanvasGroup: { SORT_LAYERS: { TOKENS: 700, WEATHER: 1000 } } } } };
const hooks = {}; globalThis.firedEvents = []; globalThis.Hooks = { on: (n, f) => (hooks[n] ??= []).push(f), once: (n, f) => (hooks[n] ??= []).push(f), callAll: (n, ...a) => firedEvents.push(n) };
globalThis.game = { settings: { settings: new Map(), get: () => false, register() {} }, modules: new Map([["slow-doors", {}]]), user: { isGM: false }, i18n: { localize: k => k } };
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
const getWallBounds = () => ({ bottom: -Infinity, top: Infinity }), wallBoundsProvider = () => "flag";
const wallHeightCompat = globalThis.wallHeightCompat ?? { heightsApply: () => !!globalThis.WALL_HEIGHT_ON, sourceSpan: p => { const o = p?.config?.source?.object ?? p?.origin?.object ?? p?.object; if (!o) return null; const e = o.elevation ?? o.document?.elevation; return { b: o.b ?? e ?? -Infinity, t: o.t ?? e ?? Infinity }; }, blocksSpan: (s, b, t) => s.b >= b && s.t <= t, eyeOf: t => (Number.isFinite(Number(t?.losHeight)) ? Number(t.losHeight) : null) };
const libWrapperCompat = { register: () => true }; globalThis.perceptiveCompat = { isActive: () => false, touches: () => false, peek: () => null }; const penumbraCompat = { isActive: () => false, readsHeightBounds: () => false, wantsLightThrottle: () => false };
eval(src + "\nglobalThis.SD = { animateDoorEdges, doorImages, placedEdges, applyDestroyedLook, activeAnimations }; globalThis.SDX = { fragmentTargets };");
hooks.init.forEach(f => f());

const { animateDoorEdges, doorImages, placedEdges } = SD;
const step = ms => { now += ms; for (const f of [...tickers]) f(); };
let fail = 0; const ok = (c, m) => { if (!c) { console.log("FAIL", m); fail++; } };
canvas.dimensions = { size: 100, distance: 5, distancePixels: 20 };   // 10ft = 200px
const bits = () => [...edges.keys()].filter(k => k.includes("-bit")).length;
const moveBlocked = () => edges.has("slow-doors-door1-leafA-move");

// ---------- blast, 3s: bashes then explosion in the last 0.5s
wallDoc.animation = { type: "blast", duration: 3000, strength: 1, direction: 1 }; wallDoc.ds = 1;
animateDoorEdges(wallDoc, 1, 3000, 1, "blast", 1);
const trace = [];
let sawBash = 0, maxFlight = 0;
for (let t = 50; t <= 3000; t += 50) {
  step(50);
  const img = doorImages.get("door1");
  const shown = img ? img.sprites.filter(s => s.visible).length : 0;
  const total = img ? img.sprites.length : 0;
  if (t < 2500 && shown < total) sawBash++;
  if (img && t >= 2500) maxFlight = Math.max(maxFlight, ...img.sprites.filter(s => s.visible).map(s => Math.abs(s.y)));
  if ([500, 1000, 1500, 2000, 2450, 2600, 2750, 2900, 3000].includes(t)) trace.push(`${t}ms ${shown}/${total}${moveBlocked() ? " blocked" : ""}`);
}
await new Promise(r => setTimeout(r, 0));
console.log("blast:", trace.join(" | "));
ok(sawBash > 0, "bashes knock chunks out before the explosion");
ok(maxFlight > 20 && maxFlight <= 200 + 20, `fragments fly out within the radius (furthest ${maxFlight.toFixed(0)}px of 200)`);
ok(doorImages.get("door1")?.sprites.every(s => !s.visible) && mesh.renderable === false && bits() === 0 && !moveBlocked(), "blown open: nothing left (and no Foundry image)");
// closing snaps straight back
wallDoc.ds = 0; animateDoorEdges(wallDoc, 0, 3000, 1, "blast", 1);
ok(!SD.activeAnimations?.has?.("door1") && edges.get("door1").sight === 20 && bits() === 0, "blast closing: instantly closed, no reverse explosion");
wallDoc.ds = 1; animateDoorEdges(wallDoc, 1, 800, 1, "blast", 1); for (let i = 0; i < 20; i++) step(50); await new Promise(r => setTimeout(r, 0));
// under a second: explosion only
wallDoc.ds = 0; animateDoorEdges(wallDoc, 0, 800, 1, "blast", 1); for (let i = 0; i < 20; i++) step(50); await new Promise(r => setTimeout(r, 0));
wallDoc.ds = 1; wallDoc.animation.duration = 800;
animateDoorEdges(wallDoc, 1, 800, 1, "blast", 1); step(50);
const quick = doorImages.get("door1");
ok(quick && Math.max(...quick.sprites.map(s => Math.abs(s.y))) > 0.5 && !moveBlocked(), "under 1s: explodes straight away");
for (let i = 0; i < 20; i++) step(50); await new Promise(r => setTimeout(r, 0));
// debris side follows Open Direction
wallDoc.ds = 0; animateDoorEdges(wallDoc, 0, 800, 1, "blast", 1); for (let i = 0; i < 20; i++) step(50); await new Promise(r => setTimeout(r, 0));
const sideOf = async dir => { wallDoc.animation.direction = dir; wallDoc.ds = 1; animateDoorEdges(wallDoc, 1, 800, dir === 1 ? 1 : 1, "blast", dir); step(300);
  const ys = doorImages.get("door1").sprites.filter(s => s.visible).map(s => s.y); const pos = ys.filter(y => y > 0).length;
  for (let i = 0; i < 20; i++) step(50); await new Promise(r => setTimeout(r, 0));
  wallDoc.ds = 0; animateDoorEdges(wallDoc, 0, 800, 1, "blast", dir); for (let i = 0; i < 20; i++) step(50); await new Promise(r => setTimeout(r, 0));
  return pos / ys.length; };
const a = await sideOf(1), b = await sideOf(2);
console.log(`debris on the + side: ${(a*100).toFixed(0)}% (default), ${(b*100).toFixed(0)}% (reversed)`);
ok(a === 1 && b === 0, "inward (Blast default): all debris to the Open Direction side");

// ---------- sci-fi, 2s: drift out and stay
wallDoc.animation = { type: "scifi", duration: 2000, strength: 1, direction: 1 }; wallDoc.ds = 1;
animateDoorEdges(wallDoc, 1, 2000, 1, "scifi", 1);
step(800); ok(moveBlocked(), "sci-fi blocks movement before halfway");
step(400); ok(!moveBlocked(), "sci-fi passable from halfway");
for (let i = 0; i < 10; i++) step(100); await new Promise(r => setTimeout(r, 0));
const sf = doorImages.get("door1");
ok(sf && sf.sprites.every(s => s.visible && s.alpha === 1) && bits() === sf.sprites.length, "sci-fi fragments stay, full size, still blocking sight");
ok(Math.max(...sf.sprites.map(s => Math.hypot(s.x - 100, s.y))) <= 200 + 110, "within the radius");
wallDoc.ds = 0; animateDoorEdges(wallDoc, 0, 2000, 1, "scifi", 1); for (let i = 0; i < 21; i++) step(100); await new Promise(r => setTimeout(r, 0));
ok(doorImages.get("door1")?.sprites.every(s => s.visible && Math.abs(s.y) < 1e-6) && bits() === 0 && mesh.renderable === false, "sci-fi closed: fragments back in the doorway, still ours");

// ---------- sci-fi ring, spray, randomness, seed
const ringOf = async (setup) => {
  Object.assign(flags, setup);
  wallDoc.animation = { type: "scifi", duration: 1000, strength: 1, direction: 1 }; wallDoc.ds = 1;
  animateDoorEdges(wallDoc, 1, 1000, 1, "scifi", 1); for (let i = 0; i < 11; i++) step(100); await new Promise(r => setTimeout(r, 0));
  const sp = doorImages.get("door1").sprites.map(s => ({ x: s.x, y: s.y, r: Math.hypot(s.x - 100, s.y), rot: s.rotation }));
  wallDoc.ds = 0; animateDoorEdges(wallDoc, 0, 1000, 1, "scifi", 1); for (let i = 0; i < 11; i++) step(100); await new Promise(r => setTimeout(r, 0));
  for (const k of Object.keys(setup)) delete flags[k];
  return sp;
};
const ring = await ringOf({});
ok(ring.every(p => Math.abs(p.r - 200) < 1e-6), "sci-fi default: every piece exactly on the 200px ring");
ok(ring.some(p => p.y > 1) && ring.some(p => p.y < -1), "sci-fi default: all directions (both sides)");
const tangent = ring.every(p => { const ang = Math.atan2(p.y, p.x - 100); const d = Math.abs(Math.sin(p.rot - ang)); return Math.abs(d - 1) < 1e-6; });
ok(tangent, "each piece lies along the ring");
const angles = ring.filter(p => p.y > 0).map(p => Math.atan2(p.y, p.x - 100)).sort((a, b) => a - b);
const gaps = angles.slice(1).map((a, i) => a - angles[i]);
ok(gaps.every(g => Math.abs(g - gaps[0]) < 1e-6), "evenly spaced round the ring");
{ // 1.47.3: evenly round the whole ring, odd piece counts too (no gap at one side's end).
  const gapsOf = r => { const a = r.map(p => Math.atan2(p.y, p.x - 100)).sort((u, v) => u - v);
    return a.map((v, i) => (i ? v - a[i - 1] : v + 2 * Math.PI - a.at(-1))); };
  const g = gapsOf(ring), mean = 2 * Math.PI / ring.length;
  ok(Math.max(...g) < mean * 1.6, `even ring (${ring.length} pieces, widest gap ${(Math.max(...g) / mean).toFixed(2)}x the mean)`);
  const SD2 = globalThis.SDX;
  if (SD2?.fragmentTargets) {
    const seeds = Array.from({ length: 13 }, () => ({ side: 1, spread: 0, distance: 1, spin: 0, delay: 0 }));
    const t = SD2.fragmentTargets([0, 0, 200, 0], seeds, 200, 1, true, 0, 0);
    const g2 = gapsOf(t.map(p => ({ x: p.to[0], y: p.to[1] })));
    ok(Math.max(...g2) < (2 * Math.PI / 13) * 1.6, `13 pieces: no gap (${(Math.max(...g2) / (2 * Math.PI / 13)).toFixed(2)}x)`);
  }
}
const half = await ringOf({ spray: "inward" });
ok(half.every(p => p.y > 0), "inward: a half ring on the Open Direction side only");
// 1.47.2: pieces out past a wall (from the doorway's middle) block nothing there.
{
  Object.assign(flags, { blastRadius: 4 });
  wallDoc.animation = { type: "scifi", duration: 1000, strength: 1, direction: 1 }; wallDoc.ds = 1;
  canvas.walls.placeables = [{ document: { id: "w2", sight: 20, c: [-1000, 50, 1000, 50] } }];
  const wallsChanged = () => { for (const f of hooks.createWall ?? []) f(); };   // as Foundry does on a new wall
  wallsChanged();
  animateDoorEdges(wallDoc, 1, 1000, 1, "scifi", 1); for (let i = 0; i < 11; i++) step(100); await new Promise(r => setTimeout(r, 0));
  const bits = [...edges.entries()].filter(([k]) => /-bit\d+$/.test(k)).map(([, e]) => e);
  ok(bits.length > 4 && bits.every(e => (e.a.y + e.b.y) / 2 < 50), `Sci-fi ring past a wall half a square away: only the pieces on this side block (${bits.length})`);
  canvas.walls.placeables = []; wallsChanged();
  wallDoc.ds = 0; animateDoorEdges(wallDoc, 0, 1000, 1, "scifi", 1); for (let i = 0; i < 11; i++) step(100); await new Promise(r => setTimeout(r, 0));
  delete flags.blastRadius;
}
const spiral = await ringOf({ spray: "spiral" });
const rs = spiral.map(p => p.r);
ok(rs.every((r, i) => i === 0 || r > rs[i - 1]) && Math.abs(rs[0] - 50) < 1e-6 && Math.abs(rs.at(-1) - 200) < 1e-6, `spiral: pieces land further out in door order, 25% to 100% of the radius (${rs[0].toFixed(0)}..${rs.at(-1).toFixed(0)})`);
ok(spiral.some(p => p.y > 1) && spiral.some(p => p.y < -1), "spiral: winds round both sides");
const swarm = await ringOf({ fragmentRandomness: 1 });
ok(swarm.some(p => Math.abs(p.r - 200) > 20), "Randomness 1 scatters the ring");
const s1 = await ringOf({ fragmentRandomness: 1, fragmentSeed: 7 }), s2 = await ringOf({ fragmentRandomness: 1, fragmentSeed: 8 });
ok(JSON.stringify(s1) !== JSON.stringify(s2) && JSON.stringify(s1) === JSON.stringify(await ringOf({ fragmentRandomness: 1, fragmentSeed: 7 })), "Random Seed picks the layout, same seed same layout");
const omniBlast = await (async () => { flags.spray = "omni"; wallDoc.animation = { type: "blast", duration: 800, strength: 1, direction: 1 }; wallDoc.ds = 1;
  animateDoorEdges(wallDoc, 1, 800, 1, "blast", 1); step(300); const ys = doorImages.get("door1").sprites.filter(s => s.visible).map(s => s.y);
  for (let i = 0; i < 20; i++) step(50); await new Promise(r => setTimeout(r, 0)); delete flags.spray; wallDoc.ds = 0; animateDoorEdges(wallDoc, 0, 800, 1, "blast", 1); return ys; })();
ok(omniBlast.some(y => y > 1) && omniBlast.some(y => y < -1), "Blast with All directions sprays both ways");

// ---------- destroyed
flags.destroyed = true;
SD.applyDestroyedLook(wallDoc.object);
ok(mesh.renderable === false, "destroyed door: image hidden");
flags.destroyed = false; SD.applyDestroyedLook(wallDoc.object);
ok(mesh.renderable === true || doorImages.has("door1"), "restored when unticked");
console.log(fail ? `${fail} failed` : "all passed"); process.exitCode = fail ? 1 : 0;
