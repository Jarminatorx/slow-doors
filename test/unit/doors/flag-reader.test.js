import { beforeAll, describe, expect, it } from 'vitest';
import { installFoundry } from '../../support/foundry.js';
import { loadFlags, loadSlowDoors } from '../../support/slow-doors.js';
import { FLAG_SCHEMA } from '../../../scripts/core/flag-schema.js';

const WORDS = [undefined, null, '', '   ', 'abc', '  Vault ', '7', '2.5', true, false, NaN, Infinity, -Infinity, {}, [], [3]];
const NUMBERS = [0, -0, 1, -1, 0.5, 2.5, -2.5, 9999, 99998, 99999, 100000, -99999, 1e9];
const MACROS = [
  [{ macro: 'Trap', events: ['closed', 'opening', 'sneeze'] }, null, { macro: 7 }, { macro: 'Creak', events: 'opened' }],
  { opening: 'Trap', closed: 'Trap', opened: 'Creak', blast: 7 },
];

const label = (value) => (typeof value === 'string' ? JSON.stringify(value) : Object.is(value, -0) ? '-0' : typeof value === 'object' && value ? JSON.stringify(value) : String(value));

// Unset and non-numeric values, each limit, a step beyond it and a fraction inside it, and every option of a choice.
function probes({ min, max, options = [] }) {
  const edges = [min, max].filter(Number.isFinite).flatMap(n => [n, n - 1, n + 1, n - 0.01, n + 0.01, String(n)]);
  return [...WORDS, ...NUMBERS, ...edges, ...options, ...MACROS];
}

const doorDoc = (flags, door = 1) => ({ door, getFlag: (_, key) => flags[key] });

function answers(reader) {
  const out = {};
  for (const [key, entry] of Object.entries(FLAG_SCHEMA)) {
    for (const raw of probes(entry)) out[`${key} = ${label(raw)}`] = reader(doorDoc({ [key]: raw }))[key];
  }
  for (const macros of MACROS) out[`macroList from macros = ${label(macros)}`] = reader(doorDoc({ macros })).macroList;
  out['macroList beside macros'] = reader(doorDoc({ macroList: [{ macro: 'Bell', events: ['locked'] }], macros: { opening: 'Trap' } })).macroList;
  out['enabled on a wall that is no door'] = reader(doorDoc({}, 0)).enabled;
  out['every key unset'] = reader(doorDoc({}));
  return out;
}

let flags;

beforeAll(async () => {
  const env = installFoundry({ settings: { allDoors: true } });
  await loadSlowDoors();
  env.run('init');
  flags = await loadFlags();
});

describe('the flag reader', () => {
  it('reads every key at its limits, beyond them, unset and non-numeric as it did before the schema', () => {
    const read = answers(flags.readDoorFlags);
    expect(Object.keys(read).length).toBeGreaterThan(1350);
    expect(read).toMatchSnapshot();
  });

  it("reads the schema's keys and no other", () => {
    expect(Object.keys(flags.readDoorFlags(doorDoc({}))).sort()).toEqual(Object.keys(FLAG_SCHEMA).sort());
  });

  it('reads one key past the cache as the reader reads it', () => {
    expect(flags.readFlag(doorDoc({ wings: 9 }), 'wings')).toBe(6);
    expect(flags.readFlag(doorDoc({}), 'destroyed')).toBe(false);
  });
});
