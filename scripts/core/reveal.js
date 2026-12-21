// Ascend/descend doors rise or sink out of view. A vertical move has no clean
// 2D edge equivalent (Wall Profile only answers "is this token's eye height
// inside the wall", so a rising gate would snap open per token), and thinning
// strips stalls at the minimum bar width. Instead these doors REVEAL: the
// sight-blocking moves off the doorway onto a boundary around it that grows
// into both rooms, so someone looking through sees the area beyond the door
// uncover in an expanding arc — guards at the door first, the throne last.
//
// The boundary is every point within `radius` of the door segment: on each
// side, a line parallel to the door joined to the door line by quarter circles
// at both ends. It meets the door line beyond the door's ends, so any sight
// line through the doorway must cross it, whatever the surrounding walls do.
// It only counts for viewers on the OTHER side of the door (see
// revealEdgeInclusion), so it never hides anyone's own room.
//
// Movement stays blocked on the doorway until the door is fully open. Barred
// doors skip the reveal (their far side is already partly visible, so a
// shrinking view would be a step backwards): the bars stay until fully open.
import { clamp01 } from "./segment.js";
import { reveal } from "./shape.js";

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
  const t = clamp01((openness - REVEAL_END_FROM) / (1 - REVEAL_END_FROM));
  return t * t * (3 - 2 * t);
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

// The funnel's side at each end leans out at most this far: `limits` (from
// revealLimits) caps it per side and end so it never passes a wall that meets
// the door there. Without that, where the wall bends at the door's end (a
// door on a convex corner), the opened-out side ran along the door's own line
// into the viewer's room: a long blocker beside the wall that then popped off.
// Where the segment from `from` (a door end) to `to` first crosses one of
// `walls` ([x1, y1, x2, y2], the door's own end excluded), or null.
// The parts of a segment not behind a wall as seen from `from`: [[ax, ay,
// bx, by]]. Exact: per wall, the stretch of the segment in that wall's
// shadow (found between the points where the segment meets the lines to the
// wall's ends and the wall's own line) is cut out. Walls whose box misses the
// triangle from `from` to the segment are skipped.
function visibleParts(from, seg, walls) {
  const [ox, oy] = from, [ax, ay, bx, by] = seg;
  const minX = Math.min(ox, ax, bx), maxX = Math.max(ox, ax, bx), minY = Math.min(oy, ay, by), maxY = Math.max(oy, ay, by);
  const at = t => [ax + (bx - ax) * t, ay + (by - ay) * t];
  // Where the segment meets the line through p and q (t on the segment), or null.
  const meet = (px, py, qx, qy) => {
    const rx = bx - ax, ry = by - ay, sx = qx - px, sy = qy - py;
    const den = rx * sy - ry * sx;
    if (Math.abs(den) < 1e-12) return null;
    const t = ((px - ax) * sy - (py - ay) * sx) / den;
    return t > 0 && t < 1 ? t : null;
  };
  let blocked = [];
  for (const w of walls) {
    const [x1, y1, x2, y2] = w;
    if (Math.max(x1, x2) < minX || Math.min(x1, x2) > maxX || Math.max(y1, y2) < minY || Math.min(y1, y2) > maxY) continue;
    const cuts = [0, 1, meet(ox, oy, x1, y1), meet(ox, oy, x2, y2), meet(x1, y1, x2, y2)].filter(t => t !== null).sort((p, q) => p - q);
    for (let k = 1; k < cuts.length; k++) {
      const t0 = cuts[k - 1], t1 = cuts[k];
      if (t1 - t0 < 1e-9) continue;
      const [mx, my] = at((t0 + t1) / 2);
      if (clipAtWall([ox, oy], [mx, my], [w])) blocked.push([t0, t1]);
    }
  }
  if (!blocked.length) return [seg];
  blocked.sort((p, q) => p[0] - q[0]);
  const out = [];
  let t = 0;
  for (const [t0, t1] of blocked) {
    if (t0 > t + 1e-9) { const [px, py] = at(t), [qx, qy] = at(t0); out.push([px, py, qx, qy]); }
    t = Math.max(t, t1);
  }
  if (t < 1 - 1e-9) { const [px, py] = at(t); out.push([px, py, bx, by]); }
  return out;
}

