import { barredLeaves, leaf, pushOpenness, pushToward } from "./shape.js";

const isReversed = direction => Number(direction) === 2 || Number(direction) === -1;

// Which side of the doorway Open Direction points to (+1 / -1).
export function openSide(direction) {
  return isReversed(direction) ? -1 : 1;
}

// Some vision modules crash on a zero-length edge. `anchorEnd` names the endpoint that must not move.
function nonDegenerate(seg, [x1, y1, x2, y2], anchorEnd = "a") {
  const [sx1, sy1, sx2, sy2] = seg;
  if ((sx2 - sx1) ** 2 + (sy2 - sy1) ** 2 >= 1) return seg;
  const dx = x2 - x1, dy = y2 - y1, lengthSq = dx * dx + dy * dy;
  const pushX = lengthSq > 0 ? dx / Math.sqrt(lengthSq) : 1;
  const pushY = lengthSq > 0 ? dy / Math.sqrt(lengthSq) : 0;
  if (anchorEnd === "b") return [sx2 - pushX, sy2 - pushY, sx2, sy2];
  return [sx1, sy1, sx1 + pushX, sy1 + pushY];
}

// Leaf `n` of the door, kept at least 1 px long.
const leafAt = (n, segment, window, coords, anchorEnd) => leaf(nonDegenerate(segment, coords, anchorEnd), window, n);

const turnedAbout = (px, py, x, y, angle) => [
  px + (x - px) * Math.cos(angle) - (y - py) * Math.sin(angle),
  py + (x - px) * Math.sin(angle) + (y - py) * Math.cos(angle)
];

// `t` is the openness, 0 closed to 1 open.
export function swingLeaves(coords, t, { strength, direction, isDoubleDoor }) {
  const [x1, y1, x2, y2] = coords;
  const quarter = (Math.PI / 2) * strength * t;
  const angle = isReversed(direction) ? -quarter : quarter;
  if (!isDoubleDoor) return [leafAt(0, [x1, y1, ...turnedAbout(x1, y1, x2, y2, angle)], [0, 1], coords)];
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
  return [
    leafAt(0, [x1, y1, ...turnedAbout(x1, y1, mx, my, angle)], [0, 0.5], coords),
    leafAt(1, [...turnedAbout(x2, y2, mx, my, -angle), x2, y2], [0.5, 1], coords)
  ];
}

export function swivelLeaves(coords, t, { strength, direction = 1, isDoubleDoor }) {
  const [x1, y1, x2, y2] = coords;
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
  const angle = (Math.PI / 2) * strength * t * direction;
  if (!isDoubleDoor) return [leafAt(0, [...turnedAbout(mx, my, x1, y1, angle), ...turnedAbout(mx, my, x2, y2, angle)], [0, 1], coords)];
  const ax = (x1 + mx) / 2, ay = (y1 + my) / 2;
  const bx = (mx + x2) / 2, by = (my + y2) / 2;
  return [
    leafAt(0, [...turnedAbout(ax, ay, x1, y1, angle), ...turnedAbout(ax, ay, mx, my, angle)], [0, 0.5], coords),
    leafAt(1, [...turnedAbout(bx, by, mx, my, -angle), ...turnedAbout(bx, by, x2, y2, -angle)], [0.5, 1], coords)
  ];
}

// A pocket door pins the endpoint that touches its wall and moves only the free one, past the anchor into the cavity.
// A rigid translation would part the door from that wall for the whole transition and open a gap in the vision polygon.
export function slideLeaves(coords, t, { strength, direction, isDoubleDoor }) {
  const [x1, y1, x2, y2] = coords;
  const factor = t * strength;
  const hidden = Math.min(Math.max(factor, 0), 1);
  if (isDoubleDoor) {
    const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
    return [
      leafAt(0, [x1, y1, mx + factor * (x1 - mx), my + factor * (y1 - my)], [hidden * 0.5, 0.5], coords, "a"),
      leafAt(1, [mx + factor * (x2 - mx), my + factor * (y2 - my), x2, y2], [0.5, 1 - hidden * 0.5], coords, "b")
    ];
  }
  if (isReversed(direction)) return [leafAt(0, [x1 + factor * (x2 - x1), y1 + factor * (y2 - y1), x2, y2], [0, 1 - hidden], coords, "b")];
  return [leafAt(0, [x1, y1, x2 + factor * (x1 - x2), y2 + factor * (y1 - y2)], [hidden, 1], coords, "a")];
}

// A type whose movement Slow Doors does not know: the doorway itself.
export function stillLeaves(coords, isDoubleDoor) {
  const whole = leafAt(0, coords, [0, 1], coords);
  return isDoubleDoor ? [whole, leafAt(1, coords, [0, 1], coords)] : [whole];
}

// The closed doorway as one leaf.
export const doorwayLeaf = coords => ({ segment: [...coords], window: [0, 1] });

// The closed doorway as one leaf piece.
export const doorway = coords => leaf([...coords], [0, 1], 0);

// Leaves as the door's bars cut them, and the picture on each whole leaf.
export function leavesShape(leaves, door) {
  return { pieces: barredLeaves(leaves, door), images: { pieces: leaves.map(l => ({ segment: l.segment, window: l.window })) } };
}

// Pushed through, the leaves open by the push: toward the side the token heads to when `signed`, else their own way.
export function pushedLeaves(leavesOf, door, push, signed) {
  const settings = signed ? { ...door, direction: pushToward(push) >= 0 ? 1 : -1 } : door;
  return leavesShape(leavesOf(door.coords, pushOpenness(push), settings), door);
}
