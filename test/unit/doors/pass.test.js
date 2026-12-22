import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { doorScene, installFoundry } from '../../support/foundry.js';
import { setEye } from '../../support/wall-profile.js';
import { features, host, loadSlowDoors } from '../../support/slow-doors.js';
import { passSwing } from '../../../scripts/core/swing-timing.js';

let env, wallDoc, mesh, flags, real, token;
const flush = () => new Promise((r) => setTimeout(r, 0));

beforeAll(async () => {
  env = installFoundry();
  ({ wallDoc, mesh, flags } = doorScene());
  await loadSlowDoors();
  env.run('init');
  canvas.walls = { placeables: [{ isDoor: true, id: 'door1', document: wallDoc }], get: (id) => (id === 'door1' ? { document: wallDoc } : null) };
  canvas.scene.grid = { distance: 5 };
  canvas.dimensions = { size: 100, distance: 5, distancePixels: 20 };
  canvas.scene.walls = new Map([['door1', wallDoc]]);
  wallDoc.parent = canvas.scene;
  real = wallDoc.object.edge;
  token = { name: 'T', width: 1, height: 1, parent: canvas.scene, getCenterPoint: (p) => ({ x: p.x + 50, y: p.y + 50 }), object: {} };
});

const synth = () => [...canvas.edges.values()].filter((e) => String(e.id).startsWith('slow-doors-') && !String(e.id).includes('-lintel'));
const cross = (x = 0) => env.run('moveToken', token, { origin: { x: x - 50, y: -150 }, destination: { x: x - 50, y: 50 }, passed: { waypoints: [{ x: x - 50, y: 50 }] } }, {}, { id: 'u1' });
const run = async (ms) => { for (let t = 0; t < ms; t += 50) env.step(50); await flush(); };
const leafEndY = () => {
  const e = synth().find((x) => x.id.includes('leafA'));
  return e ? Math.max(Math.abs(e.a.y), Math.abs(e.b.y)) * Math.sign(e.a.y + e.b.y) : 0;
};
const rest = (ds = wallDoc.ds) => { wallDoc.ds = ds; features.api.resetAllAnimations(); host.restoreDoorPanels(); };
const click = (ds, options = {}) => { wallDoc.ds = ds; env.run('updateWall', wallDoc, { ds }, options, 'u1'); };
const animate = (type, duration, more = {}) => { wallDoc.animation = { type, duration, strength: 1, direction: 1, double: false, ...more }; };

beforeEach(() => {
  features.api.resetAllAnimations();
  for (const k of Object.keys(flags)) delete flags[k];
  Object.assign(flags, { enabled: true, lockout: true });
  wallDoc.ds = 0;
  token.object.center = { x: 50, y: 0 };
});

describe('passSwing', () => {
  it('pushes one way and echoes the other', () => {
    expect(passSwing(250, { firstMs: 500, echo: 2, amplitude: 1, signed: true }).s).toBeGreaterThan(0.99);
    expect(passSwing(650, { firstMs: 500, echo: 2, amplitude: 1, signed: true }).s).toBeLessThan(0);
  });

  it('ends after the push and 2 echoes, each quicker', () => {
    expect(passSwing(500 + 400 + 320 + 1, { firstMs: 500, echo: 2, amplitude: 1, signed: true }).done).toBe(true);
    expect(passSwing(500 + 400 + 300, { firstMs: 500, echo: 2, amplitude: 1, signed: true }).done).toBeFalsy();
  });

  it('bounces unsigned doors the same way', () => {
    expect(passSwing(650, { firstMs: 500, echo: 2, amplitude: 1, signed: false }).s).toBeGreaterThan(0);
  });

  it('makes the first echo 40% bigger, then decays', () => {
    const peak = (from, to) => { let m = 0; for (let t = from; t < to; t += 5) m = Math.max(m, Math.abs(passSwing(t, { firstMs: 500, echo: 3, amplitude: 1, signed: true }).s)); return m; };
    expect(Math.abs(peak(500, 900) - 0.45 * 1.4)).toBeLessThan(0.01);
    expect(Math.abs(peak(900, 1220) - 0.45 * 0.45 * 1.4)).toBeLessThan(0.01);
  });
});

