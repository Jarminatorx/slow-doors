import { barLayout } from "../core/bars.js";
import { risingLights } from "../core/lights.js";
import { REVEAL_WALL_SNAP_PX } from "../core/reveal.js";
import { distanceToSegment, segmentLength } from "../core/segment.js";
import { light, lintel, pieceInfo } from "../core/shape.js";
import { blastRadius } from "../core/spray.js";
import { typeOf } from "../types/registry.js";
import { animationOf, doorAnimation } from "./door-state.js";
import { doors } from "./doors.js";
import { isGlassDoor } from "./edges.js";
import { doorFlags } from "./flags.js";
import { doorBand, doorFrame, doorLintels, gridDistance, readsHeightBounds, wallBelowDoor } from "./heights.js";
import { doorMeshesOf } from "./images.js";
import { glassParts } from "./murals.js";
import { pieceDetail, quality } from "./settings.js";

const REVEAL_WALL_MARGIN = 0.03; // radians a reveal's side stays inside the wall it runs into

export function doorBarLayout(doorDoc) {
  const { bars, barRatio, barRandomness, barSeed } = doorFlags(doorDoc);
  if (bars < 2 || !typeOf(doorAnimation(doorDoc).animType).barred) return [];
  return barLayout(doorDoc.id, bars, barRatio, barRandomness, barSeed, segmentLength(doorDoc.c), 0);
}

// A door that lets something through while shut keeps a panel then, and its real Edge is held open.
export function keepsClosedPanel(doorDoc, bars) {
  return bars.length > 0 || typeOf(doorAnimation(doorDoc).animType).closedPanel;
}

// How far each side of a door's reveal may lean out, { [side]: { a, b }, walls }: radians from straight ahead at the
// door's two ends, null where no wall caps it. `walls`: every sight-blocking wall's segment, for cutting a side short.
function revealLimits(doorDoc, coords) {
  const key = coords.join(",");
  const { caches } = doors.ensure(doorDoc);
  if (caches.revealLimits?.key === key) return caches.revealLimits.value;
  const [x1, y1, x2, y2] = coords;
  const L = Math.hypot(x2 - x1, y2 - y1);
  const limits = { 1: { a: null, b: null }, [-1]: { a: null, b: null }, walls: [] };
  if (L > 0) {
    const ux = (x2 - x1) / L, uy = (y2 - y1) / L;
    const ends = { a: { x: x1, y: y1, ox: -ux, oy: -uy }, b: { x: x2, y: y2, ox: ux, oy: uy } };
    const OPEN = globalThis.CONST?.WALL_DOOR_STATES?.OPEN ?? 1;
    for (const wall of globalThis.canvas?.walls?.placeables ?? []) {
      const doc = wall?.document;
      if (!doc || doc.id === doorDoc.id || !(Number(doc.sight) > 0)) continue;
      if (doc.door && doc.ds === OPEN) continue;
      const [wx1, wy1, wx2, wy2] = doc.c ?? [];
      if (![wx1, wy1, wx2, wy2].every(Number.isFinite)) continue;
      limits.walls.push([wx1, wy1, wx2, wy2]);
      for (const [name, e] of Object.entries(ends)) {
        let px, py;
        if (Math.hypot(wx1 - e.x, wy1 - e.y) <= REVEAL_WALL_SNAP_PX) { px = wx2; py = wy2; }
        else if (Math.hypot(wx2 - e.x, wy2 - e.y) <= REVEAL_WALL_SNAP_PX) { px = wx1; py = wy1; }
        else continue;
        const len = Math.hypot(px - e.x, py - e.y);
        if (len <= REVEAL_WALL_SNAP_PX) continue;
        const wx = (px - e.x) / len, wy = (py - e.y) / len;
        for (const side of [1, -1]) {
          const ahead = wx * (-uy * side) + wy * (ux * side);
          if (ahead <= 0) continue; // runs off to the other side: no cap here
          const lean = Math.atan2(wx * e.ox + wy * e.oy, ahead) - REVEAL_WALL_MARGIN;
          limits[side][name] = Math.min(limits[side][name] ?? Infinity, lean);
        }
      }
    }
  }
  caches.revealLimits = { key, value: limits };
  return limits;
}

