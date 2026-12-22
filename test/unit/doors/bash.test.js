import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { doorScene, installFoundry } from '../../support/foundry.js';
import { host, loadSlowDoors } from '../../support/slow-doors.js';

let env, wallDoc;

beforeAll(async () => {
  env = installFoundry();
  ({ wallDoc } = doorScene());
  await loadSlowDoors();
  env.run('init');
  canvas.walls = { placeables: [], get: () => ({ document: wallDoc }) };
  canvas.dimensions = { size: 100, distance: 5, distancePixels: 20 };
});

beforeEach(() => {
  wallDoc.animation = { type: 'blast', duration: 3000, strength: 1, direction: 1 };
});

describe('doorTiming for a blast door', () => {
  const knockedAt = (ms) => host.typeShape(host.doorView(wallDoc, { coords: [0, 0, 200, 0], animation: { ...wallDoc.animation, animType: 'blast', isDoubleDoor: false }, bars: [] }), ms / 3000)
    .images.pieces.some((p) => p.hidden);

  it('opens with 6 bashes and explodes at 2500 ms', () => {
    const timing = host.doorTiming(wallDoc, true);
    expect(timing.duration).toBe(3000);
    expect(timing.bashes).toHaveLength(6);
    expect(timing.blast).toBe(2500);
  });

  it('puts each bash when the door knocks chunks out', () => {
    const { bashes } = host.doorTiming(wallDoc, true);
    for (const b of bashes) expect(knockedAt(b.at), `bash at ${b.at} ms`).toBe(true);
    expect(knockedAt(bashes[0].at - 100)).toBe(false);
  });

  it('closes instantly, with no bashes', () => {
    const timing = host.doorTiming(wallDoc, false);
    expect(timing.duration).toBe(0);
    expect(timing.bashes).toHaveLength(0);
  });
});

it('gives other doors just the duration', () => {
  wallDoc.animation.type = 'swing';
  const timing = host.doorTiming(wallDoc, true);
  expect(timing.bashes).toHaveLength(0);
  expect(timing.blast).toBeNull();
});

it('passes the timing to Opening macros', () => {
  wallDoc.ds = 1;
  env.run('updateWall', wallDoc, { ds: 1 }, {}, 'u1');
  const opening = Hooks.callAll.mock.calls.find(([n]) => n === 'slowDoors.opening');
  expect(opening?.[2]?.timing?.bashes).toHaveLength(6);
});
