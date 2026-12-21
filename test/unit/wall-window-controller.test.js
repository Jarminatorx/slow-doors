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

  it('ends a watch when it is renewed and when the window closes, and no other watch', () => {
    const controller = controllerOf({});
    const [first, other] = [controller.watch('live'), controller.watch('lockout')];
    const second = controller.watch('live');
    expect([first.aborted, second.aborted, other.aborted]).toEqual([true, false, false]);
    controller.release();
    expect([second.aborted, other.aborted]).toEqual([true, true]);
    expect(controller.watch('live').aborted).toBe(false);
  });

  it('lets go of its sections when the window closes', () => {
    const controller = controllerOf({});
    const own = () => {};
    Object.assign(controller, { syncDoorRows: own, becomeDoor: own });
    controller.release();
    expect([controller.syncDoorRows, controller.becomeDoor]).not.toContain(own);
    expect(controller.becomeDoor()).toBeUndefined();
  });

  it('stops the loop when the window closes', () => {
    const controller = controllerOf({});
    const loop = controller.loop = running();
    controller.release();
    expect([loop.on, loop.abort.signal.aborted]).toEqual([false, true]);
  });
});
