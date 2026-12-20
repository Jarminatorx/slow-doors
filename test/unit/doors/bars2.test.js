import { beforeAll, describe, expect, it } from 'vitest';
import { installFoundry } from '../../support/foundry.js';
import { loadSlowDoors } from '../../support/slow-doors.js';

let barLayout, doorLeaves, barSegments, segmentLength;

beforeAll(async () => {
  installFoundry();
  ({ barLayout, doorLeaves, barSegments, segmentLength } = await loadSlowDoors());
});

const px = (layout, L) => {
  const bars = [], gaps = [];
  let prev = null;
  for (const [a, z] of layout) {
    if (prev !== null) gaps.push((a - prev) * L);
    bars.push((z - a) * L);
    prev = z;
  }
  return { bars, gaps };
};
const L = 1000, e = 3;

describe.each([[12, 200], [7, 200], [10, 1000], [4, 100]])('Bar Width with %i bars on %ipx', (n, length) => {
  let bar, widest;

  beforeAll(() => {
    const widths = [0.05, 0.25, 0.5, 0.75, 0.95].map((r) => px(barLayout('d', n, r, 0, 0, length, e), length));
    bar = widths.map((w) => w.bars[0]);
    widest = widths[4];
  });

  it('gives the thinnest visible bar at 5%', () => {
    expect(bar[0]).toBeCloseTo(3, 6);
  });

  it('leaves the gaps at their minimum at 95%', () => {
    expect(Math.min(...widest.gaps)).toBeCloseTo(2 * e + 1, 6);
  });

  it('changes the bars at every step', () => {
    for (let k = 1; k < bar.length; k++) expect(bar[k]).toBeGreaterThan(bar[k - 1]);
  });
});

describe('a randomised layout', () => {
  let lay;
  beforeAll(() => { lay = barLayout('d', 10, 0.3, 1, 42, L, e); });

  it('spans the doorway', () => {
    expect(lay[0][0]).toBe(0);
    expect(lay.at(-1)[1]).toBe(1);
  });

  it('keeps the bar and gap minimums', () => {
    const { bars, gaps } = px(lay, L);
    for (const b of bars) expect(b).toBeGreaterThanOrEqual(3 - 1e-9);
    for (const g of gaps) expect(g).toBeGreaterThanOrEqual(2 * e + 1 - 1e-9);
  });

  it('repeats for the same seed', () => {
    expect(barLayout('d', 10, 0.3, 1, 42, L, e)).toEqual(lay);
  });

  it('changes with a new seed', () => {
    expect(barLayout('d', 10, 0.3, 1, 43, L, e)).not.toEqual(lay);
  });

  it('ignores the seed at randomness 0', () => {
    expect(barLayout('d', 10, 0.5, 0, 7, L, e)).toEqual(barLayout('d', 10, 0.5, 0, 8, L, e));
  });
});

describe('short doors', () => {
  it('cap the bar count to what fits', () => {
    // minGap 7 + bar 3 => floor(67/10) = 6
    expect(barLayout('d', 20, 0.5, 0, 0, 60, 3)).toHaveLength(6);
  });

  it('turn solid when nothing fits', () => {
    expect(barLayout('d', 5, 0.5, 0, 0, 12, 3)).toHaveLength(0);
  });
});

describe.each([['swing', false], ['slide', false], ['swing', true], ['slide', true], ['swivel', true]])('a closed %s door (double %s)', (animType, isDoubleDoor) => {
  it('keeps the whole bar layout on its leaves', () => {
    const c = [0, 0, 100, 0];
    const b = barLayout('d', 5, 0.5, 0, 0, 100, 1);
    const total = b.reduce((s, [a, z]) => s + (z - a) * 100, 0);
    const leaves = doorLeaves(c, 1, 0, { strength: 1, direction: 1, animType, isDoubleDoor });
    const len = leaves.flatMap((l) => barSegments(l, b)).reduce((s, g) => s + segmentLength(g), 0);
    expect(len).toBeCloseTo(total, 6);
  });
});
