import { typeOf } from "../types/registry.js";
import { doorTouchSegments } from "../host/door-shapes.js";
import { doorAnimation } from "../host/door-state.js";
import { doors } from "../host/doors.js";
import { realEdgeId } from "../host/edges.js";
import { doorFlags } from "../host/flags.js";
import { doorBand, eyeOf, getWallBounds, heightsApply } from "../host/heights.js";
import { wrap } from "../host/wrap.js";

// A visibility refresh asks for every door, every frame while any door moves, so a retest's answer is kept this long.
const ICON_RECHECK_MS = 200;
const iconTokenAt = new Map();

// Anything that can change what a token sees drops the kept answers.
function dropIconAnswers() {
  for (const door of doors) door.caches.icon = null;
}

// refreshToken fires on every visibility refresh: the answers drop only when a token has moved.
function dropWhenMoved(token) {
  if (!token?.id) return dropIconAnswers();
  const at = `${Math.round(token.x ?? 0)},${Math.round(token.y ?? 0)},${token.document?.elevation ?? 0}`;
  if (iconTokenAt.get(token.id) === at) return;
  iconTokenAt.set(token.id, at);
  dropIconAnswers();
}

// Core shows a door's icon when one of two points beside the door's middle is visible. A leaf that turns about that middle
// hides both from anyone at a slight angle, and core judges them at the wall's elevation, which loses the icon of a shut
// door in a low wall as a token rises above it. When core says hidden, points a little further off are tested as plain
// places on the map.
function doorControlVisible(wrapped, ...args) {
  const visible = wrapped(...args);
  if (visible) return visible;
  const doc = this.wall?.document;
  if (!doc || !canvas.visibility?.tokenVision) return visible;
  const now = performance.now();
  const { caches } = doors.ensure(doc);
  const kept = caches.icon;
  if (kept && now - kept.at < ICON_RECHECK_MS) return kept.v;
  const v = doorControlRetest.call(this, doc, visible);
  caches.icon = { at: now, v };
  return v;
}

// A secret door stays hidden from players, a door of another level hides for other reasons, and a plain Foundry door is
// left to Wall Profile.
function doorControlRetest(doc, visible) {
  // Only doors Slow Doors runs. Plain Foundry doors lose their icon (and
  // picture) the same way under wall heights; that's
  // left to Wall Profile, which handles the look of every wall and door.
  if (!doors.get(doc.id)?.edges.length && !doorFlags(doc).enabled) return visible;
  if (doc.door === CONST.WALL_DOOR_TYPES?.SECRET && !game.user.isGM) return visible;
  if (!canvas.edges?.has(realEdgeId(doc))) return visible;
  const [x1, y1, x2, y2] = doc.c;
  const L = Math.hypot(x2 - x1, y2 - y1);
  if (L <= 0) return visible;
  const ux = (x2 - x1) / L, uy = (y2 - y1) / L, nx = -uy, ny = ux;
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
  const offsets = [[8, 0], [-8, 0], [6, 6], [6, -6], [-6, 6], [-6, -6]]; // along, across the doorway
  const points = offsets.map(([a, b]) => ({ x: mx + ux * a + nx * b, y: my + uy * a + ny * b }));
  // An Airlock's shell stands out of the doorway: from the bulge side it hides
  // the doorway's middle. Also try just outside the shell's middle pieces.
  if (typeOf(doorAnimation(doc).animType).touch) {
    const shell = doorTouchSegments(doc);
    const mid = Math.floor(shell.length / 2);
    for (const seg of shell.slice(Math.max(mid - 1, 0), mid + 1)) {
      const [ax, ay, bx, by] = seg, sl = Math.hypot(bx - ax, by - ay) || 1;
      const sx = (ax + bx) / 2, sy = (ay + by) / 2, px = -(by - ay) / sl, py = (bx - ax) / sl;
      points.push({ x: sx + px * 8, y: sy + py * 8 }, { x: sx - px * 8, y: sy - py * 8 });
    }
  }
  // Core's own two points, just either side of the middle, too.
  const off = Math.min(3, L / 4);
  points.push({ x: mx + nx * off, y: my + ny * off }, { x: mx - nx * off, y: my - ny * off });
  // In line of sight counts, lit or not: seeing a door's place on the map
  // needs sight alone, as with walls.
  const los = losShapes();
  const seen = points.filter(p => canvas.visibility.testVisibility(p, { tolerance: 0 }) || los.some(s => s.contains(p.x, p.y)));
  if (!seen.length) return false;
  // In 3D (Wall Profile's heights), the door must also be in sight at
  // its own height: a sight line from a viewer's eye down to Door Top (or to
  // eye level, for a door taller than the eye) mustn't pass through another
  // wall's height on the way. Without heights, the plain test stands.
  if (!heightsApply()) return true;
  return seen.some(p => doorSeenIn3D(doc, p));
}

