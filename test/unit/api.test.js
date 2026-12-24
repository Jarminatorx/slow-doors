import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { installFoundry } from '../support/foundry.js';
import { loadSlowDoors } from '../support/slow-doors.js';

const DIAGNOSTICS = [
  'activeAnimations', 'canSeeThrough', 'doorLightBlockers', 'forceVisibilityRefresh', 'getWallBounds', 'reapplyEdges',
  'syntheticEdges', 'wallState',
];

let api;

beforeAll(async () => {
  const env = installFoundry();
  await loadSlowDoors();
  env.run('init');
  ({ api } = game.modules.get('slow-doors'));
});

describe('api.debug', () => {
  it('holds the diagnostics', () => {
    expect(Object.keys(api.debug).sort()).toEqual(DIAGNOSTICS);
  });

  it('answers under the old names too', () => {
    for (const name of DIAGNOSTICS) expect(api[name]).toBe(api.debug[name]);
  });
});

describe('what the macros ask', () => {
  const S = { OPEN: 1, CLOSED: 0, LOCKED: 2 };
  let doors;

  const door = (id, ds, flags = {}) => ({
    id, ds, door: 1, flags: { 'slow-doors': flags },
    getFlag(scope, key) { return this.flags[scope]?.[key]; },
    canUserModify: () => true,
    async update(change) { Object.assign(this, change); },
  });

  beforeEach(() => {
    doors = [door('front', S.CLOSED, { name: 'Front' }), door('cage', S.OPEN, { name: 'Cage', fragmentRing: true, barsSolid: false }), door('cell', S.LOCKED)];
    const walls = Object.assign([...doors], { get: (id) => doors.find((d) => d.id === id) });
    canvas.scene = { id: 's', walls };
    canvas.walls = { controlled: [], get: (id) => ({ document: walls.get(id) }) };
    game.scenes = { get: () => canvas.scene };
    game.user = { id: 'gm', isGM: true };
  });

  describe('resolveDoor', () => {
    it('answers the event\'s door, else the named one, else the selected one, else null', () => {
      expect(api.resolveDoor()).toBeNull();
      canvas.walls.controlled = [{ document: doors[2] }];
      expect(api.resolveDoor({})).toBe(doors[2]);
      expect(api.resolveDoor({ name: 'cage' })).toBe(doors[1]);
      expect(api.resolveDoor({ name: 'cage', door: doors[0] })).toBe(doors[0]);
      expect(api.resolveDoor({ name: 'nowhere' })).toBe(doors[2]);
    });
  });

  describe('getSolid', () => {
    it('answers both flags, with their defaults', () => {
      expect(api.getSolid('front')).toEqual({ bars: true, ring: false });
      expect(api.getSolid('cage')).toEqual({ bars: false, ring: true });
    });

    it('answers null without such a wall', () => {
      expect(api.getSolid('nowhere')).toBeNull();
    });
  });

  describe('controlDoor', () => {
    it.each([
      ['open', [S.OPEN, S.OPEN, S.OPEN]],
      ['close', [S.CLOSED, S.CLOSED, S.CLOSED]],
      ['toggle', [S.OPEN, S.CLOSED, S.LOCKED]],
      ['lock', [S.LOCKED, S.LOCKED, S.LOCKED]],
      ['unlock', [S.CLOSED, S.OPEN, S.CLOSED]],
    ])('%s', async (action, after) => {
      for (const d of doors) await api.controlDoor(d.id, action);
      expect(doors.map((d) => d.ds)).toEqual(after);
    });

    it('says so when it leaves the door alone', async () => {
      expect(await api.controlDoor('cell', 'toggle')).toMatch(/is locked/);
      expect(await api.controlDoor('front', 'unlock')).toMatch(/not locked/);
      expect(await api.controlDoor('front', 'explode')).toMatch(/Unknown action/);
      expect(await api.controlDoor('nowhere', 'open')).toMatch(/No door found/);
    });
  });
});
