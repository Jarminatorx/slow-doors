import { describe, expect, it } from 'vitest';
import { storedValue } from '../../node_modules/panel-kit/lib/settings.js';
import { FLAG_SCHEMA, parserFor, STORED_FLAGS } from '../../scripts/core/flag-schema.js';

const NUMBERS = [0, 1, -1, 0.5, 2.5, 3, 7.4, 9999, 100000, -99999];
const PROBES = {
  number: ({ min, max, round, accepts }) => [...NUMBERS, ...[min, max].filter(Number.isFinite).flatMap((n) => [n, n - 1, n + 1])]
    .filter((n) => (!round || Number.isInteger(n)) && (accepts !== 'positive' || n > 0)),
  boolean: () => [true, false],
  choice: ({ options }) => [...options, 'sneeze'],
  string: () => ['Vault', 'mine.webp'],
};
const BLANKS = [undefined, null];
// The Heights section stores these two: an end of the slider stands for no limit.
const HEIGHTS = ['doorTop', 'doorBottom'];

describe("the wall window's settings", () => {
  it('name every flag of the reader and no other', () => {
    expect(Object.keys(STORED_FLAGS)).toEqual(Object.keys(FLAG_SCHEMA));
  });

  it.each(Object.keys(FLAG_SCHEMA).filter((key) => PROBES[STORED_FLAGS[key].kind] && !HEIGHTS.includes(key)))('take %s as the reader reads it', (key) => {
    const entry = FLAG_SCHEMA[key], stored = STORED_FLAGS[key], read = parserFor(entry);
    const values = [...PROBES[stored.kind](entry), ...BLANKS];
    const answers = (of) => Object.fromEntries(values.map((value) => [String(value), of(value) ?? null]));
    expect(answers((value) => storedValue(stored, value))).toEqual(answers(read));
  });
});
