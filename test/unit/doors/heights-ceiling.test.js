import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { asPolygon } from '../../support/geometry.js';
import { loadHeights, token } from '../../support/heights.js';
import { features, host, loadFlags } from '../../support/slow-doors.js';
import { lightBounds } from '../../support/wall-profile.js';

let door, flags, wallDoc;
const FULL = 99999;
const flush = () => new Promise((r) => setTimeout(r, 0));

beforeAll(async () => {
  door = await loadHeights();
  ({ flags, wallDoc } = door);
});

beforeEach(() => {
  door.reset();
  door.animate('airlock');
});

const shell = () => door.edges((e) => e.id?.includes('door1-leaf'));
const lintels = () => door.edges((e) => e.id?.includes('door1-lintel'));
const fromEye = (viewer, eye) => asPolygon({ origin: viewer, config: { source: { object: token(eye) } } });

describe('Ceiling', () => {
  it('no longer reads the old Airlock Ceiling flag (1.47.42)', async () => {
    flags.airlockCeiling = true; // 1.44.0-1.44.2 flag
    const { doorFlags } = await loadFlags();
    expect(doorFlags(wallDoc).ceiling).toBe(false);
  });

  describe('on an Airlock', () => {
    beforeEach(() => { flags.ceiling = true; });

    it('caps the shape', () => {
      expect(door.shape(0).roof).toBeTruthy();
    });

    it("places the capped shell with no Wall object (Wall Profile can't see over it)", () => {
      door.place(door.shape(0));
      expect(shell().length).toBeGreaterThan(0);
      for (const e of shell()) expect(e.object).toBeNull();
    });

    it('makes moving pieces stop light at every height', () => {
      const shape = door.shape(0.5);
      expect(shape.doorLight).toBeFalsy();
      expect(shape.lights).toBeFalsy();
    });
  });

  // 1.44.13: Ceiling only roofs a footprint (Airlock, Revolving). On a Swing it does nothing:
  // shut, the wall's own Edge blocks as for any door ("every height" on a Swing is Door Top at ∞).
  describe('on a Swing (1.44.13)', () => {
    beforeEach(() => { flags.ceiling = true; });

    it("leaves a shut Swing to the wall's own Edge, with no panel", () => {
      door.place(door.shape(0));
      door.animate('swing');
      wallDoc.ds = 0;
      host.refreshRestPanel(wallDoc);
      expect(door.edges((e) => e.id === 'slow-doors-door1-leafA')).toHaveLength(0);
      expect(wallDoc.object.edge.sight).toBe(20);
    });

    it('gives a Swing no roof (nothing to roof)', () => {
      door.animate('swing');
      const shape = door.shape(0.5);
      expect(shape.roof).toBeFalsy();
      expect(shape.ceiling).toBeFalsy();
    });
  });

  describe('off, on an Airlock', () => {
    beforeEach(() => {
      flags.ceiling = false;
      door.place(door.shape(0));
    });

    it("stands the shell in the doorway's band (8 ft), not its wall's height (1.44.13)", () => {
      const solid = shell().filter((e) => !e.id.endsWith('-lit'));
      expect(solid.length).toBeGreaterThan(0);
      for (const e of solid) {
        expect(e.object).toBeNull();
        expect(host.pieceBand(e)?.top).toBe(8);
      }
    });

    it("gives the shut panel's light copies heights, never endless (1.47.0)", () => {
      const lit = shell().filter((e) => e.id.endsWith('-lit'));
      expect(lit.length).toBeGreaterThan(0);
      for (const e of lit) expect(lightBounds(e)?.top).toBe(8);
    });
  });
});

