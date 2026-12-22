import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { doorScene, installFoundry } from '../../support/foundry.js';
import { asPolygon } from '../../support/geometry.js';

import { token } from '../../support/wall-profile.js';
import { features, host, loadSlowDoors } from '../../support/slow-doors.js';

let env, wallDoc, flags, viewer;
const settings = {};
const murals = {};
const wallMurals = {
  MODULE: 'penumbra-wall-murals',
  isActive: () => true,
  hasMural: () => murals.has,
  drawsDoorSight: () => murals.draws,
  touchesMural: (change) => murals.touches(change),
  doorSightCover: () => murals.covers,
  tintsLight: () => murals.tints,
  glassParts: () => 'bars',
};

beforeAll(async () => {
  env = installFoundry({ settings, user: { id: 'me', isGM: true } });
  ({ wallDoc, flags } = doorScene());
  canvas.scene = Object.assign(wallDoc.parent, { levels: [] });
  await loadSlowDoors({ wallMurals });
  env.run('init');
  canvas.dimensions = { size: 100, distance: 5, distancePixels: 20 };
  for (const f of env.hooks.canvasReady ?? []) { try { f(); } catch { /* hooks that need a fuller canvas */ } }
  CONFIG.Wall.animationTypes.swing = {};
  wallDoc.documentName = 'Wall';
  wallDoc.object.edge.object = wallDoc;
  settings.quality = 'medium';
  canvas.walls.get = (id) => (id === 'door1' ? { document: wallDoc } : null);
  viewer = Object.assign(token(4), { id: 'tok' });
});

beforeEach(() => {
  Object.assign(murals, { covers: null, draws: false, has: true, tints: false, touches: () => false });
  for (const k of Object.keys(flags)) delete flags[k];
  Object.assign(flags, { enabled: true, lockout: true });
  wallDoc.animation = { type: 'swing', duration: 1000, strength: 1, direction: 1 };
});

const sweep = (type, covers) => {
  murals.covers = covers;
  const set = new Set(canvas.edges.values());
  const before = set.size;
  features.revealIdentifyEdges.call(asPolygon({ origin: { x: 100, y: 200 }, config: { type, source: { object: viewer } }, edges: set }), () => null);
  return { before, after: set.size, ids: [...set].map((e) => e.id), set };
};

// 1.47.27: while Wall Murals draws a door's sight for a token, every piece of
// that door (and its shut wall's own edge) leaves that token's sight sweep;
// a door whose mural draws its sight is never glass in the flat view.
describe('a barred door', () => {
  let ids, pieces;

  beforeEach(() => {
    Object.assign(flags, { bars: 3, barRatio: 0.5 });
    ids = host.placeRestPanel(wallDoc);
    pieces = ids.filter((id) => host.doors.edge(id)?.piece);
  });

  it("tags every piece of the door, and not the lintels", () => {
    expect(pieces.length).toBeGreaterThanOrEqual(3);
    expect(pieces).toEqual(ids.filter((id) => !/lintel/.test(id)));
  });

  it('drops nothing without a Murals call', () => {
    const r = sweep('sight', null);
    expect(r.after).toBe(r.before);
  });

  it('drops all its pieces when Murals covers this door for this viewer, asking once per door', () => {
    const asked = [];
    const r = sweep('sight', (id, v) => { asked.push([id, v]); return true; });
    expect(r.ids.filter((id) => pieces.includes(id))).toEqual([]);
    expect(asked).toEqual([['door1', viewer]]);
  });

  it('keeps everything when Murals says no (flat bars)', () => {
    const r = sweep('sight', () => false);
    expect(r.after).toBe(r.before);
  });

  it('never drops anything from a light sweep', () => {
    const r = sweep('light', () => true);
    expect(r.after).toBe(r.before);
  });

  it("doesn't ask Murals when the wall has no mural", () => {
    murals.has = false;
    const asked = [];
    const r = sweep('sight', (id) => { asked.push(id); return true; });
    expect(r.after).toBe(r.before);
    expect(asked).toEqual([]);
  });

  // Murals can't draw the pieces of Slow Doors' own types, so they always stay.
  it("keeps an Iris door's pieces without asking Murals", () => {
    wallDoc.animation.type = 'iris';
    host.placeRestPanel(wallDoc);
    const asked = [];
    const r = sweep('sight', (id) => { asked.push(id); return true; });
    expect(r.after).toBe(r.before);
    expect(asked).toEqual([]);
  });

  // 1.47.42: Louvres (and Curtains, Airlock, Garage, Sci-fi, Blast) are drawn by Murals now.
  describe('as Louvres', () => {
    beforeEach(() => {
      wallDoc.animation.type = 'louvres';
      host.placeRestPanel(wallDoc);
    });

    it('drops its pieces when Murals covers it', () => {
      const asked = [];
      const r = sweep('sight', (id) => { asked.push(id); return true; });
      expect(asked.length).toBeGreaterThan(0);
      expect(r.after).toBeLessThan(r.before);
    });

    it('keeps everything when not covered', () => {
      const r = sweep('sight', () => false);
      expect(r.after).toBe(r.before);
    });
  });
});

describe('a plain shut door with no pieces', () => {
  beforeEach(() => {
    flags.bars = 0;
    host.placeRestPanel(wallDoc);
  });

  it('drops its own wall edge from the covered sweep', () => {
    expect(sweep('sight', () => true).set).not.toContain(wallDoc.object.edge);
  });

  it('keeps the shut wall when not covered', () => {
    expect(sweep('sight', () => false).set).toContain(wallDoc.object.edge);
  });
});

// 1.47.32: a mural that lets light through is the only way to be see-through.
describe('flat view of a door whose mural lets light through', () => {
  beforeEach(() => {
    flags.bars = 0;
    murals.tints = true;
  });

  it("is see-through while the picture doesn't draw its sight", () => {
    expect(host.isGlassDoor(wallDoc)).toBe(true);
    expect(host.senseOf(wallDoc).sight).toBe(0);
  });

  it("is solid once the mural draws the door's sight (nothing more seen)", () => {
    murals.draws = true;
    expect(host.isGlassDoor(wallDoc)).toBe(false);
    expect(host.senseOf(wallDoc).sight).toBe(20);
  });

  it("re-places a shut glass door's own edge on a mural change, without a Slow Doors flag change", () => {
    murals.touches = (change) => change?.flags?.['penumbra-wall-murals'] !== undefined;
    host.placeRestPanel(wallDoc);
    expect(wallDoc.object.edge.sight, 'shut glass door: its own edge lets sight through').toBe(0);
    murals.draws = true;
    env.run('updateWall', wallDoc, { flags: { 'penumbra-wall-murals': { mural: { sight: true } } } }, {}, 'me');
    expect(wallDoc.object.edge.sight, 'its mural now draws its sight: the shut edge blocks sight again').toBe(20);
  });
});
