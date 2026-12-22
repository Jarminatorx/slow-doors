import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Edge, installFoundry } from '../../support/foundry.js';
import { features, host, loadSlowDoors } from '../../support/slow-doors.js';
import { giveBand } from '../../support/heights.js';
import { setEye } from '../../support/wall-profile.js';
import { pointInPolygon } from '../../../scripts/core/segment.js';
import { DOOR_FULL } from '../../../scripts/core/heights.js';

// 1.47.40: ceilings that hold tokens (Ring Roof, Ceiling Holds Tokens).
const flags = {};
const door = { id: 'd1', door: 1, c: [0, 0, 200, 0], animation: { type: 'scifi' }, getFlag: (_, k) => flags[k] };
const scene = { walls: [door] };
const ringEdges = [];
const warnings = [], moves = [];
// A 1x1 token on a 100 px grid, as TokenDocument#getCenterPoint answers.
const getCenterPoint = (p) => ({ x: p.x + 50, y: p.y + 50 });
const ghost = { active: false };

const setDoor = (type, f) => {
  door.animation = { type };
  for (const k of Object.keys(flags)) delete flags[k];
  Object.assign(flags, { doorTop: 10 }, f);
};
const ringBand = { bottom: -Infinity, top: 10 };
// The ring's edges stand on the canvas with their bands, under a spare record until the door lands them.
const spare = { id: 'spare' };
const standRing = (doc) => { for (const e of ringEdges) { canvas.edges.set(e.id, e); giveBand(doc, e, ringBand); } };
const landedRing = () => standRing(door);

beforeAll(async () => {
  installFoundry();
  await loadSlowDoors();
  globalThis.ui = { notifications: { warn: (m) => warnings.push(m) }, controls: { controls: { tokens: { tools: { unconstrainedMovement: ghost } } } } };
  game.i18n.format = (k, d) => `${k}:${d.name}`;
  canvas.grid = { distance: 5, size: 100 };
  // A ring of 8 edges round the door's middle (100, 0), radius 150, top 10 ft.
  for (let k = 0; k < 8; k++) {
    const a0 = (k / 8) * 2 * Math.PI, a1 = ((k + 0.7) / 8) * 2 * Math.PI;
    const e = new Edge({ x: 100 + 150 * Math.cos(a0), y: 150 * Math.sin(a0) }, { x: 100 + 150 * Math.cos(a1), y: 150 * Math.sin(a1) }, { id: `slow-doors-d1-ring${k}` });
    e.slowDoorsRing = true;
    ringEdges.push(e);
  }
});

afterAll(() => { delete globalThis.ui; });

beforeEach(() => {
  setDoor('scifi', { fragmentRing: true, ringRoof: true });
  host.doors.ensure(door).clearPanel();
  host.doors.ensure(spare).clearPanel();
  standRing(spare);
  game.user.isGM = false;
  ghost.active = false;
});

describe('ringFootprint', () => {
  it("is the ring's inside, at its top", () => {
    const fp = features.ringFootprint(door, ringEdges);
    expect(fp.top).toBe(10);
    expect(pointInPolygon(fp.polygon, 100, 0)).toBe(true);
    expect(pointInPolygon(fp.polygon, 100, 300)).toBe(false);
  });

  it('is null with no ring standing', () => {
    expect(features.ringFootprint(door, [])).toBeNull();
  });

  it('is null for a ring with no finite top (its sides reach any height)', () => {
    const open = ringEdges.map((e, k) => ({ ...e, id: `slow-doors-d1-open${k}` }));
    for (const e of open) giveBand(door, e, { bottom: 0, top: Infinity });
    expect(features.ringFootprint(door, open)).toBeNull();
  });
});

describe('heldCeilings', () => {
  it('has none with Ring Roof off', () => {
    setDoor('scifi', { fragmentRing: true, ringRoof: false });
    landedRing();
    expect(features.heldCeilings(scene)).toHaveLength(0);
  });

  it('has none with Ring Roof on but the ring not landed (no ring edges placed)', () => {
    expect(features.heldCeilings(scene)).toHaveLength(0);
  });

  it("has one ceiling at the ring's top for a landed ring with Ring Roof", () => {
    landedRing();
    const held = features.heldCeilings(scene);
    expect(held).toHaveLength(1);
    expect(held[0].top).toBe(10);
  });

  it('has one ceiling at Door Top for an Airlock with Ceiling and Ceiling Holds Tokens', () => {
    setDoor('airlock', { ceiling: true, ceilingHolds: true });
    const held = features.heldCeilings(scene);
    expect(held).toHaveLength(1);
    expect(held[0].top).toBe(10);
  });

  it('has none for Ceiling without Ceiling Holds Tokens', () => {
    setDoor('airlock', { ceiling: true, ceilingHolds: false });
    expect(features.heldCeilings(scene)).toHaveLength(0);
  });

  it('has none with no finite Door Top', () => {
    setDoor('airlock', { ceiling: true, ceilingHolds: true, doorTop: DOOR_FULL });
    expect(features.heldCeilings(scene)).toHaveLength(0);
  });
});

