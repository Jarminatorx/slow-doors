import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { asPolygon } from '../../support/geometry.js';
import { coords, cfgs, giveBand, loadHeights, token, wallProfileApi } from '../../support/heights.js';
import { features, host } from '../../support/slow-doors.js';

let door, flags, wallDoc;

beforeAll(async () => {
  door = await loadHeights();
  ({ flags, wallDoc } = door);
});

beforeEach(() => door.reset());

const lintels = () => door.edges((e) => e.id?.includes('door1-lintel'));
const bounds = (edges) => edges.map((e) => [host.pieceBand(e).bottom, host.pieceBand(e).top]);
const fromEye = (origin, eye, more = {}) => asPolygon({ origin, config: { source: { object: token(eye) } }, ...more });
const blocks = (sweep, edge) => host.revealEdgeInclusion.call(sweep, () => true, edge);
// Runs the _identifyEdges wrapper over one edge and returns what the sweep keeps in its place.
const identify = (sweep, edge) => {
  const set = new Set([edge]);
  features.revealIdentifyEdges.call(asPolygon({ ...sweep, edges: set }), () => null);
  return [...set][0];
};

// 1.44.6: the wall above / below an open doorway stops sight for eyes there.
describe('lintels (1.44.6)', () => {
  const origin = { x: 100, y: 300 };
  const sees = (edge, eye) => blocks(eye === undefined ? asPolygon({ origin }) : fromEye(origin, eye), edge) === false;
  const place = (openness) => door.place(door.shape(openness));

  beforeEach(() => door.animate('ascend'));

  describe('a 0.5 ft doorway in a 0..57 ft wall, open', () => {
    let L;
    beforeEach(() => {
      door.setWall(0, 57);
      flags.doorTop = 0.5;
      place(1);
      L = lintels();
    });

    it('places a sight-only blocker from 0.5 to 57 ft', () => {
      expect(bounds(L)).toEqual([[0.5, 57]]);
      expect(L[0]).toMatchObject({ sight: 20, light: 0, move: 0 });
    });

    it('blocks a standing eye (5.3 ft); an eye on the floor sees through', () => {
      expect(sees(L[0], 5.3)).toBe(false);
      expect(sees(L[0], 0)).toBe(true);
    });

    it('counts the doorway as open with no source object', () => {
      expect(sees(L[0])).toBe(true);
    });

    it('leaves an open doorway open with no heights (Advanced Vision off), whatever Door Top says', () => {
      globalThis.WALL_HEIGHT_ON = false;
      expect(sees(L[0], 5.3)).toBe(true);
    });
  });

  describe('a 32..60 ft doorway in a wall with no top', () => {
    beforeEach(() => {
      door.setWall(0, Infinity);
      flags.doorBottom = 32; flags.doorTop = 60;
    });

    const sorted = () => lintels().sort((a, b) => host.pieceBand(a).bottom - host.pieceBand(b).bottom);

    it('places blockers under 32 and over 60 ft when open', () => {
      place(1);
      expect(bounds(sorted())).toEqual([[0, 32], [60, Infinity]]);
    });

    it("blocks a token on the floor and one at 70 ft; one at 40 ft sees through", () => {
      place(1);
      const L = sorted();
      const blocked = (eye) => L.some((l) => !sees(l, eye));
      expect(blocked(0)).toBe(true);
      expect(blocked(40)).toBe(false);
      expect(blocked(70)).toBe(true);
    });

    it('places the blockers while moving too', () => {
      place(0.4);
      expect(lintels()).toHaveLength(2);
    });

    it("keeps them on a panel placed shut (an Airlock's or barred door's; a plain shut door uses its wall's Edge)", () => {
      place(0);
      expect(lintels()).toHaveLength(2);
    });
  });

  it('a wall with no top, Door Top at Auto: the wall above the 8 ft doorway goes up for ever (1.44.13: one rule for every wall)', () => {
    door.setWall(0, Infinity);
    place(1);
    expect(bounds(lintels())).toEqual([[8, Infinity]]);
  });

  it('a 12 ft wall at Auto: blocked over the 8 ft doorway', () => {
    door.setWall(0, 12);
    place(1);
    expect(lintels()).toHaveLength(1);
    expect(host.pieceBand(lintels()[0]).bottom).toBe(8);
  });
});

