import { beforeAll, describe, expect, it } from 'vitest';
import { bareDoor, flush } from '../../support/animation.js';
import { features, host } from '../../support/slow-doors.js';

describe('an iris clicked shut while opening', () => {
  let env, wallDoc;
  let opennessBefore, opennessAfter, coverageBefore, coverageAfter;
  const closing = [];
  // How much of the 100px doorway the blades cover: the leafB/leafC halves'
  // spans, or all of it while the closed panel or the real edge blocks.
  const coverage = () => {
    const edges = canvas.edges;
    const halves = ['slow-doors-door1-leafB', 'slow-doors-door1-leafC'].filter((k) => edges.has(k));
    if (halves.length) return Math.round(halves.reduce((a, k) => a + Math.abs(edges.get(k).b.x - edges.get(k).a.x), 0));
    return edges.has('slow-doors-door1-leafA') || (!edges.has('slow-doors-door1-leafA-move') && edges.get('door1').sight) ? 100 : 0;
  };

  beforeAll(async () => {
    ({ env, wallDoc } = await bareDoor('iris'));
    features.animateDoorEdges(wallDoc, 1);
    for (let i = 0; i < 4; i++) env.step(100);
    opennessBefore = host.doors.motions.get('door1').openness;
    coverageBefore = coverage();
    features.animateDoorEdges(wallDoc, 0);
    coverageAfter = coverage();
    opennessAfter = host.doors.motions.get('door1').openness;
    for (let i = 0; i < 10; i++) { env.step(100); closing.push(coverage()); }
    await flush();
  });

  it('has opened part way at 400ms', () => {
    expect(coverageBefore).toBeLessThan(100);
  });

  it('keeps the coverage it had when interrupted', () => {
    expect(coverageAfter).toBe(coverageBefore);
  });

  it('starts the reversal at the interrupted openness', () => {
    expect(Math.abs(opennessAfter - opennessBefore)).toBeLessThan(1e-9);
  });

  it('closes steadily, its coverage only growing back', () => {
    const coverages = [coverageAfter, ...closing];
    expect(coverages).toEqual([...coverages].sort((a, b) => a - b));
  });

  it('ends closed after the full duration, with the real edge blocking again', () => {
    expect(host.doors.motions.has('door1')).toBe(false);
    expect(canvas.edges.get('door1').sight).toBe(20);
  });
});
