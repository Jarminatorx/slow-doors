import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { Edge } from '../../support/foundry.js';
import { piecesOf } from '../../support/geometry.js';
import { cfgs, coords, loadHeights, token } from '../../support/heights.js';
import { lightBounds } from '../../support/wall-profile.js';
import { ringPartInRoom } from '../../../scripts/core/reveal.js';
import { irisBlades } from '../../../scripts/core/iris.js';
import { host } from '../../support/slow-doors.js';

let door, flags, wallDoc;

beforeAll(async () => {
  door = await loadHeights();
  ({ flags, wallDoc } = door);
});

beforeEach(() => door.reset());

const size = (p) => Math.hypot(p.segment[2] - p.segment[0], p.segment[3] - p.segment[1]);
const scifi = (openness = 1) => host.typeShape(host.doorView(wallDoc, { coords, animation: cfgs.scifi, bars: [] }), openness);
const pieceCount = () => scifi().images.pieces.length;
const bandsOf = (shape) => piecesOf(shape, 'fragment').map((p) => p.band);
const segmentsOf = (shape) => piecesOf(shape, 'fragment').map((p) => p.segment);

describe('Piece Scale: Iris', () => {
  const blade = (openness, scale) => irisBlades(coords, openness, 8, 1, scale).pieces[0];

  it('x3 makes the blades three times their size when open', () => {
    const closed = blade(0, 3);
    const open = blade(1, 3);
    expect(size(open) / size(closed)).toBeCloseTo(3, 6);
    expect(open.thickness).toBe(3);
  });

  it('x1 grows nothing', () => {
    const open = blade(1, 1);
    expect(Math.abs(size(open) - size(blade(0, 3)))).toBeLessThan(1e-6);
    expect(open.thickness).toBe(1);
  });

  it('Auto keeps ring-filling blades, twice as thick', () => {
    const auto = blade(1, null);
    expect(size(auto)).toBeGreaterThan(size(blade(0, 3)) * 4);
    expect(auto.thickness).toBe(2);
  });
});

