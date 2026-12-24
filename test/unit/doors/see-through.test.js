import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { doorScene, installFoundry } from '../../support/foundry.js';
import { features, host, loadSlowDoors } from '../../support/slow-doors.js';

// 1.47.32: Slow Doors has no See-through tick: a door is see-through only
// while Wall Murals says its mural lets light through (tintsLight). No light
// filter anywhere (1.47.29). Wall Profile still hears of the door's own Edge.
let env, wallDoc, flags;
const murals = { tints: false };
const wallMurals = {
  isActive: () => true,
  hasMural: () => murals.tints,
  tintsLight: () => murals.tints,
  drawsDoorSight: () => false,
  touchesMural: () => false,
  doorSightCover: () => null,
};
const flush = () => new Promise((r) => setTimeout(r, 0));
const bars = () => [...canvas.edges.values()].filter((e) => /-bar\d/.test(e.id));
const noLightFilter = () => expect([...canvas.edges.values()].filter((e) => 'lightFilter' in e)).toEqual([]);

beforeAll(async () => {
  env = installFoundry({ settings: { quality: 'high' }, modules: [['penumbra', { active: false }]] });
  // Old flags: ignored now.
  ({ wallDoc, flags } = doorScene({ animation: { type: 'swing' }, flags: { glass: true, glassBars: 'gaps', glassColor: '#ff0000' } }));
  await loadSlowDoors({ penumbra: 'real', wallMurals });
  env.run('init');
  canvas.walls = { placeables: [{ isDoor: true, id: 'door1', document: wallDoc }], get: (id) => (id === 'door1' ? { document: wallDoc } : null) };
  canvas.scene = Object.assign(wallDoc.parent, { levels: [], grid: { distance: 5 } });
  canvas.dimensions = { size: 100, distance: 5, distancePixels: 20 };
});

beforeEach(async () => {
  features.api.resetAllAnimations();
  await flush();
  murals.tints = false;
  delete flags.bars;
  wallDoc.ds = 0;
  host.restoreDoorPanels();
  Hooks.callAll.mockClear();
});

describe('a swing door opening with the old glass tick and no Murals', () => {
  beforeEach(() => {
    wallDoc.ds = 1;
    features.animateDoorEdges(wallDoc, 1);
    env.step(300);
  });

  it('blocks sight with the moving door (the tick is gone)', () => {
    const placed = [...canvas.edges.entries()].filter(([id]) => id !== 'door1' && !/lintel/.test(id)).map(([, e]) => e);
    expect(placed.length).toBeGreaterThan(0);
    for (const e of placed) expect(e).toMatchObject({ sight: 20, move: 20 });
  });

  it('puts no light filter on any edge', () => {
    noLightFilter();
  });

  it('tells Wall Profile that the door\'s edges changed', async () => {
    await flush();
    const changed = Hooks.callAll.mock.calls.filter(([n]) => n === 'wallProfile.edgesChanged');
    expect(changed.length).toBeGreaterThanOrEqual(1);
  });
});

describe('a barred door, shut', () => {
  beforeEach(() => { flags.bars = 3; });

  it('keeps the bars solid without Murals, whatever the old flags say', () => {
    host.restoreDoorPanels();
    expect(bars()).toHaveLength(3);
    for (const e of bars()) expect(e.sight).toBe(20);
  });

  it('keeps the bars solid under Murals\' glass', () => {
    murals.tints = true;
    host.restoreDoorPanels();
    expect(bars()).toHaveLength(3);
    for (const e of bars()) expect(e).toMatchObject({ sight: 20, light: 20 });
  });

  it('tells Murals where the bars stand', () => {
    host.restoreDoorPanels();
    const segments = bars().map(({ a, b }) => [a.x, a.y, b.x, b.y]);
    expect(features.api.doorPieces('door1').bars).toEqual(segments.map((segment) => ({ segment })));
  });
});

describe('a shut door without bars', () => {
  const removeBars = () => env.run('updateWall', wallDoc, { flags: { 'slow-doors': { bars: 0 } } }, {}, 'me');

  it('lets sight through its own edge and stops movement under Murals\' glass', () => {
    murals.tints = true;
    removeBars();
    expect(canvas.edges.get('door1')).toMatchObject({ sight: 0, move: 20 });
  });

  it('blocks sight again once Murals\' glass is gone', () => {
    murals.tints = true;
    removeBars();
    murals.tints = false;
    env.run('updateWall', wallDoc, { flags: { 'slow-doors': { name: 'x' } } }, {}, 'me');
    expect(canvas.edges.get('door1').sight).toBe(20);
  });
});
