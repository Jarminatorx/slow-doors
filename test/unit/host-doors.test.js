import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Doors } from '../../scripts/host/doors.js';

// host/flags.js registers a hook at import.
vi.hoisted(() => { globalThis.Hooks = { on() {} }; });

let doors, released;

const doc = (id = 'd1') => ({ id });
const motion = () => ({ cancel: (reason) => released.push(`motion:${reason}`) });

function placedDoor(id = 'd1') {
  const door = doors.ensure(doc(id));
  door.addEdge(`${id}-a`, null, { bottom: 0, top: 8 }, true);
  door.addEdge(`${id}-b`, { side: 1 });
  door.pieces = { info: null, laid: [], drawn: null };
  door.images = { of: id };
  door.roof = { of: id };
  return door;
}

beforeEach(() => {
  released = [];
  doors = new Doors({
    edge: (id) => released.push(`edge:${id}`),
    images: (door) => { released.push(`images:${door.id}`); door.images = null; },
    roof: (door) => { released.push(`roof:${door.id}`); door.roof = null; },
  });
});

describe('ensure and get', () => {
  it('makes one record per door id', () => {
    const door = doors.ensure(doc());
    expect(doors.ensure(doc())).toBe(door);
    expect(doors.get('d1')).toBe(door);
  });

  it('starts a record with nothing placed and nothing remembered', () => {
    expect(doors.ensure(doc())).toMatchObject({ id: 'd1', motion: null, edges: [], pieces: null, images: null, roof: null, peek: null });
    expect(doors.get('d1').caches).toMatchObject({ seenState: undefined, near: undefined, icon: null });
  });

  it('follows the document it was last asked for with', () => {
    const first = doc(), second = doc();
    doors.ensure(first);
    expect(doors.ensure(second).doc).toBe(second);
  });

  it('answers undefined for a door it holds no record of', () => {
    expect(doors.get('nobody')).toBeUndefined();
  });

  it('lists its records in the order made', () => {
    doors.ensure(doc('a'));
    doors.ensure(doc('b'));
    expect([...doors].map((door) => door.id)).toEqual(['a', 'b']);
  });
});

describe('a placed edge', () => {
  it('is found by its id with its door, tag, band and piece mark', () => {
    const door = placedDoor();
    expect(doors.edge('d1-a')).toEqual({ door, tag: null, band: { bottom: 0, top: 8 }, piece: true });
    expect(doors.edge('d1-b')).toEqual({ door, tag: { side: 1 }, band: null, piece: false });
  });

  it('is listed on its door in the order laid', () => {
    expect(placedDoor().edges).toEqual(['d1-a', 'd1-b']);
    expect(doors.edgeCount).toBe(2);
  });
});

describe('clearPanel', () => {
  it('releases each edge in the order laid and forgets it', () => {
    const door = placedDoor();
    expect(door.clearPanel()).toBe(true);
    expect(released).toEqual(['edge:d1-a', 'edge:d1-b']);
    expect(doors.edge('d1-a')).toBeUndefined();
    expect(doors.edgeCount).toBe(0);
  });

  it('drops the piece report and keeps the images and the roof', () => {
    const door = placedDoor();
    door.clearPanel();
    expect(door).toMatchObject({ edges: [], pieces: null, images: { of: 'd1' }, roof: { of: 'd1' } });
  });

  it('answers false for a door with no edge', () => {
    expect(doors.ensure(doc()).clearPanel()).toBe(false);
  });

  it("leaves another door's edges alone", () => {
    placedDoor('d1');
    placedDoor('d2').clearPanel();
    expect(doors.edge('d1-a')).toBeDefined();
  });
});

describe('strip', () => {
  it('releases the edges, then the images, then the roof', () => {
    placedDoor().strip();
    expect(released).toEqual(['edge:d1-a', 'edge:d1-b', 'images:d1', 'roof:d1']);
  });

  it('keeps the motion, the peek and the caches', () => {
    const door = placedDoor();
    const moving = motion(), peek = { amount: 1 };
    Object.assign(door, { motion: moving, peek });
    door.caches.seenState = 1;
    door.strip();
    expect(door).toMatchObject({ motion: moving, peek, images: null, roof: null });
    expect(door.caches.seenState).toBe(1);
    expect(doors.get('d1')).toBe(door);
  });

  it('releases nothing for a door with nothing placed', () => {
    doors.ensure(doc()).strip();
    expect(released).toEqual([]);
  });
});

describe('dispose', () => {
  it('cancels the motion, then releases the edges, the images and the roof', () => {
    placedDoor().motion = motion();
    doors.dispose('d1');
    expect(released).toEqual(['motion:cancelled', 'edge:d1-a', 'edge:d1-b', 'images:d1', 'roof:d1']);
  });

  it('drops the record with its caches', () => {
    placedDoor().caches.seenState = 1;
    doors.dispose('d1');
    expect(doors.get('d1')).toBeUndefined();
    expect(doors.ensure(doc()).caches.seenState).toBeUndefined();
  });

  it('holds the record while its motion is cancelled', () => {
    const door = placedDoor();
    let held;
    door.motion = { cancel: () => { held = doors.get('d1'); } };
    doors.dispose('d1');
    expect(held).toBe(door);
  });

  it('does nothing for a door it holds no record of', () => {
    doors.dispose('nobody');
    expect(released).toEqual([]);
  });
});

describe('disposeAll', () => {
  it('disposes of every door in the order made', () => {
    placedDoor('d1');
    placedDoor('d2');
    doors.disposeAll();
    expect(released).toEqual(['edge:d1-a', 'edge:d1-b', 'images:d1', 'roof:d1', 'edge:d2-a', 'edge:d2-b', 'images:d2', 'roof:d2']);
    expect([...doors]).toEqual([]);
    expect(doors.edgeCount).toBe(0);
  });
});

describe('motions', () => {
  let moving;

  beforeEach(() => {
    moving = motion();
    doors.ensure(doc('still'));
    doors.ensure(doc('moving')).motion = moving;
  });

  it('holds the moving doors only', () => {
    expect(doors.motions.has('moving')).toBe(true);
    expect(doors.motions.has('still')).toBe(false);
    expect(doors.motions.has('nobody')).toBe(false);
    expect(doors.motions.size).toBe(1);
  });

  it('answers a motion by door id, and undefined for a door at rest', () => {
    expect(doors.motions.get('moving')).toBe(moving);
    expect(doors.motions.get('still')).toBeUndefined();
  });

  it('iterates as a Map does', () => {
    const seen = [];
    doors.motions.forEach((value, key) => seen.push([key, value]));
    expect([...doors.motions]).toEqual([['moving', moving]]);
    expect([...doors.motions.keys()]).toEqual(['moving']);
    expect([...doors.motions.values()]).toEqual([moving]);
    expect([...doors.motions.entries()]).toEqual(seen);
  });

  it('offers no way to write', () => {
    expect(doors.motions.set).toBeUndefined();
    expect(doors.motions.delete).toBeUndefined();
    expect(doors.motions.clear).toBeUndefined();
  });
});
