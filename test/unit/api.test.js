import { beforeAll, describe, expect, it } from 'vitest';
import { installFoundry } from '../support/foundry.js';
import { loadSlowDoors } from '../support/slow-doors.js';

const DIAGNOSTICS = [
  'activeAnimations', 'canSeeThrough', 'doorLightBlockers', 'forceVisibilityRefresh', 'getWallBounds', 'reapplyEdges', 'refreshOptions',
  'setRefreshOption', 'syntheticEdges', 'wallState',
];

let api;

beforeAll(async () => {
  const env = installFoundry();
  await loadSlowDoors();
  env.run('init');
  ({ api } = game.modules.get('slow-doors'));
});

describe('api.debug', () => {
  it('holds the diagnostics', () => {
    expect(Object.keys(api.debug).sort()).toEqual(DIAGNOSTICS);
  });

  it('answers under the old names too', () => {
    for (const name of DIAGNOSTICS) expect(api[name]).toBe(api.debug[name]);
  });
});
