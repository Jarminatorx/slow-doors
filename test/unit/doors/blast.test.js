import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { animatedDoor, play } from '../../support/animation.js';
import { fragmentTargets } from '../../../scripts/core/fragments.js';
import { features, host } from '../../support/slow-doors.js';

let env, wallDoc, mesh, flags, reset;

beforeAll(async () => {
  ({ env, wallDoc, mesh, flags, reset } = await animatedDoor());
  canvas.dimensions = { size: 100, distance: 5, distancePixels: 20 }; // 10ft = 200px
});

const bits = () => [...canvas.edges.keys()].filter((k) => k.includes('-bit')).length;
const moveBlocked = () => canvas.edges.has('slow-doors-door1-leafA-move');
const sprites = () => host.doors.get('door1').images.sprites;
const animate = (type, open, duration, direction = 1) => {
  wallDoc.ds = open;
  Object.assign(wallDoc.animation, { type, duration, direction });
  features.animateDoorEdges(wallDoc, open);
};

describe('blast, 3s', () => {
  const seen = { bashes: 0, furthest: 0 };

  beforeAll(async () => {
    reset({ animation: { type: 'blast', duration: 3000 } });
    animate('blast', 1, 3000);
    for (let t = 50; t <= 3000; t += 50) {
      env.step(50);
      const img = host.doors.get('door1')?.images;
      const shown = img ? img.sprites.filter((s) => s.visible) : [];
      if (t < 2500 && shown.length < (img?.sprites.length ?? 0)) seen.bashes++;
      if (img && t >= 2500) seen.furthest = Math.max(seen.furthest, ...shown.map((s) => Math.abs(s.y)));
    }
    await play(env, 0);
    seen.openSprites = sprites().map((s) => s.visible);
    seen.openRenderable = mesh.renderable;
    seen.openBits = bits();
    seen.openMoveBlocked = moveBlocked();
    animate('blast', 0, 3000);
    seen.closed = { running: host.doors.motions.has('door1'), sight: canvas.edges.get('door1').sight, bits: bits() };
  });

  it('bashes chunks out before the explosion', () => {
    expect(seen.bashes).toBeGreaterThan(0);
  });

  it('flies fragments out within the 200px radius', () => {
    expect(seen.furthest).toBeGreaterThan(20);
    expect(seen.furthest).toBeLessThanOrEqual(200 + 20);
  });

  it("leaves nothing once blown open, Foundry's image included", () => {
    expect(seen.openSprites).toEqual(seen.openSprites.map(() => false));
    expect(seen.openRenderable).toBe(false);
    expect(seen.openBits).toBe(0);
    expect(seen.openMoveBlocked).toBe(false);
  });

  it('closes instantly, with no reverse explosion', () => {
    expect(seen.closed).toEqual({ running: false, sight: 20, bits: 0 });
  });
});

describe('blast under a second', () => {
  beforeEach(async () => {
    reset({ animation: { type: 'blast', duration: 800 } });
    animate('blast', 1, 800);
    await play(env, 20, 50);
    animate('blast', 0, 800);
    await play(env, 20, 50);
  });

  it('explodes straight away', async () => {
    animate('blast', 1, 800);
    env.step(50);
    expect(Math.max(...sprites().map((s) => Math.abs(s.y)))).toBeGreaterThan(0.5);
    expect(moveBlocked()).toBe(false);
  });

  it('throws all debris to the Open Direction side (inward, the Blast default)', async () => {
    const plusSide = async (dir) => {
      wallDoc.animation.direction = dir;
      animate('blast', 1, 800, dir);
      env.step(300);
      const ys = sprites().filter((s) => s.visible).map((s) => s.y);
      await play(env, 20, 50);
      animate('blast', 0, 800, dir);
      await play(env, 20, 50);
      return ys.filter((y) => y > 0).length / ys.length;
    };
    expect(await plusSide(1)).toBe(1);
    expect(await plusSide(2)).toBe(0);
  });
});