// The line-of-sight shapes of this client's active vision sources, lit or not.
function losShapes() {
  const sources = [...(canvas.effects?.visionSources?.values?.() ?? canvas.effects?.visionSources ?? [])];
  return sources.filter(v => v?.active !== false && typeof v?.los?.contains === "function").map(v => v.los);
}

// Whether a vision source sees `p` at the door's height past every other wall's height band on the way.
function doorSeenIn3D(doc, p) {
  const sources = [...(canvas.effects?.visionSources?.values?.() ?? canvas.effects?.visionSources ?? [])].filter(v => v?.active !== false);
  if (!sources.length) return true;
  const doorTop = doorBand(doc).top;
  for (const src of sources) {
    const tok = src.object;
    const ox = Number(src.x ?? src.data?.x ?? tok?.center?.x), oy = Number(src.y ?? src.data?.y ?? tok?.center?.y);
    if (!Number.isFinite(ox) || !Number.isFinite(oy)) return true;
    const eye = eyeOf(tok) ?? Number(tok?.document?.elevation ?? src.elevation ?? 0);
    const target = Number.isFinite(doorTop) ? Math.min(doorTop, eye) : eye;
    if (!sightLineBlocked3D(doc, ox, oy, eye, p.x, p.y, target)) return true;
  }
  return false;
}

function sightLineBlocked3D(doc, ox, oy, eye, px, py, target) {
  const rx = px - ox, ry = py - oy;
  const box = { x: Math.min(ox, px), y: Math.min(oy, py), width: Math.abs(rx) || 1, height: Math.abs(ry) || 1 };
  const rect = typeof PIXI?.Rectangle === "function" ? new PIXI.Rectangle(box.x, box.y, box.width, box.height) : box;
  let walls = null;
  try { walls = canvas.walls?.quadtree?.getObjects?.(rect); } catch { walls = null; }
  walls = walls ? [...walls] : (canvas.walls?.placeables ?? []);
  const NONE = CONST.EDGE_SENSE_TYPES?.NONE ?? 0;
  for (const wall of walls) {
    const w = wall?.document ?? wall;
    if (!w?.c || w.id === doc.id || (w.sight ?? NONE) === NONE) continue;
    if (w.door && w.ds === CONST.WALL_DOOR_STATES?.OPEN) continue;
    const [x1, y1, x2, y2] = w.c, sx = x2 - x1, sy = y2 - y1;
    const den = rx * sy - ry * sx;
    if (Math.abs(den) < 1e-9) continue;
    const t = ((x1 - ox) * sy - (y1 - oy) * sx) / den, u = ((x1 - ox) * ry - (y1 - oy) * rx) / den;
    if (t <= 0 || t >= 1 || u < 0 || u > 1) continue;
    const h = eye + (target - eye) * t;
    const b = getWallBounds(w);
    const bottom = Number.isFinite(b.bottom) ? b.bottom : -Infinity, top = Number.isFinite(b.top) ? b.top : Infinity;
    if (h >= bottom && h <= top) return true;
  }
  return false;
}

export const doorIcon = {
  id: "door-icon",
  init() {
    wrap("foundry.canvas.containers.DoorControl.prototype.isVisible", doorControlVisible, "WRAPPER");
  },
  hooks: {
    canvasReady: () => iconTokenAt.clear(),
    updateWall: dropIconAnswers,
    createWall: dropIconAnswers,
    deleteWall: dropIconAnswers,
    controlToken: dropIconAnswers,
    updateToken: dropIconAnswers,
    refreshToken: dropWhenMoved
  }
};
