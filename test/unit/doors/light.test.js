import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { doorScene, installFoundry } from '../../support/foundry.js';
import { asPolygon } from '../../support/geometry.js';

import { features, host, loadSlowDoors } from '../../support/slow-doors.js';
import { lightBounds } from '../../support/wall-profile.js';

let env, wallDoc, flags;
const settings = { quality: 'high' };
const penumbra = { active: true, api: {} };
const flush = () => new Promise((r) => setTimeout(r, 0));
const lights = () => [...canvas.edges.values()].filter((e) => e.slowDoorsLight);
const blockers = (type, openness) => host.lightBlockers(host.doorView(wallDoc, { coords: [0, 0, 200, 0], animation: { animType: type } }), openness);

beforeAll(async () => {
  env = installFoundry({ settings, modules: [['penumbra', penumbra]] });
  ({ wallDoc, flags } = doorScene());
  await loadSlowDoors({ penumbra: 'real' });
  env.run('init');
  canvas.walls = { placeables: [{ isDoor: true, id: 'door1', document: wallDoc }], get: (id) => (id === 'door1' ? { document: wallDoc } : null) };
  canvas.scene = Object.assign(wallDoc.parent, { levels: [], grid: { distance: 5 } });
  canvas.dimensions = { size: 100, distance: 5, distancePixels: 20 };
});

const animate = (type, ds) => {
  wallDoc.animation.type = type;
  wallDoc.ds = ds;
  features.animateDoorEdges(wallDoc, ds);
};
const finish = async () => { for (let i = 0; i < 12; i++) env.step(100); await flush(); };

beforeEach(async () => {
  features.api.resetAllAnimations();
  wallDoc.ds = 0;
  host.restoreDoorPanels();
  await flush();
  settings.quality = 'high';
  penumbra.active = true;
  delete flags.doorHeight;
});

describe('ascend', () => {
  it('half open: one light-only blocker from half of 8 ft up, never in Foundry\'s sweep', () => {
    animate('ascend', 1);
    env.step(500);
    const L = lights();
    expect(L).toHaveLength(1);
    expect(lightBounds(L[0]).bottom).toBeCloseTo(4, 2);
    expect(lightBounds(L[0]).top).toBe(Infinity);
    expect(L[0]).toMatchObject({ light: 20, sight: 0, move: 0, sound: 0 });
    expect(host.revealEdgeInclusion.call(asPolygon({ origin: { x: 0, y: 50 } }), () => true, L[0])).toBe(false);
  });

  it('open: the wall above the doorway still blocks, from 8 ft', async () => {
    animate('ascend', 1);
    await finish();
    const L = lights();
    expect(L).toHaveLength(1);
    expect(lightBounds(L[0]).bottom).toBe(8);
  });

  it('closed: no light blockers (the door\'s own Edge blocks)', async () => {
    animate('ascend', 1);
    await finish();
    animate('ascend', 0);
    await finish();
    expect(lights()).toHaveLength(0);
  });
});

it('descend half open: the sinking door blocks up to 4 ft, and the wall above the doorway from 8 ft', () => {
  animate('descend', 1);
  env.step(500);
  const L = lights().map((e) => lightBounds(e)).sort((a, b) => a.bottom - b.bottom);
  expect(L).toHaveLength(2);
  expect(L[0].bottom).toBe(0);
  expect(L[0].top).toBeCloseTo(4, 2);
  expect(L[1].bottom).toBe(8);
});

it('garage early: the solid leaf leaves light to the blocker', () => {
  animate('garage', 1);
  env.step(100);
  const leaf = [...canvas.edges.values()].find((e) => e.id?.includes('leafA'));
  expect(lights()).toHaveLength(1);
  expect(leaf?.light ?? 0).toBe(0);
});

describe('iris', () => {
  it('half open: full strips at the sides, a hole in the middle', () => {
    const half = blockers('iris', 0.5);
    expect(half.some((p) => p.bottom === 0 && p.top === Infinity)).toBe(true);
    expect(half.some((p) => p.top < 4)).toBe(true);
    expect(half.some((p) => p.bottom > 4 && p.bottom <= 8)).toBe(true);
  });

  it('open: one merged blocker above the doorway', () => {
    const full = blockers('iris', 1);
    expect(full).toHaveLength(1);
    expect(full[0].bottom).toBe(8);
    expect(full[0].segment[0]).toBe(0);
    expect(full[0].segment[2]).toBe(200);
  });

  it('nearly closed still blocks', () => {
    expect(blockers('iris', 0.01).length).toBeGreaterThanOrEqual(1);
  });
});

it('uses the Door Height flag', () => {
  flags.doorHeight = 7;
  expect(blockers('ascend', 1)[0].bottom).toBe(7);
});

it('places no light blockers without Penumbra', () => {
  penumbra.active = false;
  animate('ascend', 1);
  env.step(500);
  expect(lights()).toHaveLength(0);
});

it('places no light blockers at Low quality', () => {
  settings.quality = 'low';
  animate('ascend', 1);
  env.step(500);
  expect(lights()).toHaveLength(0);
});

it('places light blockers at Medium quality', () => {
  settings.quality = 'medium';
  animate('ascend', 1);
  env.step(500);
  expect(lights().length).toBeGreaterThan(0);
});
