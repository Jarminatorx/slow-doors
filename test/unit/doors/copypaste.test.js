import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { installFoundry } from '../../support/foundry.js';
import { loadSlowDoors } from '../../support/slow-doors.js';

// 1.44.3: copy one door's settings and paste them onto others.
let env, SD;
const flush = () => new Promise((r) => setTimeout(r, 0));

const mk = (id, type, f = {}, extra = {}) => {
  const d = {
    id, door: 1, ds: 0, c: [0, 0, 100, 0],
    animation: { type, duration: 1000, strength: 1, direction: 1, double: false, texture: `t-${type}` },
    doorSound: '', flags: { 'slow-doors': { ...f } }, ...extra,
  };
  d.getFlag = (_, k) => d.flags['slow-doors'][k];
  return d;
};

const origin = mk('origin', 'scifi', {
  enabled: true, name: 'Vault Gate', blastRadius: 7, pieceScale: 0.5, fragmentLift: 1, ceiling: true, destroyed: false,
  macroList: [{ macro: 'Macro.x', events: ['opened'] }], wallBounds: { bottom: 0, top: 10 },
}, { doorSound: 'futuristicFast' });
const a = mk('a', 'swing', { enabled: false, bars: 3 });
const b = mk('b', 'swing', { enabled: true, name: 'Front Door' });
const c = mk('c', 'slide', { enabled: true, name: 'Slide door 02' });
const plain = { id: 'p', door: 0, flags: {}, getFlag: () => undefined };
const updates = [];
const scene = { walls: [origin, a, b, c, plain], updateEmbeddedDocuments: async (type, list, opts) => { updates.push({ type, list, opts }); } };
for (const d of scene.walls) d.parent = scene;

beforeAll(async () => {
  env = installFoundry();
  SD = await loadSlowDoors({ libWrapper: { isActive: () => true, register: () => true } });
  env.run('init');
  const lookup = new Map(scene.walls.map((d) => [d.id, { document: d }]));
  canvas.walls = { placeables: [], get: (id) => lookup.get(id) ?? null, controlled: [] };
  canvas.dimensions = { size: 100, distance: 5, distancePixels: 20 };
});

beforeEach(() => {
  game.user = { isGM: true, id: 'gm' };
  updates.length = 0;
});

describe('copyDoorSettings', () => {
  let copied;
  beforeEach(() => { copied = SD.api.copyDoorSettings(origin); });

  it('names the copy by the door\'s name', () => {
    expect(copied.from).toBe('Vault Gate');
  });

  it('leaves out the name, Destroyed and the wall\'s height', () => {
    expect(copied.flags).not.toHaveProperty('name');
    expect(copied.flags).not.toHaveProperty('destroyed');
    expect(copied.flags).not.toHaveProperty('wallBounds');
  });

  it('copies every other setting', () => {
    expect(copied.flags.pieceScale).toBe(0.5);
    expect(copied.flags.ceiling).toBe(true);
    expect(copied.flags.macroList).toHaveLength(1);
  });

  it('copies the door\'s animation and sound', () => {
    expect(copied.animation.type).toBe('scifi');
    expect(copied.animation.texture).toBe('t-scifi');
    expect(copied.doorSound).toBe('futuristicFast');
  });

  it('copies the objects instead of sharing the door\'s own', () => {
    copied.flags.macroList[0].events.push('closed');
    expect(origin.flags['slow-doors'].macroList[0].events).toHaveLength(1);
  });
});

describe('pasteDoorSettings', () => {
  let n, byId;

  beforeEach(async () => {
    SD.api.copyDoorSettings(origin);
    canvas.walls.controlled = [{ document: a }, { document: b }, { document: c }, { document: plain }];
    n = await SD.api.pasteDoorSettings();
    byId = Object.fromEntries((updates[0]?.list ?? []).map((u) => [u._id, u]));
  });

  it('pastes onto nothing and returns 0 for an empty list', async () => {
    expect(await SD.api.pasteDoorSettings([])).toBe(0);
  });

  it('writes one batch per scene, skipping a plain wall in the selection', () => {
    expect(n).toBe(3);
    expect(updates).toHaveLength(1);
    expect(updates[0].type).toBe('Wall');
    expect(updates[0].opts.slowDoorsPaste).toBe(true);
  });

  it('pastes the settings and the animation', () => {
    expect(byId.a.animation.type).toBe('scifi');
    expect(byId.a.doorSound).toBe('futuristicFast');
    expect(byId.a['flags.slow-doors.blastRadius']).toBe(7);
  });

  it('removes settings the source lacks', () => {
    expect(byId.a['flags.slow-doors.-=bars']).toBeNull();
  });

  it('keeps a typed name', () => {
    expect(byId.b['flags.slow-doors.name']).toBeUndefined();
  });

  it('gives unnamed and automatic names distinct new numbers', () => {
    expect(byId.a['flags.slow-doors.name']).toBeTruthy();
    expect(byId.c['flags.slow-doors.name']).toBeTruthy();
    expect(byId.a['flags.slow-doors.name']).not.toBe(byId.c['flags.slow-doors.name']);
  });

  it('leaves Destroyed untouched', () => {
    expect(byId.a).not.toHaveProperty(['flags.slow-doors.destroyed']);
    expect(byId.a).not.toHaveProperty(['flags.slow-doors.-=destroyed']);
  });

  it('keeps the automatic rename on a type change out of a paste', async () => {
    const pasted = mk('r', 'scifi', { enabled: true, name: 'Slide door 03' });
    pasted.parent = scene;
    pasted.update = vi.fn();
    const before = updates.length;
    env.run('updateWall', pasted, { animation: { type: 'scifi' } }, { slowDoorsPaste: true }, 'gm');
    await flush();
    expect(updates).toHaveLength(before);
    expect(pasted.update).not.toHaveBeenCalled();
    env.run('updateWall', pasted, { animation: { type: 'scifi' } }, {}, 'gm');
    expect(pasted.update).toHaveBeenCalledOnce();
  });

  it('pastes nothing for a player', async () => {
    game.user = { isGM: false, id: 'pl' };
    expect(await SD.api.pasteDoorSettings([a])).toBe(0);
  });
});