describe('sci-fi, 2s', () => {
  const seen = {};

  beforeAll(async () => {
    reset({ animation: { type: 'scifi', duration: 2000 } });
    animate('scifi', 1, 2000);
    env.step(800);
    seen.blockedBeforeHalfway = moveBlocked();
    env.step(400);
    seen.blockedFromHalfway = moveBlocked();
    await play(env, 10);
    seen.open = sprites().map((s) => ({ visible: s.visible, alpha: s.alpha, x: s.x, y: s.y }));
    seen.openBits = bits();
    animate('scifi', 0, 2000);
    await play(env, 21);
    seen.closed = sprites().map((s) => ({ visible: s.visible, y: s.y }));
    seen.closedBits = bits();
    seen.closedRenderable = mesh.renderable;
  });

  it('blocks movement before halfway', () => {
    expect(seen.blockedBeforeHalfway).toBe(true);
  });

  it('is passable from halfway', () => {
    expect(seen.blockedFromHalfway).toBe(false);
  });

  it('keeps its fragments, full size, still blocking sight', () => {
    expect(seen.open).toEqual(seen.open.map(() => expect.objectContaining({ visible: true, alpha: 1 })));
    expect(seen.openBits).toBe(seen.open.length);
  });

  it('keeps them within the radius', () => {
    expect(Math.max(...seen.open.map((s) => Math.hypot(s.x - 100, s.y)))).toBeLessThanOrEqual(200 + 110);
  });

  it('brings the fragments back into the doorway when closed, still drawing them itself', () => {
    expect(seen.closed.filter((s) => !s.visible || Math.abs(s.y) >= 1e-6)).toEqual([]);
    expect(seen.closedBits).toBe(0);
    expect(seen.closedRenderable).toBe(false);
  });
});

