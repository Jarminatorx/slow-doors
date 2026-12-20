import { beforeAll, describe, expect, it } from 'vitest';
import { installFoundry } from '../../support/foundry.js';
import { loadSlowDoors } from '../../support/slow-doors.js';
import { barSegments } from '../../../scripts/core/bars.js';

let curtainFolds;

beforeAll(async () => {
  installFoundry();
  ({ curtainFolds } = await loadSlowDoors());
});

const total = (segs) => segs.reduce((a, [x1, y1, x2, y2]) => a + Math.hypot(x2 - x1, y2 - y1), 0);
const segs = (folds) => folds.map((f) => f.segment);
const xs = (folds) => segs(folds).flatMap((s) => [s[0], s[2]]);
const c = [0, 0, 400, 0];
const bars = [[0, 0.1], [0.3, 0.4], [0.6, 0.7], [0.9, 1]];

describe.each([0, 0.5, 1])('a single curtain at openness %s', (o) => {
  let f;
  beforeAll(() => { f = curtainFolds(c, o, false, false); });

  it('keeps its fabric and gathers toward the far end', () => {
    expect(Math.abs(total(segs(f)) - 400)).toBeLessThan(0.5);
    expect(f[0].segment[0]).toBe(0);
    expect(Math.max(...xs(f))).toBeCloseTo(400 * (1 - 0.8 * o), 6);
  });

  it('has windows spanning the doorway', () => {
    expect(Math.abs(f[0].window[0])).toBeLessThan(1e-9);
    expect(f.at(-1).window[1]).toBeCloseTo(1, 6);
  });
});

describe('a reversed double curtain', () => {
  it('bunches in the middle when open', () => {
    const x = xs(curtainFolds(c, 1, true, true));
    expect(Math.min(...x)).toBeGreaterThanOrEqual(160 - 1e-6);
    expect(Math.max(...x)).toBeLessThanOrEqual(240 + 1e-6);
  });

  it('keeps its fabric when open', () => {
    expect(Math.abs(total(segs(curtainFolds(c, 1, true, true))) - 400)).toBeLessThan(0.5);
  });

  it('is two flat halves filling the doorway when closed', () => {
    const closed = curtainFolds(c, 0, true, true);
    expect(closed).toHaveLength(2);
    expect(total(segs(closed))).toBeCloseTo(400, 6);
  });

  it('has a window per half when closed', () => {
    const closed = curtainFolds(c, 0, true, true);
    for (const f of closed) {
      expect(Math.min(...f.window)).toBeGreaterThanOrEqual(0);
      expect(Math.max(...f.window)).toBeLessThanOrEqual(1);
    }
    expect(closed.map((f) => f.window.join()).sort()).toEqual(['0.5,0', '0.5,1']);
  });
});

describe('an ordinary double curtain', () => {
  it('gathers at both ends', () => {
    for (const x of xs(curtainFolds(c, 1, true, false))) {
      expect(x <= 40 + 1e-6 || x >= 360 - 1e-6, `x = ${x}`).toBe(true);
    }
  });
});

describe('bars as gaps in the fabric', () => {
  it('show exactly the bar layout on a closed curtain (both halves, reversed windows)', () => {
    const flatBars = curtainFolds(c, 0, true, true).flatMap((f) => barSegments(f, bars));
    expect(total(flatBars)).toBeCloseTo(160, 6);
  });

  it.each([[false, false], [false, true], [true, false], [true, true]])('keep 40%% of the fabric while folded (double %s, reversed %s)', (dbl, rev) => {
    expect(total(curtainFolds(c, 0.7, dbl, rev).flatMap((f) => barSegments(f, bars)))).toBeCloseTo(160, 6);
  });
});
