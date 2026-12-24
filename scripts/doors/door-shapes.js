import { barLayout } from "../core/bars.js";
import { doorwayFrame, lintelsOf, wallBelow } from "../core/heights.js";
import { risingLights } from "../core/lights.js";
import { REVEAL_WALL_SNAP_PX } from "../core/reveal.js";
import { distanceToSegment, segmentLength } from "../core/segment.js";
import { light, lintel, pieceInfo, pushOpenness } from "../core/shape.js";
import { blastRadius } from "../core/spray.js";
import { typeOf } from "../types/registry.js";
import { doors } from "../host/doors.js";
import { isGlassDoor } from "../host/edges.js";
import { doorFlags } from "../host/flags.js";
import { doorBand, gridDistance, lightEdgesRead } from "../host/heights.js";
import { doorMeshesOf } from "../host/images.js";
import { glassParts } from "../host/murals.js";
import { pieceDetail, quality } from "../host/settings.js";
import { animationOf, doorAnimation, doorType } from "./door-state.js";

const REVEAL_WALL_MARGIN = 0.03; // radians a reveal's side stays inside the wall it runs into

function barsOf(doorDoc, type) {
  const { bars, barRatio, barRandomness, barSeed } = doorFlags(doorDoc);
  if (bars < 2 || !type.barred) return [];
  return barLayout(doorDoc.id, bars, barRatio, barRandomness, barSeed, segmentLength(doorDoc.c), 0);
}

export const doorBarLayout = doorDoc => barsOf(doorDoc, doorType(doorDoc));

