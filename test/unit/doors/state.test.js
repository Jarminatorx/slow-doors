import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { doorScene, installFoundry } from '../../support/foundry.js';
import { features, host, loadSlowDoors } from '../../support/slow-doors.js';

let env, wallDoc, flags;
const executed = [];
const me = { id: 'me', isGM: true };
const flush = () => new Promise((r) => setTimeout(r, 0));

beforeAll(async () => {
  env = installFoundry({ user: me });
  const macros = {
    Trap: { name: 'Trap', documentName: 'Macro', canUserExecute: () => true, execute: (ctx) => executed.push(ctx) },
    Creak: { name: 'Creak', documentName: 'Macro', canUserExecute: () => true, execute: (ctx) => executed.push({ ...ctx, by: 'Creak' }) },
  };
  globalThis.fromUuid = async (uuid) => (uuid === 'Macro.abc' ? macros.Trap : null);
  Object.assign(game, { users: { activeGM: me, get: (id) => ({ id }) }, macros: { getName: (n) => macros[n] ?? null } });
  ({ wallDoc, flags } = doorScene({ animation: { type: 'swing', duration: 500 } }));
  Object.defineProperty(canvas, 'scene', {
    get: () => { wallDoc.parent.levels ??= []; return wallDoc.parent; },
    configurable: true,
  });
  await loadSlowDoors();
  env.run('init');
  canvas.dimensions = { size: 100, distance: 5, distancePixels: 20 };
  for (const f of env.hooks.canvasReady ?? []) { try { f(); } catch { /* hooks that need a fuller canvas */ } }
});

const settle = async () => { for (let i = 0; i < 8; i++) env.step(100); await flush(); await flush(); };
const changeState = async (ds) => {
  wallDoc.ds = ds;
  env.run('updateWall', wallDoc, { ds }, {}, 'me');
  await flush();
};

describe('closed and locked', () => {
  beforeEach(async () => {
    await settle();
    flags.macros = { closing: 'Trap', closed: 'Creak' };
    env.fired.length = 0;
    executed.length = 0;
  });

  it('locking a shut door replays nothing', async () => {
    host.doors.ensure(wallDoc).caches.seenState = 0;
    wallDoc.ds = 0;
    await changeState(2);
    await settle();
    expect(host.doors.motions.has('door1')).toBe(false);
    expect(env.fired).not.toContain('slowDoors.closing');
    expect(executed).toHaveLength(0);
  });

  it('unlocking a shut door replays nothing', async () => {
    host.doors.ensure(wallDoc).caches.seenState = 2;
    wallDoc.ds = 2;
    await changeState(0);
    await settle();
    expect(env.fired).not.toContain('slowDoors.closing');
    expect(executed).toHaveLength(0);
  });

  it('opening still animates', async () => {
    host.doors.ensure(wallDoc).caches.seenState = 0;
    await changeState(1);
    expect(env.fired).toContain('slowDoors.opening');
  });

  it('open to locked still closes', async () => {
    host.doors.ensure(wallDoc).caches.seenState = 1;
    await changeState(2);
    expect(env.fired).toContain('slowDoors.closing');
  });

  it('a door not seen yet closes as before, and is noted', async () => {
    host.doors.ensure(wallDoc).caches.seenState = undefined;
    await changeState(0);
    await settle();
    expect(env.fired).toContain('slowDoors.closing');
    expect(host.doors.get('door1').caches.seenState).toBe(0);
  });
});

describe('api.setDoorState', () => {
  const updates = [], emitted = [], warned = [];
  let mayUpdate;

  beforeAll(async () => {
    await settle();
    flags.macros = {};
    wallDoc.update = async (d) => { updates.push(d); Object.assign(wallDoc, d); };
    wallDoc.canUserModify = () => mayUpdate;
    game.scenes = { get: (id) => (id === 's1' ? { walls: { get: (w) => (w === 'door1' ? wallDoc : null) } } : null) };
    Object.defineProperty(canvas, 'scene', { get: () => ({ id: 's1', levels: [] }), configurable: true });
    game.socket = { emit: (n, m) => emitted.push(m), on() {} };
    globalThis.ui = { notifications: { warn: (m) => warned.push(m) } };
  });

  beforeEach(() => {
    updates.length = 0; emitted.length = 0; warned.length = 0;
    mayUpdate = true;
    game.users.activeGM = me;
    wallDoc.ds = 0;
  });

  it('refuses an unknown state', async () => {
    expect(await features.api.setDoorState('door1', 'ajar')).toMatch(/Unknown state/);
  });

  it('refuses an unknown door', async () => {
    expect(await features.api.setDoorState('nope', 'open')).toMatch(/No door/);
  });

  it('writes nothing when nothing changes', async () => {
    expect(await features.api.setDoorState('door1', 'closed')).toMatch(/already/);
    expect(updates).toHaveLength(0);
  });

  it("applies the GM's change at once", async () => {
    expect(await features.api.setDoorState('door1', 'locked')).toMatch(/locked/);
    expect(updates[0]?.ds).toBe(2);
  });

  it("moves a Proximity door for a player's client, and leaves a locked one", () => {
    let hear;
    game.socket.on = (_, fn) => { hear = fn; };
    env.run('ready');
    const ask = (near) => hear({ action: 'proximity', sceneId: 's1', doorId: 'door1', near });
    game.user.isActiveGM = true;
    flags.proximity = true;
    ask(true);
    expect(updates).toEqual([{ ds: 1 }]);
    wallDoc.ds = 2;
    ask(false);
    flags.proximity = false;
    wallDoc.ds = 0;
    ask(true);
    expect(updates).toHaveLength(1);
  });

  it("sends a player's change to the GM", async () => {
    wallDoc.ds = 2;
    mayUpdate = false;
    expect(await features.api.setDoorState('door1', 'closed')).toMatch(/Asked the GM/);
    expect(emitted[0]).toMatchObject({ action: 'setDoorState', state: 'closed', doorId: 'door1' });
    expect(updates).toHaveLength(0);
  });

  it('warns with no GM connected', async () => {
    wallDoc.ds = 2;
    mayUpdate = false;
    game.users.activeGM = null;
    expect(await features.api.setDoorState('door1', 'closed')).toMatch(/No GM/);
    expect(warned[0]).toBe('SLOWDOORS.NeedsGM');
    expect(emitted).toHaveLength(0);
  });
});

