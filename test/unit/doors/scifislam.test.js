import { beforeAll, describe, expect, it } from 'vitest';
import { installFoundry } from '../../support/foundry.js';
import { loadSlowDoors } from '../../support/slow-doors.js';

let fragmentPieces;

beforeAll(async () => {
  installFoundry();
  ({ fragmentPieces } = await loadSlowDoors());
});

const seeds = [{ delay: 0 }, { delay: 1 }];
const targets = seeds.map(() => ({ home: [0, 0], frag: 10, doorAngle: 0, to: [100, 0], endAngle: 0 }));
const middles = (e, slam, delay = 0.3) => fragmentPieces(seeds, targets, e, false, delay, slam).map((p) => (p.segment[0] + p.segment[2]) / 2);

describe('a slamming sci-fi door', () => {
  it('brings its pieces home together', () => {
    const slam = middles(0.05, true, 0);
    expect(slam[0]).toBe(slam[1]);
  });

  it('is still moving fast just before home, where an eased door has nearly stopped', () => {
    expect(middles(0.05, true, 0)[0]).toBeGreaterThan(9);
    expect(middles(0.05, false)[0]).toBeLessThan(1);
  });
});
