import { beforeAll, describe, expect, it } from 'vitest';
import { doorScene, installFoundry } from '../../support/foundry.js';
import { host, loadSlowDoors } from '../../support/slow-doors.js';

// The 'glitchydoor' scene (1.30.1 bug report): a garage on a convex corner, the wall bending 45° at its end.
const sceneWalls = [
  { _id: 'wygoPxyV1ZXDxMwU', c: [300, 500, 488, 450], sight: 20, door: 0, ds: 0, animation: null },
  { _id: 'DUu7mZbXdhtu9uTb', c: [488, 450, 663, 600], sight: 20, door: 1, ds: 1, animation: { type: 'garage', direction: 1, double: false, duration: 750, flip: false, strength: 1, texture: 'modules/slow-doors/assets/door.webp' } },
  { _id: 'V5M1cHpPTXHsG4ha', c: [662, 599, 837, 587], sight: 20, door: 0, ds: 0, animation: null },
  { _id: '2jHLqJqDJhUeUqOQ', c: [837, 587, 837, 424], sight: 20, door: 0, ds: 0, animation: null },
  { _id: 'zQmBp5QEWO7bA0Gw', c: [837, 424, 1025, 400], sight: 20, door: 1, ds: 0, animation: { type: 'swing', direction: 1, double: false, duration: 1750, flip: false, strength: 1, texture: 'modules/slow-doors/assets/door.webp' } },
  { _id: 'UlkgCcRDYETLaUIU', c: [1025, 400, 1150, 400], sight: 20, door: 0, ds: 0, animation: null },
  { _id: '96YZJdoB94e8GGic', c: [1100, 600, 1237, 687], sight: 20, door: 1, ds: 0, animation: { type: 'swing', texture: 'modules/baileywiki-content/assets/textures/buildings/portals/bw_door_wood_mahogany_05_side2.webp', flip: false, double: false, direction: 1, duration: 1750, strength: 1 } },
  { _id: 'pR6VDmEAImQmVds9', c: [1237, 687, 1150, 800], sight: 20, door: 0, ds: 0, animation: null },
  { _id: 'JpIdMTugOfdVJyHQ', c: [1150, 400, 1100, 600], sight: 20, door: 0, ds: 0, animation: null },
];
const g = sceneWalls.find((w) => w._id === 'DUu7mZbXdhtu9uTb');
const others = sceneWalls.filter((w) => w !== g).map((w) => w.c);
const doc = {
  id: g._id, c: g.c, ds: 0, door: 1, dir: 0, threshold: {}, move: 20, sight: 20, light: 20, sound: 20,
  animation: g.animation, getFlag: (_, k) => ({ enabled: true })[k], flags: {},
};
const T = [450, 750];
const garage = { animType: 'garage', direction: 1, strength: 1 };

const cr = (ax, ay, bx, by, px, py) => (bx - ax) * (py - ay) - (by - ay) * (px - ax);
const segX = (p, q, [a, b, c, d]) => {
  const d1 = cr(p[0], p[1], q[0], q[1], a, b), d2 = cr(p[0], p[1], q[0], q[1], c, d);
  const d3 = cr(a, b, c, d, p[0], p[1]), d4 = cr(a, b, c, d, q[0], q[1]);
  return d1 * d2 < 0 && d3 * d4 < 0;
};
const distTo = (x, y, [a, b, c, d]) => {
  const L2 = (c - a) ** 2 + (d - b) ** 2;
  const t = Math.max(0, Math.min(1, ((x - a) * (c - a) + (y - b) * (d - b)) / L2));
  return Math.hypot(x - a - t * (c - a), y - b - t * (d - b));
};
// Seen directly (not through the doorway, no wall in the way) and not just a hair off a wall.
const inRoom = (x, y) => x >= 250 && x <= 1250 && y >= 187 && y <= 937
  && !segX(T, [x, y], g.c) && !others.some((s) => segX(T, [x, y], s))
  && Math.min(...others.map((s) => distTo(x, y, s))) > 2;