describe('a swing double door with Walk through and Echo 2 (saloon)', () => {
  beforeEach(() => {
    Object.assign(flags, { passThrough: true, echo: 2 });
    animate('swing', 1000, { double: true });
    rest(0);
  });

  it('lets movement pass and still blocks sight while closed', () => {
    expect(real.move).toBe(0);
    expect(real.sight).toBe(20);
  });

  it('swings the leaves away from the token, echoes back past closed, then settles', async () => {
    cross(100);
    env.step(50);
    expect(real.sight, 'pushed: the leaves take over').toBe(0);
    expect(synth().length).toBeGreaterThanOrEqual(2);
    await run(250);
    expect(leafEndY(), 'leaves swing to the side the token walks to').toBeGreaterThan(20);
    expect(!!host.doors.get('door1')?.images, 'ours drawn while pushed').toBe(true);
    expect(mesh.renderable, "Foundry's image hidden while pushed").toBe(false);
    expect(synth().filter((e) => e.move !== 0), 'nothing it places blocks movement').toEqual([]);
    await run(400);
    expect(leafEndY(), 'echo: swings back past closed').toBeLessThan(-5);
    await run(2000);
    expect(synth(), 'settled: nothing left').toEqual([]);
    expect(host.doors.motions.has('door1')).toBe(false);
  });

  it('settles back to the real Edge, blocking sight, letting movement pass, with our closed door drawn (takeover)', async () => {
    cross(100);
    env.step(50);
    await run(3000);
    expect(real.sight).toBe(20);
    expect(real.move).toBe(0);
    expect(!!host.doors.get('door1')?.images).toBe(true);
    expect(mesh.renderable).toBe(false);
    for (const s of host.doors.get('door1').images.sprites) expect(Math.abs(s.y)).toBeLessThan(1e-6);
  });

  // 1.47.0: Use Elevation: a token flying over the doorway doesn't push it.
  describe('with Wall Profile heights and an 8 ft doorway', () => {
    beforeEach(() => {
      globalThis.WALL_HEIGHT_ON = true;
      flags.doorTop = 8;
      return () => {
        globalThis.WALL_HEIGHT_ON = false;
        delete token.elevation;
        setEye(token, undefined);
      };
    });

    it('is not pushed by a token flying 40 ft over it', () => {
      token.elevation = 40;
      setEye(token, 45.3);
      cross(100);
      env.step(50);
      expect(host.doors.motions.has('door1')).toBe(false);
      expect(real.sight).toBe(20);
    });

    it('is pushed by a token on the floor', () => {
      token.elevation = 0;
      setEye(token, 5.3);
      cross(100);
      env.step(50);
      expect(host.doors.motions.has('door1')).toBe(true);
    });
  });
});

describe('a curtain with Walk through, pushed at x = 60', () => {
  beforeEach(async () => {
    Object.assign(flags, { passThrough: true, echo: 0 });
    animate('curtains', 1000);
    rest(0);
    cross(60);
    env.step(50);
    await run(250);
  });

  it('bulges into a V at the token', () => {
    const folds = synth().filter((e) => e.id.includes('fold'));
    const apex = folds.flatMap((e) => [e.a, e.b]).reduce((m, p) => (p.y > m.y ? p : m), { y: -1 });
    expect(folds).toHaveLength(2);
    expect(apex.y).toBeGreaterThan(30);
    expect(Math.abs(apex.x - 60)).toBeLessThan(1);
  });

  it('keeps the image in its 10 resting pleat pieces', () => {
    expect(host.doors.get('door1')?.images?.sprites).toHaveLength(10);
  });

  it('falls back flat', async () => {
    await run(1000);
    expect(synth()).toEqual([]);
  });
});

describe('louvres pushed at x = 60', () => {
  const sprites = () => host.doors.get('door1').images.sprites;

  beforeEach(async () => {
    Object.assign(flags, { passThrough: null, echo: 0 });
    animate('louvres', 1000);
    rest(0);
    cross(60);
    env.step(50);
    await run(250);
  });

  it('parts the slats around the token: near ones edge-on, far ones less', () => {
    const rot = sprites().map((s) => Math.abs(s.rotation));
    expect(synth().filter((e) => e.id.includes('slat'))).toHaveLength(10);
    expect(rot[2]).toBeGreaterThan(1.4);
    expect(rot[9]).toBeLessThan(rot[2] * 0.5);
  });

  it('slides the slats apart from the token, most beside it', () => {
    const xs = sprites().map((s) => s.x);
    const restXs = [10, 30, 50, 70, 90, 110, 130, 150, 170, 190];
    expect(xs[2]).toBeLessThan(restXs[2] - 5);
    expect(xs[3]).toBeGreaterThan(restXs[3] + 5);
    expect(Math.abs(xs[0] - restXs[0])).toBeLessThan(Math.abs(xs[2] - restXs[2]));
    for (const x of xs) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThanOrEqual(200);
    }
  });

  it('turns each side its own way', () => {
    expect(Math.sign(sprites()[0].rotation)).not.toBe(Math.sign(sprites()[9].rotation));
  });

  it('settles back', async () => {
    await run(1500);
    expect(synth()).toEqual([]);
  });
});

describe('closing echo', () => {
  beforeEach(() => {
    Object.assign(flags, { passThrough: false, closingEcho: 2 });
    animate('swing', 300);
    rest(1);
  });

  it("doesn't echo when closed by Loop", async () => {
    click(0, { slowDoorsLoop: true });
    await run(400);
    expect(host.doors.motions.has('door1')).toBe(false);
  });

  it('echoes when closed by hand', async () => {
    click(1);
    await run(400);
    click(0);
    await run(350);
    expect(host.doors.motions.has('door1')).toBe(true);
  });
});

