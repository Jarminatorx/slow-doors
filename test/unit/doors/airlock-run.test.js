import { beforeAll, describe, expect, it } from 'vitest';
import { animatedDoor, listDoor, play } from '../../support/animation.js';
import { features, host } from '../../support/slow-doors.js';

let env, wallDoc, reset;

beforeAll(async () => {
  ({ env, wallDoc, reset } = await animatedDoor({
    settings: { quality: 'high' }, modules: [['penumbra', { active: true }]], penumbra: 'real',
  }));
  listDoor(wallDoc);
  game.modules.get('penumbra').active = false;
});

const leaves = () => [...canvas.edges.entries()]
  .filter(([id]) => id !== 'door1' && !id.includes('-lintel'))
  .map(([, e]) => ({ a: { ...e.a }, b: { ...e.b }, sight: e.sight, move: e.move }));
const doorSight = () => canvas.edges.get('door1').sight;
const R = (L, deg) => (L / 2) / Math.sin(deg * Math.PI / 360);
const bulge = (deg, L = 200) => R(L, deg) * (1 - Math.cos(deg * Math.PI / 360));

describe.each([{ double: false, tag: 'single' }, { double: true, tag: 'double' }])('$tag airlock, 90° arc', ({ double }) => {
  const seen = {};

  beforeAll(async () => {
    reset({ animation: { type: 'airlock', double }, flags: { airlockArc: 90 } });
    host.restoreDoorPanels();
    seen.closed = leaves();
    seen.closedSight = doorSight();
    wallDoc.ds = 1;
    features.animateDoorEdges(wallDoc, 1);
    env.step(500);
    seen.mid = leaves();
    await play(env, 8);
    seen.open = leaves();
    wallDoc.ds = 0;
    features.animateDoorEdges(wallDoc, 0);
    await play(env, 12);
    seen.closedAgain = leaves();
    seen.closedAgainSight = doorSight();
  });

  it('rests closed as a curved shell of blocking pieces', () => {
    expect(seen.closed.length).toBeGreaterThanOrEqual(4);
    expect(seen.closed).toEqual(seen.closed.map(() => expect.objectContaining({ sight: 20, move: 20 })));
  });

  it('bulges as far as a 90° arc reaches', () => {
    const far = Math.max(...seen.closed.flatMap((e) => [Math.abs(e.a.y), Math.abs(e.b.y)]));
    expect(Math.abs(far - bulge(90))).toBeLessThan(2);
  });

  it('gives the straight wall way to the curve when closed', () => {
    expect(seen.closedSight).toBe(0);
  });

  it('keeps part of the shell in the doorway half open', () => {
    expect(seen.mid.length).toBeGreaterThan(0);
    expect(seen.mid.length).toBeLessThanOrEqual(seen.closed.length);
  });

  if (double) {
    it('splits in the middle half open, the halves at the ends', () => {
      const xs = seen.mid.flatMap((e) => [e.a.x, e.b.x]);
      expect(xs.filter((x) => Math.abs(x - 100) < 3)).toEqual([]);
      expect(Math.min(...xs)).toBeLessThan(3);
      expect(Math.max(...xs)).toBeGreaterThan(197);
    });
  } else {
    it('has turned toward the c[2] end half open', () => {
      expect(Math.min(...seen.mid.flatMap((e) => [e.a.x, e.b.x]))).toBeGreaterThan(90);
    });
  }

  it('leaves nothing in the doorway open', () => {
    expect(seen.open).toEqual([]);
  });

  it('brings the whole shell back when closed again', () => {
    expect(seen.closedAgain).toHaveLength(seen.closed.length);
    expect(seen.closedAgainSight).toBe(0);
  });
});

it('curves shallowly to the other side at 10°, flipped', () => {
  reset({ animation: { type: 'airlock', double: false }, flags: { airlockArc: 10, airlockFlip: true } });
  host.restoreDoorPanels();
  const ys = leaves().flatMap((e) => [e.a.y, e.b.y]);
  expect(Math.min(...ys)).toBeLessThan(-bulge(10) + 1);
  expect(Math.max(...ys)).toBeLessThanOrEqual(0.01);
});
