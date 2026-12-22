import { smoothstep } from "./ease.js";
import { clamp01 } from "./segment.js";
import { reveal } from "./shape.js";

// A vertical move has no 2D edge equivalent: Wall Profile answers per token, so a rising gate would snap open, and
// thinning strips stall at the minimum bar width. A rising door instead moves its sight block off the doorway onto a
// boundary that grows into both rooms. The boundary counts only for viewers on the other side of the door
// (revealEdgeInclusion), so it never hides a viewer's own room. Movement stays blocked on the doorway until the door is
// fully open, and a barred door keeps its bars and skips the reveal.
export const REVEAL_ARC_STEPS = 8; // segments per quarter circle
export const MIN_REVEAL_PX = 8;    // below this arc segments drop under 1px (skipped), leaving holes; stay solid

// Flat reveal (Ascend, Descend, Garage): a straight blocker parallel to the
// door, `depth` out on each side, that moves away from the doorway as the
// door opens. Its sides run from the door's own ends out to the far line,
// widening a little as they go (a funnel), so every sight line through the
// doorway has to cross it, and nothing of it reaches past the door along the
// wall (where it would show through windows and gaps). [{ segment, tag }]
export const REVEAL_FUNNEL = 0.5; // the far line is this much wider, each side, per px of depth
// Over the last part of the movement the funnel opens out (its sides swing
// toward the wall line, the far line runs away), so when the door finishes
// and the boundary goes, nothing pops into view at its edges.
const REVEAL_END_FROM = 0.8;
const REVEAL_END_ANGLE = Math.PI / 2 - 0.02;   // the sides' angle from straight ahead, fully opened out

// 0 until REVEAL_END_FROM, then easing up to 1 as the door finishes.
export function revealEndBlend(openness) {
  return smoothstep(clamp01((openness - REVEAL_END_FROM) / (1 - REVEAL_END_FROM)));
}

// The funnel's slope (sideways per forward) and depth stretch for `end` (0..1).
// The placed edges keep this narrow funnel: opened out from the start, it
// shows in gaps along the wall whenever a sweep isn't clipped per viewer. A
// viewer's own sweep drops the sides instead and stretches the far line
// across their view (revealIdentifyEdges).
function revealOpening(end) {
  const a0 = Math.atan(REVEAL_FUNNEL);
  // Near the end the far line is pushed off past any view (it runs almost
  // the door's whole width out to the sides by then, so where the view
  // through the opening met it, it showed as a line across the map).
  return { slope: Math.tan(a0 + (REVEAL_END_ANGLE - a0) * end), stretch: 1 + 10 * end + 400 * end ** 8 };
}

export const REVEAL_WALL_SNAP_PX = 3;       // a wall this close to the door's end meets it
const REVEAL_MAX_LEAN_IN = 1.2;      // radians a side may lean back over the doorway, at most

// The parts of a segment not behind a wall as seen from `from`: [[ax, ay, bx, by]]. Exact: per wall, the stretch of the
// segment in that wall's shadow (found between the points where the segment meets the lines to the wall's ends and the
// wall's own line) is cut out. Walls whose box misses the triangle from `from` to the segment are skipped.
function visibleParts(from, seg, walls) {
  const [ox, oy] = from, [ax, ay, bx, by] = seg;
  const box = boxOf([ox, ax, bx], [oy, ay, by]);
  const at = t => [ax + (bx - ax) * t, ay + (by - ay) * t];
  const blocked = [];
  for (const w of walls) {
    if (!inBox(w, box)) continue;
    const cuts = shadowCuts(from, seg, w);
    for (let k = 1; k < cuts.length; k++) {
      const t0 = cuts[k - 1], t1 = cuts[k];
      if (t1 - t0 < 1e-9) continue;
      if (clipAtWall(from, at((t0 + t1) / 2), [w])) blocked.push([t0, t1]);
    }
  }
  return blocked.length ? partsBetween(blocked, seg, at) : [seg];
}

const boxOf = (xs, ys) => [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];

function inBox([x1, y1, x2, y2], [minX, maxX, minY, maxY]) {
  const inX = Math.max(x1, x2) >= minX && Math.min(x1, x2) <= maxX;
  return inX && Math.max(y1, y2) >= minY && Math.min(y1, y2) <= maxY;
}

// Where `seg` meets the line through the ends of `line` (t on the segment, ends excluded), or null.
function meetsLine([ax, ay, bx, by], [px, py, qx, qy]) {
  const rx = bx - ax, ry = by - ay, sx = qx - px, sy = qy - py;
  const den = rx * sy - ry * sx;
  if (Math.abs(den) < 1e-12) return null;
  const t = ((px - ax) * sy - (py - ay) * sx) / den;
  return t > 0 && t < 1 ? t : null;
}

// The points of `seg`, in order, between which it lies wholly inside or wholly outside the wall's shadow from `from`.
function shadowCuts([ox, oy], seg, [x1, y1, x2, y2]) {
  return [0, 1, meetsLine(seg, [ox, oy, x1, y1]), meetsLine(seg, [ox, oy, x2, y2]), meetsLine(seg, [x1, y1, x2, y2])]
    .filter(t => t !== null).sort((p, q) => p - q);
}