describe('roofed Airlock (1.44.7)', () => {
  let roof;
  const blocks = (edge, eye) => host.revealEdgeInclusion.call(fromEye({ x: 100, y: 300 }, eye), () => true, edge);

  beforeEach(() => {
    door.setWall(0, Infinity);
    flags.doorTop = 13.5; flags.ceiling = true;
    door.place(door.shape(0));
    roof = host.doors.get('door1')?.roof;
  });

  it('gets a roof over its pod at Door Top', () => {
    const { roof: r } = door.shape(0);
    expect(r?.top).toBe(13.5);
    expect(r?.polygon.length).toBeGreaterThan(10);
  });

  it('places its shell with no Wall behind it, blocking up to the roof', () => {
    expect(shell().length).toBeGreaterThan(0);
    for (const e of shell()) {
      expect(e.object).toBeNull();
      expect(host.pieceBand(e)?.top).toBe(13.5);
    }
  });

  it('blocks a standing token; one on the roof (eye 30 ft) looks over the shell', () => {
    for (const e of shell()) {
      expect(blocks(e, 5)).toBe(true);
      expect(blocks(e, 30)).toBe(false);
    }
  });

  it('shut, the wall above the doorway blocks the token on the roof (no view into the room beyond)', () => {
    const lin = lintels();
    expect(lin).toHaveLength(1);
    expect(host.pieceBand(lin[0])).toMatchObject({ bottom: 13.5, top: Infinity });
    expect(blocks(lin[0], 30)).toBe(true);
  });

  it('draws the roof', () => {
    expect(roof?.g.poly?.length).toBeGreaterThan(20);
  });

  it('lays a Roof Image over the roof, cut to it, and drops it when cleared (1.47.0)', async () => {
    foundry.canvas.loadTexture = async (src) => ({ src });
    flags.roofImage = 'room.webp';
    host.syncRoof(host.doors.ensure(wallDoc), roof.roof);
    await flush();
    expect(roof.image?.sprite?.texture?.src).toBe('room.webp');
    expect(roof.image.sprite.mask).toBe(roof.image.mask);
    expect(roof.image.sprite.width).toBeGreaterThan(50);
    delete flags.roofImage;
    host.syncRoof(host.doors.ensure(wallDoc), roof.roof);
    expect(roof.image).toBeFalsy();
  });

  describe('shown', () => {
    it('for a token at 25 ft (Wall Profile eye 30 ft, above the roof), drawn under that token', () => {
      host.showRoofs(host.doors, [token(30, 25)]);
      expect(roof.g.visible).toBe(true);
      expect(roof.g.elevation).toBeLessThan(25);
    });

    it('not for a token on the room side, even high up (it sees under it through the doorway)', () => {
      host.showRoofs(host.doors, [token(30, 25, { center: { x: 100, y: -60 } })]);
      expect(roof.g.visible).toBe(false);
    });

    it("for a token on the pod's side", () => {
      host.showRoofs(host.doors, [token(30, 25, { center: { x: 100, y: 60 } })]);
      expect(roof.g.visible).toBe(true);
    });

    it("for a token at 10 ft (eye 15.3 ft, above the 13.5 ft roof), drawn under the token and over the pod's floor", () => {
      host.showRoofs(host.doors, [token(15.3, 10)]);
      expect(roof.g.visible).toBe(true);
      expect(roof.g.elevation).toBeLessThan(10);
      expect(roof.g.elevation).toBeGreaterThan(0);
    });

    it("not for a token on the floor (it's under it)", () => {
      host.showRoofs(host.doors, [token(5.3, 0)]);
      expect(roof.g.visible).toBe(false);
    });

    it('not without an eye from Wall Profile (no made-up eye height)', () => {
      host.showRoofs(host.doors, [{ document: { elevation: 25 } }]);
      expect(roof.g.visible).toBe(false);
    });

    it('not with Advanced Vision off', () => {
      globalThis.WALL_HEIGHT_ON = false;
      host.showRoofs(host.doors, [token(30)]);
      expect(roof.g.visible).toBe(false);
    });

    it('not with no viewing token', () => {
      host.showRoofs(host.doors, []);
      expect(roof.g.visible).toBe(false);
    });
  });

  // 1.47.1: Roof Overhead, like an overhead tile.
  describe('Overhead (1.47.1)', () => {
    let inside;
    const underIt = () => token(5.3, 0, { center: { x: inside[0], y: inside[1] } });

    beforeEach(() => {
      flags.roofOverhead = true;
      host.syncRoof(host.doors.ensure(wallDoc), roof.roof);
      const n = roof.roof.polygon.length;
      inside = roof.roof.polygon.reduce((a, [x, y]) => [a[0] + x / n, a[1] + y / n], [0, 0]);
    });

    it('shows the roof at Door Top to a token on the floor outside', () => {
      host.showRoofs(host.doors, [token(5.3, 0, { center: { x: 100, y: -200 } })]);
      expect(roof.g.visible).toBe(true);
      expect(roof.g.alpha).toBe(1);
      expect(roof.g.elevation).toBe(roof.roof.top);
    });

    it('fades it to Overhead Opacity (25% by default) while your token is under it', () => {
      host.showRoofs(host.doors, [underIt()]);
      expect(roof.g.visible).toBe(true);
      expect(Math.abs(roof.g.alpha - 0.25)).toBeLessThan(1e-9);
    });

    it('keeps 40% while you are under it at Overhead Opacity 40%', () => {
      flags.overheadOpacity = 0.4;
      host.syncRoof(host.doors.ensure(wallDoc), roof.roof);
      host.showRoofs(host.doors, [underIt()]);
      expect(Math.abs(roof.g.alpha - 0.4)).toBeLessThan(1e-9);
    });

    it('no longer reads the earlier Roof Opacity: the default 25% (1.47.42)', () => {
      flags.roofFade = 0;
      host.syncRoof(host.doors.ensure(wallDoc), roof.roof);
      host.showRoofs(host.doors, [underIt()]);
      expect(Math.abs(roof.g.alpha - 0.25)).toBeLessThan(1e-9);
    });

    it('shows it under your token when you are above it, as before', () => {
      host.showRoofs(host.doors, [token(30, 25)]);
      expect(roof.g.alpha).toBe(1);
      expect(roof.g.elevation).toBeLessThan(25);
    });
  });

  describe('with Door Top ∞', () => {
    let shape;
    beforeEach(() => {
      flags.doorTop = FULL;
      shape = door.shape(0);
      door.place(shape);
    });

    it('has no roof (the shell goes all the way up)', () => {
      expect(shape.roof).toBeFalsy();
      expect(!!host.doors.get('door1')?.roof).toBe(false);
    });

    it('blocks at every height, as before', () => {
      for (const e of shell()) expect(host.pieceBand(e)).toBeFalsy();
    });
  });
});

