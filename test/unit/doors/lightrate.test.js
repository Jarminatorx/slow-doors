import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { installFoundry } from '../../support/foundry.js';
import { loadSlowDoors } from '../../support/slow-doors.js';

let env, movingDoorRefresh, penumbraCompat;
const penumbra = { active: true, api: {} };
const calls = [];

beforeAll(async () => {
  env = installFoundry({ settings: { quality: 'high' }, modules: [['penumbra', penumbra]] });
  canvas.perception.update = (flags) => calls.push(flags);
  ({ movingDoorRefresh } = await loadSlowDoors({ penumbra: 'real' }));
  penumbraCompat = await import('../../../compat/penumbra.js');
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
  it('are capped with an older Penumbra (no flag), while vision follows every frame', () => {
    const lit = second();
    expect(calls.every((c) => c.initializeVision)).toBe(true);
    expect(lit).toBeGreaterThanOrEqual(11);
    expect(lit).toBeLessThanOrEqual(14);
  });

  it('follow every frame with Penumbra 0.11 (flag set later, read live)', () => {
    second();
    penumbra.api.handlesMovingEdges = true;
    expect(second()).toBe(60);
  });

  it('are capped again with the flag false', () => {
    penumbra.api.handlesMovingEdges = false;
    expect(second()).toBeLessThan(15);
  });

  it('follow every frame without Penumbra', () => {
    penumbra.active = false;
    expect(second()).toBe(60);
  });
});

describe('heightBounds', () => {
  it('has no reader without Penumbra', () => {
    penumbra.active = false;
    expect(penumbraCompat.readsHeightBounds()).toBe(false);
  });

  it('is read by Penumbra, whatever its version', () => {
    penumbra.api.handlesMovingEdges = true;
    expect(penumbraCompat.readsHeightBounds()).toBe(true);
  });
});
