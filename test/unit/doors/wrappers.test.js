import { beforeAll, describe, expect, it } from 'vitest';
import { installFoundry } from '../../support/foundry.js';
import { loadSlowDoors } from '../../support/slow-doors.js';

// libWrapper unregisters a WRAPPER that returns without calling the wrapped
// function, so one that can answer early must be MIXED. Regression for 1.32.1
// (_testEdgeInclusion was WRAPPER and skipped).
const registered = [];
let SD;

beforeAll(async () => {
  const env = installFoundry({ user: { id: 'me', isGM: true } });
  SD = await loadSlowDoors({
    libWrapper: {
      isActive: () => true,
      register: (id, target, fn, type) => { registered.push({ target, fn, type }); return true; },
    },
  });
  env.run('init');
});

describe('libWrapper registrations', () => {
  it('registers at least three wrappers', () => {
    expect(registered.length).toBeGreaterThanOrEqual(3);
  });

  it('registers _testEdgeInclusion as MIXED', () => {
    expect(registered.find((r) => r.target.endsWith('_testEdgeInclusion'))?.type).toBe('MIXED');
  });

  // Each probe is an edge that makes our wrappers answer early.
  const probes = () => [
    ['a light-only edge', { [SD.LIGHT_TAG]: true }],
    ['a reveal edge, side 1', { [SD.REVEAL_TAG]: { ax: 0, ay: 0, bx: 100, by: 0, side: 1 } }],
    ['a reveal edge, side -1', { [SD.REVEAL_TAG]: { ax: 0, ay: 0, bx: 100, by: 0, side: -1 } }],
  ];

  it('every WRAPPER calls through, whatever the edge', () => {
    const wrappers = registered.filter((r) => r.type === 'WRAPPER');
    expect(wrappers.length).toBeGreaterThan(0);
    const skipped = [];
    for (const { target, fn } of wrappers) {
      for (const [name, edge] of probes()) {
        let called = false;
        try {
          fn.call({ origin: { x: 50, y: -50 }, wall: null }, () => { called = true; return true; }, edge);
        } catch {
          called = true; // a throw is not a skipped call
        }
        if (!called) skipped.push(`${target} with ${name}`);
      }
    }
    expect(skipped).toEqual([]);
  });
});