describe('looking down through an open doorway from above its top (1.44.10)', () => {
  const viewer = { x: 100, y: -300 };
  let lin;
  const sweep = (eye) => identify(fromEye(viewer, eye), lin);

  beforeEach(() => {
    door.animate('ascend');
    door.setWall(0, 30);
    flags.doorTop = 12;
    door.place(door.shape(1));
    lin = lintels()[0];
  });

  it('marks the wall above the doorway as a lintel, with no unused floor field (1.47.26)', () => {
    expect(host.pieceBand(lin).lintel).toBe(true);
    expect(host.pieceBand(lin)).not.toHaveProperty('floor');
  });

  it('shows an eye at 15.3 ft over a 12 ft doorway the floor beyond, out to 15.3 / 3.3 of its distance to the door', () => {
    const moved = sweep(15.3);
    const k = 15.3 / (15.3 - 12);
    const want = (p) => [viewer.x + (p.x - viewer.x) * k, viewer.y + (p.y - viewer.y) * k];
    expect(moved.a.x).toBeCloseTo(want(lin.a)[0], 6);
    expect(moved.a.y).toBeCloseTo(want(lin.a)[1], 6);
    expect(moved.b.y).toBeCloseTo(want(lin.b)[1], 6);
  });

  it('shows less of the floor beyond from higher up', () => {
    expect(sweep(25).a.y).toBeLessThan(sweep(15.3).a.y);
  });

  it("leaves the lintel alone without Wall Profile's heights (it doesn't block then anyway)", () => {
    globalThis.WALL_HEIGHT_ON = false;
    expect(sweep(15.3)).toBe(lin);
  });
});

