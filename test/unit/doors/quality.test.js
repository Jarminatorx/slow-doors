import { beforeAll, describe, expect, it } from 'vitest';
import { installFoundry } from '../../support/foundry.js';
import { host, loadSlowDoors } from '../../support/slow-doors.js';

let env;
const settings = {};

beforeAll(async () => {
  env = installFoundry({ settings, user: { id: 'me', isGM: true } });
  await loadSlowDoors();
});

const atLevel = (level) => { settings.quality = level; return host.quality(); };

// How many of 60 frames (16 ms apart) move the edges, for a door with `n` edges at `level`.
const moves = (level, n) => {
  settings.quality = level;
  const door = host.doors.ensure({ id: 'd' });
  door.clearPanel();
  for (let i = 0; i < n; i++) door.addEdge(`e${i}`);
  door.caches.edgeFrame = undefined;
  let count = 0;
  for (let i = 0; i < 60; i++) {
    env.clock.now += 16;
    if (host.edgesDue(door, env.clock.now)) count++;
  }
  return count;
};

describe('edge rate', () => {
  it('High moves the edges every frame', () => {
    expect(moves('high', 1)).toBe(60);
    expect(moves('high', 30)).toBe(60);
  });

  it('Medium moves an ordinary door about 30 times a second (1.47.16)', () => {
    const n = moves('medium', 1);
    expect(n).toBeGreaterThanOrEqual(25);
    expect(n).toBeLessThanOrEqual(32);
  });

  it('Medium moves a many-edge door about 30 times a second', () => {
    const n = moves('medium', 30);
    expect(n).toBeGreaterThanOrEqual(25);
    expect(n).toBeLessThanOrEqual(32);
  });

  it('Low moves fewer, and a many-edge door fewer still', () => {
    const one = moves('low', 1);
    const many = moves('low', 30);
    expect(one).toBeLessThanOrEqual(21);
    expect(many).toBeLessThan(one);
    expect(many).toBeGreaterThanOrEqual(8);
  });
});

describe('levels', () => {
  it('an unknown level falls back to Medium', () => {
    expect(atLevel('nonsense').manyEdgeMs).toBe(30);
  });

  it("1.31's Highest reads as High", () => {
    expect(atLevel('highest').manyEdgeMs).toBe(0);
  });

  it.each([['low', false], ['medium', true], ['high', true]])('%s: light through moving doors is %s', (level, on) => {
    expect(atLevel(level).doorLight).toBe(on);
  });

  it('Low updates lights about 6 times a second, sounds when the door stops, and halves the pieces', () => {
    expect(atLevel('low')).toMatchObject({ lightMs: 160, soundMs: Infinity, detail: 2 });
  });
});

describe('piece counts', () => {
  const door = [0, 0, 400, 0];
  const doc = { id: 'd', door: 1, c: door, getFlag: (_, k) => ({ airlockArc: 180 })[k] };
  const shape = (animType) => host.typeShape(host.doorView(doc, { coords: door, animation: { animType, strength: 1, direction: 1, isDoubleDoor: false }, bars: [] }), 0.5);
  const count = (level) => {
    settings.quality = level;
    return { iris: shape('iris').images.pieces.length, air: shape('airlock').images.pieces.length, pleats: shape('curtains').pieces.length };
  };

  it('Low draws about half the pieces of Medium', () => {
    const med = count('medium');
    const low = count('low');
    expect(low.iris).toBeLessThanOrEqual(med.iris / 2 + 1);
    expect(low.air).toBeLessThanOrEqual(med.air / 2 + 1);
    expect(low.pleats).toBeLessThan(med.pleats);
  });
});
