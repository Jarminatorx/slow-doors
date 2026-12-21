import { vi } from 'vitest';
import { installWallProfile } from './wall-profile.js';

const root = new URL('../../', import.meta.url);
const path = (p) => new URL(p, root).pathname;

const quiet = {
  libWrapper: { register: () => {} },
  penumbra: { readsHeightBounds: () => false },
  perceptive: { isActive: () => false, touches: () => false, peek: () => null },
};

// Imports slow-doors.js once per test file and returns its _test internals.
// Call installFoundry() first: the module registers hooks at import.
// `libWrapper` stands for the global. `penumbra` is { readsHeightBounds() }, which the module in game.modules then
// answers with, or 'real' to leave game.modules as the test set it. `perceptive` and `wallMurals` replace the file
// that asks that module, or 'real' loads it. Wall Profile is test/support/wall-profile.js behind host/heights.js.
export async function loadSlowDoors({ libWrapper, penumbra, perceptive, wallMurals = 'real', wallConfig } = {}) {
  globalThis.libWrapper = libWrapper ?? quiet.libWrapper;
  if (penumbra !== 'real') {
    const stub = penumbra ?? quiet.penumbra;
    game.modules.set('penumbra', { get active() { return stub.readsHeightBounds(); } });
  }
  const stub = perceptive ?? quiet.perceptive;
  if (stub !== 'real') vi.doMock(path('scripts/features/peek/perceptive.js'), () => stub);
  if (wallMurals !== 'real') {
    const file = path('scripts/host/murals.js');
    vi.doMock(file, async () => ({ ...(await vi.importActual(file)), ...wallMurals, muralsActive: wallMurals.isActive }));
  }
  vi.doMock(path('scripts/ui/wall-window/index.js'), () => ({ installWallConfigUI: wallConfig ?? vi.fn() }));
  await installWallProfile();
  const mod = await import('../../slow-doors.js');
  Object.assign(host, ...await Promise.all(services.map((name) => import(`../../scripts/host/${name}.js`))));
  return mod._test;
}

const services = ['doors', 'edges', 'heights', 'images', 'panel', 'perception', 'roofs', 'settings', 'sweep'];

// The exports of the host services, filled by loadSlowDoors(): each loads after installFoundry().
export const host = {};

// host/flags.js registers a hook at import, so it loads after installFoundry().
export const loadFlags = () => import('../../scripts/host/flags.js');
