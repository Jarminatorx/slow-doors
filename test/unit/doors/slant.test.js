import { beforeAll, describe, expect, it } from 'vitest';
import { Edge, installFoundry } from '../../support/foundry.js';
import { asPolygon } from '../../support/geometry.js';

import { features, host, loadSlowDoors } from '../../support/slow-doors.js';
import { REVEAL_FUNNEL, revealFlat } from '../../../scripts/core/reveal.js';

// 1.44.4/1.44.5: a viewer looking through a rising door at a slant sees the view cut
// only by the far line, never by a funnel side (the line Jarminator spotted
// halfway through an Ascend door's movement).

beforeAll(async () => {
  installFoundry();
  await loadSlowDoors();
});

// The Ascend door from the screenshot: tilted.
const door = [175, 130, 335, 215];
const depth = 120;
const [x1, y1, x2, y2] = door, L = Math.hypot(x2 - x1, y2 - y1);
const bound = () => revealFlat(door, depth, 0, { 1: { a: null, b: null }, [-1]: { a: null, b: null }, walls: [] });

// A viewer's own sweep: the placed edges after revealIdentifyEdges, the far side's only.
function remaining(viewer) {
  const placed = bound();
  const tags = new Map(placed.map((p, i) => [`r${i}`, p.tag]));
  const record = host.doors.ensure({ id: 'ascend' });
  for (const [id, tag] of tags) record.addEdge(id, tag);
  const edges = new Set(placed.map((p, i) => new Edge({ x: p.segment[0], y: p.segment[1] }, { x: p.segment[2], y: p.segment[3] }, { id: `r${i}`, [host.REVEAL_TAG]: p.tag })));
  features.revealIdentifyEdges.call(asPolygon({ origin: viewer, edges }), () => null);
  const counts = (e) => {
    const t = tags.get(e.id);
    return Math.sign((t.bx - t.ax) * (viewer.y - t.ay) - (t.by - t.ay) * (viewer.x - t.ax)) === -t.side;
  };
  return [...edges].filter(counts).map((e) => [e.a.x, e.a.y, e.b.x, e.b.y]);
}

const farOf = (x, y) => Math.abs(((x2 - x1) * (y - y1) - (y2 - y1) * (x - x1)) / L);

// Where the viewer's sight line through `end` meets the far line's line.
function meet(viewer, end, farSeg) {
  const [qx, qy, rx, ry] = farSeg, d = [end[0] - viewer.x, end[1] - viewer.y], f = [rx - qx, ry - qy];
  const den = d[0] * f[1] - d[1] * f[0];
  const t = ((qx - viewer.x) * f[1] - (qy - viewer.y) * f[0]) / den;
  return [viewer.x + d[0] * t, viewer.y + d[1] * t];
}

describe.each([
  ['at a slant', { x: 360, y: 500 }],
  ['straight on', { x: 255, y: 420 }],
])('a viewer looking through the door %s', (_, viewer) => {
  let segs;
  beforeAll(() => { segs = remaining(viewer); });

  it("has only the far line left in the viewer's view", () => {
    expect(segs).toHaveLength(1);
    expect(Math.abs(farOf(segs[0][0], segs[0][1]) - depth)).toBeLessThan(1);
    expect(Math.abs(farOf(segs[0][2], segs[0][3]) - depth)).toBeLessThan(1);
  });

  it('has the far line span the whole view through the doorway', () => {
    expect(segs).toHaveLength(1);
    const ends = [[segs[0][0], segs[0][1]], [segs[0][2], segs[0][3]]];
    const near = (p) => ends.some((e) => Math.hypot(e[0] - p[0], e[1] - p[1]) < 1);
    expect(near(meet(viewer, [x1, y1], segs[0]))).toBe(true);
    expect(near(meet(viewer, [x2, y2], segs[0]))).toBe(true);
  });
});

// The placed edges (what an unclipped sweep sees) stay the narrow funnel: no
// side reaches out along the wall past the door's ends.
describe('the placed funnel', () => {
  it('stays narrow along the wall', () => {
    const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
    const points = bound().flatMap((p) => [[p.segment[0], p.segment[1]], [p.segment[2], p.segment[3]]]);
    const reach = Math.max(...points.map(([x, y]) => Math.abs(((x - mx) * (x2 - x1) + (y - my) * (y2 - y1)) / L)));
    expect(reach).toBeLessThanOrEqual(L / 2 + depth * REVEAL_FUNNEL + 1);
  });
});
