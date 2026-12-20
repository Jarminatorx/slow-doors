import { beforeAll, describe, expect, it } from 'vitest';
import { installFoundry } from '../../support/foundry.js';
import { loadSlowDoors } from '../../support/slow-doors.js';
import { cross } from '../../support/geometry.js';

let revolvingShape;

beforeAll(async () => {
  installFoundry();
  ({ revolvingShape } = await loadSlowDoors());
});

// Inclusive: a sight line through a wing's end point counts as stopped.
const touches = (p, q, s) => {
  const [a, b, c, d] = s;
  const d1 = cross(p[0], p[1], q[0], q[1], a, b), d2 = cross(p[0], p[1], q[0], q[1], c, d);
  const d3 = cross(a, b, c, d, p[0], p[1]), d4 = cross(a, b, c, d, q[0], q[1]);
  return d1 * d2 <= 0 && d3 * d4 <= 0;
};
const door = [0, 0, 200, 0]; // drum: centre (100,0), radius 100
const pose = (shape) => shape.leaves.map((l) => l.segment.map((v) => v.toFixed(3)).join()).sort();

describe.each([3, 4, 5, 6])('a revolving door with %i wings', (n) => {
  it('is sealed at every point of the turn', () => {
    let leaks = 0, rays = 0;
    for (let turn = 0; turn <= 1.0001; turn += 0.05) {
      const segs = revolvingShape(door, n, turn).leaves.map((l) => l.segment);
      for (let i = 0; i < 40; i++) for (let j = 0; j < 40; j++) {
        const p = [-150 + i * 12.5, -160], q = [-150 + j * 12.5, 160];
        // Only lines through the drum: the others hit the real wall beside it, not modelled here.
        const t = (0 - p[1]) / (q[1] - p[1]), x = p[0] + t * (q[0] - p[0]);
        if (x <= 1 || x >= 199) continue;
        rays++;
        if (!segs.some((sg) => touches(p, q, sg))) leaks++;
      }
    }
    expect(rays).toBeGreaterThan(0);
    expect(leaks).toBe(0);
  });

  it('has its wings and a 12-piece drum', () => {
    const { leaves } = revolvingShape(door, n, 0);
    expect(leaves.filter((l) => !l.keepMove)).toHaveLength(n);
    expect(leaves.filter((l) => l.keepMove)).toHaveLength(12);
  });

  it('looks the same one wing on', () => {
    expect(pose(revolvingShape(door, n, 1))).toEqual(pose(revolvingShape(door, n, 0)));
  });
});

describe('the drum', () => {
  it("stands on the circle through the wall's ends", () => {
    const drum = revolvingShape(door, 4, 0).leaves.filter((l) => l.keepMove).map((l) => l.segment);
    const near = (x, y, px, py) => Math.hypot(x - px, y - py) < 1e-6;
    const touchesEnd = drum.some((sg) => near(sg[2], sg[3], 200, 0) || near(sg[0], sg[1], 200, 0));
    const onCircle = drum.some((sg) => Math.abs(Math.hypot(sg[0] - 100, sg[1]) - 100) < 1e-6);
    expect(touchesEnd || onCircle).toBe(true);
  });
});
