import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { animatedDoor, flush, listDoor } from '../../support/animation.js';
import { setEye } from '../../support/wall-profile.js';
import { features, host } from '../../support/slow-doors.js';

let env, wallDoc, mesh, flags, reset, real;

beforeAll(async () => {
  ({ env, wallDoc, mesh, flags, reset } = await animatedDoor());
  listDoor(wallDoc);
  real = wallDoc.object.edge;
});

const run = async (ms) => { for (let t = 0; t < ms; t += 50) env.step(50); await flush(); };
const sp = () => host.doors.get('door1')?.images?.sprites[0];
const deg = (r) => Math.round(r * 180 / Math.PI);
const rebuild = () => { features.api.resetAllAnimations(); host.restoreDoorPanels(); };
const atRest = (type = 'swing', setFlags = {}) => {
  reset({ animation: { type }, flags: setFlags });
  host.restoreDoorPanels();
};

describe('a swing door drawn by Slow Doors', () => {
  const seen = {};

  beforeAll(async () => {
    atRest();
    const look = () => sp() && { rotation: deg(sp().rotation), x: sp().x, renderable: mesh.renderable };
    seen.closed = look();
    wallDoc.ds = 1;
    features.animateDoorEdges(wallDoc, 1);
    await run(500);
    seen.half = look();
    await run(700);
    seen.open = look();
    wallDoc.ds = 0;
    features.animateDoorEdges(wallDoc, 0);
    await run(1200);
    seen.closedAgain = look();
  });

  it("draws the closed door itself, in place of Foundry's image", () => {
    expect(seen.closed).toMatchObject({ rotation: 0, renderable: false });
    expect(Math.abs(seen.closed.x - 100)).toBeLessThan(1e-6);
  });

  it('turns the image with the leaf half open', () => {
    expect(seen.half.rotation).toBe(45);
  });

  it('keeps drawing it open', () => {
    expect(seen.open).toMatchObject({ rotation: 90, renderable: false });
  });

  it('closes again', () => {
    expect(seen.closedAgain.rotation).toBe(0);
  });
});

it("copies Foundry's own hidden image exactly for ascend", () => {
  reset({ animation: { type: 'ascend' } });
  Object.assign(mesh, { position: { x: 100, y: 0 }, anchor: { x: 0.5, y: 0.5 }, alpha: 0.4, rotation: 0, scale: { x: 0.6, y: 0.12 } });
  host.restoreDoorPanels();
  expect(sp()).toMatchObject({ alpha: 0.4, scale: { x: 0.6, y: 0.12 }, x: 100 });
});

describe('opting out', () => {
  it('leaves the door to Foundry with Door Image set to Foundry', () => {
    atRest('swing', { graphic: 'core' });
    expect(!!host.doors.get('door1')?.images).toBe(false);
    expect(mesh.renderable).toBe(true);
  });

  it("leaves another module's animation type to Foundry", () => {
    atRest('spin');
    expect(!!host.doors.get('door1')?.images).toBe(false);
    expect(mesh.renderable).toBe(true);
  });
});

describe('levels', () => {
  const fade = () => { for (let k = 0; k < 6; k++) features.fadeOverheadDoors(); };
  const shown = () => host.doors.get('door1').images.container.visible;

  beforeEach(() => {
    atRest();
    mesh.visible = false;
  });

  it("still shows the door when Foundry's own visibility test fails on our panel's test points", () => {
    fade();
    expect(shown()).toBe(true);
  });

  it('hides a door on another level, and shows it again once back', () => {
    const edge = canvas.edges.get('door1');
    canvas.edges.delete('door1');
    fade();
    expect(shown()).toBe(false);
    canvas.edges.set('door1', edge);
    mesh.visible = true;
    fade();
    expect(shown()).toBe(true);
  });
});

describe('a destroyed door', () => {
  const update = (change) => env.run('updateWall', wallDoc, change, {}, 'u');

  beforeEach(() => atRest('swing', { destroyed: true }));

  it('blocks nothing and draws no image', () => {
    expect(real).toMatchObject({ move: 0, sight: 0, light: 0 });
    expect(!!host.doors.get('door1')?.images).toBe(false);
  });

  it('animates nothing when opened, and still blocks nothing once shut', () => {
    wallDoc.ds = 1;
    update({ ds: 1 });
    env.step(50);
    expect(host.doors.motions.has('door1')).toBe(false);
    wallDoc.ds = 0;
    update({ ds: 0 });
    expect(real).toMatchObject({ sight: 0, move: 0 });
  });

  it('blocks again when unticked', () => {
    flags.destroyed = false;
    update({ flags: { 'slow-doors': { destroyed: false } } });
    expect(real).toMatchObject({ sight: 20, move: 20 });
  });
});

