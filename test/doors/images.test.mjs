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
eval(src + "\nglobalThis.SD = { animateDoorEdges, doorImages, fadeOverheadDoors, removeDoorImages, drawDoorPieces };");
hooks.init.forEach(f => f());
const { animateDoorEdges, doorImages } = SD;
const step = ms => { now += ms; for (const f of [...tickers]) f(); };
let fail = 0; const ok = (c, m) => { if (!c) { console.log("FAIL", m); fail++; } };
const deg = r => Math.round(r * 180 / Math.PI);

animateDoorEdges(wallDoc, 1, 1000, 1, "louvres", 1);
step(500);
let img = doorImages.get("door1");
ok(img && img.sprites.length === 10, "10 pieces for 10 slats");
ok(mesh.renderable === false, "Foundry's door image hidden while slats turn");
ok(img.textures.map(t => Math.round(t.frame.x)).join() === "0,40,80,120,160,200,240,280,320,360" && img.textures.every(t => Math.abs(t.frame.width - 40) < 1e-9), "slice: each piece shows its own tenth of the texture");
ok(img.sprites.every(s => Math.abs(s.width - 20) < 1e-9), "pieces as long as Foundry draws a tenth of the door");
console.log("thickness half open:", img.sprites[0].height.toFixed(2), "px (closed 30, open 4.5)");
ok(Math.abs(img.sprites[0].height - 30 * (1 - 0.85 * 0.5)) < 1e-6, "pieces half-thinned at 45 degrees");
console.log("mid-open piece angles:", img.sprites.map(s => deg(s.rotation)).join(" "), "| centres x:", img.sprites.map(s => s.x).join(" "));
for (let i = 0; i < 6; i++) step(100); await new Promise(r => setTimeout(r, 0));
img = doorImages.get("door1");
ok(img && img.sprites.every(s => deg(s.rotation) === 90 && Math.abs(s.height - 4.5) < 1e-6), "open: pieces edge-on and thin (15% of 30px)");
wallDoc.ds = 0;
animateDoorEdges(wallDoc, 0, 1000, 1, "louvres", 1);
for (let i = 0; i < 12; i++) step(100); await new Promise(r => setTimeout(r, 0));
ok(doorImages.get("door1") === img && mesh.renderable === false && img.sprites.every(s => s.rotation === 0), "closed: pieces stay drawn, flush (no switch back to Foundry's image)");
SD.removeDoorImages("door1");
ok(img.textures.every(t => t.gone) && !base.gone && mesh.renderable === true, "removed: slice textures freed, shared door texture kept, Foundry's image back");
// tile mode + switching back to Foundry
flags.graphic = "tile"; wallDoc.ds = 1;
animateDoorEdges(wallDoc, 1, 1000, 1, "louvres", 1); step(300);
img = doorImages.get("door1");
ok(img.mode === "tile" && img.textures.length === 0 && img.sprites.every(s => s.texture === mesh.texture), "tile: every piece shows the whole texture");
flags.graphic = "core"; step(100);
ok(!doorImages.has("door1") && mesh.renderable === true, "Foundry mode: no pieces, normal door image");

// ---------- curtains (double, reversed: gathers to the middle)
delete flags.graphic; wallDoc.ds = 1; wallDoc.animation = { type: "curtains", duration: 1000, strength: 1, direction: 2, double: true };
animateDoorEdges(wallDoc, 1, 1000, 1, "curtains", 2); step(500);
img = doorImages.get("door1");
const folds = img.sprites.filter(s => s.visible);
console.log(`curtains half open: ${folds.length} fold pieces; mirrored pieces: ${folds.filter(s => s.scale.x < 0).length}`);
ok(folds.length > 10, "curtain folds each carry a piece of the texture");
const covered = img.textures.reduce((a, t) => a + t.frame.width, 0);
ok(Math.abs(covered - 400) < 1e-6, "the fold pieces together show the whole texture once (400px)");
ok(folds.some(s => s.scale.x < 0) && folds.some(s => s.scale.x > 0), "the half running the other way is mirrored");
for (let i = 0; i < 6; i++) step(100); await new Promise(r => setTimeout(r, 0));
ok(doorImages.has("door1") && mesh.renderable === false, "open curtains stay bunched as pieces");
wallDoc.ds = 0; animateDoorEdges(wallDoc, 0, 1000, 1, "curtains", 2); for (let i = 0; i < 12; i++) step(100); await new Promise(r => setTimeout(r, 0));
ok(doorImages.has("door1") && mesh.renderable === false && doorImages.get("door1").sprites.every(s => Math.abs(s.y) < 1e-9), "closed curtains: flat pleat pieces stay drawn");

