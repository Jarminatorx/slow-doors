import fs from "fs";
let src = fs.readFileSync(new URL("../../slow-doors.js", import.meta.url), "utf8")
  .replace(/^import .*$/gm, "")
  .replace("installWallConfigUI(", "(()=>{})(");
src = src.replace("let revealAvailable = false;", "let revealAvailable = true;");
// --- mocks
let now = 0; globalThis.performance = { now: () => now };
const tickers = new Set();
class Edge { constructor(a, b, o) { Object.assign(this, o); this.a = a; this.b = b; } }
const edges = new Map(); edges.level = { id: "L1" };
globalThis.PIXI = { Point: class { constructor(x, y) { this.x = x; this.y = y; } }, UPDATE_PRIORITY: { HIGH: 25 } };
globalThis.CONST = { EDGE_SENSE_TYPES: { NONE: 0, NORMAL: 20 }, WALL_DOOR_STATES: { CLOSED: 0, OPEN: 1 }, WALL_DOOR_TYPES: { NONE: 0 } };
const hooks = {}; globalThis.firedEvents = []; globalThis.Hooks = { on: (n, f) => (hooks[n] ??= []).push(f), once: (n, f) => (hooks[n] ??= []).push(f), callAll: (n, ...a) => firedEvents.push(n) };
globalThis.game = { settings: { settings: new Map(), get: () => false, register() {} }, modules: new Map([["slow-doors", {}]]), user: { isGM: true }, i18n: { localize: k => k } };
const flags = { enabled: true };
const wallDoc = { id: "door1", c: [0, 0, 100, 0], ds: 0, door: 1, dir: 0, threshold: {}, move: 20, sight: 20, light: 20, sound: 20,
  animation: { type: "swing", duration: 1000, strength: 1, direction: 1 }, getFlag: (_, k) => flags[k], flags: {} };
wallDoc.object = { edge: new Edge({ x: 0, y: 0 }, { x: 100, y: 0 }, { id: "door1", move: 20, sight: 20, light: 20, sound: 20 }) };
wallDoc.parent = { walls: new Map([["door1", wallDoc]]) };
edges.set("door1", wallDoc.object.edge);
globalThis.canvas = { ready: true, edges, get scene() { const p = globalThis.wallDoc?.parent ?? (typeof wallDoc !== "undefined" ? wallDoc.parent : null); if (p) { p.levels ??= []; return p; } return { levels: [] }; }, dimensions: { size: 100 },
  app: { ticker: { add: f => tickers.add(f), remove: f => tickers.delete(f), addOnce() {} } },
  perception: { update() {}, initialize() {}, applyRenderFlags() {} }, visibility: {}, tokens: { placeables: [] },
  walls: { placeables: [], get: () => null } };
const getWallBounds = () => ({ bottom: -Infinity, top: Infinity }), wallBoundsProvider = () => "flag", libWrapperCompat = { register: () => false };
const wallHeightCompat = globalThis.wallHeightCompat ?? { heightsApply: () => !!globalThis.WALL_HEIGHT_ON, sourceSpan: p => { const o = p?.config?.source?.object ?? p?.origin?.object ?? p?.object; if (!o) return null; const e = o.elevation ?? o.document?.elevation; return { b: o.b ?? e ?? -Infinity, t: o.t ?? e ?? Infinity }; }, blocksSpan: (s, b, t) => s.b >= b && s.t <= t, eyeOf: t => (Number.isFinite(Number(t?.losHeight)) ? Number(t.losHeight) : null) };
globalThis.perceptiveCompat = { isActive: () => false, touches: () => false, peek: () => null }; globalThis.penumbraCompat = { isActive: () => false, readsHeightBounds: () => false, wantsLightThrottle: () => false };
eval(src + "\nglobalThis.SD = { animateDoorEdges, activeAnimations, doorShapeBase };");
const { animateDoorEdges, activeAnimations, doorShapeBase } = SD; globalThis.revealAvailable = true;
const step = ms => { now += ms; for (const f of [...tickers]) f(); };
// the leaf's free end tells us how open a swing door is: angle from the doorway
const angle = () => { const e = edges.get("slow-doors-door1-leafA"); return e ? Math.round(Math.atan2(e.b.y - e.a.y, e.b.x - e.a.x) * 180 / Math.PI) : null; };
let fail = 0; const ok = (c, m) => { if (!c) { console.log("FAIL", m); fail++; } };

