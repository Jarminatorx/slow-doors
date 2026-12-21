const controllers = new WeakMap();

export function controllerOf(app) {
  if (!controllers.has(app)) controllers.set(app, new WindowController());
  return controllers.get(app);
}

class WindowController {
  loop = null;
  rebuiltAt = -Infinity;

  stopLoop() {
    if (!this.loop) return;
    this.loop.on = false;
    this.loop.abort.abort();
  }

  release() {
    this.stopLoop();
  }
}
