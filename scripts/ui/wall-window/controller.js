const controllers = new WeakMap();

export function controllerOf(app) {
  if (!controllers.has(app)) controllers.set(app, new WindowController());
  return controllers.get(app);
}

const nothing = () => {};

class WindowController {
  loop = null;
  rebuiltAt = -Infinity;
  // Outlives a close: Foundry reopens a wall's window with the same application and the width the user left it.
  widened = false;
  syncDoorRows = nothing;
  becomeDoor = nothing;
  #watches = new Map();

  /** A signal for listeners that outlive a render: it aborts when `name` is watched again, or when the window closes. */
  watch(name) {
    this.#watches.get(name)?.abort();
    const watch = new AbortController();
    this.#watches.set(name, watch);
    return watch.signal;
  }

  stopLoop() {
    if (!this.loop) return;
    this.loop.on = false;
    this.loop.abort.abort();
  }

  release() {
    this.stopLoop();
    for (const watch of this.#watches.values()) watch.abort();
    this.#watches.clear();
    this.syncDoorRows = this.becomeDoor = nothing;
  }
}