function partsBetween(blocked, seg, at) {
  blocked.sort((p, q) => p[0] - q[0]);
  const out = [];
  let t = 0;
  for (const [t0, t1] of blocked) {
    if (t0 > t + 1e-9) out.push([...at(t), ...at(t0)]);
    t = Math.max(t, t1);
  }
  if (t < 1 - 1e-9) out.push([...at(t), seg[2], seg[3]]);
  return out;
}

const onWall = u => u >= 0 && u <= 1;
const nearerAhead = (t, best) => t > 0 && t < best;

// Where the segment from `from` to `to` first crosses one of `walls` ([x1, y1, x2, y2]), or null. A wall that starts
// within REVEAL_WALL_SNAP_PX of `from` is the one the segment starts on, and does not count.
function clipAtWall(from, to, walls) {
  const [px, py] = from, rx = to[0] - px, ry = to[1] - py;
  let best = 1;
  for (const [x1, y1, x2, y2] of walls) {
    const sx = x2 - x1, sy = y2 - y1;
    const den = rx * sy - ry * sx;
    if (Math.abs(den) < 1e-9) continue;
    const t = ((x1 - px) * sy - (y1 - py) * sx) / den;
    const u = ((x1 - px) * ry - (y1 - py) * rx) / den;
    if (!onWall(u) || !nearerAhead(t, best)) continue;
    if (Math.hypot(rx * t, ry * t) <= REVEAL_WALL_SNAP_PX) continue; // the wall it starts on
    best = t;
  }
  return best < 1 ? [px + rx * best, py + ry * best] : null;
}

export function beyondWall({ mx, my, walls }, [ax, ay, bx, by]) {
  return !!clipAtWall([mx, my], [(ax + bx) / 2, (ay + by) / 2], walls);
}

// The part of a Closed Ring edge in the door's own room: a ring edge crossing
// a nearby wall is cut where it meets the wall, so the ring runs up to the
// wall and the wall closes the rest. Dropping the whole edge, as fragments
// are, would leave a hole in the ring. An end past a wall = a wall between it
// and the doorway's middle. Both ends past: none.
export function ringPartInRoom({ mx, my, walls }, seg) {
  const [ax, ay, bx, by] = seg;
  const past = (x, y) => !!clipAtWall([mx, my], [x, y], walls);
  const aPast = past(ax, ay), bPast = past(bx, by);
  if (!aPast && !bPast) return seg;
  if (aPast && bPast) return null;
  if (!aPast) { const hit = clipAtWall([ax, ay], [bx, by], walls); return hit ? [ax, ay, hit[0], hit[1]] : seg; }
  const hit = clipAtWall([bx, by], [ax, ay], walls);
  return hit ? [hit[0], hit[1], bx, by] : seg;
}

// A funnel side leans out at most to `limit` (from revealLimits), so it never passes a wall that meets the door at that
// end. Where the wall bends there (a door on a convex corner), the opened-out side would run along the door's own line
// into the viewer's room: a long blocker beside the wall that then popped off.
function revealSlope(angle, limit) {
  return Math.tan(Math.max(Math.min(angle, limit ?? Infinity), -REVEAL_MAX_LEAN_IN));
}

const tooSmall = (length, reach, end) => length <= 0 || reach < MIN_REVEAL_PX || end >= 1;

// A side that runs into a wall stops there: past it, it would show in whatever room lies beyond that wall. The far line
// stops at walls too, out from its middle `fm`.
function funnelAtWalls([a, a2], [b, b2], fm, walls) {
  const upTo = (from, to) => clipAtWall(from, to, walls) ?? to;
  return [[...a, ...upTo(a, a2)], [...upTo(fm, a2), ...upTo(fm, b2)], [...upTo(b, b2), ...b]];
}

export function revealFlat(coords, depth, end = 0, limits = null) {
  const [x1, y1, x2, y2] = coords;
  const L = Math.hypot(x2 - x1, y2 - y1);
  if (tooSmall(L, depth, end)) return [];
  const { slope, stretch } = revealOpening(end);
  const angle = Math.atan(slope);
  const d = depth * stretch;
  const ux = (x2 - x1) / L, uy = (y2 - y1) / L;
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
  const a = [x1, y1], b = [x2, y2];
  const walls = limits?.walls;
  const out = [];
  for (const side of [1, -1]) {
    const nx = -uy * side, ny = ux * side;
    const tag = { ax: x1, ay: y1, bx: x2, by: y2, side };
    // role: "side" (a funnel side) or "far" (the far line), for a viewer's own sweep.
    const sideTag = { ...tag, role: "side" }, farTag = { ...tag, role: "far" };
    const halfA = L / 2 + d * revealSlope(angle, limits?.[side]?.a);
    const halfB = L / 2 + d * revealSlope(angle, limits?.[side]?.b);
    const a2 = [mx - ux * halfA + nx * d, my - uy * halfA + ny * d];
    const b2 = [mx + ux * halfB + nx * d, my + uy * halfB + ny * d];
    const [sideA, far, sideB] = walls?.length
      ? funnelAtWalls([a, a2], [b, b2], [mx + nx * d, my + ny * d], walls)
      : [[...a, ...a2], [...a2, ...b2], [...b2, ...b]];
    out.push(reveal(sideA, out.length, sideTag), reveal(far, out.length + 1, farTag), reveal(sideB, out.length + 2, sideTag));
  }
  return out;
}