describe("from the pod's side of a roofed Airlock (1.44.11)", () => {
  let lin;
  const pod = { x: 100, y: 150 };
  const room = { x: 100, y: -150 };
  const sweepFrom = (viewer, eye) => {
    const set = new Set([lin]);
    features.revealIdentifyEdges.call({ ...fromEye(viewer, eye), edges: set }, () => null);
    return [...set][0];
  };
  const blocks = (viewer, eye) => host.revealEdgeInclusion.call(fromEye(viewer, eye), () => true, shell()[0]);

  beforeEach(() => {
    door.setWall(0, 30);
    flags.doorTop = 12; flags.ceiling = true;
    door.place(door.shape(0));
    lin = lintels()[0];
  });

  it("gives the lintel its roof (and so the pod's side)", () => {
    expect(host.pieceBand(lin)?.frame?.roof?.outward).toBeTruthy();
  });

  it('keeps the wall above the doorway blocking the room beyond for a token at 10 ft (eye 15.3) on the pod side', () => {
    expect(sweepFrom(pod, 15.3)).toBe(lin);
  });

  it('still looks down through the doorway from the room side', () => {
    expect(sweepFrom(room, 15.3)).not.toBe(lin);
  });

  it("gives the shell its door's frame", () => {
    expect(shell().length).toBeGreaterThan(0);
    for (const e of shell()) expect(host.pieceBand(e)?.frame?.doorTop).toBe(12);
  });

  it('keeps the shell blocking from the doorway side, eye above the roof (you only reach it under the roof)', () => {
    expect(blocks(room, 20.3)).toBe(true);
  });

  it('looks over the shell from outside it, eye above the roof', () => {
    expect(blocks(pod, 20.3)).toBe(false);
  });

  it('blocks from outside it below the roof', () => {
    expect(blocks(pod, 5.3)).toBe(true);
  });
});
