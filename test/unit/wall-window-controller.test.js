import { describe, expect, it } from 'vitest';
import { controllerOf } from '../../scripts/ui/wall-window/controller.js';

const running = () => ({ on: true, abort: new AbortController() });

describe('the controller of a wall window', () => {
  it('is one per application', () => {
    const app = {};
    expect(controllerOf(app)).toBe(controllerOf(app));
    expect(controllerOf({})).not.toBe(controllerOf(app));
  });

  it('remembers over a close that the window was widened', () => {
    const controller = controllerOf({});
    controller.widened = true;
    controller.release();
    expect(controller.widened).toBe(true);
  });

  it('stops the loop when the window closes', () => {
    const controller = controllerOf({});
    const loop = controller.loop = running();
    controller.release();
    expect([loop.on, loop.abort.signal.aborted]).toEqual([false, true]);
  });
});
