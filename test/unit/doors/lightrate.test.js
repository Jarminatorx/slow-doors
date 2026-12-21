import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { installFoundry } from '../../support/foundry.js';
import { host, loadSlowDoors } from '../../support/slow-doors.js';

let env, movingDoorRefresh, readsHeightBounds;
const penumbra = { active: true, api: {} };
const calls = [];

beforeAll(async () => {
  env = installFoundry({ settings: { quality: 'high' }, modules: [['penumbra', penumbra]] });
  canvas.perception.update = (flags) => calls.push(flags);
  await loadSlowDoors({ penumbra: 'real' });
  ({ movingDoorRefresh } = host);
  ({ readsHeightBounds } = await import('../../../scripts/host/heights.js'));
  env.clock.now = 1000;
});

beforeEach(() => {
  penumbra.active = true;
  penumbra.api = {};
});

// One second of frames at 60 Hz: how many rebuilt the lights.
function second() {
  calls.length = 0;
  for (let i = 0; i < 60; i++) { movingDoorRefresh(); env.clock.now += 16.7; }
  return calls.filter((c) => c.initializeLightSources).length;
}

describe('lights following a moving door, on High quality', () => {
  it('follow every frame with Penumbra, as vision does', () => {
    expect(second()).toBe(60);
    expect(calls.every((c) => c.initializeVision)).toBe(true);
  });

  it('follow every frame without Penumbra', () => {
    penumbra.active = false;
    expect(second()).toBe(60);
  });
});

describe('heightBounds', () => {
  it('has no reader without Penumbra', () => {
    penumbra.active = false;
    expect(readsHeightBounds()).toBe(false);
  });

  it('is read by Penumbra', () => {
    expect(readsHeightBounds()).toBe(true);
  });
});