describe('ceilingStop', () => {
  const tok = { width: 1, height: 1, name: 'Ogre', getCenterPoint };
  // A 1x1 token's top-left is its centre - 50.
  const at = (cx, cy, elevation) => ({ x: cx - 50, y: cy - 50, elevation });
  const gap = 0.1;
  let ceilings;
  const stop = (path, height) => features.ceilingStop(tok, path, ceilings, { gap, height });

  beforeEach(() => {
    landedRing();
    ceilings = features.heldCeilings(scene);
  });

  it('stops a token rising out of the ring just under the roof, in place', () => {
    const s = stop([at(100, 0, 0), at(100, 0, 20)]);
    expect(s.index).toBe(1);
    expect(s.waypoint.elevation).toBeCloseTo(9.9, 9);
    expect(s.waypoint.x).toBe(50);
  });

  it('lands a token dropping in from above on the roof', () => {
    expect(stop([at(100, 0, 20), at(100, 0, 0)]).waypoint.elevation).toBe(10);
  });

  it('lets a token rise under the roof', () => {
    expect(stop([at(100, 0, 0), at(100, 0, 8)])).toBeNull();
  });

  it('lets a token outside the ring rise', () => {
    expect(stop([at(100, 400, 0), at(100, 400, 30)])).toBeNull();
  });

  it('holds a token already at the roof pushing up there', () => {
    expect(stop([at(100, 0, 9.9), at(100, 0, 10)])?.waypoint.elevation).toBe(9.9);
  });

  // 1.47.41: by the token's height (Jarminator: a 5 ft token under an 8 ft roof rises 3 ft).
  it('stops the feet of a 5 ft token under a 10 ft roof at 5 ft (head at the roof)', () => {
    expect(stop([at(100, 0, 0), at(100, 0, 20)], 5).waypoint.elevation).toBe(5);
  });

  it('lets a token rise until its head touches', () => {
    expect(stop([at(100, 0, 0), at(100, 0, 5)], 5)).toBeNull();
  });

  it('lets a token rise with its head under the roof', () => {
    expect(stop([at(100, 0, 0), at(100, 0, 4)], 5)).toBeNull();
  });

  it('keeps a token whose head is already past the roof from rising', () => {
    expect(stop([at(100, 0, 6), at(100, 0, 8)], 5).waypoint.elevation).toBe(6);
  });

  it('still lands a tall token coming down on the roof', () => {
    expect(stop([at(100, 0, 20), at(100, 0, 0)], 5).waypoint.elevation).toBe(10);
  });

  it('keeps a token taller than the room from rising at all', () => {
    expect(stop([at(100, 0, 0), at(100, 0, 3)], 12)).not.toBeNull();
  });

  it("crosses no ceiling walking on the roof (its sides are the ring's)", () => {
    expect(stop([at(100, 0, 10), at(300, 0, 10)])).toBeNull();
  });

  it('cuts a path of several waypoints at the segment that crosses', () => {
    expect(stop([at(100, 0, 0), at(100, 0, 5), at(100, 0, 30), at(100, 300, 30)]).index).toBe(2);
  });
});

describe('onPreMoveToken', () => {
  const at = (cx, cy, elevation) => ({ x: cx - 50, y: cy - 50, elevation });
  const tokenDoc = {
    width: 1, height: 1, name: 'Ogre', depth: 1, x: 50, y: -50, elevation: 0, getCenterPoint, parent: scene,
    move: (wps, o) => { moves.push({ wps, o }); return Promise.resolve(); },
  };
  setEye(tokenDoc, 5);
  const movement = { origin: at(100, 0, 0), passed: { waypoints: [at(100, 0, 20)] }, pending: { waypoints: [] }, method: 'dragging' };

  beforeAll(() => { canvas.scene = scene; });

  beforeEach(() => {
    landedRing();
    moves.length = 0;
    warnings.length = 0;
    vi.useFakeTimers({ toFake: ['setTimeout'] });
  });

  afterEach(() => { vi.useRealTimers(); });

  it('refuses a player rising out with a warning, then moves the token until its head (eye at 5 ft) meets the 10 ft roof', () => {
    expect(features.onPreMoveToken(tokenDoc, movement)).toBe(false);
    expect(warnings).toEqual(['SLOWDOORS.CeilingStop:Ogre']);
    vi.runAllTimers();
    expect(moves).toHaveLength(1);
    expect(moves[0].wps.at(-1).elevation).toBe(5);
    expect(moves[0].o.method).toBe('dragging');
  });

  it('holds the GM too', () => {
    game.user.isGM = true;
    expect(features.onPreMoveToken(tokenDoc, movement)).toBe(false);
  });

  it('lets the GM with unconstrained movement (ghost) pass', () => {
    game.user.isGM = true;
    ghost.active = true;
    expect(features.onPreMoveToken(tokenDoc, movement)).toBeUndefined();
  });

  it('lets an unconstrained movement pass', () => {
    expect(features.movesUnconstrained({ constrainOptions: { ignoreWalls: true } })).toBe(true);
  });

  it("ignores a player's tool state", () => {
    ghost.active = true;
    expect(features.movesUnconstrained({})).toBe(false);
  });

  it('refuses a token already at the roof, with nothing to move', () => {
    const result = features.onPreMoveToken({ ...tokenDoc, depth: undefined, elevation: 9.9 }, { origin: at(100, 0, 9.9), passed: { waypoints: [at(100, 0, 15)] } });
    vi.runAllTimers();
    expect(result).toBe(false);
    expect(moves).toHaveLength(0);
    expect(warnings).toHaveLength(1);
  });

  it('allows a 5 ft token rising to 4 ft under a 10 ft roof', () => {
    expect(features.onPreMoveToken(tokenDoc, { origin: at(100, 0, 0), passed: { waypoints: [at(100, 0, 4)] } })).toBeUndefined();
  });
});
