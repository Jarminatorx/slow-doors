import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { installFoundry } from '../../support/foundry.js';
import { loadSlowDoors } from '../../support/slow-doors.js';
import { doorDoc } from '../../support/geometry.js';

const c = [0, 0, 100, 0];
const ascend = { animType: 'ascend' };
const bars = [[0, 0.1]];
const flags = {};
const door = doorDoc(flags, { c });

async function load(libWrapper) {
  vi.resetModules();
  const env = installFoundry();
  const SD = await loadSlowDoors({ libWrapper });
  env.run('init');
  canvas.dimensions = { size: 100, distance: 5 };
  return SD;
}

const expectSolid = (shape) => {
  expect(shape.leaves.length).toBeGreaterThan(0);
  expect(shape.leaves[0].moveOnly).toBeFalsy();
  expect(shape.reveal).toBeFalsy();
};

beforeEach(() => {
  for (const k of Object.keys(flags)) delete flags[k];
  Object.assign(flags, { revealDistance: 30, doorTop: 10 });
});

describe('with libWrapper', () => {
  let SD, shape;

  beforeAll(async () => {
    SD = await load({ isActive: () => true, register: () => true });
    shape = (p, target, cfg, closedBars) => SD.doorPanelShape(door, c, p, target, cfg, closedBars);
  });

  describe('an Ascend door', () => {
    it('starts solid', () => {
      expectSolid(shape(0, 1, ascend, []));
    });

    it('blocks movement mid-way', () => {
      expect(shape(0.5, 1, ascend, []).leaves[0].moveOnly).toBe(true);
    });

    it('leaves nothing when open', () => {
      expect(shape(1, 1, ascend, []).leaves).toHaveLength(0);
    });

    it('reveals while closing too (flat: front and two ends per side)', () => {
      expect(shape(0.5, 0, ascend, []).reveal).toHaveLength(6);
    });

    it('keeps its bars and no reveal when barred', () => {
      const barred = shape(0.5, 1, ascend, bars);
      expect(barred.bars).toHaveLength(1);
      expect(barred.reveal).toBeFalsy();
    });
  });

  // 1.47.23: a barred Ascend door's bars rise with it (their own band), Descend's sink, Garage's rise.
  describe('bars on a rising or sinking door', () => {
    it('rise from 2.5 on an Ascend door a quarter open', () => {
      const up = shape(0.25, 1, ascend, bars);
      expect(up.bars).toHaveLength(1);
      expect(up.barBand).toEqual({ bottom: 2.5, top: 10, risen: true });
    });

    it('have their top at 7.5 on a Descend door closing at a quarter open', () => {
      const down = shape(0.75, 0, { animType: 'descend' }, bars);
      expect(down.barBand).toEqual({ bottom: 0, top: 7.5 });
    });

    it('rise from 5 on a Garage door half open', () => {
      expect(shape(0.5, 1, { animType: 'garage' }, bars).barBand.bottom).toBe(5);
    });

    it('stand full height when shut, as before', () => {
      expect(shape(0, 1, ascend, bars).barBand).toBeUndefined();
    });

    it('stand full height in a doorway with no finite top, as before', () => {
      flags.doorTop = SD.DOOR_FULL;
      expect(shape(0.5, 1, ascend, bars).barBand).toBeNull();
    });
  });

  describe('other types', () => {
    it('leave a swing door untouched', () => {
      const cfg = { animType: 'swing' };
      expect(shape(0.5, 1, cfg, []).leaves).toEqual(SD.doorLeaves(c, 0.5, 1, cfg));
    });

    it('give the Curtains animation type fold geometry', () => {
      expect(shape(0.5, 1, { animType: 'curtains' }, []).curtain).toEqual(SD.curtainFolds(c, 0.5, undefined, false, false, undefined));
    });
  });
});

describe('without libWrapper', () => {
  let SD;
  beforeAll(async () => { SD = await load(); });

  it('keeps an Ascend door solid until open', () => {
    expectSolid(SD.doorPanelShape(door, c, 0.5, 1, ascend, []));
  });
});