describe('a revolving door with 4 wings', () => {
  const wingAngle = () => synth()
    .filter((x) => Math.abs(x.a.x - 100) < 1e-6 && Math.abs(x.a.y) < 1e-6)
    .map((x) => Math.atan2(x.b.y, x.b.x - 100))
    .sort((p, q) => p - q)[0];

  beforeEach(() => {
    Object.assign(flags, { passThrough: null, echo: 0, closingEcho: 0, wings: 4 });
    animate('revolving', 800);
  });

  describe.each([['closed', 0], ['open', 1]])('%s, at rest', (_, ds) => {
    beforeEach(() => rest(ds));

    it('has 4 wings and 12 drum pieces', () => {
      expect(synth()).toHaveLength(16);
    });

    it("lets tokens through its wings and not its drum", () => {
      expect(synth().filter((x) => x.move === 0)).toHaveLength(4);
      expect(synth().filter((x) => x.move === 20)).toHaveLength(12);
    });
  });

  it('blocks nothing with the wall itself while closed: the drum and wings do', () => {
    rest(0);
    expect(real.sight).toBe(0);
    expect(real.move).toBe(0);
  });

  it('turns when pushed, and comes back to rest after one wing, still walkable', async () => {
    rest(0);
    const before = wingAngle();
    token.object.center = { x: 150, y: 0 };
    cross(150);
    env.step(50);
    await run(400);
    expect(host.doors.motions.has('door1')).toBe(true);
    expect(Math.abs(wingAngle() - before)).toBeGreaterThan(0.2);
    await run(1000);
    expect(host.doors.motions.has('door1')).toBe(false);
    expect(synth()).toHaveLength(16);
    expect(synth().filter((x) => x.move === 0)).toHaveLength(4);
  });

  it('turns when opened by a click, and stays walkable at rest', async () => {
    rest(0);
    click(1);
    await run(1000);
    expect(synth()).toHaveLength(16);
    expect(synth().filter((x) => x.move === 0)).toHaveLength(4);
  });

  it('blocks movement with its wings too when locked', () => {
    rest(2);
    expect(synth().filter((x) => x.move !== 20)).toEqual([]);
  });
});

describe('solid bars', () => {
  beforeEach(() => {
    Object.assign(flags, { passThrough: false, bars: 4 });
    animate('swing', 300);
  });

  it('puts a movement blocker across the doorway by default', () => {
    rest(0);
    expect(synth().some((x) => x.id.endsWith('-move') && x.move === 20)).toBe(true);
  });

  it('lets tokens slip between bars that are not solid', () => {
    flags.barsSolid = false;
    rest(0);
    expect(synth().filter((x) => x.move === 20)).toEqual([]);
  });
});

describe('a Sci-fi ring with Blast radius 5', () => {
  const bits = () => synth().filter((x) => x.id.includes('-bit'));

  beforeEach(() => {
    Object.assign(flags, { passThrough: null, blastRadius: 5 });
    animate('scifi', 300);
  });

  it('lets tokens through its pieces', () => {
    rest(1);
    expect(bits().length).toBeGreaterThan(0);
    expect(bits().filter((x) => x.move !== 0)).toEqual([]);
  });

  it('ignores the old Solid fragments flag (removed 1.47.35)', () => {
    flags.fragmentsSolid = true;
    rest(1);
    expect(bits().length).toBeGreaterThan(0);
    expect(bits().filter((x) => x.move !== 0)).toEqual([]);
  });

  it('is walked through when shut, without Closed Ring', () => {
    rest(0);
    expect(real.move).toBe(0);
  });

  it("can't be walked through when shut with Closed Ring (a cage; was Solid fragments)", () => {
    flags.fragmentRing = true;
    rest(0);
    expect(real.move).toBe(20);
  });
});

describe('with Walk through off', () => {
  beforeEach(() => {
    flags.passThrough = false;
    animate('swing', 1000, { double: true });
    host.restoreDoorPanels();
    rest(0);
  });

  it('blocks movement', () => {
    expect(real.move).toBe(20);
  });

  it('plays nothing when a token walks into it', () => {
    cross(100);
    env.step(50);
    expect(host.doors.motions.has('door1')).toBe(false);
  });
});

it('never lets a token walk through a Blast door', () => {
  flags.passThrough = true;
  animate('blast', 1000, { double: true });
  rest(0);
  expect(real.move).toBe(20);
});

it('never lets a token walk through a locked door', () => {
  flags.passThrough = true;
  animate('swing', 1000, { double: true });
  rest(2);
  expect(real.move).toBe(20);
});
