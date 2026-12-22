import { FLAG_SCHEMA } from "./flag-schema.js";
import { clamp } from "./segment.js";

// Degrees of bulge. Past 180 the arc is a bulb wider than the doorway.
const { min: MIN_AIRLOCK_ARC, max: MAX_AIRLOCK_ARC, default: DEFAULT_AIRLOCK_ARC } = FLAG_SCHEMA.airlockArc;

export function airlockArcGeometry(coords, arcDeg, flip) {
  const [x1, y1, x2, y2] = coords;
  const L = Math.hypot(x2 - x1, y2 - y1) || 1;
  const ux = (x2 - x1) / L, uy = (y2 - y1) / L;
  const side = flip ? -1 : 1, nx = -uy * side, ny = ux * side;  // the bulge side
  const theta = clamp(Number(arcDeg) || DEFAULT_AIRLOCK_ARC, MIN_AIRLOCK_ARC, MAX_AIRLOCK_ARC) * Math.PI / 180;
  const R = (L / 2) / Math.sin(theta / 2);
  const back = R * Math.cos(theta / 2);                           // the circle's centre, behind the wall line
  const cx = (x1 + x2) / 2 - nx * back, cy = (y1 + y2) / 2 - ny * back;
  const a0 = Math.atan2(y1 - cy, x1 - cx);
  // Which way round the circle the shell runs from the c[0] end: through the bulge.
  const apex = [(x1 + x2) / 2 + nx * (R - back), (y1 + y2) / 2 + ny * (R - back)];
  const mid = a0 + theta / 2;
  const sigma = Math.hypot(cx + R * Math.cos(mid) - apex[0], cy + R * Math.sin(mid) - apex[1]) < L * 1e-3 + 0.5 ? 1 : -1;
  const point = u => [cx + R * Math.cos(a0 + sigma * u * theta), cy + R * Math.sin(a0 + sigma * u * theta)];
  return { theta, R, cx, cy, point };
}

// The pod a roofed Airlock covers: its shell's arc, closed by the doorway.
export function airlockRoof(coords, arcDeg, flip) {
  const { point } = airlockArcGeometry(coords, arcDeg, flip);
  const n = 24;
  return Array.from({ length: n + 1 }, (_, i) => point(i / n));
}
