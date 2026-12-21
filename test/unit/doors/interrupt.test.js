import { beforeAll, describe, expect, it } from 'vitest';
import { bareDoor, flush } from '../../support/animation.js';
import { features, host } from '../../support/slow-doors.js';

describe('a swing door clicked shut while opening', () => {
  let env, wallDoc;
  let opennessBefore, opennessAfter, angleBefore, angleAfter;
  const closing = [];
  const angle = () => {
    const e = canvas.edges.get('slow-doors-door1-leafA');
    return e ? Math.round(Math.atan2(e.b.y - e.a.y, e.b.x - e.a.x) * 180 / Math.PI) : null;
  };

  beforeAll(async () => {
    ({ env, wallDoc } = await bareDoor('swing'));
    features.animateDoorEdges(wallDoc, 1);
    for (let i = 0; i < 4; i++) env.step(100);
    opennessBefore = host.doors.motions.get('door1').openness;
    angleBefore = angle();
    features.animateDoorEdges(wallDoc, 0);
    angleAfter = angle();
    opennessAfter = host.doors.motions.get('door1').openness;
    for (let i = 0; i < 10; i++) { env.step(100); closing.push(angle()); }
    await flush();
  });

  it('has swung part way open at 400ms', () => {
    expect(angleBefore).toBeGreaterThan(0);
  });

  it('keeps the leaf where it was when interrupted', () => {
    expect(angleAfter).toBe(angleBefore);
  });

  it('starts the reversal at the interrupted openness', () => {
    expect(Math.abs(opennessAfter - opennessBefore)).toBeLessThan(1e-9);
  });

  it('closes steadily and never swings further open', () => {
    const angles = [angleAfter, ...closing].filter((a) => a !== null);
    expect(angles).toEqual([...angles].sort((a, b) => b - a));
  });

  it('ends closed after the full duration, with the real edge blocking again', () => {
    expect(host.doors.motions.has('door1')).toBe(false);
    expect(canvas.edges.get('door1').sight).toBe(20);
  });
});