describe('Walk through', () => {
  beforeEach(() => atRest('swing', { passThrough: true }));

  it('still blocks on a secret door', () => {
    wallDoc.door = 2;
    rebuild();
    expect(real.move).toBe(20);
  });

  it('passes on a normal door', () => {
    expect(real.move).toBe(0);
  });
});

describe('proximity', () => {
  const updates = [];
  const tok = { center: { x: 500, y: 500 }, document: { hidden: true } };
  const look = () => features.checkProximityDoors({ deltaMS: 300 });
  const near = (elev, eye) => {
    updates.length = 0;
    tok.center = { x: 500, y: 500 };
    look();
    tok.document.elevation = elev;
    setEye(tok.document, eye);
    tok.center = { x: 100, y: 20 };
    look();
    return updates.some((u) => u.ds === 1);
  };

  beforeAll(() => {
    atRest('swing', { proximity: true, proximityDistance: 10 });
    game.user.isGM = true;
    game.users = { activeGM: null };
    canvas.scene.updateEmbeddedDocuments = async (_, u) => updates.push(...u);
    canvas.tokens.placeables = [tok];
  });

  beforeEach(() => {
    updates.length = 0;
    tok.document.hidden = false;
    tok.document.elevation = 0;
    setEye(tok.document, undefined);
  });

  afterAll(() => { game.user.isGM = false; });

  it('opens for a visible token near the door, and not while the GM hides it', () => {
    tok.document.hidden = true;
    tok.center = { x: 500, y: 500 };
    look();
    tok.center = { x: 100, y: 20 };
    look();
    expect(updates).toHaveLength(0);
    tok.document.hidden = false;
    look();
    expect(updates).toHaveLength(1);
    expect(updates[0].ds).toBe(1);
  });

  it('starts afresh for a door that was no proximity door at the check before', () => {
    tok.center = { x: 500, y: 500 };
    look();
    flags.proximity = false;
    tok.center = { x: 100, y: 20 };
    look();
    flags.proximity = true;
    look();
    expect(updates).toHaveLength(0);
    tok.center = { x: 500, y: 500 };
    look();
    tok.center = { x: 100, y: 20 };
    look();
    expect(updates.map((u) => u.ds)).toEqual([1]);
  });

  describe('with Wall Profile heights and an 8 ft door', () => {
    beforeEach(() => {
      globalThis.WALL_HEIGHT_ON = true;
      flags.doorTop = 8;
    });

    afterEach(() => {
      delete flags.doorTop;
      delete flags.useElevation;
      globalThis.WALL_HEIGHT_ON = false;
    });

    it('opens nothing for a token 40 ft up, Proximity 10 ft', () => {
      expect(near(40, 45.3)).toBe(false);
    });

    it('opens for a token on the floor', () => {
      expect(near(0, 5.3)).toBe(true);
    });

    it('opens for a token 4 ft above the doorway, within 10 ft in 3D', () => {
      expect(near(12, 17.3)).toBe(true);
    });

    it('counts height on a door saved with the old Use Elevation off', () => {
      flags.useElevation = false;
      expect(near(40, 45.3)).toBe(false);
    });

    it("measures flat distance without Wall Profile's heights", () => {
      globalThis.WALL_HEIGHT_ON = false;
      expect(near(40, 45.3)).toBe(true);
    });
  });
});

describe('a closing echo', () => {
  const seen = {};

  beforeAll(async () => {
    atRest('swing', { closingEcho: 2 }); // 1.47.42: was the old closeEcho + echo pair
    wallDoc.ds = 1;
    features.animateDoorEdges(wallDoc, 1);
    await run(1200);
    wallDoc.ds = 0;
    features.animateDoorEdges(wallDoc, 0);
    await run(1050);
    seen.echoing = host.doors.motions.has('door1');
    seen.min = 0;
    seen.max = 0;
    for (let i = 0; i < 40; i++) {
      env.step(25);
      const r = deg(sp().rotation);
      seen.min = Math.min(seen.min, r);
      seen.max = Math.max(seen.max, r);
    }
    await run(1500);
    seen.settled = { running: host.doors.motions.has('door1'), sight: real.sight, rotation: deg(sp().rotation) };
  });

  it('starts once the door has closed', () => {
    expect(seen.echoing).toBe(true);
  });

  it('swings through past closed to the other side, then back a little', () => {
    expect(seen.min).toBeLessThan(-5);
    expect(seen.max).toBeGreaterThan(0);
    expect(seen.max).toBeLessThan(15);
  });

  it('settles shut', () => {
    expect(seen.settled).toEqual({ running: false, sight: 20, rotation: 0 });
  });
});

