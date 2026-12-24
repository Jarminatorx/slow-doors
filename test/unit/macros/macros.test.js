import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DOOR_EVENTS } from '../../../scripts/core/flag-schema.js';
import { readMacro } from '../../../tools/build-pack.mjs';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const files = readdirSync(`${root}macros`).filter((f) => f.endsWith('.js')).sort();
const source = Object.fromEntries(files.map((f) => [f, readFileSync(`${root}macros/${f}`, 'utf8')]));
const AsyncFunction = (async () => {}).constructor;

const S = { CLOSED: 0, OPEN: 1, LOCKED: 2 };
const START = Date.UTC(2026, 0, 1);
const flush = () => new Promise((r) => setImmediate(r));
const advance = async (ms) => {
  await vi.advanceTimersByTimeAsync(ms);
  await flush();
};

let log, doors, api;

function makeDoor(id, name, ds = S.CLOSED) {
  return {
    id, uuid: `Scene.s.Wall.${id}`, name, ds, door: 1, c: [0, 0, 200, 0], flags: {},
    getFlag(m, k) { return this.flags[k]; },
    async update(d) { log.updates.push({ id, ...d }); Object.assign(this, d); },
  };
}

function reset({ isGM = false, sequencer = true, tmfx = true } = {}) {
  log = { warn: [], info: [], chat: [], sounds: [], rattles: [], updates: [], solid: [], states: [], seq: [], filters: [] };
  const gm = { id: 'gm', name: 'GM', isGM: true };
  const player = { id: 'p1', name: 'Ann', isGM: false, character: { name: 'Brisa' } };
  doors = [makeDoor('d1', 'Front'), makeDoor('d2', 'Gate 2'), makeDoor('d3', 'Gate 3'), makeDoor('d4', 'Airlock outer', S.OPEN)];
  api = {
    resolveDoor: ({ door, name } = {}) => door ?? (name ? api.findDoor(name) : null) ?? canvas.walls.controlled[0]?.document ?? null,
    getSolid: (id) => ({ bars: true, ring: doors.find((d) => d.id === id)?.flags.fragmentRing === true }),
    controlDoor: async (id, action) => {
      const d = doors.find((x) => x.id === id);
      if (action === 'toggle' && d.ds === S.LOCKED) return 'locked';
      if (action === 'unlock' && d.ds !== S.LOCKED) return 'not locked';
      const state = { open: 'open', close: 'closed', lock: 'locked', unlock: 'closed', toggle: d.ds === S.OPEN ? 'closed' : 'open' }[action];
      return api.setDoorState(id, state);
    },
    rattle: (id, o) => { log.rattles.push({ id, ...o }); return 'Rattled'; },
    findDoor: (n) => doors.find((d) => d.name.toLowerCase() === String(n).toLowerCase()) ?? null,
    doorName: (id) => doors.find((d) => d.id === id)?.name ?? null,
    doorTiming: (id, opening) => (opening
      ? { duration: 2000, bashes: [{ at: 300, strength: 0.4 }, { at: 900, strength: 0.8 }], blast: 1500 }
      : { duration: 1000, bashes: [], blast: null }),
    isDoorMoving: () => false,
    setSolid: async (id, o) => { log.solid.push({ id, ...o }); },
    doorPieces: (d) => (d.pieces ? { pieces: d.pieces } : null),
    // Like 1.47.17: a change this user may make applies at once (anyone may
    // open or close an unlocked door); anything else goes to the GM.
    setDoorState: async (id, state) => {
      const d = doors.find((x) => x.id === id);
      const ds = S[state.toUpperCase()];
      if (d.ds === ds) return `already ${state}`;
      const mine = game.user.isGM || (ds !== S.LOCKED && d.ds !== S.LOCKED);
      log.states.push({ id, state, toGM: !mine });
      if (mine) await d.update({ ds });
      return mine ? 'done' : 'sent to the GM';
    },
  };
  globalThis.game = {
    modules: new Map([['slow-doors', { api, version: '2.1.0' }]]),
    user: isGM ? gm : player,
    users: [gm, player],
    macros: { getName: () => null },
    messages: { contents: [] },
  };
  globalThis.ui = { notifications: { warn: (m) => log.warn.push(m), info: (m) => log.info.push(m) } };
  globalThis.CONST = { WALL_DOOR_STATES: S, WALL_DOOR_TYPES: { NONE: 0, DOOR: 1, SECRET: 2 } };
  globalThis.CONFIG = { Wall: { doorSounds: { woodHeavy: { close: ['c1.ogg', 'c2.ogg'] } } } };
  globalThis.foundry = {
    utils: {
      isNewerVersion: (a, b) => {
        const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number);
        for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0);
        return false;
      },
    },
    audio: { AudioHelper: { play: (o, push) => log.sounds.push({ src: o.src, push, at: Date.now() - START }) } },
  };
  globalThis.ChatMessage = { create: async (m) => log.chat.push(m), getSpeaker: () => ({}) };
  globalThis.Roll = class {
    constructor(f) { this.formula = f; }
    async evaluate() { this.total = globalThis.nextRoll ?? 10; return this; }
    async toMessage(data) { game.messages.contents.push(data); }
  };
  globalThis.canvas = {
    walls: { controlled: [], placeables: doors.map((document) => ({ document })) },
    tokens: { placeables: [], controlled: [{ actor: { name: 'Brisa', getRollData: () => ({}) } }] },
    grid: { size: 100 },
  };
  delete globalThis.nextRoll;
  delete globalThis.slowDoorsWind;
  if (sequencer) {
    // Records every chained call (effect(), file(), atLocation()...).
    globalThis.Sequence = class {
      constructor() {
        const rec = { calls: [], play: () => Promise.resolve() };
        const self = new Proxy(rec, { get: (t, k) => (k in t ? t[k] : (...a) => { t.calls.push([k, ...a]); return self; }) });
        log.seq.push(rec);
        return self;
      }
    };
    globalThis.Sequencer = {
      Database: { entryExists: () => true },
      EffectManager: {
        active: [],
        ended: [],
        getEffects({ name }) { return this.active.filter((n) => n === name); },
        async endEffects({ name }) { this.ended.push(name); this.active = this.active.filter((n) => n !== name); },
      },
    };
  } else {
    delete globalThis.Sequence;
    delete globalThis.Sequencer;
  }
  if (tmfx) {
    globalThis.TokenMagic = {
      addFilters: async (o, p) => log.filters.push(['add', o.id, p[0].filterId]),
      deleteFilters: async (o, id) => log.filters.push(['delete', o.id, id]),
    };
  } else delete globalThis.TokenMagic;
}

