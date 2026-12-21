import { beforeAll, describe, expect, it } from 'vitest';
import { installFoundry } from '../../support/foundry.js';
import { loadSlowDoors, host } from '../../support/slow-doors.js';
import { hits, lcg, seenReveal } from '../../support/geometry.js';
import { revealEndBlend, revealFlat, revealIris } from '../../../scripts/core/reveal.js';
import { irisAperture } from '../../../scripts/core/iris.js';

let seen;
const door = [0, 0, 100, 0], L = 100;

beforeAll(async () => {
  installFoundry();
  const SD = await loadSlowDoors();
  seen = (bound, o) => seenReveal(host.revealEdgeInclusion, host.REVEAL_TAG, bound, o);
});

// Sight lines from viewers in front through the opening, far beyond: blocked
// unless still inside the circle.
function leaksAt(o) {
  const rand = lcg(11);
  const { leaves, radius } = irisAperture(door, o, 300);
  const end = revealEndBlend(o);
  const bound = revealIris(door, radius, end);
  const halves = leaves.map((l) => l.segment);
  let leaks = 0;
  for (let i = 0; i < 3000; i++) {
    const o0 = [rand() * 600 - 250, -(5 + rand() * 300)];
    const edges = seen(bound, o0).concat(halves);
    const s = 50 + (rand() - 0.5) * L * o * 0.98;
    const dir = [s - o0[0], -o0[1]], l = Math.hypot(...dir);
    const far = [s + dir[0] / l * 3000, dir[1] / l * 3000];
    if (!edges.some((sg) => hits(o0, far, sg))) leaks++;
  }
  return { end, leaks };
}

describe('the iris reveal', () => {
  it.each([0.2, 0.5, 0.75])('lets nothing past the circle at openness %s, before the funnel opens out', (o) => {
    const { end, leaks } = leaksAt(o);
    expect(end).toBeLessThanOrEqual(0.4);
    expect(leaks).toBe(0);
  });

  it.each([0.9, 0.97])('opens its funnel out at openness %s', (o) => {
    expect(leaksAt(o).end).toBeGreaterThan(0.4);
  });

  // 1.47.2: the Iris's view stops at walls, like the flat reveal: a wall across
  // the far room (y = 150, from x -400 on) is never crossed, at any stage.
  it('stays inside walls', () => {
    const walls = [[-400, 150, 1e6, 150], [-50, 0, -50, 400]];
    const limits = { 1: { a: null, b: null }, [-1]: { a: null, b: null }, walls };
    const out = (x, y) => y > 151 || (x < -51 && y > 1);
    let crossed = 0, total = 0;
    for (const o of [0.5, 0.8, 0.9, 0.95, 0.99]) {
      const { radius } = irisAperture(door, o, 300);
      for (const { segment: [ax, ay, bx, by] } of revealIris(door, radius, revealEndBlend(o), limits)) {
        total++;
        if (out(ax, ay) || out(bx, by)) crossed++;
      }
    }
    expect(total).toBeGreaterThan(0);
    expect(crossed).toBe(0);
  });
});

describe('the flat reveal (Ascend)', () => {
  it('opens out fully before it goes', () => {
    const r9 = revealFlat(door, 120, revealEndBlend(0.99));
    const far9 = Math.max(...r9.map((e) => Math.abs(e.segment[1]) + Math.abs(e.segment[3])));
    expect(revealFlat(door, 120, 1)).toHaveLength(0);
    expect(far9).toBeGreaterThan(600);
  });
});