describe("door macros a player can't run themselves", () => {
  const ran = [];
  let scriptMacro;

  beforeAll(() => {
    globalThis.ChatMessage = { implementation: { getSpeaker: () => ({ alias: 'Ann' }) } };
    game.user = { id: 'p1', isGM: false, character: { name: 'Brisa' } };
  });

  beforeEach(() => {
    ran.length = 0;
    delete globalThis.ranWith;
    scriptMacro = {
      name: 'Knock', type: 'script', canUserExecute: () => false,
      command: "globalThis.ranWith = { door, event, token, actor, character, me: this.name, scope }; return 'done';",
      execute: () => { ran.push('core'); },
    };
  });

  it('runs a listed Script macro for a player who cannot run it, with the variables core gives', async () => {
    const result = await host.runListedMacro(scriptMacro, { door: wallDoc, wall: null, event: 'locked', token: null, user: game.user });
    expect(result).toBe('done');
    expect(ran).toHaveLength(0);
    expect(globalThis.ranWith).toMatchObject({ door: wallDoc, event: 'locked', me: 'Knock', character: { name: 'Brisa' }, scope: { event: 'locked' } });
  });

  it('passes a pass-through token and its actor as given', async () => {
    const passer = { id: 't1', actor: { name: 'Brisa' } };
    await host.runListedMacro(scriptMacro, { door: wallDoc, event: 'passThrough', token: passer });
    expect(globalThis.ranWith.token).toBe(passer);
    expect(globalThis.ranWith.actor).toBe(passer.actor);
  });

  it('sends a macro the user may run through core', async () => {
    scriptMacro.canUserExecute = () => true;
    await host.runListedMacro(scriptMacro, { door: wallDoc, event: 'locked' });
    expect(ran).toEqual(['core']);
  });

  it('sends chat macros through core', async () => {
    await host.runListedMacro({ name: 'Say', type: 'chat', canUserExecute: () => false, command: 'hi', execute: () => ran.push('chat') }, { door: wallDoc });
    expect(ran).toEqual(['chat']);
  });
});

// 1.47.31: V14 lets players update a door's ds, so a bare "update" check said
// yes and the flag write failed; setSolid asks with the change itself.
describe('api.setSolid', () => {
  const updates = [], emitted = [], asked = [];
  let realFoundry;

  beforeAll(() => {
    realFoundry = globalThis.foundry;
    globalThis.foundry = { ...realFoundry, utils: { expandObject: (o) => {
      const out = {};
      for (const [k, v] of Object.entries(o)) {
        const parts = k.split('.');
        let t = out;
        for (const p of parts.slice(0, -1)) t = t[p] ??= {};
        t[parts.at(-1)] = v;
      }
      return out;
    } } };
    game.users.activeGM = { id: 'gm' };
    game.socket = { emit: (n, m) => emitted.push(m), on() {} };
    wallDoc.update = async (d) => { updates.push(d); Object.assign(wallDoc, d); };
  });

  beforeEach(() => {
    updates.length = 0; emitted.length = 0; asked.length = 0;
    // A player, as V14's Wall rule has it: may change ds, not flags.
    wallDoc.canUserModify = (u, a, d) => { asked.push(d); return !!d && Object.keys(d).every((k) => k === '_id' || k === 'ds'); };
  });

  it('says { fragments } was removed (1.47.35) and changes nothing', async () => {
    expect(await features.api.setSolid('door1', { fragments: true })).toMatch(/removed/);
    expect(emitted).toHaveLength(0);
    expect(updates).toHaveLength(0);
  });

  it('asks permission with the flag change itself, and sends a player to the GM', async () => {
    expect(await features.api.setSolid('door1', { bars: true })).toMatch(/Asked the GM/);
    expect(asked[0]?.flags?.['slow-doors']?.barsSolid).toBe(true);
    expect(asked[0]._id).toBe('door1');
    expect(updates).toHaveLength(0);
    expect(emitted).toHaveLength(1);
    expect(emitted[0]).toMatchObject({ action: 'setSolid', bars: true });
  });

  it('switches Closed Ring through the GM for a player (1.47.34)', async () => {
    await features.api.setSolid('door1', { ring: true });
    expect(emitted.at(-1)).toMatchObject({ action: 'setSolid', ring: true });
    expect(asked.at(-1)?.flags?.['slow-doors']?.fragmentRing).toBe(true);
  });

  it('applies at once for a user who may write it', async () => {
    wallDoc.canUserModify = () => true;
    await features.api.setSolid('door1', { bars: false });
    expect(updates).toHaveLength(1);
    expect(updates[0]['flags.slow-doors.barsSolid']).toBe(false);
  });
});
