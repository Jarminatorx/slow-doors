import { beforeAll, describe, expect, it } from 'vitest';
import { installFoundry } from '../../support/foundry.js';
import { features, loadSlowDoors } from '../../support/slow-doors.js';
import { crossingPoint, segmentsCross } from '../../../scripts/core/segment.js';

let movementPath;

beforeAll(async () => {
  installFoundry();
  await loadSlowDoors();
  ({ movementPath } = features);
});

const door = [500, 400, 500, 600];
const tok = { width: 1, height: 1, getCenterPoint: (p) => ({ x: p.x + 50, y: p.y + 50 }) };
const step = (path, i) => [path[i].x, path[i].y, path[i + 1].x, path[i + 1].y];

describe('a token walking past a vertical doorway', () => {
  it('crosses it on a straight walk through', () => {
    const path = movementPath(tok, { origin: { x: 300, y: 450 }, destination: { x: 700, y: 450 }, passed: { waypoints: [{ x: 700, y: 450 }] } });
    expect(path).toHaveLength(2);
    expect(segmentsCross(step(path, 0), door)).toBeTruthy();
    const at = crossingPoint(step(path, 0), door);
    expect(at.x).toBeCloseTo(500, 9);
    expect(at.y).toBeCloseTo(500, 9);
  });

  it('is caught detouring through the doorway when start and end are on the same side', () => {
    const path = movementPath(tok, { origin: { x: 300, y: 450 }, destination: { x: 300, y: 350 }, passed: { waypoints: [{ x: 650, y: 450 }, { x: 650, y: 150 }, { x: 300, y: 350 }] } });
    expect(path.slice(1).some((_, i) => segmentsCross(step(path, i), door))).toBe(true);
  });

  it('is ignored walking past the doorway', () => {
    const path = movementPath(tok, { origin: { x: 300, y: 650 }, destination: { x: 700, y: 650 }, passed: { waypoints: [{ x: 700, y: 650 }] } });
    expect(segmentsCross(step(path, 0), door)).toBeFalsy();
  });

  it('falls back to the centre of a large token without getCenterPoint', () => {
    const path = movementPath({ width: 2, height: 2 }, { origin: { x: 0, y: 0 }, destination: { x: 100, y: 0 }, passed: { waypoints: [] } });
    expect(path[0]).toEqual({ x: 100, y: 100 });
    expect(path[1].x).toBe(200);
  });
});
