import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { doorScene, installFoundry } from '../../support/foundry.js';
import { features, host, loadFlags, loadSlowDoors } from '../../support/slow-doors.js';

let env, wallDoc, flags;
const executed = [];
const me = { id: 'me', isGM: true };
const flush = () => new Promise((r) => setTimeout(r, 0));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const macros = {
  Trap: { name: 'Trap', documentName: 'Macro', canUserExecute: () => true, execute: (ctx) => executed.push(ctx) },
  Creak: { name: 'Creak', documentName: 'Macro', canUserExecute: () => true, execute: (ctx) => executed.push({ ...ctx, by: 'Creak' }) },
  Slow: { name: 'Slow', documentName: 'Macro', canUserExecute: () => true, execute: (ctx) => wait(200).then(() => executed.push({ ...ctx, by: 'Slow-done' })) },
};

beforeAll(async () => {
  env = installFoundry({ user: me });
  globalThis.fromUuid = async (uuid) => (uuid === 'Macro.abc' ? macros.Trap : null);
  Object.assign(game, { users: { activeGM: me, get: (id) => ({ id }) }, macros: { getName: (n) => macros[n] ?? null } });
  ({ wallDoc, flags } = doorScene());
  canvas.scene = Object.assign(wallDoc.parent, { levels: [] });
  await loadSlowDoors();
  env.run('init');
  canvas.dimensions = { size: 100, distance: 5, distancePixels: 20 };
  sceneReady();
});

const settle = async () => { for (let i = 0; i < 6; i++) env.step(100); await flush(); await flush(); };
const click = (ds, userId, options = {}) => {
  wallDoc.ds = ds;
  env.run('updateWall', wallDoc, { ds }, options, userId);
};

const sceneReady = () => { for (const f of env.hooks.canvasReady ?? []) { try { f(); } catch { /* hooks that need a fuller canvas */ } } };

beforeEach(async () => {
  game.user = me;
  features.api.resetAllAnimations();
  for (const k of Object.keys(flags)) delete flags[k];
  Object.assign(flags, { enabled: true, lockout: true });
  wallDoc.animation = { type: 'swing', duration: 500, strength: 1, direction: 1 };
  if (wallDoc.ds !== 0) {
    click(0, 'me');
    await settle();
  }
  executed.length = 0;
  env.fired.length = 0;
});

describe('macros for a click', () => {
  beforeEach(async () => {
    flags.macros = { opening: 'Trap', opened: 'Macro.abc', closed: 'Nope' };
    click(1, 'me');
    await flush();
  });

  it('runs the opening macro here, by name, with the door', () => {
    expect(executed).toHaveLength(1);
    expect(executed[0]).toMatchObject({ event: 'opening', door: wallDoc });
  });

  it('runs the opened macro (by uuid) when the animation finishes', async () => {
    await settle();
    expect(executed).toHaveLength(2);
    expect(executed[1].event).toBe('opened');
  });

  it('fires hooks for developers', async () => {
    await settle();
    expect(env.fired).toContain('slowDoors.opening');
    expect(env.fired).toContain('slowDoors.opened');
  });

  it("fires hooks here for another user's click, and runs no macros", async () => {
    await settle();
    executed.length = 0;
    click(0, 'someone-else');
    await settle();
    expect(executed).toHaveLength(0);
    expect(env.fired).toContain('slowDoors.closing');
    expect(env.fired).toContain('slowDoors.closed');
  });
});

it('runs the blast macro once, as the door explodes', async () => {
  flags.macros = { blast: 'Trap' };
  wallDoc.animation = { type: 'blast', duration: 2000, strength: 1, direction: 1 };
  click(1, 'me');
  let firedAt = null;
  for (let t = 100; t <= 2100; t += 100) {
    env.step(100);
    await flush();
    if (firedAt === null && executed.length) firedAt = t;
  }
  expect(executed).toHaveLength(1);
  expect(executed[0].event).toBe('blast');
  expect(firedAt).toBe(1500);
  click(0, 'me');
  await flush();
});