// The sight-blocking walls within a door's Blast Radius and a square, { mx, my, walls }, which keep its fragments in their room.
function fragmentWalls(doorDoc) {
  const [x1, y1, x2, y2] = doorDoc.c ?? [];
  if (![x1, y1, x2, y2].every(Number.isFinite)) return null;
  const reach = blastRadiusPx(doorDoc) + Math.hypot(x2 - x1, y2 - y1) / 2 + (canvas.dimensions?.size ?? 100);
  const key = `${doorDoc.c.join(",")}:${Math.round(reach)}`;
  const { caches } = doors.ensure(doorDoc);
  if (caches.roomWalls?.key === key) return caches.roomWalls.value;
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
  const walls = revealLimits(doorDoc, doorDoc.c).walls.filter(([ax, ay, bx, by]) =>
    distanceToSegment({ x: mx, y: my }, [ax, ay, bx, by]) <= reach);
  const out = walls.length ? { mx, my, walls } : null;
  caches.roomWalls = { key, value: out };
  return out;
}

/** A wall changed somewhere: what each door remembers of the walls around it goes. */
export function forgetNearbyWalls() {
  for (const door of doors) door.caches.revealLimits = door.caches.roomWalls = null;
}

function pixelsPerUnit() {
  const d = canvas.dimensions;
  return d?.distancePixels ?? (d ? d.size / d.distance : null);
}

function blastRadiusPx(doorDoc) {
  return blastRadius(doorFlags(doorDoc), pixelsPerUnit());
}

