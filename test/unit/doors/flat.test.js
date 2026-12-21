import { beforeAll, describe, expect, it } from 'vitest';
import { installFoundry } from '../../support/foundry.js';
import { loadSlowDoors, host } from '../../support/slow-doors.js';
import { cross, hits, lcg, seenReveal } from '../../support/geometry.js';
import { revealFlat } from '../../../scripts/core/reveal.js';

let seen;

beforeAll(async () => {
  installFoundry();
  const SD = await loadSlowDoors();
  seen = (bound, o) => seenReveal(host.revealEdgeInclusion, host.REVEAL_TAG, bound, o);
});

describe.each([[0, 0, 100, 0], [300, 200, 300, 380], [10, 10, 80, 90]])('the flat reveal of door %i,%i,%i,%i', (...door) => {
  const [x1, y1, x2, y2] = door, depth = 120;
  const L = Math.hypot(x2 - x1, y2 - y1);
  let bound;
  beforeAll(() => { bound = revealFlat(door, depth); });

  it('has its front flat, at the reveal depth', () => {
    const front = bound[1].segment;
    expect(Math.abs(Math.abs(cross(x1, y1, x2, y2, front[0], front[1])) / L - depth)).toBeLessThan(1e-6);
    expect(Math.abs(Math.abs(cross(x1, y1, x2, y2, front[2], front[3])) / L - depth)).toBeLessThan(1e-6);
  });

  it('hides everything past the depth, nothing beside the door and nothing in the viewer\'s own room', () => {
    const rand = lcg(3);
    let leaks = 0, nearHidden = 0, ownBlocked = 0;
    for (let i = 0; i < 4000; i++) {
      const t = rand(), dp = [x1 + (x2 - x1) * t, y1 + (y2 - y1) * t];
      const ang = rand() * Math.PI * 2, dist = 5 + rand() * 400, o = [dp[0] + Math.cos(ang) * dist, dp[1] + Math.sin(ang) * dist];
      const cs = Math.sign(cross(x1, y1, x2, y2, o[0], o[1]));
      if (!cs) continue;
      const edges = seen(bound, o);
      const dir = [dp[0] - o[0], dp[1] - o[1]], len = Math.hypot(...dir);
      // A far target along the ray must be blocked once it is further than `depth` from the door line.
      const far = [dp[0] + dir[0] / len * 2000, dp[1] + dir[1] / len * 2000];
      const farDepth = Math.abs(cross(x1, y1, x2, y2, far[0], far[1])) / L;
      if (farDepth > depth + 1 && !edges.some((s) => hits(o, far, s))) leaks++;
      const near = [dp[0] + dir[0] / len * 5, dp[1] + dir[1] / len * 5];
      const tNear = ((near[0] - x1) * (x2 - x1) + (near[1] - y1) * (y2 - y1)) / (L * L);
      // Beside the door, the wall hides it anyway.
      if (tNear > 0 && tNear < 1 && edges.some((s) => hits(o, near, s))) nearHidden++;
      const own = [o[0] + (rand() - 0.5) * 800, o[1] + (rand() - 0.5) * 800];
      if (Math.sign(cross(x1, y1, x2, y2, own[0], own[1])) === cs && edges.some((s) => hits(o, own, s))) ownBlocked++;
    }
    expect({ leaks, nearHidden, ownBlocked }).toEqual({ leaks: 0, nearHidden: 0, ownBlocked: 0 });
  });
});

describe('a window in the same wall as the door', () => {
  it('shows a view through a gap beside the door uncut by the reveal', () => {
    const bound = revealFlat([0, 0, 100, 0], 200);
    const rand = lcg(3);
    let spilled = 0, n = 0;
    for (let i = 0; i < 3000; i++) {
      const gx = rand() < 0.5 ? -15 - rand() * 300 : 115 + rand() * 300;
      const o = [rand() * 600 - 250, -(10 + rand() * 300)];
      const dir = [gx - o[0], -o[1]], l = Math.hypot(...dir);
      const target = [gx + dir[0] / l * 40, dir[1] / l * 40];
      const edges = seen(bound, o);
      // Only views that don't pass through the funnel itself count.
      const [lo, hi] = [-target[1] * 0.5, 100 + target[1] * 0.5];
      if (target[0] > lo && target[0] < hi) continue;
      n++;
      if (edges.some((sg) => hits(o, target, sg))) spilled++;
    }
    expect(n).toBeGreaterThan(0);
    expect(spilled).toBe(0);
  });
});
