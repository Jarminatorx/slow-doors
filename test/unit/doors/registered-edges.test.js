import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { loadHeights } from '../../support/heights.js';
import { providers, registered, lightBounds } from '../../support/wall-profile.js';
import { host } from '../../support/slow-doors.js';

let door, SD, flags;

beforeAll(async () => {
  door = await loadHeights();
  ({ SD, flags } = door);
});

beforeEach(() => {
  door.reset();
  for (const id of [...registered.keys()]) host.deleteEdgeEverywhere(id);
  door.setWall(0, 12);
});

const placed = () => door.edges((e) => String(e.id).startsWith('slow-doors-'));
const lit = () => placed().filter((e) => e.slowDoorsLight);
const roleOf = (e) => {
  if (e.slowDoorsLight) return 'light';
  const band = host.pieceBand(e);
  if (!band) return 'other';
  return band.lintel ? 'lintel' : 'piece';
};
const expected = () => Object.fromEntries(placed().map((e) => [e.id, roleOf(e)]));
const registeredRoles = () => Object.fromEntries([...registered].map(([id, entry]) => [id, entry.role]));
const place = (type, openness) => { door.animate(type); door.place(door.shape(openness)); };

describe('the edges Slow Doors registers with Wall Profile', () => {
  it('registers an open Swing\'s leaf as a piece and the wall above its doorway as a lintel', () => {
    place('swing', 1);
    const roles = [...registered.values()].map((r) => r.role).sort();
    expect(roles).toContain('piece');
    expect(roles).toContain('lintel');
    expect(registeredRoles()).toEqual(expected());
  });

  it('registers each fragment\'s light copy with the role light and its own bounds', () => {
    flags.blastRadius = 10;
    place('scifi', 1);
    expect(lit().length).toBeGreaterThan(0);
    expect(registeredRoles()).toEqual(expected());
  });

  it.each(['swing', 'ascend', 'curtains', 'louvres', 'revolving', 'scifi', 'blast', 'airlock'])('holds what the %s door\'s edges carry, at every openness', (type) => {
    for (const openness of [0, 0.4, 1]) {
      place(type, openness);
      expect(registeredRoles()).toEqual(expected());
    }
  });

  it('registers an edge with no bounds of its own as other, and marks no edge with bounds', () => {
    place('ascend', 0.4);
    expect(Object.values(registeredRoles())).toContain('other');
    for (const e of placed()) {
      expect(e).not.toHaveProperty('slowDoorsPieceBounds');
      expect(e).not.toHaveProperty('heightBounds');
    }
    for (const e of lit()) expect(lightBounds(e).wallId).toBe('door1');
  });

  it('forgets a door\'s earlier edges when its panel is placed again', () => {
    place('scifi', 1);
    const before = registered.size;
    place('swing', 1);
    expect(registered.size).toBeLessThan(before);
    expect(registeredRoles()).toEqual(expected());
  });

  it('forgets an edge it deletes', () => {
    place('swing', 1);
    for (const id of [...registered.keys()]) host.deleteEdgeEverywhere(id);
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

  it('answers for a wall\'s window: its own setting and its own section', () => {
    door.env.run('setup');
    const { appliesWallChanges, ownsConfigField } = providers.get('slow-doors');
    const get = game.settings.get;
    try {
      game.settings.get = (id, key) => id === 'slow-doors' && key === 'liveWallConfig';
      expect(appliesWallChanges()).toBe(true);
      game.settings.get = () => false;
      expect(appliesWallChanges()).toBe(false);
    } finally {
      game.settings.get = get;
    }
    expect(ownsConfigField({ closest: (sel) => (sel.includes('.sd-section') ? {} : null) })).toBe(true);
    expect(ownsConfigField({ closest: () => null })).toBe(false);
  });
});
