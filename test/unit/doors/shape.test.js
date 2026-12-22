import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { installFoundry } from '../../support/foundry.js';
import { host, loadSlowDoors } from '../../support/slow-doors.js';
import { curtainFolds, doorDoc, doorLeaves, leavesOf, piecesOf } from '../../support/geometry.js';
import { DOOR_FULL } from '../../../scripts/core/heights.js';

const c = [0, 0, 100, 0];
const ascend = { animType: 'ascend' };
const bars = [[0, 0.1]];
const flags = {};
const door = doorDoc(flags, { c });

async function load() {
  vi.resetModules();
  const env = installFoundry();
  await loadSlowDoors();
  env.run('init');
  canvas.dimensions = { size: 100, distance: 5 };
}

const expectSolid = (shape) => {
  expect(piecesOf(shape, 'leaf').length).toBeGreaterThan(0);
  expect(piecesOf(shape, 'move')).toHaveLength(0);
  expect(piecesOf(shape, 'reveal')).toHaveLength(0);
};

beforeEach(() => {
  for (const k of Object.keys(flags)) delete flags[k];
  Object.assign(flags, { revealDistance: 30, doorTop: 10 });
});

describe('a door part-way open', () => {
  let shape;

  beforeAll(async () => {
    await load();
    shape = (p, target, cfg, closedBars) => host.panelShape(host.doorView(door, { coords: c, animation: cfg, bars: closedBars, closing: target !== 1 }), target === 1 ? p : 1 - p);
  });

  describe('an Ascend door', () => {
    it('starts solid', () => {
      expectSolid(shape(0, 1, ascend, []));
    });

    it('blocks movement mid-way', () => {
      expect(shape(0.5, 1, ascend, []).pieces[0].role).toBe('move');
    });

    it('leaves nothing when open', () => {
      expect(leavesOf(shape(1, 1, ascend, []))).toHaveLength(0);
    });

    it('reveals while closing too (flat: front and two ends per side)', () => {
      expect(piecesOf(shape(0.5, 0, ascend, []), 'reveal')).toHaveLength(6);
    });

    it('keeps its bars and no reveal when barred', () => {
      const barred = shape(0.5, 1, ascend, bars);
      expect(piecesOf(barred, 'bar')).toHaveLength(1);
      expect(piecesOf(barred, 'reveal')).toHaveLength(0);
    });
  });

  // 1.47.23: a barred Ascend door's bars rise with it (their own band), Descend's sink, Garage's rise.
  describe('bars on a rising or sinking door', () => {
    it('rise from 2.5 on an Ascend door a quarter open', () => {
      const up = shape(0.25, 1, ascend, bars);
      expect(piecesOf(up, 'bar').map((p) => p.band)).toEqual([{ bottom: 2.5, top: 10, risen: true }]);
    });

    it('have their top at 7.5 on a Descend door closing at a quarter open', () => {
      const down = shape(0.75, 0, { animType: 'descend' }, bars);
      expect(piecesOf(down, 'bar')[0].band).toEqual({ bottom: 0, top: 7.5 });
    });

    it('rise from 5 on a Garage door half open', () => {
      expect(piecesOf(shape(0.5, 1, { animType: 'garage' }, bars), 'bar')[0].band.bottom).toBe(5);
    });

    it('stand full height when shut, as before', () => {
      expect(piecesOf(shape(0, 1, ascend, bars), 'bar')[0].band).toBeNull();
    });

    it('stand full height in a doorway with no finite top, as before', () => {
      flags.doorTop = DOOR_FULL;
      expect(piecesOf(shape(0.5, 1, ascend, bars), 'bar')[0].band).toBeNull();
    });
  });

  describe('other types', () => {
    it('leave a swing door untouched', () => {
      const cfg = { animType: 'swing' };
      expect(leavesOf(shape(0.5, 1, cfg, []))).toEqual(doorLeaves(c, 0.5, 1, cfg));
    });

    it('give the Curtains animation type fold geometry', () => {
      expect(piecesOf(shape(0.5, 1, { animType: 'curtains' }, []), 'fabric').map((p) => p.segment)).toEqual(curtainFolds(c, 0.5, undefined, false, false, undefined).map((f) => f.segment));
    });
  });
});

