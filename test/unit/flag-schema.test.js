import { describe, expect, it } from 'vitest';
import { DOOR_EVENTS, FLAG_SCHEMA, legacyMacroList, parserFor } from '../../scripts/core/flag-schema.js';

const read = (key, raw) => parserFor(FLAG_SCHEMA[key])(raw);
const entries = Object.entries(FLAG_SCHEMA);
const numbers = entries.filter(([, entry]) => entry.kind === 'number');

describe('the flag schema', () => {
  it('declares 39 keys in 7 kinds', () => {
    expect(entries).toHaveLength(39);
    expect([...new Set(entries.map(([, entry]) => entry.kind))].sort()).toEqual(['any', 'bool', 'choice', 'level', 'macros', 'number', 'text']);
  });

  it('gives every entry a parser', () => {
    for (const [, entry] of entries) expect(parserFor(entry)).toBeTypeOf('function');
  });

  it('refuses a kind or a number rule it does not know', () => {
    expect(() => parserFor({ kind: 'colour' })).toThrow(/No flag kind/);
    expect(() => parserFor({ kind: 'number', accepts: 'even' })).toThrow(/No number rule/);
  });

  it('keeps each number default within its limits', () => {
    for (const [key, { min = -Infinity, max = Infinity, default: fallback }] of numbers) {
      expect(min, key).toBeLessThan(max);
      if (fallback !== null) expect(fallback >= min && fallback <= max, key).toBe(true);
    }
  });

  it('cannot be changed', () => {
    expect(() => { FLAG_SCHEMA.wings.max = 9; }).toThrow(TypeError);
    expect(() => { FLAG_SCHEMA.macros.default.opening = 'Trap'; }).toThrow(TypeError);
    expect(() => { FLAG_SCHEMA.spray.options.push('up'); }).toThrow(TypeError);
  });
});

describe('a number flag', () => {
  it('reads its default when unset', () => {
    for (const [key, entry] of numbers) {
      expect(read(key, undefined), key).toBe(entry.default);
      expect(read(key, null), key).toBe(entry.default);
    }
  });

  it('keeps a value at either limit and holds a value beyond one at the limit', () => {
    for (const [key, { min, max, accepts }] of numbers) {
      if (max !== undefined) {
        expect(read(key, max), key).toBe(max);
        expect(read(key, max + 1), key).toBe(max);
      }
      if (min === undefined || accepts === 'positive') continue;
      if (min !== 0 || accepts !== 'nonzero') expect(read(key, min), key).toBe(min);
      expect(read(key, min - 1), key).toBe(min);
    }
  });

  it('rounds a whole-number flag before it applies the limits', () => {
    expect(read('bars', 2.5)).toBe(3);
    expect(read('wings', 6.4)).toBe(6);
    expect(read('echo', '3.2')).toBe(3);
    expect(read('fragmentSeed', -0.4)).toBe(0);
    expect(read('blastRadius', 2.5)).toBe(2.5);
  });

  it('nonzero: zero, a blank and a word read as the default', () => {
    for (const raw of [0, '', 'abc', false]) {
      expect(read('wings', raw)).toBe(4);
      expect(read('barRatio', raw)).toBe(0.5);
      expect(read('airlockArc', raw)).toBe(90);
    }
  });

  it('orZero: a word reads as 0 and only an unset flag reads as the default', () => {
    expect(read('revealDistance', 'abc')).toBe(0);
    expect(read('revealDistance', '')).toBe(0);
    expect(read('revealDistance', 0)).toBe(0);
    expect(read('revealDistance', undefined)).toBe(60);
  });

  it('finite: a word reads as the default and a blank as 0', () => {
    expect(read('echo', 'abc')).toBeNull();
    expect(read('echo', Infinity)).toBeNull();
    expect(read('echo', '')).toBe(0);
    expect(read('overheadOpacity', 'abc')).toBe(0.25);
    expect(read('overheadOpacity', 0)).toBe(0);
  });

  it('filled: a blank reads as the default too', () => {
    expect(read('pieceScale', '')).toBeNull();
    expect(read('fragmentDensity', '')).toBe(1);
    expect(read('fragmentDensity', 0)).toBe(0.25);
    expect(read('fragmentLift', '1.5')).toBe(1.5);
  });

  it('positive: zero and below read as the default', () => {
    expect(read('doorHeight', 0)).toBeNull();
    expect(read('doorHeight', -3)).toBeNull();
    expect(read('doorHeight', 12)).toBe(12);
    expect(read('doorHeight', 55)).toBe(40);
  });
});

describe('the other kinds', () => {
  it('bool: a boolean, else the default', () => {
    expect([true, false, undefined, 1, 'true'].map(raw => read('destroyed', raw))).toEqual([true, false, false, false, false]);
    expect([true, false, undefined, 0, 'false'].map(raw => read('barsSolid', raw))).toEqual([true, false, true, true, true]);
    expect([true, false, undefined, 1].map(raw => read('passThrough', raw))).toEqual([true, false, null, null]);
  });

  it('any: the stored value, else the default', () => {
    expect([undefined, null, false, 0, 'no'].map(raw => read('lockout', raw))).toEqual([true, true, false, 0, 'no']);
    expect(read('macros', undefined)).toEqual({});
    expect(read('doorTypeBefore', 'iris')).toBe('iris');
  });

  it('choice: one of its options, else null', () => {
    expect(['slice', 'Slice', '', undefined].map(raw => read('graphic', raw))).toEqual(['slice', null, null, null]);
    expect(['spiral', 'up'].map(raw => read('spray', raw))).toEqual(['spiral', null]);
  });

  it('text: trimmed, else null', () => {
    expect(['  Vault ', '   ', '', 7, undefined].map(raw => read('name', raw))).toEqual(['Vault', null, null, null, null]);
  });

  it('level: a finite number, with 99999 and beyond as far as the wall goes', () => {
    expect([12, '-3.5', 99999, -100000, '', 'abc', undefined].map(raw => read('doorTop', raw)))
      .toEqual([12, -3.5, Infinity, -Infinity, null, null, null]);
  });

  it('macros: entries with a text macro and known events in their own order, else null', () => {
    expect(read('macroList', [{ macro: 'Trap', events: ['closed', 'opening', 'sneeze'] }, null, { macro: 7 }]))
      .toEqual([{ macro: 'Trap', events: ['opening', 'closed'] }, { macro: '', events: [] }]);
    expect(read('macroList', { opening: 'Trap' })).toBeNull();
  });
});

describe('the legacy macros flag', () => {
  it('gives one entry per macro, with its events merged', () => {
    expect(legacyMacroList({ opening: 'Trap', closed: 'Trap', opened: 'Creak', blast: 7, sneeze: 'No' }))
      .toEqual([{ macro: 'Trap', events: ['opening', 'closed'] }, { macro: 'Creak', events: ['opened'] }]);
    expect(legacyMacroList(undefined)).toEqual([]);
  });

  it('knows eight events', () => {
    expect(DOOR_EVENTS).toHaveLength(8);
  });
});
