import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { doorScene, installFoundry } from '../../support/foundry.js';
import { features, host, loadSlowDoors } from '../../support/slow-doors.js';

let env, wallDoc, flags;
const calls = [];
const flush = () => new Promise((r) => setTimeout(r, 0));
const far = { active: true, data: { x: 5000, y: 5000, radius: 300 } };
const near = { active: true, data: { x: 100, y: 0, radius: 200 } };
const synthetic = () => [...canvas.edges.values()].filter((e) => String(e.id).startsWith('slow-doors-'));
const edgeGeo = () => synthetic().map((e) => `${e.a.x.toFixed(1)},${e.a.y.toFixed(1)}`).join('|');
const pic = () => host.doors.get('door1')?.images?.sprites.map((s) => `${(s.x ?? 0).toFixed(1)},${(s.y ?? 0).toFixed(1)}`).join('|');
const frames = (n) => { for (let i = 0; i < n; i++) env.step(16.7); };

beforeAll(async () => {
  env = installFoundry();
  ({ wallDoc, flags } = doorScene());
  await loadSlowDoors();
  env.run('init');
  canvas.dimensions = { size: 100, distance: 5, distancePixels: 20 };
  canvas.scene.grid = { distance: 5 };
  wallDoc.parent = canvas.scene;
  canvas.scene.walls = new Map([['door1', wallDoc]]);
  canvas.walls = {
    placeables: [{ isDoor: true, id: 'door1', document: wallDoc }],
    get: (id) => (id === 'door1' ? { document: wallDoc } : null),
    get doors() { return this.placeables; },
  };
  canvas.perception.update = (f) => calls.push(f);
  canvas.effects = { lightSources: new Map(), darknessSources: new Map() };
  canvas.sounds = { placeables: [] };
});

const lightsAt = (...sources) => { canvas.effects.lightSources = new Map(sources.map((s, i) => [i, s])); };

const restAt = (ds, type, c = [0, 0, 400, 0]) => {
  features.api.resetAllAnimations();
  wallDoc.animation = { type, duration: 500, strength: 1, direction: 1 };
  wallDoc.c = c;
  wallDoc.ds = ds;
  host.restoreDoorPanels();
};

const startMoving = (ds, type) => {
  wallDoc.ds = ds;
  Object.assign(wallDoc.animation, { type, duration: 500 });
  features.animateDoorEdges(wallDoc, ds);
  env.step(16);
  calls.length = 0;
};

describe('sourcesReach', () => {
  const box = (minX, minY, maxX, maxY) => ({ minX, minY, maxX, maxY });

  it('finds a light over the box', () => {
    expect(host.sourcesReach([{ data: { x: 0, y: 0, radius: 10 } }], box(5, 5, 9, 9))).toBe(true);
  });

  it('ignores a far light', () => {
    expect(host.sourcesReach([{ data: { x: 100, y: 100, radius: 10 } }], box(0, 0, 9, 9))).toBe(false);
  });

  it('ignores an inactive light', () => {
    expect(host.sourcesReach([{ active: false, data: { x: 0, y: 0, radius: 99 } }], box(0, 0, 9, 9))).toBe(false);
  });

  it('refreshes to be safe for an unknown radius', () => {
    expect(host.sourcesReach([{ data: { x: 0, y: 0 } }], box(50, 50, 60, 60))).toBe(true);
  });

  it('refreshes to be safe with no source list', () => {
    expect(host.sourcesReach(null, box(0, 0, 1, 1))).toBe(true);
  });
});

describe('a sci-fi door opening with no light near', () => {
  let edgeMoves = 0, picMoves = 0, seen, finished, landed, rest;

  beforeAll(async () => {
    lightsAt(far);
    flags.blastRadius = 10;
    restAt(0, 'scifi');
    startMoving(1, 'scifi');
    let prevEdges = edgeGeo(), prevPic = pic();
    for (let i = 0; i < 20; i++) {
      env.step(16.7);
      const e = edgeGeo(), p = pic();
      if (e !== prevEdges) edgeMoves++;
      if (p !== prevPic) picMoves++;
      prevEdges = e; prevPic = p;
    }
    seen = [...calls];
    frames(40);
    await flush();
    finished = !host.doors.motions.has('door1');
    landed = edgeGeo();
    features.api.resetAllAnimations();
    host.restoreDoorPanels();
    rest = edgeGeo();
  });

  it('moves the picture every frame', () => {
    expect(picMoves).toBeGreaterThanOrEqual(19);
  });

  it('moves the edges about every other frame', () => {
    expect(edgeMoves).toBeGreaterThanOrEqual(8);
    expect(edgeMoves).toBeLessThanOrEqual(11);
  });

  it('leaves lights, sounds and occlusion alone', () => {
    for (const c of seen) {
      expect(c.initializeLightSources).toBeFalsy();
      expect(c.initializeSounds).toBeFalsy();
      expect(c.refreshOcclusion).toBeFalsy();
    }
  });

  it('rebuilds sight whenever the edges move', () => {
    expect(seen.length).toBeGreaterThan(0);
    for (const c of seen) expect(c.initializeVision).toBeTruthy();
  });

  it('finishes', () => {
    expect(finished).toBe(true);
  });

  it('places exactly the open rest pose on the last frame', () => {
    expect(landed).toBe(rest);
  });
});

describe('frame pacing', () => {
  beforeEach(() => { flags.blastRadius = 10; });

  it('rebuilds lights with the edges for a light near the door', () => {
    lightsAt(far, near);
    restAt(1, 'scifi');
    startMoving(0, 'scifi');
    frames(10);
    expect(calls.some((c) => c.initializeLightSources)).toBe(true);
  });

  it('refreshes a plain swing door (one edge) about every other frame at Medium (1.47.16)', () => {
    lightsAt(far, near);
    restAt(0, 'swing');
    startMoving(1, 'swing');
    frames(10);
    expect(calls.length).toBeGreaterThanOrEqual(4);
    expect(calls.length).toBeLessThanOrEqual(6);
  });
});
