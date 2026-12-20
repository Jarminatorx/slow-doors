import { beforeAll, describe, expect, it } from 'vitest';
import { installFoundry } from '../../support/foundry.js';
import { loadSlowDoors } from '../../support/slow-doors.js';
import { airlockArcGeometry } from '../../../scripts/core/airlock.js';

let airlockShape, airlockPieceCount;

beforeAll(async () => {
  installFoundry();
  ({ airlockShape, airlockPieceCount } = await loadSlowDoors());
});

const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const ends = (shape) => shape.leaves.flatMap((l) => [l.segment.slice(0, 2), l.segment.slice(2)]);

const cases = [[0, 0, 200, 0], [100, 300, 260, 180]].flatMap((door) =>
  [10, 90, 180, 270, 300].flatMap((arc) => [false, true].map((flip) => ({ door, arc, flip }))));

describe.each(cases)('airlock on $door, arc $arc, flipped $flip', ({ door, arc, flip }) => {
  const [x1, y1, x2, y2] = door;
  let g, onCircle;

  beforeAll(() => {
    g = airlockArcGeometry(door, arc, flip);
    onCircle = (p) => Math.abs(Math.hypot(p[0] - g.cx, p[1] - g.cy) - g.R) < 0.01;
  });

  describe('closed', () => {
    let closed, pts;
    beforeAll(() => {
      closed = airlockShape(door, 0, arc, flip, false, 1);
      pts = ends(closed);
    });

    it('runs from the c[0] end to the c[2] end', () => {
      expect(distance(pts[0], [x1, y1])).toBeLessThanOrEqual(0.5);
      expect(distance(pts.at(-1), [x2, y2])).toBeLessThanOrEqual(0.5);
    });

    it('chains its chords without gaps', () => {
      for (let i = 1; i < closed.leaves.length; i++) {
        expect(distance(closed.leaves[i - 1].segment.slice(2), closed.leaves[i].segment.slice(0, 2))).toBeLessThanOrEqual(0.01);
      }
    });

    it('stays on the circle', () => {
      expect(pts.every(onCircle)).toBe(true);
    });

    it('bulges by the sagitta to the chosen side', () => {
      const L = Math.hypot(x2 - x1, y2 - y1), mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
      const nx = -(y2 - y1) / L, ny = (x2 - x1) / L;
      const sag = Math.max(...pts.map((p) => ((p[0] - mx) * nx + (p[1] - my) * ny) * (flip ? -1 : 1)));
      const want = g.R * (1 - Math.cos(g.theta / 2));
      expect(Math.abs(sag - want)).toBeLessThan(want * 0.03 + 0.5);
    });

    it('has airlockPieceCount pieces', () => {
      expect(closed.images.pieces).toHaveLength(airlockPieceCount(arc, false));
    });
  });

  describe.each([
    { dir: 1, double: false },
    { dir: -1, double: false },
    { dir: 1, double: true },
  ])('Open Direction $dir, double $double', ({ dir, double }) => {
    it('keeps the same piece count and stays on the circle in every frame', () => {
      for (let o = 0; o <= 1.0001; o += 0.1) {
        const s = airlockShape(door, o, arc, flip, double, dir);
        expect(s.images.pieces).toHaveLength(airlockPieceCount(arc, double));
        expect(s.leaves.every((l) => onCircle(l.segment.slice(0, 2)) && onCircle(l.segment.slice(2)))).toBe(true);
      }
    });

    it('clears the doorway in the right direction at half open', () => {
      const half = ends(airlockShape(door, 0.5, arc, flip, double, dir));
      const middle = g.point(0.5);
      if (double) {
        expect(half.some((p) => distance(p, middle) <= 2)).toBe(false);
        expect(half.some((p) => distance(p, [x1, y1]) <= 0.5)).toBe(true);
        expect(half.some((p) => distance(p, [x2, y2]) <= 0.5)).toBe(true);
      } else if (dir > 0) {
        expect(distance(half[0], middle)).toBeLessThanOrEqual(0.5);
        expect(distance(half.at(-1), [x2, y2])).toBeLessThanOrEqual(0.5);
        expect(half.some((p) => distance(p, [x1, y1]) <= 2)).toBe(false);
      } else {
        expect(distance(half[0], [x1, y1])).toBeLessThanOrEqual(0.5);
        expect(distance(half.at(-1), middle)).toBeLessThanOrEqual(0.5);
      }
    });

    it('leaves nothing in the doorway when fully open', () => {
      expect(airlockShape(door, 1, arc, flip, double, dir).leaves).toHaveLength(0);
    });
  });
});

describe.each([false, true])('airlock at 97%% open, double %s', (double) => {
  it('still blocks the last sliver with pieces of 1px or more', () => {
    const s = airlockShape([0, 0, 200, 0], 0.97, 90, false, double, 1);
    expect(s.leaves.length).toBeGreaterThan(0);
    for (const l of s.leaves) {
      expect(Math.hypot(l.segment[2] - l.segment[0], l.segment[3] - l.segment[1])).toBeGreaterThanOrEqual(1);
    }
  });
});