// The 'glitchydoor' scene (1.30.1 bug report): a garage on a convex corner, the wall bending 45° at its end.
const scene = { walls: [{"_id": "wygoPxyV1ZXDxMwU", "c": [300, 500, 488, 450], "sight": 20, "door": 0, "ds": 0, "animation": null}, {"_id": "DUu7mZbXdhtu9uTb", "c": [488, 450, 663, 600], "sight": 20, "door": 1, "ds": 1, "animation": {"type": "garage", "direction": 1, "double": false, "duration": 750, "flip": false, "strength": 1, "texture": "modules/slow-doors/assets/door.webp"}}, {"_id": "V5M1cHpPTXHsG4ha", "c": [662, 599, 837, 587], "sight": 20, "door": 0, "ds": 0, "animation": null}, {"_id": "2jHLqJqDJhUeUqOQ", "c": [837, 587, 837, 424], "sight": 20, "door": 0, "ds": 0, "animation": null}, {"_id": "zQmBp5QEWO7bA0Gw", "c": [837, 424, 1025, 400], "sight": 20, "door": 1, "ds": 0, "animation": {"type": "swing", "direction": 1, "double": false, "duration": 1750, "flip": false, "strength": 1, "texture": "modules/slow-doors/assets/door.webp"}}, {"_id": "UlkgCcRDYETLaUIU", "c": [1025, 400, 1150, 400], "sight": 20, "door": 0, "ds": 0, "animation": null}, {"_id": "96YZJdoB94e8GGic", "c": [1100, 600, 1237, 687], "sight": 20, "door": 1, "ds": 0, "animation": {"type": "swing", "texture": "modules/baileywiki-content/assets/textures/buildings/portals/bw_door_wood_mahogany_05_side2.webp", "flip": false, "double": false, "direction": 1, "duration": 1750, "strength": 1}}, {"_id": "pR6VDmEAImQmVds9", "c": [1237, 687, 1150, 800], "sight": 20, "door": 0, "ds": 0, "animation": null}, {"_id": "JpIdMTugOfdVJyHQ", "c": [1150, 400, 1100, 600], "sight": 20, "door": 0, "ds": 0, "animation": null}] };
const W = scene.walls.map(w => ({ document: { ...w, id: w._id } }));
canvas.walls.placeables = W;
canvas.dimensions = { size: 100, distance: 5, distancePixels: 20 };
const g = scene.walls.find(w => w._id === "DUu7mZbXdhtu9uTb");
const flagsG = { enabled: true };
const doc = { id: g._id, c: g.c, ds: 0, door: 1, dir: 0, threshold: {}, move: 20, sight: 20, light: 20, sound: 20, animation: g.animation, getFlag: (_, k) => flagsG[k], flags: {} };
const T = [450, 750];
const cr = (ax, ay, bx, by, px, py) => (bx - ax) * (py - ay) - (by - ay) * (px - ax);
const segX = (p, q, s) => { const [a,b,c,d]=s; const d1=cr(p[0],p[1],q[0],q[1],a,b), d2=cr(p[0],p[1],q[0],q[1],c,d), d3=cr(a,b,c,d,p[0],p[1]), d4=cr(a,b,c,d,q[0],q[1]); return d1*d2<0 && d3*d4<0; };
const others = scene.walls.filter(w => w._id !== g._id).map(w => w.c);
const distTo = (x, y, s) => { const [a,b,c,d]=s, L2=(c-a)**2+(d-b)**2; let t=((x-a)*(c-a)+(y-b)*(d-b))/L2; t=Math.max(0,Math.min(1,t)); return Math.hypot(x-a-t*(c-a), y-b-t*(d-b)); };
// Seen directly (not through the doorway, no wall in the way) and not just a hair off a wall.
const inRoom = (x, y) => x >= 250 && x <= 1250 && y >= 187 && y <= 937 && !segX(T, [x, y], g.c) && !others.some(s => segX(T, [x, y], s)) && Math.min(...others.map(s => distTo(x, y, s))) > 2;
// Sample every visible reveal segment every 4px, from whichever end is nearer the door, up to 3000px.
const res = [];
for (let p = 0; p <= 1.0001; p += 0.01) {
  const shape = doorShapeBase(doc, g.c, p, 1, { animType: "garage", direction: 1, strength: 1 }, []);
  let n = 0, ex = null;
  for (const { segment, tag } of shape.reveal ?? []) {
    if (Math.sign(cr(tag.ax, tag.ay, tag.bx, tag.by, ...T)) !== -tag.side) continue;
    let s = segment;
    const near = q => Math.min(Math.hypot(q[0] - 575, q[1] - 525));
    if (near([s[2], s[3]]) < near([s[0], s[1]])) s = [s[2], s[3], s[0], s[1]];
    const len = Math.hypot(s[2] - s[0], s[3] - s[1]);
    for (let k = 0; k * 4 <= Math.min(len, 3000); k++) {
      const f = k * 4 / len, x = s[0] + (s[2] - s[0]) * f, y = s[1] + (s[3] - s[1]) * f;
      if (inRoom(x, y)) { n++; ex ??= `(${x.toFixed(0)},${y.toFixed(0)})`; }
    }
  }
  if (n) res.push(`${p.toFixed(2)}:${n}${ex}`);
}
ok(!res.length, `no blocker in the token's room (${res.join(" ")})`);
console.log(res.length ? `${res.length} of 101 frames show a blocker in the token's room: ` + res.join(" ") : "no frame shows a blocker in the token's room");
const hitT = (P, Q, s) => { const rx = Q[0]-P[0], ry = Q[1]-P[1], sx = s[2]-s[0], sy = s[3]-s[1], den = rx*sy - ry*sx; if (Math.abs(den) < 1e-9) return null; const t = ((s[0]-P[0])*sy - (s[1]-P[1])*sx)/den, u = ((s[0]-P[0])*ry - (s[1]-P[1])*rx)/den; return (t > 1e-6 && u >= 0 && u <= 1) ? t : null; };
let leaks = [];
for (const T2 of [T, [600, 800], [300, 600], [900, 700]]) {
  for (let p = 0.05; p < 0.999; p += 0.01) {
    const shape = doorShapeBase(doc, g.c, p, 1, { animType: "garage", direction: 1, strength: 1 }, []);
    const segs = (shape.reveal ?? []).filter(({ tag }) => Math.sign(cr(tag.ax, tag.ay, tag.bx, tag.by, ...T2)) === -tag.side).map(r => r.segment);
    if (!segs.length) continue;
    for (let k = 1; k < 40; k++) {
      const D = [g.c[0] + (g.c[2]-g.c[0])*k/40, g.c[1] + (g.c[3]-g.c[1])*k/40];
      const far = [T2[0] + (D[0]-T2[0])*1000, T2[1] + (D[1]-T2[1])*1000];
      const hits = [...others, ...segs].map(s => hitT(T2, far, s)).filter(t => t !== null);
      if (!hits.length) leaks.push(`p${p.toFixed(2)} from(${T2}) via k${k}`);
    }
  }
}
ok(!leaks.length, `no sight line leaks through the doorway (${leaks.length})`);
console.log(leaks.length ? `${leaks.length} sight lines through the doorway hit nothing: ${leaks.slice(0, 6).join(", ")}` : "every sight line through the doorway hits a wall or the reveal");

console.log(fail ? `${fail} failed` : "all passed"); process.exitCode = fail ? 1 : 0;