// What the scene supplies to a type's functions. Each field is read on first use: a frame needs two or three of them.
export class SceneEnv {
  #doc; #coords; #band; #limits;
  constructor(doorDoc, coords) { this.#doc = doorDoc; this.#coords = coords; }
  get gridSize() { return canvas.dimensions?.size ?? 100; }
  get gridDistance() { return gridDistance(); }
  get pixelsPerUnit() { return pixelsPerUnit(); }
  get detail() { return pieceDetail(); }
  get lightStrips() { return quality().irisStrips; }
  get band() { return this.#band ??= doorBand(this.#doc); }
  get revealLimits() { return this.#limits ??= revealLimits(this.#doc, this.#coords); }
  get meshCount() { return doorMeshesOf(this.#doc).length; }
  get roomWalls() { return fragmentWalls(this.#doc); }
}

// A door's settings as its type's functions take them, read now. `leafConfig`: its animation settings, which a movement's frame holds.
export function settingsOf(doorDoc, coords, leafConfig, bars = [], closing = false) {
  return { id: doorDoc.id, coords, flags: doorFlags(doorDoc), strength: leafConfig.strength, direction: leafConfig.direction,
    isDoubleDoor: leafConfig.isDoubleDoor, duration: leafConfig.duration, slam: leafConfig.slam, bars, closing,
    glassGaps: bars.length > 0 && isGlassDoor(doorDoc) && glassParts(doorDoc) === "gaps" };
}

export const settingsNow = (doorDoc, coords) => settingsOf(doorDoc, coords, animationOf(doorDoc));

export function doorShapeBase(doorDoc, coords, progress, targetState, leafConfig, closedBars) {
  const closing = targetState !== 1;
  return typeOf(leafConfig.animType).shape(settingsOf(doorDoc, coords, leafConfig, closedBars, closing), closing ? 1 - progress : progress, new SceneEnv(doorDoc, coords));
}

// A door's frame: a type with a ceiling brings the roof.
export function typeFrame(doorDoc, coords, leafConfig) {
  const type = typeOf(leafConfig.animType);
  return doorFrame(doorDoc, coords, type.ceiling ? () => type.roof(settingsOf(doorDoc, coords, leafConfig), new SceneEnv(doorDoc, coords)) : null);
}

// Light pieces are for Penumbra, which casts their shadows. A barred door's bars stop the light themselves.
export function doorLightsWanted(doorDoc, animType, closedBars = []) {
  if (closedBars.length) return false;
  if (!readsHeightBounds()) return false;
  if (!quality().doorLight) return false;
  return true;
}

// [{ segment, bottom, top }] for a door at `openness` (0..1). A type with no blockers of its own answers as a rising door.
export function doorLightBlockers(doorDoc, coords, leafConfig, openness) {
  const blockers = typeOf(leafConfig.animType).lightBlockers ?? risingLights;
  return blockers(settingsOf(doorDoc, coords, leafConfig), openness, new SceneEnv(doorDoc, coords));
}

// The light pieces a door needs beside its own, [{ segment, bottom, top }], with the height its pieces stop light to
// (`doorLight`) or the word that it brings light pieces of its own (`ownLights`).
function doorLights(doorDoc, coords, leafConfig, openness) {
  if (typeOf(leafConfig.animType).lightBlockers) return { ownLights: true, lights: doorLightBlockers(doorDoc, coords, leafConfig, openness) };
  const band = doorBand(doorDoc);
  if (!(band.top > band.bottom)) return null;
  const lights = [];
  if (!(band.wallTop <= band.top)) lights.push({ segment: [...coords], bottom: band.top, top: band.wallTop });
  const below = wallBelowDoor(doorDoc);
  if (below) lights.push({ segment: [...coords], ...below });
  return { doorLight: { bottom: band.bottom, top: band.top }, lights };   // top Infinity: as tall as its wall
}

// A shape's frame, roof, light pieces and lintels: every edge the door places reads its heights from one frame.
// Walk-through shapes need them too, or a Revolving door's roof vanishes while a token pushes it round.
function framedShape(doorDoc, coords, bare, openness, leafConfig, closedBars) {
  const pieces = [...bare.pieces];
  const shape = { ...bare, pieces };
  shape.frame = typeFrame(doorDoc, coords, leafConfig);
  if (shape.frame.roof) shape.roof = shape.frame.roof;
  // Closed, the door's own Edge stops light as it is. A roofed door stops it at every height.
  const lit = !shape.frame.roof && doorLightsWanted(doorDoc, leafConfig.animType, closedBars) ? doorLights(doorDoc, coords, leafConfig, openness) : null;
  if (lit) {
    shape.doorLight = lit.doorLight ?? null;
    shape.ownLights = lit.ownLights ?? false;
    // Before the reveal pieces: the order the edges have always been laid in.
    const reveals = pieces.findIndex(p => p.role === "reveal");
    pieces.splice(reveals < 0 ? pieces.length : reveals, 0, ...lit.lights.map((l, n) => light(l.segment, n, l)));
  }
  doorLintels(doorDoc, coords).forEach((l, n) => pieces.push(lintel(l.segment, n, l)));
  return shape;
}

// The panel for a door at `progress` (0..1) toward `targetState` (1 open, 0 closed), as placeDoorPanel takes it.
// `closedBars`: its bar layout at rest, empty for a solid door.
export function doorPanelShape(doorDoc, coords, progress, targetState, leafConfig, closedBars) {
  const shape = doorShapeBase(doorDoc, coords, progress, targetState, leafConfig, closedBars);
  const openness = targetState === 1 ? progress : 1 - progress;
  shape.pieceInfo = pieceInfo(leafConfig.animType, openness, coords);
  return framedShape(doorDoc, coords, shape, openness, leafConfig, closedBars);
}

// The panel at push `s` (signed openness) toward `side` (+1/-1). `at`: where the token crosses (0..1). `gapPx`: how wide
// it parts double curtains.
export function passThroughShape(doorDoc, coords, s, side, leafConfig, bars, at, gapPx) {
  const shape = passThroughBase(doorDoc, coords, s, side, leafConfig, bars, at, gapPx);
  return shape.frame ? shape : framedShape(doorDoc, coords, shape, Math.min(Math.abs(s), 1), leafConfig, bars);
}

function passThroughBase(doorDoc, coords, s, side, leafConfig, bars, at, gapPx) {
  return typeOf(leafConfig.animType).passShape(settingsOf(doorDoc, coords, leafConfig, bars), { s, side, at, gap: gapPx }, new SceneEnv(doorDoc, coords));
}

// What a token touches when it reaches a door: the doorway line, or an Airlock's curved shell, which stands out of it.
export function doorTouchSegments(doc) {
  const { touch } = typeOf(doorAnimation(doc).animType);
  if (touch && doorFlags(doc).enabled) {
    const coords = [...doc.c];
    const shell = touch(settingsNow(doc, coords), new SceneEnv(doc, coords));
    if (shell.length) return shell;
  }
  return [doc.c];
}