// ---------- iris
wallDoc.animation = { type: "iris", duration: 1000, strength: 1, direction: 1 }; wallDoc.ds = 1;
animateDoorEdges(wallDoc, 1, 1000, 1, "iris", 1); step(20);
img = doorImages.get("door1");
ok(img?.sprites.length === 8 && mesh.renderable === false, "iris: 8 blades drawn from the very start");
step(480);
ok(img.container.sortLayer === 999, "iris blades overhead once opening");
for (let i = 0; i < 6; i++) step(100); await new Promise(r => setTimeout(r, 0));
ok(doorImages.get("door1") === img && mesh.renderable === false && img.sprites.every(s => s.visible), "iris fully open: blades stay in their ring, no Foundry ghost");
const ringR = img.sprites.map(s => Math.hypot(s.x - 100, s.y));
ok(ringR.every(r => Math.abs(r - 115) < 1e-6), "blades sit on the ring (115px)");
wallDoc.ds = 0; animateDoorEdges(wallDoc, 0, 1000, 1, "iris", 1); for (let i = 0; i < 12; i++) step(100); await new Promise(r => setTimeout(r, 0));
console.log("iris closed dbg", doorImages.get("door1") === img, img.sprites.map(s => s.y.toFixed(2)).join(","), img.container.sortLayer);
ok(doorImages.get("door1") === img && img.sprites.every(s => Math.abs(s.y) < 1e-6) && img.container.sortLayer !== 999, "iris closed: blades back in the doorway, not overhead");

// ---------- garage
wallDoc.animation = { type: "garage", duration: 1000, strength: 1, direction: 1 }; wallDoc.ds = 1;
canvas.dimensions = { size: 100, distance: 5, distancePixels: 20 };
animateDoorEdges(wallDoc, 1, 1000, 1, "garage", 1); step(500);
img = doorImages.get("door1");
// 11ft = 220px, 4 panels of 55px; half open (eased 0.5) the door has travelled 110px: the top 2 panels are flat
const vis = img.sprites.map(s => s.visible ? s.height.toFixed(0) + "@" + s.y.toFixed(0) : "-");
console.log("garage half open (strip, panels):", vis.join(" "));
ok(img.sprites.length === 5 && img.sprites[0].visible && img.sprites[0].height === 30, "door edge still in the doorway");
ok(Math.abs(img.sprites[1].height - 55) < 1e-6 && Math.abs(img.sprites[1].y - 82.5) < 1e-6 && Math.abs(img.sprites[2].y - 27.5) < 1e-6 && !img.sprites[3].visible, "top panels laid flat on the tracks, the rest still going up");
ok(img.textures[1].frame.height === 75 && img.textures[2].frame.y === 75, "slice: each panel shows its band of the texture");
ok(img.container.sortLayer === 999, "drawn above tokens");
for (let i = 0; i < 6; i++) step(100); await new Promise(r => setTimeout(r, 0));
ok(doorImages.has("door1") && !img.sprites[0].visible && Math.max(...img.sprites.slice(1).map(s => s.y + s.height / 2)) === 220, "open: panels end to end, 11ft = 220px in");
wallDoc.ds = 0; wallDoc.animation.direction = 2;
animateDoorEdges(wallDoc, 0, 1000, 1, "garage", 2); step(200);
ok(doorImages.get("door1").sprites[1].y < 0, "reversed Open Direction: inside is the other side");
for (let i = 0; i < 11; i++) step(100); await new Promise(r => setTimeout(r, 0));
ok(doorImages.has("door1") && img.sprites[0].visible && img.sprites.slice(1).every(s => !s.visible) && mesh.renderable === false, "closed garage: just the door in the doorway, still ours");