// 1.47.1: a wall raised off the ground (7.5-94 ft), Door 11-29 ft, eye at 40 ft:
// the shut leaf in the doorway's line is seen under like the wall (no flash of a
// wall at the door's line as it starts to open or finishes closing).
describe('a shut Swing in a raised wall (1.47.1)', () => {
  const viewer = { x: 100, y: -300 };
  const kUnder = 40 / (40 - 7.5);
  let leaf, f;
  const sweep = (edge, eye) => identify(fromEye(viewer, eye), edge);
  const pushedBy = (moved, edge) => (moved.a.y - viewer.y) / (edge.a.y - viewer.y);
  const reach = (moved) => Math.hypot(moved.b.x - viewer.x, moved.b.y - viewer.y) / Math.hypot(f.bx - viewer.x, f.by - viewer.y);
  const onLine = (id, object = leaf.object) => new leaf.constructor(new PIXI.Point(f.ax, f.ay), new PIXI.Point(f.bx, f.by), { id, object });

  beforeEach(() => {
    door.animate('swing');
    door.setWall(7.5, 94);
    flags.doorTop = 29; flags.doorBottom = 11;
    door.place(door.shape(0));
    leaf = door.edges((e) => e.id?.includes('door1-leaf') && !e.id.endsWith('-lit'))[0];
    f = host.pieceBand(leaf).frame;
  });

  it(`sees the shut leaf under the raised wall, pushed ${kUnder.toFixed(2)}x like the wall`, () => {
    const moved = sweep(leaf, 40);
    expect(moved).not.toBe(leaf);
    expect(pushedBy(moved, leaf)).toBeCloseTo(kUnder, 6);
  });

  // 1.47.12: a leaf just starting to swing (1.5 px off the line at its free end) is pushed from the line: no wedge.
  it("lands a just-swinging leaf's free end on the wall's see-under line (1.47.12)", () => {
    const len = Math.hypot(f.bx - f.ax, f.by - f.ay);
    const nx = -(f.by - f.ay) / len;
    const ny = (f.bx - f.ax) / len;
    const toward = Math.sign((viewer.x - f.ax) * nx + (viewer.y - f.ay) * ny) || 1;
    const nudged = new leaf.constructor(new PIXI.Point(f.ax, f.ay), new PIXI.Point(f.bx + nx * 1.5 * toward, f.by + ny * 1.5 * toward), { id: 'slow-doors-door1-nudge', object: leaf.object });
    giveBand(wallDoc, nudged, host.pieceBand(leaf));
    const moved = sweep(nudged, 40);
    const want = { x: viewer.x + (f.bx - viewer.x) * kUnder, y: viewer.y + (f.by - viewer.y) * kUnder };
    expect(moved).not.toBe(nudged);
    expect(Math.hypot(moved.b.x - want.x, moved.b.y - want.y)).toBeLessThan(1e-6);
  });

  // 1.47.23: a barred Ascend door's bar, on the door's line and risen off the floor (bottom 15).
  it("pushes a risen bar by its own bottom, not the wall's (1.47.23)", () => {
    const bar = onLine('slow-doors-door1-leafA-bar0');
    giveBand(wallDoc, bar, { bottom: 15, top: 19.5, frame: f, risen: true });
    expect(reach(sweep(bar, 40))).toBeCloseTo(40 / (40 - Math.max(15, f.wallBottom)), 6);
  });

  it("keeps the wall's bottom for a piece standing in the doorway (not risen), as before", () => {
    const flat = onLine('slow-doors-door1-leafA-bar1');
    giveBand(wallDoc, flat, { bottom: 15, top: 19.5, frame: f });
    expect(reach(sweep(flat, 40))).toBeCloseTo(40 / (40 - f.wallBottom), 6);
  });

  // 1.47.2: a token at 25 ft with its eye at 30.3 ft is seen from its eye, as Wall Profile uses.
  it("sees under from the token's eye, not its feet (1.47.2)", () => {
    const moved = identify({ origin: viewer, config: { source: { object: token(30.3, 25) } } }, leaf);
    expect(pushedBy(moved, leaf)).toBeCloseTo(30.3 / (30.3 - 7.5), 6);
  });

  // 1.47.3: a span that starts at the token's feet (a move: 25 .. 30.3): the eye is still its eye.
  it("pushes a 25..30.3 move span like Wall Profile's wall (1.47.3)", () => {
    const moved = identify({ origin: viewer, config: { type: 'move', source: { object: token(30.3, 25) } } }, leaf);
    expect(pushedBy(moved, leaf)).toBeCloseTo(30.3 / (30.3 - 7.5), 6);
  });

  // 1.47.18: the ground is the sweep's own level's base, not the viewed level's.
  describe("the sweep's level (1.47.18)", () => {
    let was;
    beforeEach(() => { was = canvas.level; canvas.level = { elevation: { base: 0 } }; });
    afterEach(() => { canvas.level = was; });

    it("takes the ground from the sweep's level (base 5)", () => {
      const moved = identify({ origin: viewer, level: { elevation: { base: 5 } }, config: { source: { object: token(30.3, 25) } } }, leaf);
      expect(pushedBy(moved, leaf)).toBeCloseTo((30.3 - 5) / (30.3 - 7.5), 6);
    });

    it('takes the bottom of a level with only a bottom', () => {
      const moved = identify({ origin: viewer, level: { elevation: { bottom: 2 } }, config: { source: { object: token(30.3) } } }, leaf);
      expect(pushedBy(moved, leaf)).toBeCloseTo((30.3 - 2) / (30.3 - 7.5), 6);
    });
  });

  describe("Wall Profile's floorAt (1.47.30)", () => {
    const sweepThis = () => asPolygon({ origin: viewer, level: { elevation: { base: 5 } }, config: { source: { object: token(30.3) } } });
    const floorAt = wallProfileApi.floorAt;
    afterEach(() => { wallProfileApi.floorAt = floorAt; });

    it("is the ground, whatever the level's base", () => {
      const asked = [];
      wallProfileApi.floorAt = ({ poly }) => { asked.push(poly); return 3; };
      const set = new Set([leaf]);
      const sweep = { ...sweepThis(), edges: set };
      features.revealIdentifyEdges.call(sweep, () => null);
      expect(pushedBy([...set][0], leaf)).toBeCloseTo((30.3 - 3) / (30.3 - 7.5), 6);
      expect(asked[0]).toBe(sweep);
    });
  });

  // 1.47.18: a Proximity piece the viewer sees through by its threshold isn't pushed; one that blocks is.
  describe('Proximity pieces (1.47.18)', () => {
    const sightSweep = () => ({ origin: viewer, config: { type: 'sight', externalRadius: 7, source: { object: token(30.3) } } });
    const piece = (sight, pass) => {
      const p = new leaf.constructor(leaf.a, leaf.b, { id: leaf.id, object: leaf.object, sight, threshold: { sight: pass ? 1e6 : 1e-3 } });
      giveBand(wallDoc, p, host.pieceBand(leaf));
      const applyThreshold = p.applyThreshold;
      p.applyThreshold = (type, o, r) => { p.asked = [type, o, r]; return applyThreshold.call(p, type, o, r); };
      return p;
    };

    it("leaves a piece seen through alone, asking its threshold with the sweep's origin and radius", () => {
      const through = piece(30, true);
      expect(identify(sightSweep(), through)).toBe(through);
      expect(through.asked).toEqual(['sight', { ...viewer, elevation: 0 }, 7]);
    });

    it('pushes a piece that blocks for this viewer, as before', () => {
      const blocking = piece(30, false);
      expect(identify(sightSweep(), blocking)).not.toBe(blocking);
    });

    it('pushes a Normal piece whatever a stray threshold says', () => {
      const plain = piece(20, true);
      expect(identify(sightSweep(), plain)).not.toBe(plain);
    });
  });

  // 1.47.2: a token whose feet are below Door Top but eye above it: a piece beyond the doorway blocks.
  it('blocks with a piece beyond the doorway for feet 25, eye 30.3, Door Top 29: it is reached through the doorway (1.47.2)', () => {
    const beyond = { id: 'bx', a: { x: 20, y: 60 }, b: { x: 80, y: 60 } };
    giveBand(wallDoc, beyond, host.pieceBand(leaf));
    expect(blocks({ origin: viewer, config: { source: { object: token(30.3, 25) } } }, beyond)).toBe(true);
  });

  // 1.47.8: a piece out of the door's line (a swung leaf) with its bottom above the ground is seen under by its own bottom.
  describe("pieces off the door's line (1.47.8)", () => {
    const offPiece = (id, bottom) => {
      const at = { x: (f.ax + f.bx) / 2 - 40, y: (f.ay + f.by) / 2 + 60 };
      const e = new leaf.constructor(new PIXI.Point(at.x - 30, at.y), new PIXI.Point(at.x + 30, at.y), { id });
      giveBand(wallDoc, e, { bottom, top: 19.5, frame: f });
      return e;
    };

    it("sees a swung leaf at 11.5–19.5 from an 18 ft eye under to 18 / 6.5 of its distance, as Wall Profile's wall rule", () => {
      const swung = offPiece('swung', 11.5);
      const moved = sweep(swung, 18);
      expect(moved).not.toBe(swung);
      expect(pushedBy(moved, swung)).toBeCloseTo(18 / (18 - 11.5), 6);
    });

    it('leaves a piece standing on the ground alone: nothing to see under', () => {
      const grounded = offPiece('g', 0);
      expect(sweep(grounded, 18)).toBe(grounded);
    });
  });

  // 1.47.9: the shut door's own wall is seen under by Wall Bottom too; api.managesWall says so.
  describe("the shut door's own wall (1.47.9)", () => {
    it("api.managesWall is true for Slow Doors' door, false otherwise", () => {
      expect(features.api.managesWall('door1')).toBe(true);
      expect(features.api.managesWall('nope')).toBe(false);
    });

    it(`is seen under like its pieces (${kUnder.toFixed(3)}x) from an eye at 40, so the swing's end matches`, () => {
      const real = onLine(wallDoc.object.edge.id, { document: wallDoc });
      const moved = sweep(real, 40);
      expect(moved).not.toBe(real);
      expect(pushedBy(moved, real)).toBeCloseTo(kUnder, 6);
    });

    it("keeps Wall Profile's own result for an eye below Wall Bottom", () => {
      const real = onLine(wallDoc.object.edge.id, { document: wallDoc });
      expect(sweep(real, 5)).toBe(real);
    });

    // 1.47.10: found by its Wall, whatever the edge's id (a level's copy), and asked fresh each sweep.
    it("pushes the wall's edge under another id too (1.47.10)", () => {
      const copy = onLine('door1.level2', { document: wallDoc });
      expect(sweep(copy, 40)).not.toBe(copy);
    });

    // 1.47.11: V14's wall Edge carries the WallDocument itself as its object.
    it("pushes V14's wall Edge with the WallDocument as its object (1.47.11)", () => {
      const v14 = onLine('wall.door1', Object.assign(Object.create(wallDoc), { documentName: 'Wall' }));
      expect(sweep(v14, 40)).not.toBe(v14);
    });

    it("doesn't take our own edges for the wall", () => {
      const ours = onLine('slow-doors-door1-x', { document: wallDoc });
      expect(sweep(ours, 40)).toBe(ours);
    });

    it("drops the wall when pushed right out of the sweep's box", () => {
      const real = onLine(wallDoc.object.edge.id, { document: wallDoc });
      const set = new Set([real]);
      const box = { x: viewer.x - 5, y: viewer.y - 5, width: 10, height: 10 };
      features.revealIdentifyEdges.call(asPolygon({ origin: viewer, config: { source: { object: token(40) }, boundingBox: box }, edges: set }), () => null);
      expect(set.size).toBe(0);
    });
  });

  describe('the wall around the raised doorway', () => {
    it('sees under the wall below it too', () => {
      const below = lintels().find((e) => host.pieceBand(e)?.top === 11);
      expect(below).toBeDefined();
      expect(sweep(below, 40)).not.toBe(below);
    });

    // 1.47.8: down to the ground (Wall Profile's), not Door Bottom.
    it("looks down through the doorway to the ground past the wall above it, as Wall Profile's strips, always further than seeing under the wall", () => {
      const above = lintels().find((e) => host.pieceBand(e)?.bottom === 29);
      const kDown = (40 - 0) / (40 - 29);
      expect(pushedBy(sweep(above, 40), above)).toBeCloseTo(kDown, 6);
      expect(kDown).toBeGreaterThan(kUnder);
    });
  });

  it('leaves a wall standing on the ground alone: nothing to see under', () => {
    door.setWall(0, 94);
    door.place(door.shape(0));
    const grounded = door.edges((e) => e.id?.includes('door1-leaf') && !e.id.endsWith('-lit'))[0];
    expect(sweep(grounded, 40)).toBe(grounded);
  });
});

