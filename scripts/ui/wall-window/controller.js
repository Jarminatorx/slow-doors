const controllers = new WeakMap();

export function controllerOf(app) {
  if (!controllers.has(app)) controllers.set(app, new WindowController());
  return controllers.get(app);
}

class WindowController {
  loop = null;
  rebuiltAt = -Infinity;
  // Outlives a close: Foundry reopens a wall's window with the same application and the width the user left it.
  widened = false;

  stopLoop() {
    if (!this.loop) return;
    this.loop.on = false;
    this.loop.abort.abort();
  }

  release() {
    this.stopLoop();
  }
}
