import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { doorScene, installFoundry } from '../../support/foundry.js';
import { features, host, loadSlowDoors } from '../../support/slow-doors.js';

let env, wallDoc, flags, rest;
const peekers = new Set();
let peekAt, peekSize;

beforeAll(async () => {
  env = installFoundry();
  ({ wallDoc, flags } = doorScene());
  // A fake Perceptive: its API, as 6.0.9 publishes it.
  game.modules.set('perceptive', { active: true, api: { PerceptiveFlags: {
    isLockpeekedby: (wall, id) => wall.id === 'door1' && peekers.has(id),
    LockPeekingPosition: () => peekAt,
    LockPeekingSize: () => peekSize,
  } } });
  await loadSlowDoors({ perceptive: 'real' });
  env.run('init');
  canvas.dimensions = { size: 100, distance: 5, distancePixels: 20 };
  canvas.scene.grid = { distance: 5 };
  canvas.scene.tokens = new Map([['tok1', { id: 'tok1' }]]);
  canvas.scene.walls = new Map([['door1', wallDoc]]);
  wallDoc.parent = canvas.scene;
  const token = { id: 'tok1', center: { x: 60, y: -120 } };
  canvas.tokens = { placeables: [token], controlled: [], get: (id) => (id === 'tok1' ? token : null) };
  canvas.walls = { placeables: [{ isDoor: true, id: 'door1', document: wallDoc }], get: () => ({ document: wallDoc }), get doors() { return this.placeables; } };
});

const spritePos = () => host.doors.get('door1').images.sprites.map((s) => [s.x ?? 0, s.y ?? 0, s.rotation ?? 0]);
const peekChange = () => env.run('updateWall', wallDoc, { flags: { perceptive: { LockpeekedbyFlag: [...peekers] } } }, {}, 'gm');
const frames = (n) => { for (let i = 0; i < n; i++) env.step(16.7); };
const restAs = (type) => {
  wallDoc.animation = { type, duration: 500, strength: 1, direction: 1, double: false };
  wallDoc.ds = 0;
  features.api.resetAllAnimations();
  host.restoreDoorPanels();
  env.step(16);
  rest = spritePos();
};
const startPeek = () => { peekers.add('tok1'); peekChange(); };

beforeEach(() => {
  peekAt = 0.3;
  peekSize = 0.1;
  Object.assign(flags, { passThrough: null, bars: 0 });
});

afterEach(() => {
  game.modules.get('perceptive').active = true;
  peekers.clear();
  peekChange();
  frames(40);
});

describe('a curtain door peeked at 30%', () => {
  beforeEach(() => {
    restAs('curtains');
    startPeek();
  });

  it('eases in', () => {
    env.step(100);
    expect(host.doors.get('door1')?.peek?.amount).toBeGreaterThan(0);
    expect(host.doors.get('door1').peek.amount).toBeLessThan(1);
  });

  describe('once fully peeked', () => {
    let peeked;

    beforeEach(() => {
      env.step(100);
      frames(20);
      peeked = spritePos();
    });

    it('is fully peeked after about 0.3 s', () => {
      expect(host.doors.get('door1')?.peek?.amount).toBe(1);
    });

    it('changes the curtain', () => {
      expect(peeked).not.toEqual(rest);
    });

    it('pulls the fabric toward the peeker', () => {
      expect(Math.min(...peeked.map((p) => p[1]))).toBeLessThan(-3);
      expect(Math.max(...peeked.map((p) => p[1]))).toBeLessThanOrEqual(3);
    });

    it('opens a gap at the peek', () => {
      const xs = peeked.map((p) => p[0]);
      const gapLeft = Math.max(...xs.filter((x) => x < 60));
      const gapRight = Math.min(...xs.filter((x) => x > 60));
      expect(gapRight - gapLeft).toBeGreaterThan(10);
    });

    it("leaves sight to Perceptive: the door still blocks everyone else", () => {
      expect(canvas.edges.get('door1').sight).toBe(20);
    });

    it('keeps the peek through a rest redraw from elsewhere', () => {
      host.drawRestImages(wallDoc);
      expect(spritePos()).toEqual(peeked);
    });

    it('goes back exactly as it was when the peek is over', () => {
      peekers.clear();
      peekChange();
      frames(25);
      expect(host.doors.get('door1')?.peek ?? null).toBeNull();
      expect(spritePos()).toEqual(rest);
    });
  });
});

