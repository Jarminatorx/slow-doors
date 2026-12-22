import { beforeAll, describe, expect, it, vi } from 'vitest';
import { animatedDoor, listDoor, play } from '../../support/animation.js';
import { asPolygon } from '../../support/geometry.js';

import { features } from '../../support/slow-doors.js';

let env, wallDoc, reset;

beforeAll(async () => {
  ({ env, wallDoc, reset } = await animatedDoor({ settings: { quality: 'high' } }));
  listDoor(wallDoc);
});

const move = (type, open) => { wallDoc.ds = open; wallDoc.animation.type = type; features.animateDoorEdges(wallDoc, open); };

describe("the sweep wrapper's early exit", () => {
  const sweep = () => {
    const edges = new Set();
    const walked = vi.spyOn(edges, Symbol.iterator);
    features.revealIdentifyEdges.call(asPolygon({ origin: { x: 100, y: 300 }, edges }), () => null);
    return walked.mock.calls.length;
  };
  let before, during, after;

  beforeAll(async () => {
    reset({ animation: { type: 'ascend' } });
    before = sweep();
    move('ascend', 1);
    env.step(400);
    during = sweep();
    await play(env, 10);
    move('ascend', 0);
    await play(env, 12);
    after = sweep();
  });

  it('leaves the sweep alone before any door has moved', () => {
    expect(before).toBe(0);
  });

  it('walks the edges while a reveal door moves', () => {
    expect(during).toBe(1);
  });

  it('leaves the sweep alone again once the door has shut and no edge of it is left', () => {
    expect(canvas.edges.size).toBe(1);
    expect(after).toBe(0);
  });
});

describe('api.doorPieces after api.resetAllAnimations', () => {
  let moving, after;

  beforeAll(() => {
    reset({ animation: { type: 'swing' } });
    move('swing', 1);
    env.step(400);
    moving = features.api.doorPieces('door1');
    features.api.resetAllAnimations();
    after = features.api.doorPieces('door1');
  });

  it('reported the door as moving before the reset', () => {
    expect(moving).toMatchObject({ live: true, state: 'moving' });
  });

  it('reports the door at rest, from its own state', () => {
    expect(after).toMatchObject({ live: false, state: 'open', open: 1 });
  });

  it('reports no moving door', () => {
    expect(features.api.isDoorMoving('door1')).toBe(false);
  });
});
