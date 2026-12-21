export const clamp01 = value => Math.min(Math.max(value, 0), 1);

export function segmentLength([ax, ay, bx, by]) {
  return Math.hypot(bx - ax, by - ay);
}

export function pointInRoof(polygon, x, y) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i], [xj, yj] = polygon[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function underArea(area, point) {
  const dx = point.x - area.x, dy = point.y - area.y;
  if (area.r !== undefined) return Math.hypot(dx, dy) <= area.r;
  const along = dx * area.ux + dy * area.uy, across = -dx * area.uy + dy * area.ux;
  return Math.abs(along) <= area.halfLength && Math.abs(across) <= area.halfDepth;
}

// Clip a segment to the half-plane left (sign +1) or right (-1) of the line
// o->p. Returns null when nothing is left.
export function clipHalfPlane(seg, ox, oy, px, py, sign) {
  const side = (x, y) => sign * ((px - ox) * (y - oy) - (py - oy) * (x - ox));
  let [ax, ay, bx, by] = seg;
  const sa = side(ax, ay), sb = side(bx, by);
  if (sa < 0 && sb < 0) return null;
  if (sa >= 0 && sb >= 0) return seg;
  const t = sa / (sa - sb), cx = ax + (bx - ax) * t, cy = ay + (by - ay) * t;
  return sa < 0 ? [cx, cy, bx, by] : [ax, ay, cx, cy];
}

// Whether a segment touches a rectangle (either end inside, or it crosses an
// edge of it).
export function segmentMeetsRect(e, r) {
  const inside = p => p.x >= r.x && p.x <= r.x + r.width && p.y >= r.y && p.y <= r.y + r.height;
  if (inside(e.a) || inside(e.b)) return true;
  const cross = (p, q, c, d) => {
    const o = (a, b, c2) => Math.sign((b.x - a.x) * (c2.y - a.y) - (b.y - a.y) * (c2.x - a.x));
    return o(p, q, c) !== o(p, q, d) && o(c, d, p) !== o(c, d, q);
  };
  const c = [{ x: r.x, y: r.y }, { x: r.x + r.width, y: r.y }, { x: r.x + r.width, y: r.y + r.height }, { x: r.x, y: r.y + r.height }];
  return c.some((p, i) => cross(e.a, e.b, p, c[(i + 1) % 4]));
}

// Whether a point is on a roof's side of the wall (both sides for a drum).
export function onRoofSide(roof, p) {
  if (!roof || !p) return false;
  if (roof.both) return true;
  const w = roof.outward;
  return (p.x - w.x) * w.nx + (p.y - w.y) * w.ny > 0;
}

// Whether a point lies inside a polygon given as [[x, y], ...].
export function pointInPolygon(poly, x, y) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function unionBox(a, b) {
  if (!a) return b ?? null;
  if (!b) return a;
  return { minX: Math.min(a.minX, b.minX), minY: Math.min(a.minY, b.minY), maxX: Math.max(a.maxX, b.maxX), maxY: Math.max(a.maxY, b.maxY) };
}

export function distanceToSegment(p, [x1, y1, x2, y2]) {
  const dx = x2 - x1, dy = y2 - y1, len2 = dx * dx + dy * dy;
  const t = len2 ? clamp01(((p.x - x1) * dx + (p.y - y1) * dy) / len2) : 0;
  return Math.hypot(p.x - (x1 + t * dx), p.y - (y1 + t * dy));
}

export function segmentsCross([ax, ay, bx, by], [cx, cy, dx, dy]) {
  const d1 = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  const d2 = (bx - ax) * (dy - ay) - (by - ay) * (dx - ax);
  const d3 = (dx - cx) * (ay - cy) - (dy - cy) * (ax - cx);
  const d4 = (dx - cx) * (by - cy) - (dy - cy) * (bx - cx);
  return d1 * d2 < 0 && d3 * d4 < 0;
}

// Where segment p crosses the doorway line (assumes they cross).
export function crossingPoint([ax, ay, bx, by], [cx, cy, dx, dy]) {
  const den = (bx - ax) * (dy - cy) - (by - ay) * (dx - cx);
  const t = ((cx - ax) * (dy - cy) - (cy - ay) * (dx - cx)) / den;
  return { x: ax + (bx - ax) * t, y: ay + (by - ay) * t };
}

// Whether the movement step (from its start, excluded) reaches the segment,
// joints included: the step's share where it does, or null.
export function stepHitsSegment([ax, ay, bx, by], [cx, cy, dx, dy]) {
  const rx = bx - ax, ry = by - ay, sx = dx - cx, sy = dy - cy;
  const den = rx * sy - ry * sx;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((cx - ax) * sy - (cy - ay) * sx) / den;
  const u = ((cx - ax) * ry - (cy - ay) * rx) / den;
  return t > 1e-9 && t <= 1 + 1e-9 && u >= -1e-9 && u <= 1 + 1e-9 ? t : null;
}