// The angle on the circle at which a funnel side (from a door end `h` from the middle, leaning out by `slope`) meets it.
function sideMeetsCircle(h, r, slope) {
  if (r <= h) return Math.PI;
  const c = slope / Math.hypot(1, slope);              // -u·d for the side's unit direction d
  const t = -h * c + Math.sqrt(h * h * c * c - h * h + r * r);
  return Math.atan2(t / Math.hypot(1, slope), -h - c * t);
}

// Drops near-duplicate points: the funnel side is a sliver just as the circle clears the doorway.
function mergeClose(points) {
  const kept = [points[0]];
  for (let i = 1; i < points.length; i++) {
    const p = points[i], q = kept[kept.length - 1];
    if (Math.hypot(p[0] - q[0], p[1] - q[1]) >= 1) kept.push(p);
    else if (i === points.length - 1) kept[kept.length - 1] = p;
  }
  return kept;
}

// One lean for both ends and sides (the circle is symmetric): the tightest wall.
function tightestLimit(limits) {
  if (!limits) return Infinity;
  return Math.min(...[1, -1].flatMap(s => [limits[s]?.a ?? Infinity, limits[s]?.b ?? Infinity]));
}

const longEnough = ([ax, ay, bx, by]) => Math.hypot(bx - ax, by - ay) >= 1;

// Iris: the circle of view, kept inside the same funnel. While the circle is
// narrower than the doorway its ends land on the sliding halves; once wider,
// the funnel's sides run from the door's ends out to where they meet it, so
// the view never spreads along the wall (through side windows, into other
// rooms). Opens out at the end like revealFlat.
export function revealIris(coords, radius, end = 0, limits = null) {
  const [x1, y1, x2, y2] = coords;
  const L = Math.hypot(x2 - x1, y2 - y1);
  if (tooSmall(L, radius, end)) return [];
  const opening = revealOpening(end);
  const slope = Math.max(revealSlope(Math.atan(opening.slope), tightestLimit(limits)), 0);
  const r = radius * opening.stretch;
  const ux = (x2 - x1) / L, uy = (y2 - y1) / L;
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
  const h = L / 2;
  const wide = r > h;
  const a1 = sideMeetsCircle(h, r, slope);
  const segs = [];
  for (const side of [1, -1]) {
    const nx = -uy * side, ny = ux * side;
    const at = a => [mx + ux * r * Math.cos(a) + nx * r * Math.sin(a), my + uy * r * Math.cos(a) + ny * r * Math.sin(a)];
    const outline = irisOutline(at, a1, wide ? [[x1, y1], [x2, y2]] : null);
    addIrisSide(segs, outline, { middle: [mx, my], wide, walls: limits?.walls ?? [], tag: { ax: x1, ay: y1, bx: x2, by: y2, side } });
  }
  return segs;
}

// One side's boundary as points: the arc, between the door's ends once the circle is wider than the doorway.
function irisOutline(at, a1, doorEnds) {
  const steps = REVEAL_ARC_STEPS * 2;
  const points = [];
  if (doorEnds) points.push(doorEnds[0]);
  for (let k = 0; k <= steps; k++) points.push(at(a1 - (2 * a1 - Math.PI) * (k / steps)));
  if (doorEnds) points.push(doorEnds[1]);
  return mergeClose(points);
}

// Adds one side's segments, each stopped at walls: the circle as seen from the doorway's middle, a funnel side as seen
// from its door end. The part of a segment behind a wall is dropped; moving its ends onto the wall would drag it across
// open floor beside the wall's end.
function addIrisSide(segs, outline, { middle, wide, walls, tag }) {
  // Only walls near this side's reveal: trying every wall in the scene per segment, every frame, is slow on big maps.
  const box = boxOf(outline.map(p => p[0]).concat(middle[0]), outline.map(p => p[1]).concat(middle[1]));
  const near = walls.filter(w => inBox(w, box));
  // The two funnel sides carry role "side": a viewer's own sweep drops them, as for the flat reveal.
  const sideTag = { ...tag, role: "side" };
  const last = outline.length - 1;
  for (let i = 1; i <= last; i++) {
    const seg = [...outline[i - 1], ...outline[i]];
    if (!longEnough(seg)) continue;
    const isSide = wide && (i === 1 || i === last);
    const from = isSide ? outline[i === 1 ? 0 : last] : middle;
    for (const part of visibleParts(from, seg, near).filter(longEnough)) segs.push(reveal(part, segs.length, isSide ? sideTag : tag));
  }
}

// Reveal Distance in px.
export const revealRadius = (door, env) => door.flags.revealDistance * (env.pixelsPerUnit ?? 0);