const hitT = (P, Q, s) => {
  const rx = Q[0] - P[0], ry = Q[1] - P[1], sx = s[2] - s[0], sy = s[3] - s[1], den = rx * sy - ry * sx;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((s[0] - P[0]) * sy - (s[1] - P[1]) * sx) / den, u = ((s[0] - P[0]) * ry - (s[1] - P[1]) * rx) / den;
  return t > 1e-6 && u >= 0 && u <= 1 ? t : null;
};
const facing = (viewer) => ({ tag }) => Math.sign(cr(tag.ax, tag.ay, tag.bx, tag.by, ...viewer)) === -tag.side;


beforeAll(async () => {
  const env = installFoundry({ user: { id: 'me', isGM: true } });
  canvas.edges.level = { id: 'L1' };
  const { wallDoc } = doorScene({ c: [0, 0, 100, 0], animation: { type: 'swing' } });
  canvas.scene = Object.assign(wallDoc.parent, { levels: [] });
  await loadSlowDoors({ libWrapper: { register: (id, target) => target.endsWith('._testEdgeInclusion') } });
  env.run('init');
  canvas.walls.placeables = sceneWalls.map((w) => ({ document: { ...w, id: w._id } }));
  canvas.dimensions = { size: 100, distance: 5, distancePixels: 20 };
});

describe('a garage door on a convex corner', () => {
  it('shows no blocker in the token\'s room', () => {
    const res = [];
    for (let p = 0; p <= 1.0001; p += 0.01) {
      const shape = host.typeShape(host.doorView(doc, { coords: g.c, animation: garage, bars: [] }), p);
      let n = 0, ex = null;
      for (const r of shape.pieces.filter((piece) => piece.role === 'reveal').filter(facing(T))) {
        let s = r.segment;
        const near = (q) => Math.hypot(q[0] - 575, q[1] - 525);
        if (near([s[2], s[3]]) < near([s[0], s[1]])) s = [s[2], s[3], s[0], s[1]];
        const len = Math.hypot(s[2] - s[0], s[3] - s[1]);
        for (let k = 0; k * 4 <= Math.min(len, 3000); k++) {
          const f = (k * 4) / len, x = s[0] + (s[2] - s[0]) * f, y = s[1] + (s[3] - s[1]) * f;
          if (inRoom(x, y)) { n++; ex ??= `(${x.toFixed(0)},${y.toFixed(0)})`; }
        }
      }
      if (n) res.push(`${p.toFixed(2)}:${n}${ex}`);
    }
    expect(res).toEqual([]);
  });

  it('leaks no sight line through the doorway', () => {
    const leaks = [];
    let revealed = 0;
    for (const viewer of [T, [600, 800], [300, 600], [900, 700]]) {
      for (let p = 0.05; p < 0.999; p += 0.01) {
        const shape = host.typeShape(host.doorView(doc, { coords: g.c, animation: garage, bars: [] }), p);
        const segs = shape.pieces.filter((piece) => piece.role === 'reveal').filter(facing(viewer)).map((r) => r.segment);
        if (!segs.length) continue;
        revealed++;
        for (let k = 1; k < 40; k++) {
          const D = [g.c[0] + ((g.c[2] - g.c[0]) * k) / 40, g.c[1] + ((g.c[3] - g.c[1]) * k) / 40];
          const far = [viewer[0] + (D[0] - viewer[0]) * 1000, viewer[1] + (D[1] - viewer[1]) * 1000];
          if (![...others, ...segs].some((s) => hitT(viewer, far, s) !== null)) leaks.push(`p${p.toFixed(2)} from(${viewer}) via k${k}`);
        }
      }
    }
    expect(revealed).toBeGreaterThan(0);
    expect(leaks).toEqual([]);
  });
});