// A door that lets something through while shut keeps a panel then, and its real Edge is held open.
export function keepsClosedPanel(doorDoc, bars) {
  return bars.length > 0 || doorType(doorDoc).closedPanel;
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
    const OPEN = CONST.WALL_DOOR_STATES.OPEN;
    for (const { document: doc } of canvas.walls.placeables) {
      if (doc.id === doorDoc.id || !(doc.sight > 0)) continue;
      if (doc.door && doc.ds === OPEN) continue;
      const [wx1, wy1, wx2, wy2] = doc.c;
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
class SceneEnv {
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

// A door for one frame, as its type's functions take it: `settings` and `env` are their first and last arguments.
// Everything is read once, on first use. `over` stands in for the door's own: { coords, animation, bars, closing }.
// `animation` is its animation settings, which a movement holds as it started; `closing` says the door is on its way shut.
class DoorView {
  #bars; #settings; #env;
  constructor(doc, { coords = doc.c, animation = doorAnimation(doc), bars = null, closing = false } = {}) {
    Object.assign(this, { doc, coords, animation, closing, type: typeOf(animation.animType) });
    this.#bars = bars;
  }
  get bars() { return this.#bars ??= barsOf(this.doc, this.type); }
  get env() { return this.#env ??= new SceneEnv(this.doc, this.coords); }
  get band() { return this.env.band; }
  get settings() { return this.#settings ??= this.#readSettings(); }
  #readSettings() {
    const { doc, coords, animation, bars, closing } = this;
    return { id: doc.id, coords, flags: doorFlags(doc), strength: animation.strength, direction: animation.direction,
      isDoubleDoor: animation.isDoubleDoor, duration: animation.duration, slam: animation.slam, bars, closing,
      glassGaps: bars.length > 0 && isGlassDoor(doc) && glassParts(doc) === "gaps" };
  }
}

export const doorView = (doc, over) => new DoorView(doc, over);

/** The door as it stands: one that is moving keeps the duration and slam its movement started with. */
export const doorNow = doc => new DoorView(doc, { animation: animationOf(doc) });

/** What the type lays and draws at `openness` (0..1), before the door's heights: { pieces, images }. */
export const typeShape = (view, openness) => view.type.shape(view.settings, openness, view.env);

// A type with a ceiling brings the roof, on a doorway with a top.
function roofOf({ type, settings, env, band }) {
  return type.ceiling && settings.flags.ceiling && Number.isFinite(band.top) ? type.roof(settings, env) : null;
}

// Light pieces are for Penumbra, which casts their shadows. A barred door's bars stop the light themselves.
export const lightPiecesWanted = view => !view.bars.length && lightEdgesRead() && !!quality().doorLight;

/** [{ segment, bottom, top }] for a door at `openness` (0..1). A type with no blockers of its own answers as a rising door. */
export const lightBlockers = (view, openness) => (view.type.lightBlockers ?? risingLights)(view.settings, openness, view.env);

// The light pieces a door needs beside its own, [{ segment, bottom, top }], with the height its pieces stop light to
// (`doorLight`) or the word that it brings light pieces of its own (`ownLights`).
function doorLights(view, openness) {
  if (view.type.lightBlockers) return { ownLights: true, lights: lightBlockers(view, openness) };
  const { band, coords } = view;
  if (!(band.top > band.bottom)) return null;
  const lights = [];
  if (!(band.wallTop <= band.top)) lights.push({ segment: [...coords], bottom: band.top, top: band.wallTop });
  const below = wallBelow(band);
  if (below) lights.push({ segment: [...coords], ...below });
  return { doorLight: { bottom: band.bottom, top: band.top }, lights };   // top Infinity: as tall as its wall
}

// The shape placeDoorPanel takes, from what a type gave (`bare`):
//   pieces, images  the type's, with the door's light pieces and lintels among the pieces
//   pieceInfo       what api.doorPieces reports of a panel that maps onto the door's picture
//   frame           the heights every edge of the door reads
//   roof            the frame's, on a roofed door
//   doorLight       the band its pieces stop light to; ownLights: it brings light pieces of its own
//   passable        tokens walk through it
// A pushed shape needs the frame too, or a Revolving door's roof vanishes while a token pushes it round.
function finished(view, bare, openness, passable) {
  const pieces = [...bare.pieces];
  const frame = doorwayFrame(view.band, view.coords, roofOf(view));
  const shape = { ...bare, pieces, frame };
  if (frame.roof) shape.roof = frame.roof;
  // Closed, the door's own Edge stops light as it is. A roofed door stops it at every height.
  const lit = !frame.roof && lightPiecesWanted(view) ? doorLights(view, openness) : null;
  if (lit) {
    shape.doorLight = lit.doorLight ?? null;
    shape.ownLights = lit.ownLights ?? false;
    // Before the reveal pieces: the order the edges have always been laid in.
    const reveals = pieces.findIndex(p => p.role === "reveal");
    pieces.splice(reveals < 0 ? pieces.length : reveals, 0, ...lit.lights.map((l, n) => light(l.segment, n, l)));
  }
  lintelsOf(view.band, view.coords).forEach((l, n) => pieces.push(lintel(l.segment, n, l)));
  if (passable) shape.passable = true;
  return shape;
}

/** The panel of a door at `openness` (0 shut .. 1 open). */
export function panelShape(view, openness, { passable = false } = {}) {
  const bare = typeShape(view, openness);
  bare.pieceInfo = pieceInfo(view.animation.animType, openness, view.coords);
  return finished(view, bare, openness, passable);
}

/** The panel of a door pushed aside: by a token, or `rattled` in its frame. `push`: { s, side, at, gap }, as core/shape.js describes it. */
export function pushedShape(view, push, { passable = false, rattled = false } = {}) {
  const { passShape, rattleShape } = view.type;
  const shape = rattled && rattleShape ? rattleShape : passShape;
  return finished(view, shape(view.settings, push, view.env), pushOpenness(push), passable);
}

/** The roof over a door whose type has a ceiling, whatever its Ceiling tick says. */
export const typeRoof = view => view.type.roof(view.settings, view.env);

// What a token touches when it reaches a door: the doorway line, or an Airlock's curved shell, which stands out of it.
export function doorTouchSegments(doc) {
  const view = doorNow(doc);
  const { touch } = view.type;
  if (touch && doorFlags(doc).enabled) {
    const shell = touch(view.settings, view.env);
    if (shell.length) return shell;
  }
  return [doc.c];
}