describe('sci-fi ring', () => {
  const ringOf = async (setup) => {
    reset({ animation: { type: 'scifi' }, flags: setup });
    animate('scifi', 1, 1000);
    await play(env, 11);
    const pieces = sprites().map((s) => ({ x: s.x, y: s.y, r: Math.hypot(s.x - 100, s.y), rot: s.rotation }));
    animate('scifi', 0, 1000);
    await play(env, 11);
    return pieces;
  };
  // Angle gaps all the way round, the wrap from last to first included.
  const gapsOf = (points) => {
    const a = points.map((p) => Math.atan2(p.y, p.x - 100)).sort((u, v) => u - v);
    return a.map((v, i) => (i ? v - a[i - 1] : v + 2 * Math.PI - a.at(-1)));
  };

  describe('by default', () => {
    let ring;
    beforeAll(async () => { ring = await ringOf({}); });

    it('puts every piece exactly on the 200px ring', () => {
      expect(ring.filter((p) => Math.abs(p.r - 200) >= 1e-6)).toEqual([]);
    });

    it('sprays in all directions, both sides', () => {
      expect(ring.some((p) => p.y > 1)).toBe(true);
      expect(ring.some((p) => p.y < -1)).toBe(true);
    });

    it('lays each piece along the ring', () => {
      const off = ring.filter((p) => Math.abs(Math.abs(Math.sin(p.rot - Math.atan2(p.y, p.x - 100))) - 1) >= 1e-6);
      expect(off).toEqual([]);
    });

    it('spaces the pieces evenly round the ring', () => {
      const angles = ring.filter((p) => p.y > 0).map((p) => Math.atan2(p.y, p.x - 100)).sort((a, b) => a - b);
      const gaps = angles.slice(1).map((a, i) => a - angles[i]);
      expect(gaps.filter((g) => Math.abs(g - gaps[0]) >= 1e-6)).toEqual([]);
    });

    // 1.47.3: evenly round the whole ring, odd piece counts too (no gap at one side's end).
    it('leaves no wide gap round the whole ring', () => {
      expect(Math.max(...gapsOf(ring))).toBeLessThan(2 * Math.PI / ring.length * 1.6);
    });
  });

  it('leaves no gap with an odd count of 13 pieces', () => {
    const seeds = Array.from({ length: 13 }, () => ({ side: 1, spread: 0, distance: 1, spin: 0, delay: 0 }));
    const targets = fragmentTargets([0, 0, 200, 0], seeds, { radiusPx: 200, side: 1, spray: "omni", chaos: 0, maxSpread: 0 });
    const gaps = gapsOf(targets.map((p) => ({ x: p.to[0], y: p.to[1] })));
    expect(Math.max(...gaps)).toBeLessThan((2 * Math.PI / 13) * 1.6);
  });

  it('makes a half ring on the Open Direction side only when inward', async () => {
    const half = await ringOf({ spray: 'inward' });
    expect(half.filter((p) => p.y <= 0)).toEqual([]);
  });

  // 1.47.2: pieces out past a wall (from the doorway's middle) block nothing there.
  it('blocks only with the pieces on this side of a wall half a square away', async () => {
    const wallsChanged = () => env.run('createWall');
    reset({ animation: { type: 'scifi' }, flags: { blastRadius: 4 } });
    canvas.walls.placeables = [{ document: { id: 'w2', sight: 20, c: [-1000, 50, 1000, 50] } }];
    wallsChanged();
    animate('scifi', 1, 1000);
    await play(env, 11);
    const blocking = [...canvas.edges.entries()].filter(([k]) => /-bit\d+$/.test(k)).map(([, e]) => (e.a.y + e.b.y) / 2);
    canvas.walls.placeables = [];
    wallsChanged();
    animate('scifi', 0, 1000);
    await play(env, 11);
    expect(blocking.length).toBeGreaterThan(4);
    expect(blocking.filter((y) => y >= 50)).toEqual([]);
  });

  describe('spiral', () => {
    let spiral;
    beforeAll(async () => { spiral = await ringOf({ spray: 'spiral' }); });

    it('lands pieces further out in door order, from 25% to 100% of the radius', () => {
      const rs = spiral.map((p) => p.r);
      expect(rs.filter((r, i) => i > 0 && r <= rs[i - 1])).toEqual([]);
      expect(Math.abs(rs[0] - 50)).toBeLessThan(1e-6);
      expect(Math.abs(rs.at(-1) - 200)).toBeLessThan(1e-6);
    });

    it('winds round both sides', () => {
      expect(spiral.some((p) => p.y > 1)).toBe(true);
      expect(spiral.some((p) => p.y < -1)).toBe(true);
    });
  });

  it('scatters the ring at Randomness 1', async () => {
    const swarm = await ringOf({ fragmentRandomness: 1 });
    expect(swarm.some((p) => Math.abs(p.r - 200) > 20)).toBe(true);
  });

  it('picks the layout by Random Seed, the same seed giving the same layout', async () => {
    const s7 = await ringOf({ fragmentRandomness: 1, fragmentSeed: 7 });
    const s8 = await ringOf({ fragmentRandomness: 1, fragmentSeed: 8 });
    expect(s8).not.toEqual(s7);
    expect(await ringOf({ fragmentRandomness: 1, fragmentSeed: 7 })).toEqual(s7);
  });
});

it('sprays a Blast both ways with All directions', async () => {
  reset({ animation: { type: 'blast', duration: 800 }, flags: { spray: 'omni' } });
  animate('blast', 1, 800);
  env.step(300);
  const ys = sprites().filter((s) => s.visible).map((s) => s.y);
  expect(ys.some((y) => y > 1)).toBe(true);
  expect(ys.some((y) => y < -1)).toBe(true);
});

describe('a destroyed door', () => {
  beforeEach(() => {
    reset({ flags: { destroyed: true } });
    host.applyDestroyedLook(wallDoc.object);
  });

  it('hides the image', () => {
    expect(mesh.renderable).toBe(false);
  });

  it('is restored when unticked', () => {
    flags.destroyed = false;
    host.applyDestroyedLook(wallDoc.object);
    expect(mesh.renderable === true || !!host.doors.get('door1')?.images).toBe(true);
  });
});
