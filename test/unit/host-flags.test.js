import { beforeAll, describe, expect, it, vi } from 'vitest';
import { installFoundry } from '../support/foundry.js';
import { loadFlags } from '../support/slow-doors.js';

let flags;

const wall = (stored = {}, parent = {}) => ({
  id: 'w1', parent, flags: { 'slow-doors': stored },
  update: vi.fn(async () => {}),
  canUserModify: vi.fn(() => true),
});

beforeAll(async () => {
  installFoundry();
  foundry.utils = { expandObject: (data) => {
    const out = {};
    for (const [path, value] of Object.entries(data)) {
      const parts = path.split('.');
      parts.slice(0, -1).reduce((at, part) => (at[part] ??= {}), out)[parts.at(-1)] = value;
    }
    return out;
  } };
  flags = await loadFlags();
});

describe('a flag as a form field and in a change', () => {
  it('names the field and reads the flag back from it', () => {
    expect(flags.fieldOfFlag('bars')).toBe('flags.slow-doors.bars');
    expect(flags.flagOfField('flags.slow-doors.bars')).toBe('bars');
    for (const name of ['flags.other.bars', 'door', '', null, undefined]) expect(flags.flagOfField(name)).toBeNull();
  });

  it('answers the changed flags, none when the change has none', () => {
    expect(flags.changedFlags({ flags: { 'slow-doors': { name: 'Vault' } } })).toEqual({ name: 'Vault' });
    expect(flags.changedFlags({ ds: 1 })).toEqual({});
  });
});

describe('writeFlags', () => {
  it('writes each flag under the module in one update', async () => {
    const doc = wall();
    await flags.writeFlags(doc, { bars: 3, name: 'Vault' });
    expect(doc.update.mock.calls).toEqual([[{ 'flags.slow-doors.bars': 3, 'flags.slow-doors.name': 'Vault' }]]);
  });

  it('deletes a flag given REMOVE and stores null as null', async () => {
    const doc = wall();
    await flags.writeFlags(doc, { bars: flags.REMOVE, echo: null });
    expect(doc.update.mock.calls[0][0]).toEqual({ 'flags.slow-doors.-=bars': null, 'flags.slow-doors.echo': null });
  });

  it("passes the update's options and writes other fields of the wall with the flags", async () => {
    const doc = wall();
    await flags.writeFlags(doc, { name: 'Iris door 02' }, { render: false }, { 'animation.texture': 'iris.webp' });
    expect(doc.update.mock.calls).toEqual([[{ 'animation.texture': 'iris.webp', 'flags.slow-doors.name': 'Iris door 02' }, { render: false }]]);
  });

  it('sends no update with nothing to write', () => {
    const doc = wall();
    expect(flags.writeFlags(doc, {}, { render: false }, {})).toBeUndefined();
    expect(doc.update).not.toHaveBeenCalled();
  });
});

describe('writeFlagsOfMany', () => {
  it('sends one update per scene, each wall by its id', async () => {
    const scene = (name) => ({ name, updateEmbeddedDocuments: vi.fn(async () => {}) });
    const first = scene('first'), second = scene('second');
    const a = { ...wall({}, first), id: 'a' }, b = { ...wall({}, second), id: 'b' }, c = { ...wall({}, first), id: 'c' };
    await flags.writeFlagsOfMany([
      { doc: a, changes: { bars: 2 }, fields: { doorSound: 'creak' } },
      { doc: b, changes: { bars: flags.REMOVE } },
      { doc: c, changes: {} },
    ], { slowDoorsPaste: true });
    expect(first.updateEmbeddedDocuments.mock.calls).toEqual([['Wall', [
      { _id: 'a', doorSound: 'creak', 'flags.slow-doors.bars': 2 },
      { _id: 'c' },
    ], { slowDoorsPaste: true }]]);
    expect(second.updateEmbeddedDocuments.mock.calls).toEqual([['Wall', [{ _id: 'b', 'flags.slow-doors.-=bars': null }], { slowDoorsPaste: true }]]);
  });
});

describe('mayWriteFlags', () => {
  it('asks Foundry with the change itself, expanded', () => {
    const doc = wall();
    expect(flags.mayWriteFlags(doc, { barsSolid: false })).toBe(true);
    expect(doc.canUserModify).toHaveBeenCalledWith(game.user, 'update', { _id: 'w1', flags: { 'slow-doors': { barsSolid: false } } });
  });

  it('answers no unless Foundry answers yes, and falls back to the GM when the question throws', () => {
    expect(flags.mayWriteFlags({ ...wall(), canUserModify: () => undefined }, { barsSolid: true })).toBe(false);
    const broken = { ...wall(), canUserModify: () => { throw new Error('no'); } };
    expect(flags.mayWriteFlags(broken, { barsSolid: true })).toBe(false);
    game.user.isGM = true;
    expect(flags.mayWriteFlags(broken, { barsSolid: true })).toBe(true);
    game.user.isGM = false;
  });
});

describe('solidChanges', () => {
  it('takes booleans only and names the flag each one sets', () => {
    expect(flags.solidChanges({ bars: false, ring: true })).toEqual({ fragmentRing: true, barsSolid: false });
    expect(flags.solidChanges({ bars: 'no', ring: 1 })).toBeNull();
    expect(flags.solidChanges({ bars: true, destroyed: true })).toEqual({ barsSolid: true });
  });
});

describe('stored flags', () => {
  it('gives every flag on the wall as stored, and an empty object for a wall with none', () => {
    expect(flags.storedFlags(wall({ wings: 9, glass: true }))).toEqual({ wings: 9, glass: true });
    expect(flags.storedFlags({ flags: {} })).toEqual({});
  });

  it("tells a change to the module's flags from any other change", () => {
    expect(flags.changesFlags({ flags: { 'slow-doors': { bars: 1 } } })).toBe(true);
    expect(flags.changesFlags({ flags: { 'wall-profile': {} } })).toBe(false);
    expect(flags.changesFlags({ ds: 1 })).toBe(false);
  });
});

describe('a door never ticked', () => {
  it("follows the world's setting, on a door only", () => {
    const doc = (door, enabled) => ({ door, getFlag: () => enabled });
    expect(flags.slowDoorOn(doc(1))).toBe(true);
    expect(flags.slowDoorOn(doc(0))).toBe(false);
    flags.setEveryDoor(false);
    expect(flags.slowDoorOn(doc(1))).toBe(false);
    expect(flags.slowDoorOn(doc(1, true))).toBe(true);
    expect(flags.slowDoorOn(null)).toBe(false);
    flags.setEveryDoor(true);
  });
});