describe('a louvre door peeked at 55%', () => {
  beforeEach(() => {
    peekAt = 0.55;
    restAs('louvres');
    startPeek();
    frames(25);
  });

  it('opens the slats at the peek and keeps the rest shut', () => {
    const rot = host.doors.get('door1').images.sprites.map((s) => Math.abs(s.rotation ?? 0));
    expect(rot[Math.floor(0.55 * rot.length)]).toBeGreaterThan(0.6);
    expect(rot[0]).toBeLessThan(0.01);
    expect(rot.at(-1)).toBeLessThan(0.01);
  });

  it('ends the peek look on opening, and the animation takes over', () => {
    wallDoc.ds = 1;
    env.run('updateWall', wallDoc, { ds: 1 }, {}, 'gm');
    expect(host.doors.get('door1')?.peek ?? null).toBeNull();
  });
});

it('draws no peek look on a swing door (a keyhole)', () => {
  restAs('swing');
  startPeek();
  expect(host.doors.get('door1')?.peek ?? null).toBeNull();
});

describe("Perceptive's door movement on a Slow Doors door", () => {
  const told = [];
  const save = (change) => { env.run('preUpdateWall', wallDoc, change, {}, 'gm'); return change; };
  const moving = () => ({ flags: { perceptive: { DoorMovementFlag: 'swing' } } });

  beforeAll(() => { globalThis.ui = { notifications: { info: (m) => told.push(m) } }; });
  afterAll(() => { delete globalThis.ui; });
  beforeEach(() => { told.length = 0; game.user.isGM = true; });
  afterEach(() => { flags.enabled = true; wallDoc.flags = {}; game.user.isGM = false; });

  it('is turned off in the same save, and the GM is told', () => {
    expect(save({ ...moving(), dir: 1 })).toEqual({ flags: { perceptive: { DoorMovementFlag: 'none' } }, dir: 1 });
    expect(told).toEqual(['SLOWDOORS.Perceptive.DoorMovingOff']);
  });

  it('is turned off for a player without a message', () => {
    game.user.isGM = false;
    expect(save(moving()).flags.perceptive.DoorMovementFlag).toBe('none');
    expect(told).toEqual([]);
  });

  it('is turned off when Slow Doors is turned on for a door that moves', () => {
    flags.enabled = false;
    wallDoc.flags = { perceptive: { DoorMovementFlag: 'slide', LockPeekSizeFlag: 0.2 } };
    expect(save({ flags: { 'slow-doors': { enabled: true } } }).flags.perceptive).toEqual({ DoorMovementFlag: 'none' });
  });

  it("stays as set on a plain Foundry door, and on a wall", () => {
    flags.enabled = false;
    expect(save(moving())).toEqual(moving());
    flags.enabled = true;
    wallDoc.door = 0;
    expect(save(moving())).toEqual(moving());
    wallDoc.door = 1;
    expect(told).toEqual([]);
  });

  it('leaves a save that sets no movement as it is', () => {
    expect(save({ dir: 1 })).toEqual({ dir: 1 });
  });

  it("locks Perceptive's field in the wall's window once every render hook ran", async () => {
    const select = { value: 'swing', disabled: false };
    const asked = [];
    const element = { querySelector: (q) => { asked.push(q); return select; } };
    env.run('renderWallConfig', { document: wallDoc, element }, element);
    expect(select.disabled).toBe(false);
    await Promise.resolve();
    expect(asked).toContain('select[name="flags.perceptive.DoorMovementFlag"]');
    expect(select).toEqual({ value: 'none', disabled: true, title: 'SLOWDOORS.Perceptive.DoorMovingHint' });
  });
});

it('draws nothing with Perceptive off', () => {
  restAs('curtains');
  game.modules.get('perceptive').active = false;
  startPeek();
  expect(host.doors.get('door1')?.peek ?? null).toBeNull();
});
