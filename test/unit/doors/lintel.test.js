import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { doorScene, installFoundry } from '../../support/foundry.js';
import { loadSlowDoors } from '../../support/slow-doors.js';
import { lightBounds } from '../../support/wall-profile.js';

// Door Height for every type (1.32): with Penumbra, a Swing door's leaf stops light only up to Door Height,
// and the wall above the doorway (Door Height .. the wall's top) keeps stopping it, moving or open at rest.
// The wall here has no height (floor 0, top = as tall as the wall: Infinity) unless a test gives it one.
let env, SD, wallDoc, flags;
const settings = { quality: 'high' };
const penumbra = { active: true, api: { handlesMovingEdges: true } };
const flush = () => new Promise((r) => setTimeout(r, 0));
const lit = () => [...canvas.edges.values()].filter((e) => lightBounds(e));
const others = () => [...canvas.edges.entries()].filter(([id, e]) => id !== 'door1' && !lightBounds(e)).map(([, e]) => e);
const swing = (ds) => { wallDoc.ds = ds; SD.animateDoorEdges(wallDoc, ds, 1000, 1, 'swing', 1); };
const finish = async () => { for (let i = 0; i < 8; i++) env.step(100); await flush(); };

beforeAll(async () => {
  env = installFoundry({ settings, modules: [['penumbra', penumbra]] });
  ({ wallDoc, flags } = doorScene({ animation: { type: 'swing' } }));
  SD = await loadSlowDoors({ libWrapper: { isActive: () => true, register: () => true }, penumbra: 'real' });
  env.run('init');
  canvas.walls = { placeables: [{ isDoor: true, id: 'door1', document: wallDoc }], get: (id) => (id === 'door1' ? { document: wallDoc } : null) };
  canvas.scene = Object.assign(wallDoc.parent, { levels: [], grid: { distance: 5 } });
  canvas.dimensions = { size: 100, distance: 5, distancePixels: 20 };
});

beforeEach(async () => {
  SD.api.resetAllAnimations();
  await flush();
  settings.quality = 'high';
  penumbra.active = true;
  flags.doorHeight = 8;
  wallDoc.ds = 0;
  SD.restoreDoorPanels();
});

describe('a swing door with Door Height 8, moving', () => {
  beforeEach(() => { swing(1); env.step(500); });

  it('stops light with the doorway\'s wall above Door Height', () => {
    const lintel = lit().filter((e) => lightBounds(e).bottom === 8);
    expect(lintel).toHaveLength(1);
    expect(lintel[0].a.x).toBe(0);
    expect(lintel[0].b.x).toBe(200);
  });

  it('stops light up to Door Height with a light-only copy of the leaf', () => {
    expect(lit().filter((e) => lightBounds(e).bottom === 0 && lightBounds(e).top === 8).length).toBeGreaterThanOrEqual(1);
  });

  it('lets light past the leaf itself (its copy stops it)', () => {
    expect(others().length).toBeGreaterThanOrEqual(1);
    for (const e of others()) expect(e.light).toBe(0);
  });

  it('still blocks sight with the leaf', () => {
    expect(others().some((e) => e.sight === 20)).toBe(true);
  });
});

it('stops light with the wall above the doorway while open at rest', async () => {
  swing(1);
  env.step(500);
  await finish();
  SD.restoreDoorPanels();
  expect(lit().some((e) => lightBounds(e).bottom === 8)).toBe(true);
});

it('places nothing above a doorway as tall as the wall', () => {
  globalThis.WALL_BOUNDS = { door1: { bottom: 0, top: 40 } };
  try {
    flags.doorHeight = 40;
    wallDoc.ds = 1;
    SD.restoreDoorPanels();
    swing(0);
    env.step(500);
    expect(lit().filter((e) => lightBounds(e).bottom >= 40)).toEqual([]);
    expect(lit().some((e) => lightBounds(e).top === 40)).toBe(true);
  } finally {
    delete globalThis.WALL_BOUNDS;
  }
});

it('places no light edges with heights at Low quality', () => {
  settings.quality = 'low';
  swing(1);
  env.step(500);
  expect(lit()).toEqual([]);
});

it('places no light edges with heights without Penumbra', () => {
  penumbra.active = false;
  wallDoc.ds = 1;
  SD.restoreDoorPanels();
  swing(0);
  env.step(500);
  expect(lit()).toEqual([]);
});
