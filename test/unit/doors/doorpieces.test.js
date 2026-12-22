import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { animatedDoor, listDoor, play } from '../../support/animation.js';
import { features, host } from '../../support/slow-doors.js';

let env, wallDoc, flags, reset;

beforeAll(async () => {
  ({ env, wallDoc, flags, reset } = await animatedDoor({
    settings: { quality: 'high' }, modules: [['penumbra', { active: true }]], penumbra: 'real',
  }));
  listDoor(wallDoc);
  game.modules.get('penumbra').active = false;
});

const dp = () => features.api.doorPieces(wallDoc);
const animate = (type, open) => { wallDoc.ds = open; wallDoc.animation.type = type; features.animateDoorEdges(wallDoc, open); };
const mapped = (pieces) => pieces.filter((p) => !Array.isArray(p.u));

describe('api.doorPieces with nothing placed yet (louvres)', () => {
  beforeEach(() => reset());

  it('gives the closed doorway at rest, the whole picture (1.47.42)', () => {
    const r = dp();
    expect(r).toMatchObject({ live: false, state: 'closed' });
    expect(r.pieces).toHaveLength(1);
    expect(r.pieces[0].u).toEqual([0, 1]);
  });

  it('gives null for a wall that is not a door', () => {
    expect(features.api.doorPieces({ door: 0, c: [0, 0, 1, 1] })).toBeNull();
  });

  it('gives the Auto doorway at rest, 0–8', () => {
    expect(dp().doorway).toMatchObject({ bottom: 0, top: 8 });
  });

  describe('with Door Bottom and Door Top set', () => {
    it('follows them in the doorway', () => {
      flags.doorBottom = 2;
      flags.doorTop = 9;
      expect(dp().doorway).toMatchObject({ bottom: 2, top: 9 });
    });

    it('gives Infinity for Door Top full on a wall with no top', () => {
      flags.doorTop = 99999;
      expect(dp().doorway.top).toBe(Infinity);
    });
  });
});

describe('a double swing door', () => {
  let moving, open;

  beforeAll(async () => {
    reset({ animation: { type: 'swing', double: true } });
    animate('swing', 1);
    env.step(400);
    moving = dp();
    await play(env, 10);
    open = dp();
  });

  it('reports itself moving, part open', () => {
    expect(moving.state).toBe('moving');
    expect(moving.open).toBeGreaterThan(0);
    expect(moving.open).toBeLessThan(1);
  });

  it('maps its moving pieces', () => {
    expect(moving.pieces.length).toBeGreaterThanOrEqual(1);
    expect(mapped(moving.pieces)).toEqual([]);
    expect(moving.pieces.filter((p) => p.segment.length !== 4)).toEqual([]);
  });

  it('gives the doorway while moving', () => {
    expect(moving.doorway?.top).toBe(8);
  });

  it('still casts with its swung leaves when open', () => {
    expect(open).toMatchObject({ state: 'open', live: true });
    expect(open.pieces).toHaveLength(2);
    expect(mapped(open.pieces)).toEqual([]);
  });

  it('stands the leaf at right angles to the wall', () => {
    const [x1, y1, x2, y2] = open.pieces[0].segment;
    expect(Math.abs(x2 - x1)).toBeLessThan(1e-6);
    expect(Math.abs(y2 - y1)).toBeGreaterThan(50);
  });

  it("keeps a placed panel live after Slow Doors stops running the door, until it's rebuilt", () => {
    flags.enabled = false;
    const r = dp();
    features.api.reapplyEdges?.();
    flags.enabled = true;
    expect(r.live).toBe(true);
  });
});

