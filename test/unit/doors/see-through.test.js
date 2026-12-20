import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { doorScene, installFoundry } from '../../support/foundry.js';
import { loadSlowDoors } from '../../support/slow-doors.js';

// 1.47.32: Slow Doors has no See-through tick: a door is see-through only
// while Wall Murals says its mural lets light through (tintsLight), and which
// parts while barred, Murals says too (glassParts: "bars" | "gaps"). No light
// filter anywhere (1.47.29). slowDoors.edgesChanged still fires.
let env, SD, wallDoc, flags;
const murals = { tints: false, parts: undefined };
const wallMurals = {
  isActive: () => true,
  hasMural: () => murals.tints,
  tintsLight: () => murals.tints,
  drawsDoorSight: () => false,
  glassParts: () => (murals.parts === 'gaps' ? 'gaps' : 'bars'),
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
  SD = await loadSlowDoors({ libWrapper: { isActive: () => true, register: () => true }, penumbra: 'real', wallMurals });
  env.run('init');
  canvas.walls = { placeables: [{ isDoor: true, id: 'door1', document: wallDoc }], get: (id) => (id === 'door1' ? { document: wallDoc } : null) };
  canvas.scene = Object.assign(wallDoc.parent, { levels: [], grid: { distance: 5 } });
  canvas.dimensions = { size: 100, distance: 5, distancePixels: 20 };
});

beforeEach(async () => {
  SD.api.resetAllAnimations();
  await flush();
  Object.assign(murals, { tints: false, parts: undefined });
  delete flags.bars;
  wallDoc.ds = 0;
  SD.restoreDoorPanels();
  Hooks.callAll.mockClear();
});

describe('a swing door opening with the old glass tick and no Murals', () => {
  beforeEach(() => {
    wallDoc.ds = 1;
    SD.animateDoorEdges(wallDoc, 1, 1000, 1, 'swing', 1);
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

  it('fires slowDoors.edgesChanged for the door', async () => {
    await flush();
    const changed = Hooks.callAll.mock.calls.filter(([n]) => n === 'slowDoors.edgesChanged').map(([, doc]) => doc);
    expect(changed.length).toBeGreaterThanOrEqual(1);
    for (const doc of changed) expect(doc).toBe(wallDoc);
  });
});

describe('a barred door, shut', () => {
  beforeEach(() => { flags.bars = 3; });

  it('keeps the bars solid without Murals, whatever the old flags say', () => {
    SD.restoreDoorPanels();
    expect(bars()).toHaveLength(3);
    for (const e of bars()) expect(e.sight).toBe(20);
  });

  it('makes the bars see-through for Murals\' glass with parts Bars (the default)', () => {
    murals.tints = true;
    SD.restoreDoorPanels();
    expect(bars()).toHaveLength(3);
    for (const e of bars()) expect(e).toMatchObject({ sight: 0, light: 0 });
  });

  it('keeps the bars solid for Murals\' glass with parts Gaps, as the wall says, and places nothing in the gaps', () => {
    Object.assign(murals, { tints: true, parts: 'gaps' });
    SD.restoreDoorPanels();
    expect(bars()).toHaveLength(3);
    for (const e of bars()) expect(e).toMatchObject({ sight: 20, light: 20 });
    expect([...canvas.edges.keys()].filter((id) => /-pane\d/.test(id))).toEqual([]);
    noLightFilter();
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
