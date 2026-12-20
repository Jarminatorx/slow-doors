import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { loadHeights } from '../../support/heights.js';
import { providers, registered } from '../../support/wall-profile.js';

let door, SD, flags;

beforeAll(async () => {
  door = await loadHeights();
  ({ SD, flags } = door);
});

beforeEach(() => {
  door.reset();
  for (const id of [...registered.keys()]) SD.deleteEdgeEverywhere(id);
  door.setWall(0, 12);
});

const marked = () => door.edges((e) => e.slowDoorsPieceBounds);
const lit = () => door.edges((e) => e.heightBounds);
const expected = () => Object.fromEntries([
  ...marked().map((e) => [e.id, {
    bottom: e.slowDoorsPieceBounds.bottom, top: e.slowDoorsPieceBounds.top,
    role: e.slowDoorsPieceBounds.lintel ? 'lintel' : 'piece', wallId: 'door1',
  }]),
  ...lit().map((e) => [e.id, { ...e.heightBounds, role: 'light', wallId: 'door1' }]),
]);
const place = (type, openness) => { door.animate(type); door.place(door.shape(openness)); };

describe('the edges Slow Doors registers with Wall Profile', () => {
  it('registers an open Swing\'s leaf as a piece and the wall above its doorway as a lintel', () => {
    place('swing', 1);
    const roles = [...registered.values()].map((r) => r.role).sort();
    expect(roles).toContain('piece');
    expect(roles).toContain('lintel');
    expect(Object.fromEntries(registered)).toEqual(expected());
  });

  it('registers each fragment\'s light copy with the role light and its own bounds', () => {
    flags.blastRadius = 10;
    place('scifi', 1);
    expect(lit().length).toBeGreaterThan(0);
    expect(Object.fromEntries(registered)).toEqual(expected());
  });

  it.each(['swing', 'ascend', 'curtains', 'louvres', 'revolving', 'scifi', 'blast', 'airlock'])('holds what the %s door\'s edges carry, at every openness', (type) => {
    for (const openness of [0, 0.4, 1]) {
      place(type, openness);
      expect(Object.fromEntries(registered)).toEqual(expected());
    }
  });

  it('forgets a door\'s earlier edges when its panel is placed again', () => {
    place('scifi', 1);
    const before = registered.size;
    place('swing', 1);
    expect(registered.size).toBeLessThan(before);
    expect(Object.fromEntries(registered)).toEqual(expected());
  });

  it('forgets an edge it deletes', () => {
    place('swing', 1);
    for (const id of [...registered.keys()]) SD.deleteEdgeEverywhere(id);
    expect(registered.size).toBe(0);
  });
});

describe('the provider Slow Doors registers', () => {
  it('answers at setup that it looks under its own doors', () => {
    door.env.run('setup');
    const { seesUnder } = providers.get('slow-doors');
    expect(seesUnder('door1')).toBe(true);
    expect(seesUnder('nope')).toBe(false);
  });
});
