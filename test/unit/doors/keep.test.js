import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { Container, Edge, doorScene, installFoundry } from '../../support/foundry.js';
import { features, host, loadSlowDoors } from '../../support/slow-doors.js';

let A, B, flagsA;
const walls = new Map();

beforeAll(async () => {
  installFoundry();
  await loadSlowDoors();
  canvas.scene = { levels: [], walls };
  canvas.walls = { placeables: [], get: (id) => walls.get(id), get doors() { return [...walls.values()]; } };
});

// A fresh scene for every test: door A (wants our images) and door B (Slow Doors off).
beforeEach(() => {
  for (const door of host.doors) { door.motion = null; host.removeDoorImages(door); }
  for (const door of host.doors) door.clearPanel();
  canvas.primary = new Container();
  canvas.edges = new Map();
  ({ wallDoc: A, flags: flagsA } = doorScene({ id: 'A' }));
  ({ wallDoc: B } = doorScene({ id: 'B', flags: { enabled: false } }));
  walls.clear();
  walls.set('A', A.object).set('B', B.object);
});

const meshOf = (doc) => doc.object.doorMeshes[0];
const newMesh = (baseTexture) => {
  const m = new Container();
  Object.assign(m, { renderable: true, elevation: 0, sort: 5, scale: { x: 0.5, y: 0.1 } });
  m.texture = { baseTexture, frame: { x: 0, y: 0, width: 400, height: 300 } };
  canvas.primary.addChild(m);
  return m;
};

// Every draw resets an image set's fade (drawDoorPieces), so a stale mark
// left on it shows whether the check drew the door again.
const STALE = Symbol('stale');

// One image check (keepDoorImagesCurrent looks every IMAGE_CHECK_FRAMES ticks):
// whether A's pictures were drawn afresh, and whether they are there at all.
function check() {
  const before = host.doors.get('A')?.images;
  if (before) before.fade = STALE;
  for (let i = 0; i < 20; i++) features.keepDoorImagesCurrent();
  const now = host.doors.get('A')?.images;
  return { drawn: !!now && (now !== before || now.fade !== STALE), has: !!now };
}

describe('the door image check', () => {
  it('draws a door missing its images and leaves others', () => {
    expect(check()).toEqual({ drawn: true, has: true });
    expect(meshOf(A).renderable).toBe(false);
    expect(!!host.doors.get('B')?.images).toBe(false);
  });

  describe('on a door already drawn', () => {
    beforeEach(() => {
      expect(check()).toEqual({ drawn: true, has: true });
    });

    it('has nothing to do', () => {
      expect(check()).toEqual({ drawn: false, has: true });
    });

    it("redraws a door whose points moved (Monk's)", () => {
      A.c = [0, 0, 120, 30];
      expect(check().drawn).toBe(true);
    });

    it('redraws a door whose image Foundry replaced (settings change)', () => {
      A.object.doorMeshes = [newMesh(meshOf(A).texture.baseTexture)];
      expect(check().drawn).toBe(true);
    });

    it("hides Foundry's image showing again", () => {
      meshOf(A).renderable = true;
      expect(check().drawn).toBe(true);
      expect(meshOf(A).renderable).toBe(false);
    });

    it('waits for a loading texture, then draws', () => {
      const base = meshOf(A).texture.baseTexture;
      A.object.doorMeshes = [newMesh({ valid: false })];
      expect(check().drawn).toBe(false);
      meshOf(A).texture.baseTexture = base;
      expect(check().drawn).toBe(true);
    });

    it('leaves moving doors alone', () => {
      host.doors.ensure(A).motion = {};
      A.c = [1, 1, 2, 2];
      try {
        expect(check().drawn).toBe(false);
      } finally {
        host.doors.get('A').motion = null;
      }
      expect(check().drawn).toBe(true);
    });

    it('removes images the door no longer wants', () => {
      flagsA.enabled = false;
      expect(check().has).toBe(false);
      expect(meshOf(A).renderable).toBe(true);
      flagsA.enabled = true;
      expect(check().drawn).toBe(true);
    });

    it("takes a deleted wall's images and edges with it", () => {
      const id = 'slow-doors-A-leaf';
      canvas.edges.set(id, new Edge({ x: 0, y: 0 }, { x: 1, y: 1 }, { id }));
      host.doors.ensure(A).addEdge(id);
      walls.delete('A');
      expect(check().has).toBe(false);
      expect(host.doors.get('A')?.edges ?? []).toEqual([]);
      expect(canvas.edges.has(id)).toBe(false);
    });
  });
});

describe('a drag preview', () => {
  it('never touches our images', () => {
    const { wallDoc: C, mesh } = doorScene({ id: 'C' });
    C.object.isPreview = true;
    features.syncRestImages(C.object);
    expect(!!host.doors.get('C')?.images).toBe(false);
    expect(mesh.renderable).toBe(true);
  });
});