function clipAtWall(from, to, walls) {
  const [px, py] = from, rx = to[0] - px, ry = to[1] - py;
  let best = 1;
  for (const [x1, y1, x2, y2] of walls) {
    const sx = x2 - x1, sy = y2 - y1;
    const den = rx * sy - ry * sx;
    if (Math.abs(den) < 1e-9) continue;
    const t = ((x1 - px) * sy - (y1 - py) * sx) / den;
    const u = ((x1 - px) * ry - (y1 - py) * rx) / den;
    if (u < 0 || u > 1 || t <= 0 || t >= best) continue;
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

function revealSlope(angle, limit) {
  return Math.tan(Math.max(Math.min(angle, limit ?? Infinity), -REVEAL_MAX_LEAN_IN));
}

export function revealFlat(coords, depth, end = 0, limits = null) {
  const [x1, y1, x2, y2] = coords;
  const L = Math.hypot(x2 - x1, y2 - y1);
  if (L <= 0 || depth < MIN_REVEAL_PX || end >= 1) return [];
  const { slope, stretch } = revealOpening(end);
  const angle = Math.atan(slope);
  const d = depth * stretch;
  const ux = (x2 - x1) / L, uy = (y2 - y1) / L;
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
  const out = [];
  const funnel = (sideA, far, sideB, sideTag, farTag) => out.push(reveal(sideA, out.length, sideTag), reveal(far, out.length + 1, farTag), reveal(sideB, out.length + 2, sideTag));
  for (const side of [1, -1]) {
    const nx = -uy * side, ny = ux * side;
    const tag = { ax: x1, ay: y1, bx: x2, by: y2, side };
    // role: "side" (a funnel side) or "far" (the far line), for a viewer's own sweep.
    const sideTag = { ...tag, role: "side" }, farTag = { ...tag, role: "far" };
    const a = [x1, y1], b = [x2, y2];
    const halfA = L / 2 + d * revealSlope(angle, limits?.[side]?.a);
    const halfB = L / 2 + d * revealSlope(angle, limits?.[side]?.b);
    const a2 = [mx - ux * halfA + nx * d, my - uy * halfA + ny * d];
    const b2 = [mx + ux * halfB + nx * d, my + uy * halfB + ny * d];
    // A side that runs into a wall stops there: past it, it would show in
    // whatever room lies beyond that wall (where it ends, the funnel's own
    // far line is behind walls too).
    const walls = limits?.walls;
    if (walls?.length) {
      const endA = clipAtWall(a, a2, walls) ?? a2, endB = clipAtWall(b, b2, walls) ?? b2;
      // The far line stops at walls too, out from its middle.
      const fm = [mx + nx * d, my + ny * d];
      const farA = clipAtWall(fm, a2, walls) ?? a2, farB = clipAtWall(fm, b2, walls) ?? b2;
      funnel([...a, ...endA], [...farA, ...farB], [...endB, ...b], sideTag, farTag);
      continue;
    }
    funnel([...a, ...a2], [...a2, ...b2], [...b2, ...b], sideTag, farTag);
  }
  return out;
}

// Iris: the circle of view, kept inside the same funnel. While the circle is
// narrower than the doorway its ends land on the sliding halves; once wider,
// the funnel's sides run from the door's ends out to where they meet it, so
// the view never spreads along the wall (through side windows, into other
// rooms). Opens out at the end like revealFlat.
export function revealIris(coords, radius, end = 0, limits = null) {
  const [x1, y1, x2, y2] = coords;
  const L = Math.hypot(x2 - x1, y2 - y1);
  if (L <= 0 || radius < MIN_REVEAL_PX || end >= 1) return [];
  const opening = revealOpening(end);
  const stretch = opening.stretch;
  // One lean for both ends and sides (the circle is symmetric): the tightest wall.
  const tightest = limits ? Math.min(...[1, -1].flatMap(s => [limits[s]?.a ?? Infinity, limits[s]?.b ?? Infinity])) : Infinity;
  const slope = Math.max(revealSlope(Math.atan(opening.slope), tightest), 0);
  const r = radius * stretch;
  const ux = (x2 - x1) / L, uy = (y2 - y1) / L;
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
  const h = L / 2;
  // Where a funnel side (from a door end, leaning out by `slope`) meets the circle.
  let a1 = Math.PI;
  if (r > h) {
    const c = slope / Math.hypot(1, slope);              // -u·d for the side's unit direction d
    const t = -h * c + Math.sqrt(h * h * c * c - h * h + r * r);
    const along = -h - c * t, out = t / Math.hypot(1, slope);
    a1 = Math.atan2(out, along);
  }
  const steps = REVEAL_ARC_STEPS * 2;
  const segs = [];
  for (const side of [1, -1]) {
    const nx = -uy * side, ny = ux * side;
    const tag = { ax: x1, ay: y1, bx: x2, by: y2, side };
    const at = a => [mx + ux * r * Math.cos(a) + nx * r * Math.sin(a), my + uy * r * Math.cos(a) + ny * r * Math.sin(a)];
    const points = [];
    if (r > h) points.push([x1, y1]);
    for (let k = 0; k <= steps; k++) points.push(at(a1 - (2 * a1 - Math.PI) * (k / steps)));
    if (r > h) points.push([x2, y2]);
    // Merge near-duplicate points (the funnel side is a sliver just as the circle clears the doorway).
    const kept = [points[0]];
    for (let i = 1; i < points.length; i++) {
      const p = points[i], q = kept[kept.length - 1];
      if (Math.hypot(p[0] - q[0], p[1] - q[1]) >= 1) kept.push(p);
      else if (i === points.length - 1) kept[kept.length - 1] = p;
    }
    // Stop at walls: the circle as seen from the doorway's middle, a side as
    // seen from its door end. Whatever part of a segment lies behind a wall is
    // dropped (the wall is the boundary there). Moving its ends onto the wall
    // would drag the segment across open floor beside the wall's end.
    // The two funnel sides carry role "side": a viewer's own sweep drops them
    // (the wedge through the doorway bounds it), as for the flat reveal.
    // Only walls near this side's reveal: trying every wall in the scene per
    // segment, every frame, is slow on big maps.
    const xs = kept.map(p => p[0]).concat(mx), ys = kept.map(p => p[1]).concat(my);
    const bx0 = Math.min(...xs), bx1 = Math.max(...xs), by0 = Math.min(...ys), by1 = Math.max(...ys);
    const walls = (limits?.walls ?? []).filter(([x1, y1, x2, y2]) =>
      Math.max(x1, x2) >= bx0 && Math.min(x1, x2) <= bx1 && Math.max(y1, y2) >= by0 && Math.min(y1, y2) <= by1);
    const sideTag = { ...tag, role: "side" };
    const last = kept.length - 1;
    for (let i = 1; i <= last; i++) {
      const [ax, ay] = kept[i - 1], [bx, by] = kept[i];
      if (Math.hypot(bx - ax, by - ay) < 1) continue;
      const isSide = r > h && (i === 1 || i === last);
      const from = isSide ? (i === 1 ? kept[0] : kept[last]) : [mx, my];
      for (const part of visibleParts(from, [ax, ay, bx, by], walls)) {
        if (Math.hypot(part[2] - part[0], part[3] - part[1]) >= 1) segs.push(reveal(part, segs.length, isSide ? sideTag : tag));
      }
    }
  }
  return segs;
}

// Reveal Distance in px.
export const revealRadius = (door, env) => door.flags.revealDistance * (env.pixelsPerUnit ?? 0);
