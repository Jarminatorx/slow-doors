import { crossingPoint, segmentsCross, stepHitsSegment } from "../core/segment.js";
import { doors } from "../host/doors.js";
import { doorwayGap, tokenSpan } from "../host/heights.js";
import { isGloballyDisabled, log } from "../host/settings.js";
import { tokenCenterAt } from "../host/tokens.js";
import { passThroughDoor } from "../doors/door-pushes.js";
import { doorTouchSegments } from "../doors/door-shapes.js";
import { isPassThroughDoor } from "../doors/door-state.js";

// The centre-to-centre path of a movement: its origin, then every waypoint passed. It may bend, and its waypoints may lie
// squares apart.
export function movementPath(tokenDoc, movement) {
  const points = [movement?.origin, ...(movement?.passed?.waypoints ?? [])]
    .map(p => tokenCenterAt(tokenDoc, p)).filter(Boolean);
  const dest = tokenCenterAt(tokenDoc, movement?.destination);
  if (dest && !points.some(p => Math.abs(p.x - dest.x) < 0.5 && Math.abs(p.y - dest.y) < 0.5)) points.push(dest);
  return points;
}

// Where a path first meets a door: { at, side } or null. `side`: which side of the door's own line the token heads to there (+1 / -1).
export function firstDoorContact(path, doc) {
  const touch = doorTouchSegments(doc);
  const [x1, y1, x2, y2] = doc.c;
  for (let i = 1; i < path.length; i++) {
    const step = [path[i - 1].x, path[i - 1].y, path[i].x, path[i].y];
    let best = null;
    for (const seg of touch) {
      // The doorway line: a strict crossing, as before. The shell's pieces
      // meet end to end, so a path through a joint (a token moving square to
      // square often hits one dead on) counts for the pieces it touches.
      const t = touch.length > 1 ? stepHitsSegment(step, seg) : (segmentsCross(step, seg) ? 1 : null);
      if (t === null) continue;
      const at = crossingPoint(step, seg);
      const along = Math.hypot(at.x - step[0], at.y - step[1]);
      if (!best || along < best.along) best = { at, along, seg };
    }
    if (!best) continue;
    // Heading: the crossed piece runs the same way as the doorway (c[0] to c[2]).
    const [sx1, sy1, sx2, sy2] = best.seg;
    const side = Math.sign((sx2 - sx1) * (step[3] - sy1) - (sy2 - sy1) * (step[2] - sx1))
      || Math.sign((x2 - x1) * (step[3] - y1) - (y2 - y1) * (step[2] - x1)) || 1;
    return { at: best.at, side };
  }
  return null;
}

// The door stays closed and every client plays it being pushed, each when its own token reaches the doorway.
function pushCrossedDoors(tokenDoc, movement, operation, user) {
  if (!canvas.ready || isGloballyDisabled() || tokenDoc.parent !== canvas.scene) return;
  const path = movementPath(tokenDoc, movement);
  if (path.length < 2) return;
  const span = tokenSpan(tokenDoc, movement?.destination?.elevation ?? null);
  for (const wall of canvas.walls.placeables) {
    const doc = wall.document;
    if (!wall.isDoor || !isPassThroughDoor(doc) || doors.motions.has(doc.id)) continue;
    if (doorwayGap(doc, span) > 0) continue; // over or under the doorway (Use Elevation)
    const contact = firstDoorContact(path, doc);
    if (!contact) continue;
    log(`moveToken: ${tokenDoc.name} passes through door=${wall.id} toward side ${contact.side}`);
    passThroughDoor(doc, tokenDoc, contact.at, contact.side, user);
  }
}

export const passThrough = {
  id: "pass-through",
  hooks: { moveToken: pushCrossedDoors }
};
