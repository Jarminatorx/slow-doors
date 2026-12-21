import { beforeAll, describe, expect, it } from 'vitest';
import { animatedDoor, listDoor } from '../../support/animation.js';
import { features, host } from '../../support/slow-doors.js';

let env, wallDoc, reset;
let lookups = 0;

beforeAll(async () => {
  ({ env, wallDoc, reset } = await animatedDoor({ settings: { quality: 'high' } }));
  listDoor(wallDoc);
  for (const name of ['get', 'ensure']) {
    const real = host.doors[name].bind(host.doors);
    host.doors[name] = (arg) => { lookups++; return real(arg); };
  }
});

const TYPES = ['swing', 'swivel', 'slide', 'ascend', 'descend', 'curtains', 'iris', 'louvres', 'garage', 'blast', 'scifi', 'revolving', 'airlock'];

describe("a frame's lookups of its door's record", () => {
  it.each(TYPES)('are at most one for a %s door that opens', (type) => {
    reset({ animation: { type } });
    wallDoc.ds = 1;
    features.animateDoorEdges(wallDoc, 1);
    env.step(16);
    lookups = 0;
    env.step(16);
    expect(lookups).toBeLessThanOrEqual(1);
  });

  it.each(['swing', 'curtains', 'louvres', 'revolving'])('are at most one for a %s door pushed aside', (type) => {
    reset({ animation: { type }, flags: { passThrough: true } });
    host.restoreDoorPanels();
    const token = { name: 'T', width: 1, parent: canvas.scene, getCenterPoint: (p) => ({ x: p.x + 50, y: p.y + 50 }), object: { center: { x: 100, y: 0 } } };
    env.run('moveToken', token, { origin: { x: 50, y: -150 }, destination: { x: 50, y: 50 }, passed: { waypoints: [{ x: 50, y: 50 }] } }, {}, { id: 'me' });
    env.step(16);
    env.step(16);
    expect(features.api.isDoorMoving('door1')).toBe(true);
    lookups = 0;
    env.step(16);
    expect(lookups).toBeLessThanOrEqual(1);
  });
});
