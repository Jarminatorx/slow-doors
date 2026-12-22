import { beforeAll, describe, expect, it } from 'vitest';
import { installFoundry } from '../../support/foundry.js';
import { host, loadSlowDoors } from '../../support/slow-doors.js';
import { doorDoc, leavesOf, piecesOf, segLength } from '../../support/geometry.js';
import { oldReveal } from '../../fixtures/old-reveal.js';
import { barLayout } from '../../../scripts/core/bars.js';
import { MIN_REVEAL_PX, REVEAL_ARC_STEPS } from '../../../scripts/core/reveal.js';

let panelShape, doorView, revealBoundary;
const c = [0, 0, 200, 0];

beforeAll(async () => {
  const env = installFoundry();
  await loadSlowDoors();
  env.run('init');
  canvas.dimensions = { size: 100, distance: 5 };
  ({ panelShape, doorView } = host);
  ({ revealBoundary } = oldReveal({ REVEAL_ARC_STEPS, MIN_REVEAL_PX }));
});

describe('an iris opening', () => {
  it('is solid, or a circle with every piece 1px or longer, in every frame', () => {
    const door = doorDoc({ revealDistance: 15 });
    let circles = 0;
    for (let o = 0.001; o < 1; o += 0.001) {
      const shape = panelShape(doorView(door, { coords: c, animation: { animType: 'iris' }, bars: [] }), o);
      const circle = piecesOf(shape, 'reveal');
      if (!circle.length) {
        expect(leavesOf(shape), `solid at ${o.toFixed(3)}`).toHaveLength(1);
        expect(piecesOf(shape, 'move'), `solid at ${o.toFixed(3)}`).toHaveLength(0);
        continue;
      }
      circles++;
      for (const e of circle) expect(segLength(e.segment), `circle whole at ${o.toFixed(3)}`).toBeGreaterThanOrEqual(1);
    }
    expect(circles).toBeGreaterThan(0);
  });
});

describe('the old Ascend reveal', () => {
  it('draws its arcs whole at the minimum radius', () => {
    for (const e of revealBoundary(c, 8)) expect(segLength(e.segment)).toBeGreaterThanOrEqual(1);
  });
});

// The user's door: 7 bars, spread 3, low Bar Width.
describe('a 200px door with 7 bars', () => {
  it.each([0.05, 0.15, 0.25, 0.4])('shows all 7 bars at Bar Width %s', (r) => {
    const b = barLayout('d', 7, r, 0, 0, 200, 3);
    expect(b).toHaveLength(7);
    for (const [a, z] of b) expect((z - a) * 200).toBeGreaterThanOrEqual(3 - 1e-9);
  });

  it('caps a spread above 5 (layout as at 5)', () => {
    expect(barLayout('d', 7, 0.5, 0, 0, 200, 20)).toHaveLength(7);
  });
});
