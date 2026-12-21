import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { doorScene, installFoundry } from '../../support/foundry.js';
import { token } from '../../support/wall-profile.js';
import { loadSlowDoors } from '../../support/slow-doors.js';

let env, SD, wallDoc, flags, icon, ctrl;
const wrappers = {};
const other = { other: true };
const flush = () => new Promise((r) => setTimeout(r, 0));
const coreHides = () => false;

beforeAll(async () => {
  env = installFoundry();
  PIXI.ColorMatrixFilter = class { constructor() { this.isBusy = true; } brightness(b) { this.b = b; } };
  let mesh;
  ({ wallDoc, flags, mesh } = doorScene({ c: [0, 0, 100, 0], animation: { type: 'swivel' } }));
  canvas.primary.removeChild(mesh);
  delete wallDoc.object.doorMeshes;
  canvas.scene = Object.assign(wallDoc.parent, { levels: [] });
  SD = await loadSlowDoors({ libWrapper: {
    register: (id, target, fn) => { wrappers[target.split('.').pop()] = fn; return true; },
  } });
  env.run('init');
  icon = wallDoc.object.doorControl.icon;
  ctrl = { wall: wallDoc.object };
});

const busy = () => (icon.filters ?? []).some((f) => f.isBusy);
const finish = async () => { for (let i = 0; i < 11; i++) env.step(100); await flush(); };
const visible = (core = coreHides) => { SD.doors.ensure(wallDoc).caches.icon = null; return wrappers.isVisible.call(ctrl, core); };

beforeEach(() => {
  Object.assign(flags, { enabled: true, lockout: true });
  delete flags.doorTop;
  wallDoc.door = 1;
  canvas.visibility.testVisibility = () => true;
  canvas.walls.placeables = [];
  globalThis.WALL_BOUNDS = {};
});

afterEach(async () => {
  await finish();
  globalThis.WALL_HEIGHT_ON = false;
  delete canvas.effects;
  canvas.edges.set('door1', wallDoc.object.edge);
});

// The busy look is a darkening filter, never the tint: Perceptive resets tints every vision rebuild.
describe('busy look', () => {
  beforeEach(() => {
    icon.filters = [other];
    SD.animateDoorEdges(wallDoc, 1, 1000, 1, 'swivel', 1);
    env.step(100);
  });

  it('darkens the icon while moving with lockout on', () => {
    expect(busy()).toBe(true);
  });

  it("keeps other modules' filters", () => {
    expect(icon.filters).toContain(other);
  });

  it('survives a tint reset mid-move and leaves the tint alone', () => {
    icon.tint = 0xffffff;
    env.step(100);
    expect(busy()).toBe(true);
    expect(icon.tint).toBe(0xffffff);
  });

  it('returns to normal when finished', async () => {
    await finish();
    expect(busy()).toBe(false);
    expect(icon.filters).toEqual([other]);
  });
});

it('does not darken the icon when lockout is off', () => {
  flags.lockout = false;
  SD.animateDoorEdges(wallDoc, 0, 1000, 1, 'swivel', 1);
  env.step(100);
  expect(busy()).toBe(false);
});

describe('icon of an open door with a swivelled panel in place', () => {
  beforeEach(async () => {
    wallDoc.ds = 1;
    SD.animateDoorEdges(wallDoc, 1, 1000, 1, 'swivel', 1);
    await finish();
  });

  it('shows when a spot just off the panel is visible', () => {
    canvas.visibility.testVisibility = (p) => p.x > 55;
    expect(visible()).toBe(true);
  });

  it('stays hidden when nothing near it is visible', () => {
    canvas.visibility.testVisibility = () => false;
    expect(visible()).toBe(false);
  });

  it('keeps secret doors hidden from players', () => {
    canvas.visibility.testVisibility = (p) => p.x > 55;
    wallDoc.door = 2;
    expect(visible()).toBe(false);
  });

  it('keeps doors on another level hidden', () => {
    canvas.visibility.testVisibility = (p) => p.x > 55;
    canvas.edges.delete('door1');
    expect(visible()).toBe(false);
  });

  it("leaves core's own yes untouched", () => {
    canvas.visibility.testVisibility = (p) => p.x > 55;
    expect(visible(() => true)).toBe(true);
  });
});

