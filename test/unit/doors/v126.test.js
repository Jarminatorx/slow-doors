import { beforeAll, describe, expect, it } from 'vitest';
import { installFoundry } from '../../support/foundry.js';
import { curtainFolds } from '../../support/geometry.js';
import { loadFlags, loadSlowDoors } from '../../support/slow-doors.js';
import { louvrePart, louvreSlats } from '../../../scripts/core/louvre.js';

let doorFlags, allDoors;
const doc = (fl, door) => ({ door, getFlag: (_, k) => fl[k] });
const c = [0, 0, 200, 0];
const ang = (s) => Math.atan2(s[3] - s[1], s[2] - s[0]);

beforeAll(async () => {
  const env = installFoundry({ settings: { allDoors: true } });
  const registered = {};
  game.settings.register = (_, key, config) => { registered[key] = config; };
  await loadSlowDoors();
  ({ doorFlags } = await loadFlags());
  env.run('init');
  allDoors = registered.allDoors;
});

// 1.47.2: Slow Doors for Every Door (world setting, on by default)
describe('Slow Doors for Every Door', () => {
  it('turns on a door never ticked', () => {
    expect(doorFlags(doc({}, 1)).enabled).toBe(true);
  });

  it("lets the door's own tick win", () => {
    expect(doorFlags(doc({ enabled: false }, 1)).enabled).toBe(false);
    expect(doorFlags(doc({ enabled: true }, 1)).enabled).toBe(true);
  });

  it('leaves a plain wall alone', () => {
    expect(doorFlags(doc({}, 0)).enabled).toBe(false);
  });

  it('runs only ticked doors with the setting off (as before)', () => {
    allDoors.onChange(false);
    try {
      expect(doorFlags(doc({}, 1)).enabled).toBe(false);
      expect(doorFlags(doc({ enabled: true }, 1)).enabled).toBe(true);
    } finally {
      allDoors.onChange(true);
    }
  });
});

describe('fragment randomness', () => {
  it('no longer falls back to bar values (1.47.42)', () => {
    expect(doorFlags(doc({ barRandomness: 0.4, barSeed: 9 }))).toMatchObject({ fragmentRandomness: 0, fragmentSeed: 0 });
  });

  it('keeps fragment values of 0 as their own', () => {
    expect(doorFlags(doc({ barRandomness: 0.4, barSeed: 9, fragmentRandomness: 0, fragmentSeed: 0 })))
      .toMatchObject({ fragmentRandomness: 0, fragmentSeed: 0, barSeed: 9 });
  });
});

describe('echoes', () => {
  it('default to closing off and walk-through by type', () => {
    expect(doorFlags(doc({}))).toMatchObject({ closingEcho: 0, echo: null });
  });

  it('no longer read the old checkbox (1.47.42)', () => {
    expect(doorFlags(doc({ closeEcho: true, echo: 3 })).closingEcho).toBe(0);
  });

  it('read Closing Echo as itself', () => {
    expect(doorFlags(doc({ closingEcho: 2 })).closingEcho).toBe(2);
  });

  it('let the new value win', () => {
    expect(doorFlags(doc({ closeEcho: true, echo: 3, closingEcho: 0 })).closingEcho).toBe(0);
  });

  it('go up to 6', () => {
    expect(doorFlags(doc({ echo: 9, closingEcho: 6 })).echo).toBe(6);
    expect(doorFlags(doc({ closingEcho: 6 })).closingEcho).toBe(6);
  });
});

describe('louvres', () => {
  it('turn 45° at strength 0.5', () => {
    expect(ang(louvreSlats(c, 1, 10, false, false, 0.5)[0])).toBeCloseTo(Math.PI / 4, 9);
  });

  it('spin past a quarter turn, to 135°, at strength 1.5', () => {
    expect(Math.abs(ang(louvreSlats(c, 1, 10, false, false, 1.5)[0]))).toBeCloseTo(Math.PI * 3 / 4, 9);
  });

  it('take their openness per slat', () => {
    const part = (f) => (f < 0.3 ? 1 : 0.2);
    const sl = louvreSlats(c, part, 10, false, false, 1, 0.5);
    expect(ang(sl[0])).toBeCloseTo(Math.PI / 2, 9);
    expect(ang(sl[9])).toBeCloseTo(-Math.PI * 0.1, 9);
  });

  it('split at the crossing: 3 one way, 7 the other', () => {
    const signs = louvreSlats(c, 0.6, 10, false, false, 1, 0.27).map((s) => Math.sign(ang(s)));
    expect(signs).toEqual([...Array(3).fill(signs[0]), ...Array(7).fill(-signs[0])]);
  });

  it('part fully at the token and to 20% far off', () => {
    expect(louvrePart(0, 35, 200)).toBe(1);
    expect(louvrePart(20, 35, 200)).toBe(1);
    expect(louvrePart(200, 35, 200)).toBeCloseTo(0.2, 9);
  });
});

describe('curtains', () => {
  const span = (o, strength) => {
    const xs = curtainFolds(c, o, false, false, false, strength).flatMap((p) => [p.segment[0], p.segment[2]]);
    return Math.max(...xs) - Math.min(...xs);
  };

  it.each([
    { strength: 1, width: 40 },
    { strength: 0.5, width: 80 },
    { strength: 2, width: 20 },
  ])('bunch to $width px at strength $strength', ({ strength, width }) => {
    expect(Math.abs(span(1, strength) - width)).toBeLessThan(1);
  });

  it('never bunch tighter than 5%', () => {
    expect(Math.abs(span(1, 10) - 10)).toBeLessThan(1);
  });
});
