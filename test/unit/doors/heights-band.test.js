import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { lintelsOf } from '../../../scripts/core/heights.js';
import { coords, loadHeights } from '../../support/heights.js';
import { host, loadFlags } from '../../support/slow-doors.js';
import { piecesOf } from '../../support/geometry.js';

let door, flags, wallDoc;
const FULL = 99999;

beforeAll(async () => {
  door = await loadHeights();
  ({ flags, wallDoc } = door);
});

beforeEach(() => {
  door.reset();
  door.animate('louvres');
});

const band = (...more) => {
  const { bottom, top } = host.doorBand(wallDoc, ...more);
  return [bottom, top];
};

describe('Door Bottom and Door Top', () => {
  it('Auto gives 0..8 on an unbounded wall', () => {
    expect(band()).toEqual([0, 8]);
  });

  describe('on a 2..12 ft wall', () => {
    beforeEach(() => door.setWall(2, 12));

    it("Auto follows the wall's bottom: 2..10", () => {
      expect(band()).toEqual([2, 10]);
    });

    it("clamps set values to the wall's top", () => {
      flags.doorBottom = 4; flags.doorTop = 30;
      expect(band()).toEqual([4, 12]);
    });

    it("clamps values below the wall's bottom, and never puts the top under the bottom", () => {
      flags.doorBottom = -5; flags.doorTop = 1;
      expect(band()).toEqual([2, 2]);
    });

    it('lets unsaved slider values stand in', () => {
      expect(host.doorBand(wallDoc, { wallTop: 6, doorTop: 9, doorBottom: 3 }).top).toBe(6);
    });

    it('still reads the old Door Height as bottom + it', () => {
      flags.doorHeight = 7;
      expect(host.doorBand(wallDoc).top).toBe(9);
    });
  });

  describe('∞ ends (1.44.7)', () => {
    beforeEach(() => {
      door.animate('swing');
      flags.doorTop = FULL; flags.doorBottom = -FULL;
    });

    it('make the doorway as tall and as low as the wall', () => {
      door.setWall(0, 57);
      expect(band()).toEqual([0, 57]);
    });

    it('leave nothing above or below the doorway to block', () => {
      door.setWall(0, 57);
      expect(lintelsOf(host.doorBand(wallDoc), coords)).toHaveLength(0);
    });

    it('run from the floor up with no top on a wall with no top or bottom', () => {
      expect(band()).toEqual([0, Infinity]);
    });

    it("leave things that move by the door's height on the Auto height", () => {
      expect(host.doorHeightUnits(wallDoc)).toBe(8);
    });

    it('make a plain door when everything is ∞: light stopped full height, no extra blockers', () => {
      const shape = door.shape(0.5);
      expect(shape.doorLight?.top).toBe(Infinity);
      expect(shape.lights ?? []).toHaveLength(0);
      expect(shape.lintels ?? []).toHaveLength(0);
    });

    it('read as ±Infinity', async () => {
      const { doorFlags } = await loadFlags();
      expect(doorFlags(wallDoc)).toMatchObject({ doorTop: Infinity, doorBottom: -Infinity });
    });
  });
});

describe('light under and over a raised doorway (Penumbra)', () => {
  beforeEach(() => {
    door.setWall(0, 12);
    flags.doorBottom = 3; flags.doorTop = 9;
  });

  it('an open Ascend stops light under 3 ft and over 9 ft', () => {
    const blockers = host.lightBlockers(host.doorView(wallDoc, { coords, animation: { animType: 'ascend' } }), 1).sort((a, b) => a.bottom - b.bottom);
    expect(blockers.map((l) => [l.bottom, l.top])).toEqual([[0, 3], [9, 12]]);
  });

  it('a Swing leaf stops light from Door Bottom to Door Top, and the wall below and above keeps stopping it', () => {
    door.animate('swing');
    const shape = door.shape(0.5);
    expect(shape.doorLight).toMatchObject({ bottom: 3, top: 9 });
    expect(piecesOf(shape, 'light').map((p) => p.band)).toEqual(expect.arrayContaining([
      expect.objectContaining({ bottom: 0, top: 3 }),
      expect.objectContaining({ bottom: 9, top: 12 }),
    ]));
  });

  it('an unbounded wall at Auto has no wall-below blocker', () => {
    door.reset();
    door.animate('swing');
    expect(door.shape(0.5).lights ?? []).not.toContainEqual(expect.objectContaining({ top: 0 }));
  });
});