// 1.47.0: api.rattle shakes a shut (locked) door in its frame, without opening it.
describe('api.rattle', () => {
  const seen = {};

  beforeAll(async () => {
    atRest('swing', { echo: 0 });
    wallDoc.ds = 2;
    seen.said = features.api.rattle('door1', { times: 2, strength: 0.25 });
    seen.running = host.doors.motions.has('door1');
    seen.max = 0;
    for (let i = 0; i < 20; i++) { env.step(25); seen.max = Math.max(seen.max, Math.abs(deg(sp()?.rotation ?? 0))); }
    await run(1500);
    seen.settled = { running: host.doors.motions.has('door1'), sight: real.sight, ds: wallDoc.ds };
  });

  it('starts a rattle', () => {
    expect(seen.said).toBe('Rattled door1');
    expect(seen.running).toBe(true);
  });

  it('shakes a little', () => {
    expect(seen.max).toBeGreaterThan(1);
    expect(seen.max).toBeLessThan(30);
  });

  it('settles shut, still locked', () => {
    expect(seen.settled).toEqual({ running: false, sight: 20, ds: 2 });
  });

  it('leaves an open door alone', () => {
    atRest('swing', { echo: 0 });
    wallDoc.ds = 1;
    expect(features.api.rattle('door1')).toContain('open');
  });

  it('knocks a Blast door aside whole, still blocking, and lets it settle', async () => {
    atRest('blast', { echo: 0 });
    wallDoc.ds = 2;
    expect(features.api.rattle('door1', { times: 2, strength: 0.25 })).toBe('Rattled door1');
    const sprites = () => host.doors.get('door1').images.sprites;
    const xs = sprites().map((s) => s.x);
    let far = 0;
    for (let i = 0; i < 12; i++) {
      env.step(25);
      const ys = sprites().map((s) => s.y);
      expect(new Set(ys.map((y) => y.toFixed(6))).size).toBe(1);
      expect(sprites().every((s) => s.visible)).toBe(true);
      expect(sprites().map((s) => s.x)).toEqual(xs);
      far = Math.max(far, Math.abs(ys[0]));
      const { pieces } = features.api.doorPieces(wallDoc);
      expect(pieces.length).toBeGreaterThan(0);
      if (host.doors.motions.has('door1')) {
        const panel = [...canvas.edges.values()].filter((e) => String(e.id).includes('door1') && String(e.id).includes('leafA'));
        expect(panel.some((e) => e.sight === 20 && e.move === 20 && e.light === 20)).toBe(true);
      }
    }
    expect(far).toBeGreaterThan(1);
    expect(far).toBeLessThan(15);
    await run(1500);
    expect(host.doors.motions.has('door1')).toBe(false);
    expect({ ds: wallDoc.ds, sight: real.sight, y: Math.abs(sprites()[0].y) }).toEqual({ ds: 2, sight: 20, y: 0 });
  });

  it('shakes four times by default, for long enough to see', async () => {
    atRest('slide', { echo: 0 });
    features.api.rattle('door1');
    const xs = [];
    for (let i = 0; i < 60 && host.doors.motions.has('door1'); i++) { env.step(10); xs.push(sp().x); }
    const moved = xs.map((x) => Math.abs(x - xs.at(-1)));
    const peaks = moved.filter((m, i) => i && m > moved[i - 1] && m >= (moved[i + 1] ?? 0));
    expect(peaks).toHaveLength(4);
    expect(Math.min(...peaks)).toBeGreaterThan(Math.max(...peaks) * 0.5);
    expect(xs.length * 10).toBeGreaterThan(400);
  });

  it('leaves a Revolving door alone', () => {
    atRest('revolving');
    expect(features.api.rattle('door1')).not.toContain('Rattled');
  });

  it('offers a Locked event for macros', () => {
    expect(features.api.doorEvents).toContain('locked');
  });
});