describe('proximity (the GM decides, any token)', () => {
  const writes = [];
  const token = { center: { x: 100, y: 1000 } };
  const far = () => { token.center = { x: 100, y: 900 }; env.step(250); };
  // 10 ft = 200 px from the door: within reach.
  const near = () => { token.center = { x: 100, y: 150 }; env.step(250); };

  beforeAll(() => {
    wallDoc.object.isDoor = true;
    canvas.walls.placeables = [wallDoc.object];
    canvas.tokens.placeables = [token];
    canvas.scene.updateEmbeddedDocuments = async (type, updates, options) => {
      writes.push({ updates, options });
      for (const u of updates) click(u.ds, 'me', options);
    };
  });

  afterAll(() => {
    canvas.walls.placeables = [];
    canvas.tokens.placeables = [];
  });

  beforeEach(() => {
    flags.macros = { proximity: 'Trap' };
    wallDoc.animation = { type: 'scifi', duration: 500, strength: 1, direction: 1 };
    writes.length = 0;
  });

  it('opens the door for everyone when a token arrives, runs the macro on the GM, and closes it when the last token leaves', async () => {
    token.center = { x: 100, y: 1000 };
    sceneReady();
    env.step(250);
    await flush();
    expect(writes, 'first check just notes who is near').toHaveLength(0);
    near();
    await flush();
    expect(writes).toHaveLength(1);
    expect(writes[0].updates[0].ds).toBe(1);
    expect(writes[0].options.slowDoorsProximity).toBe(true);
    await flush();
    expect(executed.map((c) => c.event)).toContain('proximity');
    await settle();
    token.center = { x: 100, y: 800 };
    env.step(250);
    await flush();
    expect(writes).toHaveLength(2);
    expect(writes[1].updates[0].ds).toBe(0);
    await settle();
  });

  describe('with the active GM on another scene', () => {
    const me = { id: 'me', active: true, viewedScene: 'here' };
    const gm = { id: 'gm', active: true, isGM: true, viewedScene: 'elsewhere' };
    const others = [];
    const emitted = [];
    let kept;

    beforeEach(async () => {
      kept = { user: game.user, users: game.users, socket: game.socket, id: canvas.scene.id };
      others.length = 0;
      emitted.length = 0;
      canvas.scene.id = 'here';
      gm.viewedScene = 'elsewhere';
      Object.assign(me, { isGM: false });
      game.user = me;
      game.users = { activeGM: gm, get: (id) => ({ id }), filter: (f) => [gm, me, ...others].filter(f) };
      game.socket = { emit: (_, msg) => emitted.push(msg), on() {} };
      flags.proximity = true;
      wallDoc.ds = 0;
      far();
      await settle();
      writes.length = 0;
    });

    afterEach(() => {
      Object.assign(game, { user: kept.user, users: kept.users, socket: kept.socket });
      canvas.scene.id = kept.id;
    });

    it('a player who views the scene asks the GM', async () => {
      near();
      await flush();
      expect(writes).toHaveLength(0);
      expect(emitted).toEqual([{ action: 'proximity', sceneId: 'here', doorId: wallDoc.id, near: true }]);
    });

    it('one player asks, not each', async () => {
      others.push({ id: 'a', active: true, viewedScene: 'here' });
      near();
      await flush();
      expect(emitted).toHaveLength(0);
    });

    it('another GM who views the scene moves the door, whichever player is there', async () => {
      me.isGM = true;
      others.push({ id: 'a', active: true, viewedScene: 'here' });
      near();
      await flush();
      expect(writes).toHaveLength(1);
      expect(emitted).toHaveLength(0);
    });

    it('nobody else acts while the active GM views the scene', async () => {
      gm.viewedScene = 'here';
      me.isGM = true;
      near();
      await flush();
      expect(writes).toHaveLength(0);
      expect(emitted).toHaveLength(0);
    });
  });

  describe('with nobody near and the door shut', () => {
    beforeEach(async () => {
      flags.proximity = true;
      wallDoc.ds = 0;
      far();
      await settle();
      writes.length = 0;
    });

    it("doesn't fight a door opened by hand", async () => {
      wallDoc.ds = 1;
      env.step(250);
      await flush();
      expect(writes).toHaveLength(0);
    });

    it('keeps a locked door shut', async () => {
      wallDoc.ds = 2;
      near();
      await flush();
      expect(writes).toHaveLength(0);
    });

    it('does nothing with proximity off', async () => {
      flags.proximity = false;
      near();
      await flush();
      expect(writes).toHaveLength(0);
    });

    it('never writes as a player', async () => {
      game.user = { id: 'player', isGM: false };
      near();
      await flush();
      expect(writes).toHaveLength(0);
    });
  });
});

it("jumps a door on a level nobody here is viewing to its end state, firing opened after the animation's length", async () => {
  flags.proximity = false;
  flags.macros = { opened: 'Trap' };
  wallDoc.animation = { type: 'swing', duration: 300, strength: 1, direction: 1 };
  wallDoc.ds = 0;
  canvas.edges.delete('door1');
  try {
    const before = env.tickers.size;
    click(1, 'me');
    await flush();
    expect(env.tickers.size, 'no per-frame animation').toBe(before);
    expect(executed.map((e) => e.event), 'opened waits for the animation').not.toContain('opened');
    await wait(350);
    await flush();
    expect(executed.map((e) => e.event)).toContain('opened');
  } finally {
    canvas.edges.set('door1', wallDoc.object.edge);
  }
});

// 1.32: several macros per event, in list order; none waits for the one before.
describe('macro lists', () => {
  beforeEach(() => {
    delete flags.macros;
    flags.macroList = [
      { macro: 'Slow', events: ['opening'] },
      { macro: 'Trap', events: ['opening', 'closed'] },
      { macro: 'Creak', events: ['opening'] },
      { macro: '', events: ['opening'] },
    ];
  });

  it('runs the quick macros on Opening in order without waiting for the slow one, skips an empty slot, and lets the slow one finish', async () => {
    host.doorEvent(wallDoc, 'opening', { runHere: true, userId: 'me' });
    await flush();
    expect(executed.map((e) => [e.event, e.by])).toEqual([['opening', undefined], ['opening', 'Creak']]);
    await wait(250);
    expect(executed.map((e) => e.by)).toContain('Slow-done');
  });

  it('runs only the macro ticked for Closed', async () => {
    host.doorEvent(wallDoc, 'closed', { runHere: true, userId: 'me' });
    await flush();
    expect(executed.map((e) => [e.event, e.by])).toEqual([['closed', undefined]]);
  });

  it('reads the pre-1.32 one-per-event macros as a list, one entry per macro with its events merged', async () => {
    delete flags.macroList;
    flags.macros = { opening: 'Trap', closed: 'Trap', opened: 'Creak' };
    const { doorFlags } = await loadFlags();
    expect(doorFlags(wallDoc).macroList).toEqual([{ macro: 'Trap', events: ['opening', 'closed'] }, { macro: 'Creak', events: ['opened'] }]);
  });
});