// ---------- garage fade: a token under the raised door
wallDoc.ds = 1; wallDoc.animation.direction = 1;
animateDoorEdges(wallDoc, 1, 1000, 1, "garage", 1); for (let i = 0; i < 11; i++) step(100); await new Promise(r => setTimeout(r, 0));
img = doorImages.get("door1");
canvas.tokens.placeables = [{ isOwner: true, center: { x: 100, y: 60 } }];
ok(img.fade && img.fade.halfDepth === 110, "fade area is the raised door");
for (let i = 0; i < 40; i++) SD.fadeOverheadDoors();
ok(Math.abs(img.container.alpha - 0.25) < 1e-9, "fades while your token is underneath (Overhead Opacity, 25% by default)");
canvas.tokens.placeables[0].center = { x: 100, y: -60 };
for (let i = 0; i < 40; i++) SD.fadeOverheadDoors();
ok(img.container.alpha === 1, "back to solid when it walks out");
canvas.tokens.placeables[0] = { isOwner: false, center: { x: 100, y: 60 } };
for (let i = 0; i < 40; i++) SD.fadeOverheadDoors();
ok(img.container.alpha === 1, "someone else's token doesn't fade it for you");
wallDoc.ds = 0; animateDoorEdges(wallDoc, 0, 1000, 1, "garage", 1); for (let i = 0; i < 12; i++) step(100); await new Promise(r => setTimeout(r, 0));

// ---------- double louvres: two meshes, right half mirrored; flipped texture
const mesh2 = new Container(); mesh2.texture = mesh.texture; mesh2.scale = { x: -0.25, y: 0.1 }; mesh2.renderable = true; primary.addChild(mesh2);
mesh.scale = { x: 0.25, y: -0.1 };                        // each half drawn 100px long; Flip Door Texture on
wallDoc.object.doorMeshes = [mesh, mesh2];
wallDoc.animation = { type: "louvres", duration: 1000, strength: 1, direction: 1, double: true }; wallDoc.ds = 1;
animateDoorEdges(wallDoc, 1, 1000, 1, "louvres", 1); step(300);
img = doorImages.get("door1");
const fr = img.textures.map(t => [Math.round(t.frame.x), Math.round(t.frame.width)]);
console.log("double louvres, texture per slat:", fr.map(([x, w]) => `${x}+${w}`).join(" "), "| mirrored:", img.sprites.map(s => s.scale.x < 0 ? "M" : "-").join(""));
ok(fr.slice(0, 5).map(f => f[0]).join() === "0,80,160,240,320" && fr.slice(5).map(f => f[0]).join() === "320,240,160,80,0", "each half shows the whole texture, right half as its mirror");
ok(img.sprites.slice(0, 5).every(s => s.scale.x > 0) && img.sprites.slice(5).every(s => s.scale.x < 0), "right half pieces mirrored");
ok(img.sprites.every(s => s.scale.y < 0), "Flip Door Texture followed");
ok(Math.abs(img.closedLength - 200) < 1e-9 && img.sprites.every(s => Math.abs(s.width - 20) < 1e-9), "both halves together span the door");
// ---------- 1.47.5: pieces at their own height keep their overhead fade across redraws
{
  const pcs = () => [0, 1, 2].map(i => ({ segment: [i * 60, 0, i * 60 + 50, 0], window: [i / 3, (i + 1) / 3], alpha: 1, elevation: 20 }));
  SD.drawDoorPieces(wallDoc, pcs(), { byHeight: true });
  const im = doorImages.get("door1");
  const sp = im.sprites[0];
  ok(sp.alpha === 1 && sp._sdAlpha === 1, "loose piece drawn at full opacity");
  sp._sdFade = 0.25;                                   // faded: a token is under it
  for (let k = 0; k < 5; k++) SD.drawDoorPieces(wallDoc, pcs(), { byHeight: true });
  ok(Math.abs(sp.alpha - 0.25) < 1e-9, `redraws keep the fade, no compounding, no full-opacity frame (alpha ${sp.alpha})`);
  ok(sp._sdAlpha === 1, "own opacity stays the piece's");
}
console.log(fail ? `${fail} failed` : "all passed"); process.exitCode = fail ? 1 : 0;
