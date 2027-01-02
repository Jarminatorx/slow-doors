import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { installFoundry } from '../../support/foundry.js';
import { host, loadSlowDoors } from '../../support/slow-doors.js';
import { doorDoc, leavesOf, piecesOf, segLength } from '../../support/geometry.js';
import { louvreSlats } from '../../../scripts/core/louvre.js';
import { louvreSlatCount } from '../../../scripts/types/louvres.js';

let panelShape, doorView;
const c = [0, 0, 200, 0];
const flags = {};
const door = doorDoc(flags);
const angleOf = (s) => Math.round(Math.atan2(s[3] - s[1], s[2] - s[0]) * 180 / Math.PI);

beforeAll(async () => {
  const env = installFoundry();
  await loadSlowDoors();
  ({ panelShape, doorView } = host);
  env.run('init');
  canvas.dimensions = { size: 100, distance: 5 };
});

beforeEach(() => {
  for (const k of Object.keys(flags)) delete flags[k];
  flags.revealDistance = 15;
});

describe('louvres', () => {
  it('have 10 slats by default on 200px', () => {
    expect(louvreSlatCount(0, c)).toBe(10);
  });

  it('are one board at 1', () => {
    expect(louvreSlatCount(1, c)).toBe(1);
  });

  it('take their slat count from Bars', () => {
    expect(louvreSlatCount(6, c)).toBe(6);
    flags.bars = 6;
    expect(piecesOf(panelShape(doorView(door, { coords: c, animation: { animType: 'louvres', direction: 1 }, bars: [] }), 0), 'fabric')).toHaveLength(6);
  });

  it('lie flush along the doorway when closed', () => {
    for (const s of louvreSlats(c, 0, 10)) {
      expect(Math.abs(s[1])).toBeLessThan(1e-9);
      expect(Math.abs(s[3])).toBeLessThan(1e-9);
      expect(segLength(s)).toBeCloseTo(20, 9);
    }
  });

  it('turn edge-on at full length when open', () => {
    for (const s of louvreSlats(c, 1, 10)) {
      expect(Math.abs(angleOf(s))).toBe(90);
      expect(segLength(s)).toBeCloseTo(20, 9);
    }
  });

  it('stand at 45 degrees half open', () => {
    expect(louvreSlats(c, 0.5, 10).map(angleOf)).toEqual(Array(10).fill(45));
  });

  it('turn the other way reversed', () => {
    expect(louvreSlats(c, 0.5, 10, { reversed: true }).map(angleOf)).toEqual(Array(10).fill(-45));
  });

  it('mirror each other in halves on a double door', () => {
    expect(louvreSlats(c, 0.5, 10, { isDoubleDoor: true }).map(angleOf)).toEqual([...Array(5).fill(45), ...Array(5).fill(-45)]);
  });

  it('are slats only, with nothing blocking movement', () => {
    const shape = panelShape(doorView(door, { coords: c, animation: { animType: 'louvres', direction: 1 }, bars: [] }), 1);
    expect(shape.pieces.filter((p) => p.role !== 'fabric' && p.role !== 'lintel')).toHaveLength(0);
    expect(piecesOf(shape, 'fabric')).toHaveLength(10);
  });
});

describe('a garage door', () => {
  const garage = (o) => panelShape(doorView(door, { coords: c, animation: { animType: 'garage' }, bars: [] }), o);
  const reach = (shape) => Math.max(0, ...piecesOf(shape, 'reveal').map((e) => Math.max(Math.abs(e.segment[1]), Math.abs(e.segment[3]))));

  it('lets tokens duck under from 70%', () => {
    expect(piecesOf(garage(0.69), 'move')).toHaveLength(1);
    expect(piecesOf(garage(0.71), 'move')).toHaveLength(0);
  });

  it('opens its view slowly, then faster', () => {
    expect(reach(garage(0.25))).toBeLessThan(reach(garage(0.5)) / 3);
  });

  it('is solid when closed and nothing when open', () => {
    expect(leavesOf(garage(0))).toHaveLength(1);
    expect(piecesOf(garage(0), 'move')).toHaveLength(0);
    expect(garage(1).pieces.filter((p) => p.role !== 'lintel')).toHaveLength(0);
  });
});