// 1.47.2: a shut door with no panel (core hides its icon, e.g. judging it at the
// wall's elevation for a token above a low wall): retested as plain places.
describe('icon of a shut door with no panel', () => {
  beforeEach(() => {
    wallDoc.ds = 0;
    SD.doors.ensure(wallDoc).edges = [];
    canvas.visibility.testVisibility = (p) => p.y < 0;
  });

  it('shows when the spot in front is visible, tested without the icon as object', () => {
    const seenWith = [];
    canvas.visibility.testVisibility = (p, opts) => { seenWith.push(opts?.object); return p.y < 0; };
    expect(visible()).toBe(true);
    expect(seenWith.filter((o) => o !== undefined)).toEqual([]);
  });

  it('stays hidden when nothing near it is visible', () => {
    canvas.visibility.testVisibility = () => false;
    expect(visible()).toBe(false);
  });

  it("lets core's answer stand for a door Slow Doors doesn't run", () => {
    flags.enabled = false;
    expect(visible()).toBe(false);
  });

  it("lets core's answer stand even with Wall Profile's heights (plain doors are Wall Profile's)", () => {
    flags.enabled = false;
    globalThis.WALL_HEIGHT_ON = true;
    expect(visible()).toBe(false);
  });

  // 1.47.3: with heights, the door must be in sight at Door Top past other walls' heights.
  // From (100,-400) at 20 ft to the door (y=0) at 8 ft, the line is at 14 ft halfway, at the low wall.
  describe('with heights and a low wall halfway', () => {
    beforeEach(() => {
      flags.doorTop = 8;
      globalThis.WALL_HEIGHT_ON = true;
      canvas.visibility.testVisibility = () => true;
      canvas.effects = { visionSources: [{ x: 100, y: -400, active: true, object: token(20, 15) }] };
      canvas.walls.placeables = [{ document: { id: 'low', c: [-200, -200, 400, -200], sight: 20, door: 0 } }];
    });

    it('shows when the sight line to Door Top clears a 10 ft wall', () => {
      globalThis.WALL_BOUNDS.low = { bottom: 0, top: 10 };
      expect(visible()).toBe(true);
    });

    it('hides behind a 15 ft wall in the way of the line to Door Top', () => {
      globalThis.WALL_BOUNDS.low = { bottom: 0, top: 15 };
      expect(visible()).toBe(false);
    });

    it('falls back to the plain test without heights', () => {
      globalThis.WALL_BOUNDS.low = { bottom: 0, top: 15 };
      globalThis.WALL_HEIGHT_ON = false;
      expect(visible()).toBe(true);
    });
  });

  // 1.47.39: in line of sight counts, lit or not (a dark doorway with no light near).
  describe('unlit', () => {
    beforeEach(() => {
      canvas.visibility.testVisibility = () => false;
    });

    it("shows a dark doorway in a token's line of sight", () => {
      canvas.effects = { visionSources: [{ active: true, los: { contains: (x, y) => y < 0 } }] };
      expect(visible()).toBe(true);
    });

    it('hides it out of line of sight', () => {
      canvas.effects = { visionSources: [{ active: true, los: { contains: () => false } }] };
      expect(visible()).toBe(false);
    });

    it('ignores an inactive vision source', () => {
      canvas.effects = { visionSources: [{ active: false, los: { contains: () => true } }] };
      expect(visible()).toBe(false);
    });

    it('still hides secret doors from players', () => {
      wallDoc.door = 2;
      canvas.effects = { visionSources: [{ active: true, los: { contains: () => true } }] };
      expect(visible()).toBe(false);
    });
  });

  // 1.47.3: the retest ran for every door, every frame.
  it('keeps the retest answer for 200 ms', () => {
    let calls = 0;
    canvas.visibility.testVisibility = () => { calls++; return true; };
    SD.doors.ensure(wallDoc).caches.icon = null;
    wrappers.isVisible.call(ctrl, coreHides);
    const first = calls;
    wrappers.isVisible.call(ctrl, coreHides);
    expect(first).toBeGreaterThan(0);
    expect(calls).toBe(first);
  });
});
