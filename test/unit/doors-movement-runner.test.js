import { beforeEach, describe, expect, it, vi } from 'vitest';
import { movementRunner } from '../../scripts/doors/movement-runner.js';

vi.mock('../../scripts/host/settings.js', () => ({ MODULE_ID: 'slow-doors' }));
vi.mock('../../scripts/host/edges.js', () => ({ heldOpenSense: () => 'held', setRealEdgeSense: () => { calls.push(['holdOpen']); } }));
vi.mock('../../scripts/host/perception.js', () => ({
  edgesDue: () => due,
  refreshPerception: () => { calls.push(['refresh']); },
  movingDoorRefresh: () => { calls.push(['refreshMoving']); },
}));

let clock, ticks, calls, seen, due, door, run;

const flush = () => new Promise((r) => setTimeout(r, 0));
const step = (ms = 16) => { clock += ms; for (const t of [...ticks]) t.fn(); };
const names = () => calls.map((c) => c[0]);
const linear = (ms) => ({ openness: Math.min(ms / 100, 1), done: ms >= 100 });

beforeEach(() => {
  clock = 0; ticks = []; calls = []; seen = true; due = true;
  vi.spyOn(performance, 'now').mockImplementation(() => clock);
  globalThis.PIXI = { UPDATE_PRIORITY: { HIGH: 25 } };
  globalThis.canvas = {
    ready: true,
    app: { ticker: { add: (fn, _, priority) => ticks.push({ fn, priority }), remove: (fn) => { ticks = ticks.filter((t) => t.fn !== fn); } } },
  };
  const doc = { id: 'd', c: [0, 0, 100, 0] };
  doc.parent = { walls: new Map([['d', doc]]) };
  door = { id: 'd', doc, motion: null };
  const say = (name) => (_, ...rest) => { calls.push([name, ...rest]); };
  ({ run } = movementRunner({
    shape: (_, motion, frame) => ({ at: frame.openness, args: frame.shapeArgs, target: motion.targetState }),
    lay: (_, shape) => { calls.push(['lay', shape.at]); return ['e1']; },
    draw: (_, shape) => { calls.push(['draw', shape.at]); },
    drawRest: say('drawRest'),
    unseen: () => !seen,
    busy: say('busy'),
    shut: say('shut'),
    backToRest: say('backToRest'),
  }));
});

