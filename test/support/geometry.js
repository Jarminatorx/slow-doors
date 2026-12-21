import { curtainFolds as folds } from '../../scripts/types/curtains.js';
import { ROLES } from '../../scripts/core/shape.js';
import { typeOf } from '../../scripts/types/registry.js';

export const cross = (ax, ay, bx, by, px, py) => (bx - ax) * (py - ay) - (by - ay) * (px - ax);

// Whether the sight line p→q strictly crosses segment s ([x1, y1, x2, y2]).
export function hits(p, q, s) {
  const [a, b, c, d] = s;
  const d1 = cross(p[0], p[1], q[0], q[1], a, b), d2 = cross(p[0], p[1], q[0], q[1], c, d);
  const d3 = cross(a, b, c, d, p[0], p[1]), d4 = cross(a, b, c, d, q[0], q[1]);
  return d1 * d2 < 0 && d3 * d4 < 0;
}

// Park–Miller: the same seeded sight lines on every run.
export function lcg(seed) {
  let rnd = seed;
  return () => (rnd = (rnd * 16807) % 2147483647) / 2147483647;
}

export const segLength = (s) => Math.hypot(s[2] - s[0], s[3] - s[1]);

// A wall document whose flags come from `flags` (read live).
export function doorDoc(flags = {}, more = {}) {
  return { id: 'door1', door: 1, c: [0, 0, 200, 0], ...more, getFlag: (_, k) => flags[k] };
}

// The reveal segments a viewer at `o` keeps, as Foundry's sweep would after
// revealEdgeInclusion (every edge included by the next wrapper).
export function seenReveal(revealEdgeInclusion, REVEAL_TAG, bound, o) {
  return bound
    .filter(({ tag }) => revealEdgeInclusion.call({ origin: { x: o[0], y: o[1] } }, () => true, { [REVEAL_TAG]: tag }))
    .map((e) => e.segment);
}

// A curtain's folds, with the settings in order.
export const curtainFolds = (coords, openness, isDoubleDoor, reversed, alwaysPleated, strength) =>
  folds(coords, openness, { isDoubleDoor, reversed, alwaysPleated, strength });

// A type's leaves at `progress` toward `targetState` (1 open, 0 closed): [{ segment, window }].
export function doorLeaves(coords, progress, targetState, { animType, ...settings }) {
  return leavesOf(typeOf(animType).shape({ coords, bars: [], ...settings }, targetState === 1 ? progress : 1 - progress, {}));
}

// A shape's pieces of one role.
export const piecesOf = (shape, role) => shape.pieces.filter((p) => p.role === role);

// The pieces api.doorPieces reports as leaves.
export const leavesOf = (shape) => shape.leaves ?? shape.pieces.filter((p) => ROLES[p.role].leaf);