// Runs a macro file as Foundry runs a Script macro: speaker, actor, token,
// character and scope first, then each scope key, and the macro's code inside
// a block so its own const/let can share a name with a variable it's given.
// `edits` replaces text in the macro first, as someone setting its constants would.
async function run(file, scope = {}, edits = {}) {
  let code = source[file];
  for (const [from, to] of Object.entries(edits)) {
    expect(code).toContain(from);
    code = code.replace(from, to);
  }
  const fixed = ['speaker', 'actor', 'token', 'character', 'scope'];
  const names = Object.keys(scope).filter((n) => !fixed.includes(n));
  const fn = new AsyncFunction(...fixed, ...names, `{${code}\n}`);
  const result = await fn({}, null, scope.token ?? null, null, scope, ...names.map((n) => scope[n]));
  await flush();
  return result;
}
const ev = (doorDoc, event, more = {}) => ({ door: doorDoc, wall: null, event, user: game.user, token: null, ...more });
const shakes = () => log.seq.filter((s) => s.calls.some((c) => c[0] === 'shake'));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
  vi.setSystemTime(START);
  reset();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('every macro', () => {
  it.each(files)('%s passes the pack builder\'s checks', (f) => {
    expect(readMacro(f, source[f]).problems).toEqual([]);
  });

  it.each(files)('%s starts with the house header', (f) => {
    expect(source[f].startsWith('// Slow Doors macro: ')).toBe(true);
  });

  it.each(files)('%s parses as a Script macro', (f) => {
    expect(() => new AsyncFunction(source[f])).not.toThrow();
  });

  it.each(files)('%s plays sounds through foundry.audio.AudioHelper', (f) => {
    expect(source[f]).not.toMatch(/(^|[^.])\bAudioHelper\.play/);
  });

  it.each(files)('%s has no V13 leftovers or setInterval', (f) => {
    expect(source[f]).not.toMatch(/\b(getProperty|setProperty|mergeObject|duplicate)\(|new Dialog\(|\bsetInterval\(/);
  });

  it.each(files)('%s checks the Slow Doors version with a friendly warning', (f) => {
    expect(source[f]).toMatch(/ui\.notifications\.warn\(.Slow Doors \d+\.\d+\.\d+ or later/);
  });

  it.each(files)('%s never redeclares a variable it is given (Foundry\'s or a door event\'s)', (f) => {
    const clash = source[f].match(/^(?:const|let|var)\s+(speaker|actor|token|character|scope|args|door|wall|event|user|timing|doors|action)\b/m);
    expect(clash?.[1]).toBeUndefined();
  });

  it('cover every door event between them', () => {
    const covered = new Set(files.flatMap((f) => readMacro(f, source[f]).meta.events));
    expect(DOOR_EVENTS).toBeDefined();
    for (const e of DOOR_EVENTS) expect(covered).toContain(e);
  });

  it.each(files)('%s warns on an older Slow Doors in place of throwing', async (f) => {
    game.modules.set('slow-doors', { api: {}, version: '1.46.0' });
    await run(f, ev(doors[0], 'opened'));
    expect(log.warn[0]).toMatch(/^Slow Doors .* or later/);
  });

  it.each(files.filter((f) => f !== 'chain-reaction.js'))('%s, run by hand with nothing selected, says something', async (f) => {
    canvas.tokens.controlled = [];
    await run(f);
    expect(log.warn.length + log.info.length).toBeGreaterThan(0);
  });

  it('chain-reaction.js runs by hand with nothing selected without throwing', async () => {
    canvas.tokens.controlled = [];
    await run('chain-reaction.js');
  });
});

describe('knock.js', () => {
  it('shudders once and knocks three times for everyone', async () => {
    await run('knock.js', ev(doors[0], 'locked'));
    await advance(1000);
    expect(log.rattles).toHaveLength(1);
    expect(log.sounds).toHaveLength(3);
    for (const s of log.sounds) expect(s.push).toBe(true);
  });

  it('tells the GM who knocked', async () => {
    await run('knock.js', ev(doors[0], 'locked'));
    await advance(1000);
    expect(log.chat).toHaveLength(1);
    expect(log.chat[0].whisper[0]).toBe('gm');
    expect(log.chat[0].content).toMatch(/Ann knocks on Front|Brisa knocks on Front/);
  });

  it('whispers nothing when the GM knocks', async () => {
    reset({ isGM: true });
    await run('knock.js', ev(doors[0], 'locked'));
    expect(log.chat).toHaveLength(0);
  });
});

describe('pick-the-lock.js', () => {
  it('sends a player\'s success to the GM as an unlock', async () => {
    doors[0].ds = S.LOCKED;
    globalThis.nextRoll = 20;
    await run('pick-the-lock.js', ev(doors[0], 'locked'));
    expect(log.states[0]).toMatchObject({ state: 'closed', toGM: true });
  });

  it('unlocks at once on the GM\'s success', async () => {
    reset({ isGM: true });
    doors[0].ds = S.LOCKED;
    globalThis.nextRoll = 20;
    await run('pick-the-lock.js', ev(doors[0], 'locked'));
    expect(doors[0].ds).toBe(S.CLOSED);
  });

  it('rattles on a failure', async () => {
    doors[0].ds = S.LOCKED;
    globalThis.nextRoll = 3;
    await run('pick-the-lock.js', ev(doors[0], 'locked'));
    expect(log.rattles).toHaveLength(1);
    expect(doors[0].ds).toBe(S.LOCKED);
  });
});

describe('bash-it-down.js', () => {
  it('opens the door on a success', async () => {
    reset({ isGM: true });
    doors[0].ds = S.LOCKED;
    globalThis.nextRoll = 25;
    await run('bash-it-down.js', ev(doors[0], 'locked'));
    expect(doors[0].ds).toBe(S.OPEN);
  });

  it('thuds, rattles and shakes on a failure', async () => {
    doors[0].ds = S.LOCKED;
    globalThis.nextRoll = 2;
    await run('bash-it-down.js', ev(doors[0], 'locked'));
    expect(log.sounds).toHaveLength(1);
    expect(log.rattles).toHaveLength(1);
    expect(shakes().length).toBeGreaterThan(0);
  });
});

describe('bash-sounds.js', () => {
  beforeEach(async () => {
    await run('bash-sounds.js', ev(doors[0], 'opening', { timing: api.doorTiming('d1', true) }));
    await advance(3000);
  });

  it('thuds on each bash (no BOOM file set)', () => {
    expect(log.sounds.map((s) => s.at)).toEqual([300, 900]);
  });

  it('shakes on each bash and the blast', () => {
    expect(shakes()).toHaveLength(3);
  });
});

describe('auto-close.js', () => {
  it('restarts the wait on a newer opening, then closes once after the delay', async () => {
    doors[0].ds = S.OPEN;
    await run('auto-close.js', ev(doors[0], 'opened'));
    await advance(3000);
    await run('auto-close.js', ev(doors[0], 'opened'));
    await advance(4000);
    expect(doors[0].ds).toBe(S.OPEN);
    await advance(3000);
    expect(doors[0].ds).toBe(S.CLOSED);
    expect(log.updates).toHaveLength(1);
  });
});

describe('chain-reaction.js', () => {
  describe('on Opened', () => {
    beforeEach(async () => {
      doors[2].ds = S.LOCKED;
      await run('chain-reaction.js', ev(doors[0], 'opened'));
      await advance(2000);
    });

    it('opens the next door, and sends a locked one to the GM', () => {
      expect(doors[1].ds).toBe(S.OPEN);
      expect(log.states.find((x) => x.id === 'd3')?.toGM).toBe(true);
    });

    it('goes in order', () => {
      expect(log.updates[0].id).toBe('d2');
    });
  });

  it('closes on Closed, skipping doors already shut', async () => {
    doors[1].ds = S.OPEN;
    await run('chain-reaction.js', ev(doors[0], 'closed'));
    await advance(2000);
    expect(doors[1].ds).toBe(S.CLOSED);
    expect(doors[2].ds).toBe(S.CLOSED);
    expect(log.updates).toHaveLength(1);
  });
});

describe('mind-the-door.js', () => {
  const tk = (name, x, y, more = {}) => ({ name, center: { x, y }, w: 100, h: 100, visible: true, document: { hidden: false }, ...more });

  beforeEach(async () => {
    canvas.tokens.placeables = [tk('Brisa', 100, 30), tk('Far', 100, 400), tk('Sneak', 50, 0, { document: { hidden: true } })];
    await run('mind-the-door.js', ev(doors[0], 'closing', { timing: { duration: 1000 } }));
  });

  it('warns about visible tokens in the doorway only', () => {
    expect(log.chat).toHaveLength(1);
    expect(log.chat[0].content).toMatch(/Brisa/);
    expect(log.chat[0].content).not.toMatch(/Sneak|Far/);
  });

  it('says who got caught', async () => {
    await advance(1000);
    expect(log.chat).toHaveLength(2);
    expect(log.chat[1].content).toMatch(/Brisa is caught/);
  });
});

describe('relock-on-close.js', () => {
  it('locks the door on the GM\'s close', async () => {
    reset({ isGM: true });
    await run('relock-on-close.js', ev(doors[0], 'closed'));
    await advance(500);
    expect(doors[0].ds).toBe(S.LOCKED);
  });

  it('sends the lock to the GM on a player\'s close', async () => {
    await run('relock-on-close.js', ev(doors[0], 'closed'));
    await advance(500);
    expect(log.states[0]).toMatchObject({ state: 'locked', toGM: true });
  });
});

describe('airlock-cycle.js', () => {
  it('closes the partner', async () => {
    await run('airlock-cycle.js', ev(doors[0], 'opening'));
    expect(doors[3].ds).toBe(S.CLOSED);
  });
});

describe('cage.js', () => {
  it('switches the Closed Ring on', async () => {
    await run('cage.js', ev(doors[0], 'opened'));
    expect(log.solid[0]?.ring).toBe(true);
  });

  it('switches it off, clearing the ring\'s glow', async () => {
    doors[0].flags.fragmentRing = true;
    await run('cage.js', ev(doors[0], 'opened'));
    expect(log.solid[0]?.ring).toBe(false);
    expect(Sequencer.EffectManager.ended[0]).toBe('slow-doors-ring-d1');
  });

  it('takes the door named in DOOR before the event\'s', async () => {
    await run('cage.js', ev(doors[0], 'opened'), { 'const DOOR = "";': 'const DOOR = "Gate 2";' });
    expect(log.solid[0]?.id).toBe('d2');
  });
});

describe('closed-ring.js', () => {
  const ringPieces = () => ({
    pieces: [0, 90, 180, 270].map((deg) => {
      const a = (deg * Math.PI) / 180, b = a + 0.6;   // each piece covers 0.6 rad of the circle
      return { segment: [100 + 100 * Math.cos(a), 100 * Math.sin(a), 100 + 100 * Math.cos(b), 100 * Math.sin(b)] };
    }),
  });

  describe('on Opened with the ring on', () => {
    let calls, shapes;

    beforeEach(async () => {
      Object.assign(doors[0], ringPieces());
      doors[0].flags.fragmentRing = true;
      await run('closed-ring.js', ev(doors[0], 'opened'));
      calls = log.seq.at(-1)?.calls ?? [];
      shapes = calls.filter((c) => c[0] === 'shape');
    });

    it('draws a floor circle and one fence band per gap', () => {
      expect(shapes.filter((c) => c[1] === 'circle')).toHaveLength(1);
      expect(shapes.filter((c) => c[1] === 'polygon')).toHaveLength(4);
    });

    it('reads the radius from the pieces', () => {
      expect(Math.abs(shapes[0][2].radius - 100)).toBeLessThan(1);
    });

    it('names every part and makes it persist', () => {
      for (const c of calls.filter((c) => c[0] === 'name')) expect(c[1]).toBe('slow-doors-ring-d1');
      expect(calls.filter((c) => c[0] === 'persist')).toHaveLength(5);
    });

    it('sets the fence points on the ring, relative to its middle', () => {
      for (const [x, y] of shapes.find((c) => c[1] === 'polygon')[2].points) expect(Math.abs(Math.hypot(x, y) - 100)).toBeLessThan(25);
    });

    it('clears an old ring first', () => {
      expect(Sequencer.EffectManager.ended).toHaveLength(1);
    });

    it('ends the ring on Closing', async () => {
      await run('closed-ring.js', ev(doors[0], 'closing'));
      expect(Sequencer.EffectManager.ended).toHaveLength(2);
    });
  });

  it('draws nothing when the ring is off', async () => {
    Object.assign(doors[0], ringPieces());
    await run('closed-ring.js', ev(doors[0], 'opened'));
    expect(log.seq).toHaveLength(0);
  });

  it('switches a showing ring off when run by hand', async () => {
    Object.assign(doors[0], ringPieces());
    doors[0].flags.fragmentRing = true;
    Sequencer.EffectManager.active = ['slow-doors-ring-d1'];
    canvas.walls.controlled = [{ document: doors[0] }];
    await run('closed-ring.js');
    expect(log.seq).toHaveLength(0);
    expect(Sequencer.EffectManager.ended).toHaveLength(1);
  });

  it('says Sequencer is needed', async () => {
    reset({ sequencer: false });
    await run('closed-ring.js', ev(doors[0], 'opened'));
    expect(log.warn[0]).toMatch(/needs the Sequencer/);
  });
});

describe('door-control.js', () => {
  it('takes MATT-style arguments', async () => {
    reset({ isGM: true });
    await run('door-control.js', { args: ['Gate 2', 'open'] });
    expect(doors[1].ds).toBe(S.OPEN);
  });

  it('takes execute({ doors, action })', async () => {
    reset({ isGM: true });
    await run('door-control.js', { doors: ['Front', 'Gate 3'], action: 'lock' });
    expect(doors[0].ds).toBe(S.LOCKED);
    expect(doors[2].ds).toBe(S.LOCKED);
  });

  it('sends a player\'s unlock to the GM', async () => {
    doors[0].ds = S.LOCKED;
    await run('door-control.js', { doors: 'Front', action: 'unlock' });
    expect(log.states[0]?.toGM).toBe(true);
    expect(log.warn).toHaveLength(0);
  });

  it('leaves an open door open when unlocking it', async () => {
    reset({ isGM: true });
    doors[3].ds = S.OPEN;
    await run('door-control.js', { doors: 'Airlock outer', action: 'unlock' });
    expect(doors[3].ds).toBe(S.OPEN);
  });

  it('leaves a locked door locked on toggle', async () => {
    doors[0].ds = S.LOCKED;
    await run('door-control.js', { doors: 'Front', action: 'toggle' });
    expect(doors[0].ds).toBe(S.LOCKED);
    expect(log.warn).toHaveLength(0);
  });
});

describe('alarm.js', () => {
  it('is not set off by a proximity close', async () => {
    await run('alarm.js', ev(doors[0], 'proximity'));
    expect(log.sounds).toHaveLength(0);
  });

  it('sounds, lights and whispers on an opening', async () => {
    doors[0].ds = S.OPEN;
    await run('alarm.js', ev(doors[0], 'proximity'));
    await advance(3000);
    expect(log.sounds).toHaveLength(3);
    expect(log.seq).toHaveLength(1);
    expect(log.chat).toHaveLength(1);
  });

  it('cools down', async () => {
    doors[0].ds = S.OPEN;
    await run('alarm.js', ev(doors[0], 'proximity'));
    await advance(3000);
    await run('alarm.js', ev(doors[0], 'proximity'));
    await advance(3000);
    expect(log.sounds).toHaveLength(3);
  });
});

describe('blast-aftermath.js', () => {
  it('flashes, smokes and shakes', async () => {
    await run('blast-aftermath.js', ev(doors[0], 'blast'));
    expect(log.seq[0]?.calls.filter((c) => c[0] === 'file')).toHaveLength(2);
    expect(log.seq[0].calls.some((c) => c[0] === 'shake')).toBe(true);
  });

  it('says Sequencer is needed', async () => {
    reset({ sequencer: false });
    await run('blast-aftermath.js', ev(doors[0], 'blast'));
    expect(log.warn[0]).toMatch(/needs the Sequencer/);
  });
});

describe('glitching-door.js', () => {
  beforeEach(() => run('glitching-door.js', ev(doors[0], 'opening', { timing: { duration: 1500 } })));

  it('crackles three times across the doorway', () => {
    expect(log.seq[0]?.calls.filter((c) => c[0] === 'stretchTo')).toHaveLength(3);
  });

  it('crackles while the door moves', () => {
    for (const c of log.seq[0].calls.filter((c) => c[0] === 'delay')) expect(c[1]).toBeLessThanOrEqual(1200);
  });
});

describe('decontamination.js', () => {
  it('puts the glow on, then takes it off', async () => {
    await run('decontamination.js', ev(doors[0], 'passThrough', { token: { object: { id: 't1' } } }));
    await advance(3000);
    expect(log.filters.map((f) => f[0])).toEqual(['add', 'delete']);
    expect(log.filters[1][2]).toBe('slowDoorsDecon');
  });

  it('says Token Magic is needed', async () => {
    reset({ tmfx: false });
    await run('decontamination.js', ev(doors[0], 'passThrough', { token: { object: { id: 't1' } } }));
    expect(log.warn[0]).toMatch(/Token Magic/);
  });
});

describe('door-in-the-wind.js', () => {
  beforeEach(async () => {
    canvas.walls.controlled = [{ id: 'd1', document: doors[0] }, { id: 'd2', document: doors[1] }];
    await run('door-in-the-wind.js');
    await advance(30000);
  });

  it('keeps the gusts coming', () => {
    expect(log.rattles.length).toBeGreaterThan(3);
    expect(globalThis.slowDoorsWind).toBeTruthy();
  });

  it('stops when run again', async () => {
    const gusts = log.rattles.length;
    await run('door-in-the-wind.js');
    await advance(30000);
    expect(log.rattles).toHaveLength(gusts);
    expect(globalThis.slowDoorsWind).toBeFalsy();
  });
});

describe('reveal-secret-door.js', () => {
  const searcher = (x, y) => ({ center: { x, y }, document: {}, actor: { getRollData: () => ({}) } });

  beforeEach(() => {
    reset({ isGM: true });
    doors[0].door = 2;
    doors[0].animation = { texture: 'door.webp', double: false };
    canvas.tokens.controlled = [];
  });

  it('turns the nearest secret door into a door when the token\'s check succeeds, once the picture has faded in', async () => {
    canvas.tokens.controlled = [searcher(100, 150)];
    globalThis.nextRoll = 20;
    const done = run('reveal-secret-door.js');
    await advance(1000);
    expect(doors[0].door).toBe(2);
    await advance(600);
    await done;
    expect(doors[0].door).toBe(1);
    expect(log.seq[0].calls.filter((c) => c[0] === 'file')).toEqual([['file', 'door.webp']]);
  });

  it('stays secret on a failure', async () => {
    canvas.tokens.controlled = [searcher(100, 150)];
    globalThis.nextRoll = 3;
    await run('reveal-secret-door.js');
    expect(doors[0].door).toBe(2);
    expect(log.seq).toHaveLength(0);
  });

  it('finds nothing out of reach', async () => {
    canvas.tokens.controlled = [searcher(100, 500)];
    globalThis.nextRoll = 20;
    await run('reveal-secret-door.js');
    expect(doors[0].door).toBe(2);
    expect(log.warn).toHaveLength(1);
  });

  it('fades a double door in as two leaves', async () => {
    doors[0].animation.double = true;
    canvas.walls.controlled = [{ document: doors[0] }];
    const done = run('reveal-secret-door.js');
    await advance(2000);
    await done;
    expect(log.seq[0].calls.filter((c) => c[0] === 'stretchTo')).toHaveLength(2);
    expect(doors[0].door).toBe(1);
  });

  it('reveals a selected door at once without Sequencer', async () => {
    delete globalThis.Sequence;
    canvas.walls.controlled = [{ document: doors[0] }];
    await run('reveal-secret-door.js');
    expect(doors[0].door).toBe(1);
  });

  it('leaves a destroyed door alone', async () => {
    doors[0].flags.destroyed = true;
    canvas.walls.controlled = [{ document: doors[0] }];
    await run('reveal-secret-door.js');
    expect(log.updates).toHaveLength(0);
  });

  it('is for the GM', async () => {
    game.user = game.users[1];
    canvas.walls.controlled = [{ document: doors[0] }];
    await run('reveal-secret-door.js');
    expect(log.updates).toHaveLength(0);
    expect(log.warn).toHaveLength(1);
  });
});

describe('locked-look.js', () => {
  const withImage = { 'const IMAGE = "";': 'const IMAGE = "chained.webp";' };

  beforeEach(() => {
    reset({ isGM: true });
    doors[0].animation = { texture: 'door.webp' };
    doors[0].update = async function update(d) {
      log.updates.push(d);
      if ('ds' in d) this.ds = d.ds;
      if ('animation.texture' in d) this.animation = { texture: d['animation.texture'] };
      if ('flags.world.slowDoorsLockedLook' in d) this.flags.slowDoorsLockedLook = d['flags.world.slowDoorsLockedLook'];
    };
    canvas.walls.controlled = [{ document: doors[0] }];
  });

  it('locks and swaps the picture, then puts both back', async () => {
    await run('locked-look.js', {}, withImage);
    expect([doors[0].ds, doors[0].animation.texture]).toEqual([S.LOCKED, 'chained.webp']);
    await run('locked-look.js', {}, withImage);
    expect([doors[0].ds, doors[0].animation.texture]).toEqual([S.CLOSED, 'door.webp']);
  });

  it('gives an opened door its picture back without shutting it', async () => {
    await run('locked-look.js', {}, withImage);
    doors[0].ds = S.OPEN;
    await run('locked-look.js', {}, withImage);
    expect([doors[0].ds, doors[0].animation.texture]).toEqual([S.OPEN, 'door.webp']);
  });

  it('gives a door without a picture none back', async () => {
    doors[0].animation = null;
    await run('locked-look.js', {}, withImage);
    await run('locked-look.js', {}, withImage);
    expect([doors[0].ds, doors[0].animation.texture]).toEqual([S.CLOSED, null]);
  });

  it('only locks without an image', async () => {
    await run('locked-look.js');
    expect(log.updates).toEqual([{ ds: S.LOCKED }]);
  });
});

describe('jammed-door.js', () => {
  const shove = async (total) => {
    globalThis.nextRoll = total;
    await run('jammed-door.js', ev(doors[0], 'locked'));
  };

  beforeEach(() => { doors[0].ds = S.LOCKED; });

  it('gives way on the third good shove, and a bad one costs nothing', async () => {
    await shove(20);
    await shove(2);
    await shove(20);
    expect(log.states).toHaveLength(0);
    expect(log.rattles).toHaveLength(3);
    await shove(20);
    expect(log.states).toEqual([{ id: 'd1', state: 'open', toGM: true }]);
  });

  it('counts afresh when it jams again', async () => {
    for (let i = 0; i < 3; i++) await shove(20);
    await shove(20);
    expect(log.states).toHaveLength(1);
  });

  it('counts each door by itself', async () => {
    doors[1].ds = S.LOCKED;
    await shove(20);
    await shove(20);
    globalThis.nextRoll = 20;
    await run('jammed-door.js', ev(doors[1], 'locked'));
    expect(log.states).toHaveLength(0);
  });
});
