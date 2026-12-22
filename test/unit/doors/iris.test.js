import { beforeAll, describe, expect, it } from 'vitest';
import { installFoundry } from '../../support/foundry.js';
import { host, loadSlowDoors } from '../../support/slow-doors.js';
import { doorDoc, hits, lcg, leavesOf, piecesOf, seenReveal } from '../../support/geometry.js';
import { oldReveal } from '../../fixtures/old-reveal.js';
import { MIN_REVEAL_PX, REVEAL_ARC_STEPS } from '../../../scripts/core/reveal.js';
import { irisAperture } from '../../../scripts/core/iris.js';

let panelShape, doorView, revealCircle, seen;
const R = 300;
const c = [0, 0, 200, 0];

beforeAll(async () => {
  const env = installFoundry();
  await loadSlowDoors();
  env.run('init');
  canvas.dimensions = { size: 100, distance: 5 };
  ({ panelShape, doorView } = host);
  ({ revealCircle } = oldReveal({ REVEAL_ARC_STEPS, MIN_REVEAL_PX }));
  seen = (bound, o) => seenReveal(host.revealEdgeInclusion, host.REVEAL_TAG, bound, o);
});

describe('the iris aperture', () => {
  it('hugs the opening early', () => {
    expect(irisAperture(c, 0.25, 300).radius).toBeLessThan(30);
  });

  it('accelerates late', () => {
    expect(irisAperture(c, 0.9, 300).radius).toBeGreaterThan(250);
  });
});

describe.each([0.1, 0.3, 0.6, 0.95])('sight through an iris at openness %s', (o) => {
  let leaks = 0, hidden = 0;

  beforeAll(() => {
    const rand = lcg(7);
    const { leaves, radius } = irisAperture(c, o, R);
    const circle = revealCircle(c, radius);
    for (let i = 0; i < 3000; i++) {
      const vx = rand() * 800 - 300, vy = -(20 + rand() * 300);
      const tx = rand() * 1200 - 500, ty = 5 + rand() * 800;
      const blockers = [...leaves.map((l) => l.segment), ...seen(circle, [vx, vy])];
      // Sight lines through solid wall beside the doorway are not this test's concern.
      const t = -vy / (ty - vy), x = vx + (tx - vx) * t;
      if (x < 0 || x > 200) continue;
      const isSeen = !blockers.some((s) => hits([vx, vy], [tx, ty], s));
      // Chords sit up to ~2px inside the circle.
      const dist = Math.hypot(tx - 100, ty), inside = dist < radius - 3;
      if (isSeen && dist > radius + 1) leaks++;
      if (!isSeen && inside && Math.abs(x - 100) < 200 * o / 2 - 1) hidden++;
    }
  });

  it('shows nothing outside the circle', () => {
    expect(leaks).toBe(0);
  });

  it('hides no point inside the circle seen through the opening', () => {
    expect(hidden).toBe(0);
  });
});

describe('the iris door shape', () => {
  const door = doorDoc({ revealDistance: R / 20 });
  const cfg = { animType: 'iris' };

  it('is a movement block, two sliding halves and the circle mid-way', () => {
    const mid = panelShape(doorView(door, { coords: c, animation: cfg, bars: [] }), 0.5);
    expect(mid.pieces.slice(0, 3).map((p) => p.role)).toEqual(['move', 'leaf', 'leaf']);
    expect(piecesOf(mid, 'reveal')).toHaveLength(32);
  });

  it('is solid when closed and nothing when open', () => {
    expect(leavesOf(panelShape(doorView(door, { coords: c, animation: cfg, bars: [] }), 0))).toHaveLength(1);
    expect(leavesOf(panelShape(doorView(door, { coords: c, animation: cfg, bars: [] }), 1))).toHaveLength(0);
  });
});