describe('a movement that changes the door\'s state', () => {
  it('lays its first frame at the call, with the full refresh, and holds the door\'s motion', () => {
    const motion = run(door, { motion: linear, targetState: 1, duration: 100 });
    expect(calls).toEqual([['lay', 0], ['refresh']]);
    expect(door.motion).toBe(motion);
    expect(motion).toMatchObject({ targetState: 1, duration: 100, openness: 0, coords: [0, 0, 100, 0] });
  });

  it('ticks ahead of Foundry\'s own work', () => {
    run(door, { motion: linear });
    expect(ticks.map((t) => t.priority)).toEqual([25]);
  });

  it('holds the real edge open before its first frame when asked to', () => {
    run(door, { motion: linear, holds: true });
    expect(names()).toEqual(['holdOpen', 'lay', 'refresh']);
  });

  it('marks the door busy and lays a frame with the moving refresh on each tick', () => {
    run(door, { motion: linear });
    calls = [];
    step(50);
    expect(calls).toEqual([['busy', true], ['lay', 0.5], ['refreshMoving']]);
    expect(door.motion.openness).toBe(0.5);
  });

  it('draws the picture only on a frame whose edges are not due', () => {
    run(door, { motion: linear });
    due = false; calls = [];
    step(50);
    expect(calls).toEqual([['busy', true], ['draw', 0.5]]);
  });

  it('lays its last frame whatever the throttle says', () => {
    run(door, { motion: linear });
    due = false;
    step(100);
    expect(calls).toContainEqual(['lay', 1]);
  });

  it('skips a frame nobody sees, keeps its openness current, and lays the next seen frame', () => {
    const onFrame = vi.fn();
    run(door, { motion: linear, onFrame });
    seen = false; due = false; calls = [];
    step(30);
    expect(calls).toEqual([['busy', true]]);
    expect(door.motion.openness).toBe(0.3);
    expect(onFrame).toHaveBeenLastCalledWith(0.3);
    seen = true;
    step(20);
    expect(calls).toContainEqual(['lay', 0.5]);
  });

  it('lays its first and last frames for a door nobody sees', () => {
    seen = false;
    run(door, { motion: linear });
    step(100);
    expect(calls.filter((c) => c[0] === 'lay')).toEqual([['lay', 0], ['lay', 1]]);
  });

  it('calls onFrame after the frame is laid and before perception is asked for', () => {
    run(door, { motion: linear, onFrame: (openness) => calls.push(['onFrame', openness]) });
    expect(names()).toEqual(['lay', 'onFrame', 'refresh']);
  });

  it('ends after its last tick: the motion leaves, the busy mark goes, the door is refreshed, then onEnd', async () => {
    run(door, { motion: linear, targetState: 1, onEnd: (reason) => calls.push(['onEnd', reason]) });
    step(100);
    expect(door.motion).not.toBeNull();
    expect(ticks).toEqual([]);
    calls = [];
    await flush();
    expect(door.motion).toBeNull();
    expect(calls).toEqual([['busy', false], ['refresh'], ['onEnd', 'complete']]);
  });

  it('shuts a door that closed before the last refresh', async () => {
    run(door, { motion: linear, targetState: 0, holds: true });
    step(100);
    calls = [];
    await flush();
    expect(names()).toEqual(['busy', 'shut', 'refresh']);
  });

  it('starts from where the motion it supersedes had reached, by the caller\'s reading', async () => {
    const ended = [];
    run(door, { motion: linear, onEnd: (reason) => ended.push(reason) });
    step(40);
    const from = door.motion.openness;
    const next = run(door, { motion: (ms) => ({ openness: from * (1 - ms / 100), done: ms >= 100 }) });
    expect(next.openness).toBe(0.4);
    expect(door.motion).toBe(next);
    expect(ticks).toHaveLength(1);
    calls = [];
    await flush();
    expect(ended).toEqual(['superseded']);
    expect(calls).toEqual([]);
    expect(door.motion).toBe(next);
  });

  it('leaves the cleanup to whoever cancels it', async () => {
    const onEnd = vi.fn();
    const motion = run(door, { motion: linear, targetState: 0, onEnd });
    calls = [];
    motion.cancel('cancelled');
    door.motion = null;
    await flush();
    expect(calls).toEqual([['busy', false]]);
    expect(onEnd).toHaveBeenCalledWith('cancelled');
    expect(ticks).toEqual([]);
  });

  it('ends with no further frame once its wall has left the scene', async () => {
    const onEnd = vi.fn();
    run(door, { motion: linear, targetState: 0, onEnd });
    door.doc.parent.walls.delete('d');
    calls = [];
    step(50);
    await flush();
    expect(calls).toEqual([['busy', false]]);
    expect(onEnd).toHaveBeenCalledWith('ended');
  });

  it('ends early and restores the door when a frame fails', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const onEnd = vi.fn();
    run(door, { motion: (ms) => { if (ms > 0) throw new Error('bad frame'); return linear(ms); }, targetState: 0, onEnd });
    calls = [];
    step(50);
    await flush();
    expect(names()).toEqual(['busy', 'busy', 'shut', 'refresh']);
    expect(onEnd).toHaveBeenCalledWith('ended');
    expect(error).toHaveBeenCalledOnce();
    error.mockRestore();
  });

  it('lays its last frame again when asked to, holding the edge it holds', () => {
    const motion = run(door, { motion: linear, holds: true });
    step(50);
    calls = [];
    expect(motion.reapply()).toEqual(['e1']);
    expect(calls).toEqual([['holdOpen'], ['lay', 0.5]]);
  });

  it('puts the record back on its own wall when another scene\'s wall of the same id took it', () => {
    run(door, { motion: linear });
    const own = door.doc;
    door.doc = { id: 'd' };
    step(50);
    expect(door.doc).toBe(own);
  });

  it('counts time from its first frame and hands the motion the frame\'s length', () => {
    const motion = vi.fn(linear);
    canvas.app.ticker.deltaMS = 21;
    clock = 500;
    run(door, { motion });
    step(30);
    expect(motion.mock.calls).toEqual([[0, 0], [30, 21]]);
  });
});