describe('one height model for every door type (1.44.13)', () => {
  const room = { x: 100, y: -150 };
  const pod = { x: 100, y: 150 }; // the door runs along y = 0; pods and leaves bulge to +y
  const piecesOf = () => door.edges((e) => String(e.id).startsWith('slow-doors-door1-')
    && !e.id.includes('-lintel') && !e.id.includes('-reveal') && !e.slowDoorsLight);
  const blocksFrom = (edge, viewer, eye) => blocks(fromEye(viewer, eye), edge);

  beforeEach(() => {
    door.setWall(0, 31);
    flags.doorTop = 12;
  });

  describe('a shut Airlock with no Ceiling (it keeps a panel)', () => {
    let shell;
    beforeEach(() => {
      door.animate('airlock');
      door.place(door.shape(0));
      shell = piecesOf();
    });

    it('stands the shell 12 ft (Door Top), not 31 (its wall)', () => {
      expect(shell.length).toBeGreaterThan(0);
      for (const e of shell) {
        expect(e.object).toBeNull();
        expect(host.pieceBand(e).top).toBe(12);
      }
    });

    it('lets a token at 90 ft (above the 31 ft wall) see over the shell', () => {
      for (const e of shell) expect(blocksFrom(e, room, 95.3)).toBe(false);
    });

    it("blocks at 15 ft on the room side: it's reached through the doorway, under the wall above it", () => {
      for (const e of shell) expect(blocksFrom(e, room, 20.3)).toBe(true);
    });

    it('lets you look over it at 15 ft outside it', () => {
      for (const e of shell) expect(blocksFrom(e, pod, 20.3)).toBe(false);
    });

    it('blocks a standing token from either side', () => {
      for (const e of shell) {
        expect(blocksFrom(e, pod, 5.3)).toBe(true);
        expect(blocksFrom(e, room, 5.3)).toBe(true);
      }
    });
  });

  describe('an open Swing, its leaf swung to +y', () => {
    let leaf;
    beforeEach(() => {
      door.animate('swing');
      door.place(door.shape(1));
      leaf = piecesOf()[0];
    });

    it('lets you see over an open leaf in your own room, your eye above it', () => {
      expect(leaf).toBeDefined();
      expect(blocksFrom(leaf, pod, 20.3)).toBe(false);
    });

    it('blocks with the same leaf beyond the doorway, eye above the doorway: it is reached under the wall above', () => {
      expect(blocksFrom(leaf, room, 20.3)).toBe(true);
    });

    it('lets you see over it from above the whole wall', () => {
      expect(blocksFrom(leaf, room, 40)).toBe(false);
    });
  });

  describe("shut Curtains: folds stand in the doorway's own line", () => {
    let folds;
    beforeEach(() => {
      door.animate('curtains');
      door.place(door.shape(0.2));
      folds = piecesOf();
    });

    it("stands the folds in the doorway's band too", () => {
      expect(folds.length).toBeGreaterThan(0);
      for (const e of folds) expect(host.pieceBand(e)?.top).toBe(12);
    });

    it('keeps a fold blocking when seen through the doorway from above it', () => {
      expect(folds.some((e) => blocksFrom(e, room, 20.3))).toBe(true);
    });
  });

  describe('a Revolving door with Ceiling', () => {
    beforeEach(() => {
      door.animate('revolving');
      flags.ceiling = true;
    });

    it('roofs its drum, straddling the wall', () => {
      const { roof } = door.shape(0);
      expect(roof?.both).toBeTruthy();
      expect(roof.polygon.length).toBeGreaterThanOrEqual(16);
    });

    it('allows no looking down through the roofed drum from either side', () => {
      door.place(door.shape(0));
      const rlin = lintels()[0];
      const look = (viewer) => identify(fromEye(viewer, 20.3), rlin);
      expect(look(room)).toBe(rlin);
      expect(look(pod)).toBe(rlin);
    });

    it('shows its roof from either side above it', () => {
      door.place(door.shape(0));
      host.showRoofs(host.doors, [token(20.3, 15, { center: room })]);
      expect(host.doors.get('door1').roof.g.visible).toBe(true);
    });

    // 1.47.0: a Revolving door pushed round by a walking token keeps its roof.
    it('frames and roofs a walk-through Revolving like a clicked one (1.47.0)', () => {
      const pushed = host.pushedShape(host.doorView(wallDoc, { coords, animation: cfgs.revolving, bars: [] }), { s: 0.4, side: 1, at: 0.7, gap: 30 });
      expect(pushed.roof).toBeTruthy();
      expect(pushed.frame).toBeTruthy();
      expect(pushed.pieces.filter((p) => p.role === 'lintel').length).toBeGreaterThan(0);
    });
  });

  describe('an Airlock roof seen from the room side', () => {
    beforeEach(() => {
      door.animate('airlock');
      flags.ceiling = true;
      door.place(door.shape(0));
    });

    it('is hidden at 15 ft (behind the wall)', () => {
      host.showRoofs(host.doors, [token(20.3, 15, { center: room })]);
      expect(host.doors.get('door1').roof.g.visible).toBe(false);
    });

    it('shows above the 31 ft wall', () => {
      host.showRoofs(host.doors, [token(95.3, 90, { center: room })]);
      expect(host.doors.get('door1').roof.g.visible).toBe(true);
    });
  });

  // 1.47.0: pieces standing in the doorway (louvre slats turning on their
  // middles, a sliding leaf) are reached through it from either side, at any
  // eye above Door Top; rounding no longer decides.
  describe('pieces standing in the doorway (1.47.0)', () => {
    beforeEach(() => door.animate('louvres'));

    it.each([0.13, 0.37, 0.5, 0.81])('louvres at %s: every slat blocks an eye at 15 ft, from either side', (t) => {
      door.place(door.shape(t));
      const slats = piecesOf().filter((e) => e.id.includes('-slat'));
      expect(slats.length).toBeGreaterThan(2);
      for (const e of slats) {
        expect(blocksFrom(e, room, 20.3)).toBe(true);
        expect(blocksFrom(e, pod, 20.3)).toBe(true);
      }
    });

    it("blocks with a leaf on the door's line whatever the rounding", () => {
      door.place(door.shape(0.81));
      const pb = host.pieceBand(piecesOf().find((e) => host.pieceBand(e)));
      expect(pb).toBeDefined();
      const above = { id: 'x', a: { x: 10, y: 1e-9 }, b: { x: 90, y: 1e-9 } };
      giveBand(wallDoc, above, pb);
      const below = { ...above, a: { x: 10, y: -1e-9 }, b: { x: 90, y: -1e-9 } };
      for (const e of [above, below]) {
        expect(blocksFrom(e, room, 20.3)).toBe(true);
        expect(blocksFrom(e, pod, 20.3)).toBe(true);
      }
    });
  });
});
