import { beforeAll, describe, expect, it } from 'vitest';
import { installFoundry } from '../../support/foundry.js';
import { loadSlowDoors, host } from '../../support/slow-doors.js';
import { cross, hits, lcg, seenReveal } from '../../support/geometry.js';
import { oldReveal } from '../../fixtures/old-reveal.js';
import { MIN_REVEAL_PX, REVEAL_ARC_STEPS } from '../../../scripts/core/reveal.js';

let revealBoundary, seen;

beforeAll(async () => {
  installFoundry();
  const SD = await loadSlowDoors();
  ({ revealBoundary } = oldReveal({ REVEAL_ARC_STEPS, MIN_REVEAL_PX }));
  seen = (bound, o) => seenReveal(host.revealEdgeInclusion, host.REVEAL_TAG, bound, o);
});

describe.each([[0, 0, 100, 0], [300, 200, 300, 380], [10, 10, 80, 90]])('the reveal boundary of door %i,%i,%i,%i', (...door) => {
  const [x1, y1, x2, y2] = door, R = 250;
  let bound, leaks = 0, nearBlocked = 0, ownBlocked = 0;

  beforeAll(() => {
    const rand = lcg(1);
    bound = revealBoundary(door, R);
    for (let i = 0; i < 4000; i++) {
      const t = rand(), dp = [x1 + (x2 - x1) * t, y1 + (y2 - y1) * t];
      const ang = rand() * Math.PI * 2, dist = 5 + rand() * 400;
      const o = [dp[0] + Math.cos(ang) * dist, dp[1] + Math.sin(ang) * dist];
      const cs = Math.sign(cross(x1, y1, x2, y2, o[0], o[1]));
      if (!cs) continue;
      const dir = [dp[0] - o[0], dp[1] - o[1]], L = Math.hypot(...dir);
      const edges = seen(bound, o);
      const far = [dp[0] + dir[0] / L * (R * 3), dp[1] + dir[1] / L * (R * 3)];
      if (!edges.some((s) => hits(o, far, s))) leaks++;
      const near = [dp[0] + dir[0] / L * 5, dp[1] + dir[1] / L * 5];
      if (edges.some((s) => hits(o, near, s))) nearBlocked++;
      const own = [o[0] + (rand() - 0.5) * 800, o[1] + (rand() - 0.5) * 800];
      if (Math.sign(cross(x1, y1, x2, y2, own[0], own[1])) === cs && edges.some((s) => hits(o, own, s))) ownBlocked++;
    }
  });

  it('lets no sight line through the doorway past it', () => {
    expect(leaks).toBe(0);
  });

  it('hides no target just past the door', () => {
    expect(nearBlocked).toBe(0);
  });

  it("blocks no line in the viewer's own room", () => {
    expect(ownBlocked).toBe(0);
  });

  it('sits at the radius from the door segment', () => {
    const dx = x2 - x1, dy = y2 - y1;
    const segDist = (px, py) => {
      const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy)));
      return Math.hypot(px - x1 - t * dx, py - y1 - t * dy);
    };
    for (const { segment: [a, b] } of bound) expect(Math.abs(segDist(a, b) - R)).toBeLessThan(1e-6);
  });
});
