import { beforeAll, describe, expect, it } from 'vitest';
import { installFoundry } from '../../support/foundry.js';
import { features, host, loadSlowDoors } from '../../support/slow-doors.js';
import { distanceToSegment } from '../../../scripts/core/segment.js';

let firstDoorContact, doorTouchSegments;

beforeAll(async () => {
  installFoundry({ settings: { quality: 'high' }, user: { isGM: true } });
  await loadSlowDoors();
  ({ firstDoorContact } = features);
  ({ doorTouchSegments } = host);
});

const path = (...pts) => pts.map(([x, y]) => ({ x, y }));

// Door from (0,0) to (200,0); the shell bulges to +y: a half circle, apex at (100, 100).
const door = (type) => ({
  id: 'a', c: [0, 0, 200, 0], door: 1, animation: { type, direction: 1 },
  getFlag: (_, k) => ({ enabled: true, airlockArc: 180 })[k],
});

describe('airlock walk-through', () => {
  it('touches by the curved shell', () => {
    const shell = doorTouchSegments(door('airlock'));
    expect(shell.length).toBeGreaterThan(4);
    expect(Math.max(...shell.flatMap((s) => [s[1], s[3]]))).toBeGreaterThan(95);
  });

  it('meets the shell at its apex from the bulge side, heading for side -1', () => {
    const c = firstDoorContact(path([100, 250], [100, 50]), door('airlock'));
    expect(Math.abs(c.at.y - 100)).toBeLessThan(3);
    expect(c.side).toBe(-1);
  });

  it('has not reached the door when stopping inside the alcove', () => {
    expect(firstDoorContact(path([100, -100], [100, 50]), door('airlock'))).toBeFalsy();
  });

  it('meets the shell walking on through from the flat side, heading for side +1', () => {
    const c = firstDoorContact(path([100, -100], [100, 250]), door('airlock'));
    expect(Math.abs(c.at.y - 100)).toBeLessThan(3);
    expect(c.side).toBe(1);
  });

  it('ignores a path alongside the door, outside it', () => {
    expect(firstDoorContact(path([-50, 50], [-10, 50]), door('airlock'))).toBeFalsy();
  });

  it('counts a token 50px from the apex as near for proximity, though 150px from the doorway line', () => {
    const apex = { x: 100, y: 150 };
    expect(doorTouchSegments(door('airlock')).some((s) => distanceToSegment(apex, s) <= 60)).toBe(true);
    expect(distanceToSegment(apex, [0, 0, 200, 0])).toBeGreaterThan(60);
  });
});

describe('slide door walk-through', () => {
  it('goes by the doorway line, not reached short of it', () => {
    expect(firstDoorContact(path([100, 250], [100, 50]), door('slide'))).toBeFalsy();
  });

  it('meets the doorway line', () => {
    expect(Math.abs(firstDoorContact(path([100, 250], [100, -50]), door('slide')).at.y)).toBeLessThan(0.01);
  });
});