describe('Sci-fi', () => {
  beforeEach(() => {
    door.animate('scifi');
    flags.blastRadius = 10;
  });

  describe('Piece Scale', () => {
    it('x0.5 halves the pieces when open', () => {
      flags.pieceScale = 0.5;
      const open = scifi().images.pieces[0];
      expect(size(open) / size(scifi(0).images.pieces[0])).toBeCloseTo(0.5, 6);
      expect(open.thickness).toBe(0.5);
    });

    it("makes scaled pieces half the doorway's height too", () => {
      flags.pieceScale = 0.5;
      const shape = scifi();
      expect(bandsOf(shape).length).toBeGreaterThan(0);
      for (const b of bandsOf(shape)) {
        expect(b.bottom).toBe(0);
        expect(b.top).toBeCloseTo(4, 6);
      }
    });

    it('goes down to 10%', () => {
      flags.pieceScale = 0.1;
      expect(scifi().images.pieces[0].thickness).toBeLessThan(0.11);
    });

    it('at Auto with no scatter keeps full-height pieces', () => {
      expect(bandsOf(scifi()).filter(Boolean)).toHaveLength(0);
    });

    it('grown past its size (1.47.3), places each piece by its own height, blocking sight within its band', () => {
      flags.pieceScale = 3;
      const shape = scifi(0.8);
      expect(shape.images.byHeight).toBeTruthy();
      expect(bandsOf(shape).filter(Boolean).length).toBeGreaterThan(0);
      door.place(shape);
      expect(door.edges((e) => e.id?.includes('door1-bit') && e.sight === 20).length).toBeGreaterThan(0);
    });

    it('keeps shrunk pieces on the floor, blocking as before', () => {
      flags.pieceScale = 0.5;
      expect(bandsOf(scifi(0.8)).every((b) => b.bottom === 0)).toBe(true);
    });
  });

  describe('Density (1.47.31)', () => {
    let n1;
    beforeEach(() => { n1 = pieceCount(); });

    it('200% makes twice the fragments', () => {
      flags.fragmentDensity = 2;
      expect(pieceCount()).toBe(2 * n1);
    });

    it('is held to 400%', () => {
      flags.fragmentDensity = 9;
      expect(pieceCount()).toBe(4 * n1);
    });

    it('50% makes half the fragments (1.47.33)', () => {
      flags.fragmentDensity = 0.5;
      expect(pieceCount()).toBe(Math.max(2, Math.round(n1 / 2)));
    });

    it('is held to 25%', () => {
      flags.fragmentDensity = 0.01;
      expect(pieceCount()).toBe(Math.max(2, Math.round(n1 / 4)));
    });
  });

  describe('Closed Ring (1.47.31)', () => {
    it('off leaves no ring gaps', () => {
      expect(piecesOf(scifi(), 'ring')).toHaveLength(0);
    });

    describe('on', () => {
      beforeEach(() => { flags.fragmentRing = true; });

      it('joins each landed piece and each gap to its neighbour, all round', () => {
        const r = scifi();
        expect(piecesOf(r, 'ring')).toHaveLength(2 * r.images.pieces.filter((p) => !p.hidden).length);
      });

      it("runs each ring edge between pieces' ends", () => {
        const r = scifi();
        const ends = r.images.pieces.flatMap((p) => [[p.segment[0], p.segment[1]], [p.segment[2], p.segment[3]]]);
        const atEnd = (x, y) => ends.some(([ex, ey]) => Math.hypot(ex - x, ey - y) < 1e-6);
        expect(piecesOf(r, 'ring').map((p) => p.segment).filter((g) => !(atEnd(g[0], g[1]) && atEnd(g[2], g[3])))).toEqual([]);
      });

      it('placed, stops movement only: sight, light and sound pass (1.47.33)', () => {
        door.place(scifi());
        const ring = door.edges((e) => /-ring\d+$/.test(e.id));
        expect(ring.length).toBeGreaterThan(0);
        for (const e of ring) expect(e).toMatchObject({ move: 20, sight: 0, light: 0, sound: 0 });
      });

      it('leaves no ring while pieces are still flying', () => {
        expect(piecesOf(scifi(0.6), 'ring')).toHaveLength(0);
      });

      it('leaves no ring for pieces floating overhead (Piece Scale 200%)', () => {
        flags.pieceScale = 2;
        expect(piecesOf(scifi(), 'ring')).toHaveLength(0);
      });

      it("with Height Scatter, stands each gap from the lower piece's bottom to the higher one's top", () => {
        flags.fragmentLift = 1;
        const lifted = scifi();
        const ring = piecesOf(lifted, 'ring');
        expect(ring.length).toBeGreaterThan(0);
        for (const p of ring) expect(p.band.top).toBeGreaterThan(p.band.bottom);
      });
    });

    // 1.47.39: movement by the token's feet within the ring's band (a 10 ft ring let a token at 5 ft out).
    describe('movement through the placed ring (1.47.39)', () => {
      let ring, rb, midH, tall;
      const move = (origin, object) => host.revealEdgeInclusion.call({ origin, config: { type: 'move', source: { object } } }, () => true, ring);

      beforeEach(() => {
        flags.fragmentRing = true;
        door.place(door.shape(1));
        ring = door.edges((e) => /-ring\d+$/.test(e.id))[0];
        rb = host.pieceBand(ring);
        midH = (rb.bottom + rb.top) / 2;
        tall = token(rb.top + 6, midH); // its top pokes out above the ring
      });

      it("gives ring edges the doorway's band", () => {
        expect(Number.isFinite(rb?.top)).toBe(true);
      });

      it('blocks a token with its feet inside the band and its head above it', () => {
        expect(move({ x: 0, y: 0, elevation: midH }, tall)).toBe(true);
      });

      it("blocks a token with its feet at the band's bottom", () => {
        expect(move({ x: 0, y: 0, elevation: rb.bottom }, tall)).toBe(true);
      });

      it("lets a token with its feet at the band's top hover over", () => {
        expect(move({ x: 0, y: 0, elevation: rb.top }, tall)).toBe(false);
      });

      it("uses the token's elevation when the origin has none", () => {
        expect(move({ x: 0, y: 0 }, { document: { elevation: midH } })).toBe(true);
      });

      it('lets a token above the ring pass', () => {
        expect(move({ x: 0, y: 0 }, { document: { elevation: rb.top + 1 } })).toBe(false);
      });

      it("keeps Wall Profile's span rule for sight sweeps", () => {
        const sight = { origin: { x: 0, y: 0 }, config: { type: 'sight', source: { object: tall } } };
        expect(host.revealEdgeInclusion.call(sight, () => true, ring)).toBe(false);
      });

      it('blocks at every height without heights', () => {
        globalThis.WALL_HEIGHT_ON = false;
        expect(move({ x: 0, y: 0, elevation: rb.top + 5 }, tall)).toBe(true);
      });
    });

    // 1.47.34: a ring edge crossing a nearby wall is cut at the wall, not dropped (the hole by zigzag walls).
    describe('ring edges by nearby walls (1.47.34)', () => {
      const room = { mx: 0, my: 0, walls: [[50, -100, 50, 100]] };

      it("keeps a ring edge in the door's room whole", () => {
        expect(ringPartInRoom(room, [10, 0, 40, 0])?.[2]).toBe(40);
      });

      it('cuts a ring edge crossing the wall at it', () => {
        const cut = ringPartInRoom(room, [30, 0, 80, 0]);
        expect(cut?.[0]).toBe(30);
        expect(cut?.[2]).toBeCloseTo(50, 6);
      });

      it('cuts the same from its other end', () => {
        const cut = ringPartInRoom(room, [80, 10, 30, 10]);
        expect(cut?.[0]).toBeCloseTo(50, 6);
        expect(cut?.[2]).toBe(30);
      });

      it('drops a ring edge wholly past the wall, as fragments are', () => {
        expect(ringPartInRoom(room, [60, 0, 90, 0])).toBeNull();
      });
    });
  });

  describe('Height Scatter', () => {
    let shape, bands;

    beforeEach(() => {
      flags.fragmentLift = 1;
      shape = scifi();
      bands = bandsOf(shape);
    });

    it('leaves some pieces on the floor and floats others', () => {
      expect(bands.some((b) => b.bottom === 0)).toBe(true);
      expect(bands.some((b) => b.bottom > 1)).toBe(true);
    });

    it("lifts each piece at most a doorway's height, keeping its own height", () => {
      for (const b of bands) {
        expect(b.bottom).toBeLessThanOrEqual(8 + 1e-6);
        expect(b.top - b.bottom).toBeCloseTo(8, 6);
      }
    });

    it('gives raised pieces their lift, and their top as the elevation they are drawn at (1.47.0, 1.47.3)', () => {
      const lifted = shape.images.pieces.filter((p) => p.liftUnits > 1);
      expect(lifted.length).toBeGreaterThan(0);
      for (const p of lifted) expect(p.elevation).toBeCloseTo(p.liftUnits + 8, 6);
    });

    it("gives raised pieces their lift as a share of the doorway's height (the picture grows a third per doorway height, 1.47.6)", () => {
      const lifted = shape.images.pieces.filter((p) => p.liftUnits > 1);
      for (const p of lifted) expect(Math.abs(p.liftShare - p.liftUnits / 8)).toBeLessThan(1e-9);
    });

    it('at Piece Scale 300% places each piece by its own elevation, blocking within its band (1.47.3, no By size)', () => {
      flags.pieceScale = 3;
      const bh = scifi();
      expect(bh.images.byHeight).toBeTruthy();
      expect(bandsOf(bh).length).toBeGreaterThan(0);
      expect(bandsOf(bh).every(Boolean)).toBe(true);
    });

    it('is the same on every call (seeded)', () => {
      expect(bandsOf(scifi())).toEqual(bands);
    });

    it('does not move pieces sideways', () => {
      delete flags.fragmentLift;
      expect(JSON.stringify(segmentsOf(scifi()))).toBe(JSON.stringify(segmentsOf(shape)));
    });

    it('raises pieces as they fly out', () => {
      const half = bandsOf(scifi(0.25));
      expect(Math.max(...half.map((b) => b.bottom))).toBeLessThan(Math.max(...bands.map((b) => b.bottom)));
    });

    it("never lifts a piece through the wall's top", () => {
      door.setWall(0, 10);
      for (const b of bandsOf(scifi())) expect(b.top).toBeLessThanOrEqual(10 + 1e-6);
    });

    // 1.47.6: in a low room the picture still grows by the throw (looks only).
    describe('in a low room (1.47.6)', () => {
      let low, free;
      beforeEach(() => {
        free = shape.images.pieces.filter((p) => !p.hidden);
        door.setWall(0, 10);
        low = scifi().images.pieces.filter((p) => !p.hidden);
      });

      it("draws a piece held down by the wall's top by how high it was thrown", () => {
        expect(low.some((p) => p.liftShare > p.liftUnits / 8 + 0.1)).toBe(true);
      });

      it('draws the same picture size as with no wall top', () => {
        expect(low).toHaveLength(free.length);
        low.forEach((p, i) => expect(Math.abs(p.liftShare - free[i].liftShare)).toBeLessThan(1e-9));
      });

      it('draws each piece among tokens at its real height', () => {
        for (const p of low) expect(p.elevation).toBeLessThanOrEqual(10 + 1e-6);
      });
    });

    it('scatters blast fragments in height too', () => {
      const blast = host.typeShape(host.doorView(wallDoc, { coords, animation: cfgs.blast, bars: [] }), 0.9);
      expect(bandsOf(blast).length).toBeGreaterThan(0);
      expect(bandsOf(blast).every(Boolean)).toBe(true);
    });

    describe('placed', () => {
      let floating;
      const eyeSweep = (eye) => ({ origin: { x: 0, y: 50 }, config: { source: { object: token(eye) } } });
      const look = (eye) => host.revealEdgeInclusion.call(eyeSweep(eye), () => true, floating);

      beforeEach(() => {
        door.place(door.shape(1));
        floating = door.edges((e) => e.id?.includes('-bit') && !e.id.endsWith('-lit'))
          .find((e) => host.pieceBand(e)?.bottom > 3);
      });

      it('gives the door light and the bands through doorPanelShape with Penumbra', () => {
        const panel = door.shape(1);
        expect(panel.doorLight).toBeTruthy();
        expect(bandsOf(panel).some(Boolean)).toBe(true);
      });

      it('gives fragment edges their height band', () => {
        expect(floating).toBeDefined();
      });

      it('lets an eye on the floor see under a floating piece, and blocks one at its height', () => {
        expect(look(0)).toBe(false);
        expect(look(host.pieceBand(floating).bottom + 0.5)).toBe(true);
      });

      it('blocks as before with no elevation known', () => {
        expect(host.revealEdgeInclusion.call({ origin: { x: 0, y: 50 } }, () => true, floating)).toBe(true);
      });

      it("takes a light at 0 ft by its elevation, as Wall Profile's span for a light", () => {
        const light = { origin: { x: 0, y: 50 }, config: { source: { object: { document: { elevation: 0 } } } } };
        expect(host.revealEdgeInclusion.call(light, () => true, floating)).toBe(false);
      });

      it('blocks at every height with no heights (Advanced Vision off), as in Foundry', () => {
        globalThis.WALL_HEIGHT_ON = false;
        expect(look(0)).toBe(true);
      });

      it("gives each piece's light copy its own band with Penumbra", () => {
        const lit = door.edges((e) => e.id?.includes('-bit') && e.id.endsWith('-lit'));
        expect(lit.length).toBeGreaterThan(0);
        expect(lit.some((e) => lightBounds(e).bottom > 3)).toBe(true);
      });
    });
  });
});

// 1.47.37: door pieces carry the wall Edge's Proximity distances (pixels), not the document's feet.
describe('piece thresholds (1.47.37)', () => {
  let doc;
  beforeEach(() => {
    doc = { ...wallDoc, sight: 30, threshold: { sight: 14, light: null, sound: null, attenuation: false } };
  });

  it("takes a piece's threshold from the wall Edge, in pixels", () => {
    doc.object = { edge: { id: 'wall.door1', threshold: { sight: 14 * 20, light: null, sound: null, attenuation: false } } };
    expect(host.leafThreshold(doc).sight).toBe(280);
  });

  it("converts the document's 14 ft to pixels with no real Edge", () => {
    expect(host.leafThreshold({ ...doc, object: null, id: 'nowhere' })).toMatchObject({ sight: 280, light: null, attenuation: false });
  });

  it("gives makeLeafEdge's piece the threshold in pixels", () => {
    const withEdge = { ...doc, object: { edge: { id: 'wall.door1', threshold: { sight: 280 } } } };
    const piece = host.makeLeafEdge(Edge, withEdge, { id: 'slow-doors-door1-leafA', segment: [0, 0, 100, 0], sense: { sight: 30 }, own: true });
    expect(piece.threshold?.sight).toBe(280);
  });
});