describe('louvres closing (1.47.42)', () => {
  let r;

  beforeAll(async () => {
    reset({ animation: { type: 'swing', double: true } });
    animate('swing', 1);
    await play(env, 11);
    wallDoc.animation.type = 'louvres';
    wallDoc.animation.double = false;
    animate('louvres', 0);
    env.step(400);
    r = dp();
    await play(env, 10);
  });

  it('gives each slat its slice', () => {
    expect(r.pieces.length).toBeGreaterThan(0);
    expect(r.pieces.filter((p) => !Array.isArray(p.u) || !(p.u[1] > p.u[0]))).toEqual([]);
  });

  it("runs the slats' slices from 0 to 1", () => {
    const us = r.pieces.map((p) => p.u).sort((a, b) => a[0] - b[0]);
    expect(Math.abs(us[0][0])).toBeLessThan(1e-9);
    expect(Math.abs(us.at(-1)[1] - 1)).toBeLessThan(1e-9);
  });

  it("gives full-height slats no bottom or top of their own (they take the doorway's)", () => {
    expect(r.pieces.filter((p) => p.bottom !== undefined)).toEqual([]);
  });
});

// 1.47.42: the other own types Murals now draws.
it.each(['curtains', 'airlock'])('gives every drawn %s piece its slice', async (type) => {
  reset({ animation: { type } });
  animate(type, 1);
  env.step(400);
  const r = dp();
  expect(r.live).toBe(true);
  expect(r.pieces.length).toBeGreaterThan(0);
  expect(mapped(r.pieces)).toEqual([]);
});

describe('sci-fi with Height Scatter', () => {
  let r;

  beforeAll(async () => {
    reset({ animation: { type: 'scifi' }, flags: { fragmentLift: 1 } });
    animate('scifi', 1);
    await play(env, 12);
    r = dp();
  });

  it('gives every fragment its slice', () => {
    expect(r.pieces.length).toBeGreaterThan(1);
    expect(mapped(r.pieces)).toEqual([]);
  });

  it('gives each fragment its own band', () => {
    expect(r.pieces.filter((p) => !(Number.isFinite(p.bottom) && Number.isFinite(p.top) && p.top > p.bottom))).toEqual([]);
  });

  it('lifts some fragments', () => {
    expect(r.pieces.some((p) => p.bottom > 0)).toBe(true);
  });

  it('leaves fragments grown to float overhead (Piece Scale 200%) unmapped', async () => {
    flags.pieceScale = 2;
    animate('scifi', 0);
    env.step(100);
    animate('scifi', 1);
    await play(env, 12);
    const grown = dp();
    expect(grown.pieces.map((p) => p.u)).toEqual(grown.pieces.map(() => null));
  });
});

it('leaves the iris unmapped for now', () => {
  reset({ animation: { type: 'iris' } });
  animate('iris', 1);
  env.step(400);
  const r = dp();
  expect(r.pieces.map((p) => p.u)).toEqual(r.pieces.map(() => null));
});

it('gives a garage door one rising panel, like Ascend', () => {
  reset({ animation: { type: 'garage' }, flags: { doorHeight: 10 } });
  animate('garage', 1);
  env.step(500);
  const r = dp();
  expect(r.pieces).toHaveLength(1);
  const [g] = r.pieces;
  expect(g.u).toEqual([0, 1]);
  expect(g.bottom).toBeGreaterThan(0);
  expect(Math.abs(g.top - g.bottom - 10)).toBeLessThan(0.05);
});

describe('ascend', () => {
  let piece, doorway;

  beforeAll(async () => {
    reset({ animation: { type: 'ascend' }, flags: { doorHeight: 10 } });
    animate('ascend', 1);
    env.step(500);
    piece = dp().pieces[0];
    await play(env, 10);
    doorway = dp().doorway;
  });

  it('gives one piece whose heights rise', () => {
    expect(piece.u).toEqual([0, 1]);
    expect(piece.bottom).toBeGreaterThan(0);
    expect(Math.abs(piece.top - piece.bottom - 10)).toBeLessThan(0.05);
  });

  it('takes the old Door Height as the Auto doorway', () => {
    expect(doorway.top).toBe(10);
  });
});

