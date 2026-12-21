import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { installFoundry } from '../../support/foundry.js';
import { loadSlowDoors } from '../../support/slow-doors.js';

let env;

beforeAll(async () => {
  env = installFoundry();
  await loadSlowDoors();
});

afterEach(() => vi.restoreAllMocks());

describe('the Animation Types the init hook adds', () => {
  it('adds the eight in list order, each a copy of the Foundry type it borrows with its own label', () => {
    CONFIG.Wall.animationTypes = { slide: { from: 'slide' }, ascend: { from: 'ascend' }, swivel: { from: 'swivel' } };
    env.run('init');
    expect(Object.entries(CONFIG.Wall.animationTypes).slice(3).map(([key, type]) => [key, type.from, type.label])).toEqual([
      ['curtains', 'slide', 'SLOWDOORS.AnimationTypes.Curtains'],
      ['iris', 'ascend', 'SLOWDOORS.AnimationTypes.Iris'],
      ['louvres', 'swivel', 'SLOWDOORS.AnimationTypes.Louvres'],
      ['garage', 'ascend', 'SLOWDOORS.AnimationTypes.Garage'],
      ['blast', 'ascend', 'SLOWDOORS.AnimationTypes.Blast'],
      ['scifi', 'ascend', 'SLOWDOORS.AnimationTypes.Scifi'],
      ['revolving', 'swivel', 'SLOWDOORS.AnimationTypes.Revolving'],
      ['airlock', 'slide', 'SLOWDOORS.AnimationTypes.Airlock'],
    ]);
  });

  it('leaves a type that is already there, and skips one whose Foundry type is missing', () => {
    const mine = { label: 'Mine' };
    CONFIG.Wall.animationTypes = { slide: {}, ascend: {}, garage: mine };
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    env.run('init');
    expect(CONFIG.Wall.animationTypes.garage).toBe(mine);
    expect(Object.keys(CONFIG.Wall.animationTypes)).toEqual(['slide', 'ascend', 'garage', 'curtains', 'iris', 'blast', 'scifi', 'airlock']);
    expect(warn.mock.calls.map(([text]) => text)).toEqual([
      'slow-doors | CONFIG.Wall.animationTypes.swivel not found; the louvres animation type is unavailable.',
      'slow-doors | CONFIG.Wall.animationTypes.swivel not found; the revolving animation type is unavailable.',
    ]);
  });
});