describe('a movement that returns the door to rest', () => {
  const push = (ms) => ({ openness: Math.sin(Math.PI * Math.min(ms / 100, 1)), done: ms >= 100, shapeArgs: { s: ms } });

  it('waits for the tick on which waitFor answers true, then starts with onStart and the hold', () => {
    let arrived = false;
    const waitFor = vi.fn(() => arrived);
    run(door, { motion: push, returns: true, holds: true, waitFor, onStart: () => calls.push(['onStart']) });
    expect(calls).toEqual([]);
    expect(door.motion.openness).toBe(0);
    step(40);
    expect(calls).toEqual([]);
    expect(waitFor).toHaveBeenLastCalledWith(40);
    arrived = true;
    step(40);
    expect(names()).toEqual(['onStart', 'holdOpen', 'lay', 'refresh']);
    step(50);
    expect(calls.at(-3)).toEqual(['busy', true]);
    expect(door.motion.openness).toBe(1);
  });

  it('hands the motion\'s shapeArgs to the host', () => {
    const shapes = [];
    ({ run } = movementRunner({ shape: (_, __, frame) => shapes.push(frame.shapeArgs), lay() {}, unseen: () => false, busy() {} }));
    run(door, { motion: push, returns: true, waitFor: () => true });
    step(10);
    step(30);
    expect(shapes).toEqual([{ s: 0 }, { s: 30 }]);
  });

  it('ends inside its last tick and goes back to rest', () => {
    const onEnd = vi.fn();
    run(door, { motion: push, returns: true, waitFor: () => true, onEnd });
    step(10);
    calls = [];
    step(100);
    expect(names()).toEqual(['busy', 'lay', 'refreshMoving', 'busy', 'backToRest', 'refresh']);
    expect(door.motion).toBeNull();
    expect(onEnd).toHaveBeenCalledWith('complete');
  });

  it('restores nothing once the canvas has gone', () => {
    run(door, { motion: push, returns: true, waitFor: () => true });
    step(10);
    canvas.ready = false;
    calls = [];
    step(100);
    expect(calls).toEqual([['busy', false]]);
  });

  it('lays nothing again while it waits, and its shut shape once pushed', () => {
    let arrived = false;
    const motion = run(door, { motion: push, returns: true, holds: true, waitFor: () => arrived });
    expect(motion.reapply()).toEqual([]);
    arrived = true;
    step(10);
    step(50);
    calls = [];
    motion.reapply();
    expect(calls).toEqual([['holdOpen'], ['lay', 0]]);
    expect(motion.openness).toBe(0);
  });

  it('skipped unseen, reports the openness it was last drawn at', () => {
    run(door, { motion: push, returns: true, waitFor: () => true });
    step(10);
    step(50);
    seen = false;
    step(25);
    expect(door.motion.openness).toBe(1);
  });
});

describe('a picture-only movement', () => {
  const ease = () => { let amount = 0; return (_, frameMs) => ({ openness: amount = Math.min(amount + frameMs / 50, 1), done: amount === 1 }); };

  it('draws the door at rest each tick and leaves the record\'s motion alone', () => {
    const onEnd = vi.fn();
    canvas.app.ticker.deltaMS = 25;
    run(door, { picture: true, motion: ease(), onEnd });
    expect(door.motion).toBeNull();
    step(25);
    expect(calls).toEqual([['drawRest']]);
    expect(onEnd).not.toHaveBeenCalled();
    step(25);
    expect(calls).toEqual([['drawRest'], ['drawRest']]);
    expect(onEnd).toHaveBeenCalledWith('complete');
    expect(ticks).toEqual([]);
  });

  it('takes 16.7 ms for a frame when the ticker names no length', () => {
    const motion = vi.fn(() => ({ openness: 1, done: true }));
    run(door, { picture: true, motion });
    step(40);
    expect(motion).toHaveBeenCalledWith(40, 16.7);
  });

  it('draws nothing while the door has a motion', () => {
    run(door, { picture: true, motion: ease() });
    door.motion = {};
    step(25);
    expect(calls).toEqual([]);
  });

  it('ends with no frame once it is no longer alive', () => {
    const onEnd = vi.fn();
    let alive = true;
    run(door, { picture: true, motion: ease(), alive: () => alive, onEnd });
    alive = false;
    step(25);
    expect(calls).toEqual([]);
    expect(onEnd).toHaveBeenCalledWith('ended');
    expect(ticks).toEqual([]);
  });

  it('ticks ahead of Foundry\'s own work', () => {
    run(door, { picture: true, motion: ease() });
    expect(ticks.map((t) => t.priority)).toEqual([25]);
  });
});