// 1.47.29: every look is Murals'; Slow Doors keeps only what blocks.
describe('mural glass', () => {
  const murals = { active: true };
  let tints = true;

  beforeAll(() => {
    reset({ animation: { type: 'swing' }, flags: { glass: true, glassColor: '#ff0000', glassStrength: 0.5, glassFrost: 0.25 } });
    game.modules.set('penumbra-wall-murals', murals);
    murals.api = { tintsLight: (w) => w === wallDoc && tints };
    animate('swing', 0);
    env.step(300);
  });

  afterAll(() => {
    env.step(100);
    game.modules.delete('penumbra-wall-murals');
  });

  it('never puts a lightFilter of its own on an edge', () => {
    expect([...canvas.edges.values()].filter((e) => 'lightFilter' in e)).toEqual([]);
  });

  it('offers the handshake api.leavesGlassViewToMurals, for every door now', () => {
    expect(features.api.leavesGlassViewToMurals).toBe(true);
  });

  it('has dropped the old glass test switch', () => {
    expect(features.api.glassTest).toBeUndefined();
  });

  it('listens to penumbraWallMurals.glassChanged', () => {
    const { caches } = host.doors.ensure(wallDoc);
    caches.seeThrough = undefined;
    env.run('penumbraWallMurals.glassChanged', wallDoc);
    expect(caches.seeThrough).toBe(host.isGlassDoor(wallDoc));
  });

  // 1.47.32: see-through only by Murals (tintsLight); the old tick does nothing.
  it('is see-through when the mural lets light through', () => {
    tints = true;
    expect(host.isGlassDoor(wallDoc)).toBe(true);
  });

  it('is solid when the mural lets no light through, old glass flag or not', () => {
    tints = false;
    expect(host.isGlassDoor(wallDoc)).toBe(false);
  });

  it('re-places a door on glassChanged only when its see-through answer changed', () => {
    tints = false;
    host.doors.ensure(wallDoc).caches.seeThrough = undefined;
    features.onMuralGlassChanged(wallDoc);
    expect(host.doors.get('door1').caches.seeThrough).toBe(false);
    tints = true;
    features.onMuralGlassChanged('door1');
    expect(host.doors.get('door1').caches.seeThrough).toBe(true);
    tints = false;
    features.onMuralGlassChanged();
    expect(host.doors.get('door1').caches.seeThrough).toBe(false);
  });

  // 1.47.27: a mural that draws the door's sight makes it solid in the flat view, even ticked.
  it("is never see-through in the flat view when the mural draws the door's sight", () => {
    tints = true;
    flags.glass = true;
    murals.api.drawsDoorSight = (w) => w === wallDoc;
    const glass = host.isGlassDoor(wallDoc);
    delete murals.api.drawsDoorSight;
    expect(glass).toBe(false);
  });

  it('is solid with no Murals glass and the old glass flag set (the tick is gone, 1.47.32)', () => {
    tints = false;
    expect(host.isGlassDoor(wallDoc)).toBe(false);
  });

  it("has no doorLightChanged listener any more (picture bars are Murals' own, 1.47.28)", () => {
    expect(env.hooks['penumbraWallMurals.doorLightChanged']).toBeUndefined();
  });
});

describe('a core door that Slow Doors does not run', () => {
  const core = () => ({ id: 'core1', door: 1, ds: 1, c: [0, 0, 200, 0], animation: { type: 'swing', strength: 1, direction: 1, double: false }, getFlag: () => undefined, flags: {} });

  it('swings its leaf 90° when open', () => {
    const c = features.api.doorPieces(core());
    expect(c).toMatchObject({ live: false, state: 'open' });
    expect(c.pieces).toHaveLength(1);
    expect(Math.abs(c.pieces[0].segment[3] - 200)).toBeLessThan(1e-6);
  });

  it('tucks a sliding door into the wall when open (empty u)', () => {
    const door = core();
    door.animation.type = 'slide';
    const c = features.api.doorPieces(door);
    expect(c.pieces.filter((p) => !(p.u[1] - p.u[0] < 1e-6))).toEqual([]);
  });

  it('lays a closed double door as two halves along the wall', () => {
    const door = core();
    door.ds = 0;
    door.animation.double = true;
    const c = features.api.doorPieces(door);
    expect(c.state).toBe('closed');
    expect(c.pieces).toHaveLength(2);
    expect(c.pieces[0].u[1]).toBe(0.5);
  });

  it('sinks a descending double door below the floor when open', () => {
    const door = core();
    Object.assign(door.animation, { type: 'descend', double: true });
    expect(features.api.doorPieces(door).pieces[0].bottom).toBeLessThan(0);
  });
});
