// Door Top / Door Bottom at their slider's far end: "as tall / as low
// as the wall", saved as this many scene units (read as ±Infinity).
export const DOOR_FULL = 99999;

// Door Top / Bottom: DOOR_FULL or beyond means as tall (or low) as the wall.
export function fullFlag(v) {
  if (v === null || v === undefined) return null;
  return v >= DOOR_FULL ? Infinity : v <= -DOOR_FULL ? -Infinity : v;
}

// The eye a sweep looks from, for seeing under and looking down: the top of
// the sweep's span (a token's eye, as Wall Profile uses), so a door's pieces
// are seen under exactly as far as the wall around them.
export function sweepEye(span) {
  if (!span) return null;
  return Number.isFinite(span.t) ? span.t : Number.isFinite(span.b) ? span.b : null;
}

// An edge standing in the doorway's line (its middle within DOOR_LINE_TOL).
export function onDoorLine(frame, e) {
  if (!frame || !e?.a || !e?.b) return false;
  const len = Math.hypot(frame.bx - frame.ax, frame.by - frame.ay) || 1;
  const mx = (e.a.x + e.b.x) / 2, my = (e.a.y + e.b.y) / 2;
  return Math.abs(((frame.bx - frame.ax) * (my - frame.ay) - (frame.by - frame.ay) * (mx - frame.ax)) / len) < DOOR_LINE_TOL;
}

// The span a piece is seen with through the doorway.
// A piece whose middle is within DOOR_LINE_TOL px of the door's line stands
// in the doorway itself (a closed or sliding leaf, louvre slats turning on
// their middles, an iris's aperture): it's reached through the doorway, like
// a piece beyond. Without the tolerance, rounding puts such pieces on either
// side frame by frame: Slide and Iris flicker and louvre slats vanish for an
// eye above Door Top.
const DOOR_LINE_TOL = 2;
export function spanThroughDoorway(span, frame, origin, edge) {
  if (!frame || !origin || !edge?.a || !edge?.b) return span;
  const len = Math.hypot(frame.bx - frame.ax, frame.by - frame.ay) || 1;
  const dist = (x, y) => ((frame.bx - frame.ax) * (y - frame.ay) - (frame.by - frame.ay) * (x - frame.ax)) / len;
  const dv = dist(origin.x, origin.y);
  if (Math.abs(dv) < DOOR_LINE_TOL) return span;
  const dp = dist((edge.a.x + edge.b.x) / 2, (edge.a.y + edge.b.y) / 2);
  if (Math.abs(dp) >= DOOR_LINE_TOL && Math.sign(dp) === Math.sign(dv)) return span; // on your side: as it stands
  // By Wall Profile's rule a token sees over an edge when its top (the eye)
  // is above it and under when its bottom (its elevation) is
  // below it.
  const eps = 1e-6;
  if (span.t > frame.doorTop && span.t <= frame.wallTop) return { b: frame.doorTop - eps, t: frame.doorTop - eps };
  if (span.b < frame.doorBottom && span.b >= frame.wallBottom) return { b: frame.doorBottom + eps, t: frame.doorBottom + eps };
  return span;
}

export const DOOR_HEIGHT_SQUARES = 1.6;

// The wall under a raised doorway: { bottom, top }, or null. `band` is the doorway's band within its wall.
export function wallBelow(band) {
  const walled = Number.isFinite(band.wallBottom);
  return band.bottom > (walled ? band.wallBottom : 0) + 1e-3 ? { bottom: walled ? band.wallBottom : -Infinity, top: band.bottom } : null;
}

// The heights every edge of a door reads, and the door's line. A piece reaches down with its wall unless a raised Door
// Bottom leaves wall under it. `roof`: the roof of a type that has a ceiling.
export function doorwayFrame(band, [ax, ay, bx, by], roof = null) {
  return {
    ax, ay, bx, by,
    wallBottom: band.wallBottom, wallTop: band.wallTop, doorBottom: band.bottom, doorTop: band.top,
    pieceBottom: wallBelow(band) ? band.bottom : -Infinity,
    roof
  };
}

// The wall above and below the doorway, [{ segment, bottom, top }]: it blocks whenever the door's own Edge does not.
export function lintelsOf(band, coords) {
  const out = [];
  if (band.wallTop - band.top > 1e-3) out.push({ segment: [...coords], bottom: band.top, top: band.wallTop });
  const below = wallBelow(band);
  if (below) out.push({ segment: [...coords], ...below });
  return out;
}

// The height a rising door or a fragment moves by. A doorway as tall as a wall with no top moves by the Auto height.
export function heightUnits(band, doorHeight, gridDistance) {
  if (Number.isFinite(band.top - band.bottom)) return Math.max(band.top - band.bottom, 0);
  return doorHeight ?? DOOR_HEIGHT_SQUARES * gridDistance;
}
