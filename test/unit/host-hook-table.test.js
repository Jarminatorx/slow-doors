import { beforeEach, describe, expect, it, vi } from 'vitest';
import { registerHooks, startFeatures } from '../../scripts/host/hook-table.js';

let listeners;

const listen = (kind) => vi.fn((hook, react) => listeners.push({ kind, hook, react }));
const fire = (hook, ...args) => listeners.find((entry) => entry.hook === hook).react(...args);
const quiet = (id, calls, answer) => ({ id, hooks: { updateWall: (...args) => { calls.push([id, ...args]); return answer; } } });

beforeEach(() => {
  listeners = [];
  globalThis.Hooks = { on: listen('on'), once: listen('once'), onError: vi.fn() };
});

describe('registerHooks', () => {
  it('registers each hook once and calls the features in list order', () => {
    const calls = [];
    registerHooks([quiet('first', calls), { id: 'silent' }, quiet('second', calls)]);
    expect(listeners.map(({ kind, hook }) => `${kind} ${hook}`)).toEqual(['on updateWall']);
    fire('updateWall', 'wall', { ds: 1 });
    expect(calls).toEqual([['first', 'wall', { ds: 1 }], ['second', 'wall', { ds: 1 }]]);
  });

  it('listens once to setup and ready', () => {
    registerHooks([{ id: 'a', hooks: { setup() {}, ready() {}, canvasReady() {} } }]);
    expect(listeners.map(({ kind, hook }) => `${kind} ${hook}`)).toEqual(['once setup', 'once ready', 'on canvasReady']);
  });

  it('reports a feature that throws and runs the ones after it', () => {
    const calls = [];
    const broken = new Error('broken');
    registerHooks([{ id: 'bad', hooks: { updateWall() { throw broken; } } }, quiet('good', calls)]);
    fire('updateWall', 'wall');
    expect(calls).toEqual([['good', 'wall']]);
    expect(Hooks.onError).toHaveBeenCalledWith('slow-doors', broken, expect.objectContaining({ hook: 'updateWall', msg: expect.stringContaining('bad') }));
  });

  it('answers false when one feature does, and still runs the rest', () => {
    const calls = [];
    registerHooks([quiet('a', calls, false), quiet('b', calls, true)]);
    expect(fire('updateWall')).toBe(false);
    expect(calls).toHaveLength(2);
  });

  it('answers nothing when no feature answers false', () => {
    registerHooks([quiet('a', [], true), quiet('b', [], undefined)]);
    expect(fire('updateWall')).toBeUndefined();
  });
});

describe('startFeatures', () => {
  it('registers every setting before the first init', () => {
    const order = [];
    const feature = (id) => ({ id, registerSettings: () => order.push(`${id} settings`), init: () => order.push(`${id} init`) });
    startFeatures([feature('a'), { id: 'b' }, feature('c')]);
    expect(order).toEqual(['a settings', 'c settings', 'a init', 'c init']);
  });

  it('starts the others when one fails', () => {
    const init = vi.fn();
    startFeatures([{ id: 'bad', init() { throw new Error('broken'); } }, { id: 'good', init }]);
    expect(init).toHaveBeenCalledOnce();
    expect(Hooks.onError).toHaveBeenCalledOnce();
  });
});
