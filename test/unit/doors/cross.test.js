import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { installFoundry } from '../../support/foundry.js';
import { loadSlowDoors, host } from '../../support/slow-doors.js';
import { piecesBox } from '../../../scripts/core/shape.js';

let SD;

beforeAll(async () => {
  installFoundry();
  SD = await loadSlowDoors();
});

const meet = (p, q) => {
  const d = (q.b.x - q.a.x) * (p.b.y - p.a.y) - (q.b.y - q.a.y) * (p.b.x - p.a.x);
  if (!d) return null;
  const t = ((q.a.x - p.a.x) * (q.b.y - q.a.y) - (q.a.y - p.a.y) * (q.b.x - q.a.x)) / -d;
  const u = ((q.a.x - p.a.x) * (p.b.y - p.a.y) - (q.a.y - p.a.y) * (p.b.x - p.a.x)) / -d;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? { x: p.a.x + t * (p.b.x - p.a.x), y: p.a.y + t * (p.b.y - p.a.y) } : null;
};

// Like Foundry's Edge: a crossing is recorded on both edges and removable.
class Edge {
  constructor(id, a, b) { Object.assign(this, { id, a, b, intersections: [] }); }
  recordIntersections(o) {
    const i = meet(this, o);
    if (!i) return;
    this.intersections.push({ edge: o, intersection: i });
    o.intersections.push({ edge: this, intersection: i });
  }
  removeIntersections() {
    for (const { edge } of this.intersections) edge.intersections = edge.intersections.filter((x) => x.edge !== this);
    this.intersections = [];
  }
}

describe('a leaf placed frame after frame', () => {
  let level, wall, far;

  beforeEach(() => {
    level = new Map();
    canvas.edges = level;
    wall = new Edge('w', { x: 0, y: 0 }, { x: 100, y: 100 }); level.set('w', wall);
    far = new Edge('f', { x: 500, y: 500 }, { x: 600, y: 500 }); level.set('f', far);
    for (let frame = 0; frame < 3; frame++) {
      host.deleteEdgeEverywhere('leaf');
      const leaf = new Edge('leaf', { x: 0, y: 100 }, { x: 100, y: frame * 5 }); level.set('leaf', leaf);
      host.linkEdgeCrossings(leaf, [level]);
    }
  });

  it('knows where it crosses the wall', () => {
    const leaf = level.get('leaf');
    expect(leaf.intersections).toHaveLength(1);
    expect(leaf.intersections[0].edge).toBe(wall);
  });

  it('leaves the wall knowing only of the current leaf (old frames cleared)', () => {
    expect(wall.intersections).toHaveLength(1);
    expect(wall.intersections[0].edge).toBe(level.get('leaf'));
  });

  it('leaves far walls untouched', () => {
    expect(far.intersections).toHaveLength(0);
  });

  it("clears the wall's record when removed", () => {
    host.deleteEdgeEverywhere('leaf');
    expect(wall.intersections).toHaveLength(0);
    expect(level.has('leaf')).toBe(false);
  });
});

// 1.47.15: never through getEdges (V14 redoes every crossing in the scene on each call);
// the edges near the whole door are gathered once, and pieces of the same pass see each other.
describe('pieces placed in one pass', () => {
  let lv, asked, w, f, box, near, a, b;

  beforeAll(() => {
    lv = new Map(); asked = 0;
    lv.getEdges = () => { asked++; return new Set(); };
    w = new Edge('w', { x: 0, y: 0 }, { x: 100, y: 100 }); lv.set('w', w);
    f = new Edge('f', { x: 900, y: 900 }, { x: 1000, y: 900 }); lv.set('f', f);
    box = piecesBox([{ segment: [0, 100, 100, 0] }, { segment: [0, 50, 100, 50] }]);
    near = host.nearEdges([lv], box);
    a = new Edge('a', { x: 0, y: 100 }, { x: 100, y: 0 }); lv.set('a', a); host.linkEdgeCrossings(a, [lv], near);
    b = new Edge('b', { x: 0, y: 50 }, { x: 100, y: 50 }); lv.set('b', b); host.linkEdgeCrossings(b, [lv], near);
  });

  it('piecesBox boxes every piece', () => {
    expect(box).toMatchObject({ minX: -1, maxY: 101 });
  });

  it('nearEdges finds the wall near the door and not the far one', () => {
    expect(near.get(lv)).toContain(w);
    expect(near.get(lv)).not.toContain(f);
  });

  it('never asks getEdges', () => {
    expect(asked).toBe(0);
  });

  it('records piece a crossing the wall', () => {
    expect(a.intersections.map((x) => x.edge)).toContain(w);
  });

  it('records piece b crossing piece a (placed in the same pass)', () => {
    expect(b.intersections.map((x) => x.edge)).toContain(a);
  });

  it('records piece b crossing the wall', () => {
    expect(b.intersections.map((x) => x.edge)).toContain(w);
  });

  it('leaves the far wall untouched', () => {
    expect(f.intersections).toHaveLength(0);
  });

  it('records each crossing once', () => {
    expect(b.intersections.filter((x) => x.edge === a)).toHaveLength(1);
  });
});
