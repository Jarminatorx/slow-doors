import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { doorScene, installFoundry } from '../../support/foundry.js';
import { loadSlowDoors } from '../../support/slow-doors.js';

let env, SD, wallDoc;

beforeAll(async () => {
  env = installFoundry();
  ({ wallDoc } = doorScene());
  SD = await loadSlowDoors({ libWrapper: { isActive: () => true, register: () => true } });
  env.run('init');
  canvas.walls = { placeables: [], get: () => ({ document: wallDoc }) };
  canvas.dimensions = { size: 100, distance: 5, distancePixels: 20 };
});

beforeEach(() => {
  wallDoc.animation = { type: 'blast', duration: 3000, strength: 1, direction: 1 };
});

describe('doorTiming for a blast door', () => {
  const knockedAt = (ms) => SD.blastShape(wallDoc, [0, 0, 200, 0], ms / 3000, { ...wallDoc.animation, isDoubleDoor: false }, [])
    .images.pieces.some((p) => p.hidden);

  it('opens with 6 bashes and explodes at 2500 ms', () => {
    const timing = SD.doorTiming(wallDoc, true);
    expect(timing.duration).toBe(3000);
    expect(timing.bashes).toHaveLength(6);
    expect(timing.blast).toBe(2500);
  });

  it('puts each bash when the door knocks chunks out', () => {
    const { bashes } = SD.doorTiming(wallDoc, true);
    for (const b of bashes) expect(knockedAt(b.at), `bash at ${b.at} ms`).toBe(true);
    expect(knockedAt(bashes[0].at - 100)).toBe(false);
  });

  it('closes instantly, with no bashes', () => {
    const timing = SD.doorTiming(wallDoc, false);
    expect(timing.duration).toBe(0);
    expect(timing.bashes).toHaveLength(0);
  });
});

it('gives other doors just the duration', () => {
  wallDoc.animation.type = 'swing';
  const timing = SD.doorTiming(wallDoc, true);
  expect(timing.bashes).toHaveLength(0);
  expect(timing.blast).toBeNull();
});

it('passes the timing to Opening macros', () => {
  wallDoc.ds = 1;
  env.run('updateWall', wallDoc, { ds: 1 }, {}, 'u1');
  const opening = Hooks.callAll.mock.calls.find(([n]) => n === 'slowDoors.opening');
  expect(opening?.[2]?.timing?.bashes).toHaveLength(6);
});
