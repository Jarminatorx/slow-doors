import { readdirSync } from 'node:fs';
import { vi } from 'vitest';
import { installWallProfile } from './wall-profile.js';

const root = new URL('../../', import.meta.url);
const path = (p) => new URL(p, root).pathname;

const quiet = {
  libWrapper: { register: () => {} },
  penumbra: { lightEdgesRead: () => false },
  perceptive: { isActive: () => false, touches: () => false, peek: () => null },
};

// Imports slow-doors.js once per test file, then fills `host` and `features`.
// Call installFoundry() first: the module registers hooks at import.
// `libWrapper` stands for the global. `penumbra` is { lightEdgesRead() }, which the module in game.modules then
// answers with, or 'real' to leave game.modules as the test set it. `perceptive` and `wallMurals` replace the file
// that asks that module, or 'real' loads it. Wall Profile is test/support/wall-profile.js behind host/heights.js.
export async function loadSlowDoors({ libWrapper, penumbra, perceptive, wallMurals = 'real' } = {}) {
  globalThis.libWrapper = libWrapper ?? quiet.libWrapper;
  if (penumbra !== 'real') {
    const stub = penumbra ?? quiet.penumbra;
    game.modules.set('penumbra', { get active() { return stub.lightEdgesRead(); } });
  }
  const stub = perceptive ?? quiet.perceptive;
  if (stub !== 'real') vi.doMock(path('scripts/features/peek/perceptive.js'), () => stub);
  if (wallMurals !== 'real') {
    const file = path('scripts/host/murals.js');
    vi.doMock(file, async () => ({ ...(await vi.importActual(file)), ...wallMurals, muralsActive: wallMurals.isActive }));
  }
  vi.doMock(path('scripts/ui/wall-window/index.js'), () => ({ offerWallWindow() {}, wallWindow: { id: 'wall-window', hooks: {} } }));
  await installWallProfile();
  await import('../../scripts/slow-doors.js');
  Object.assign(host, ...await exportsUnder('host'), ...await exportsUnder('doors'));
  Object.assign(features, ...await exportsUnder('features'));
}

const filesUnder = (layer) => readdirSync(new URL(`scripts/${layer}/`, root), { recursive: true }).filter((name) => name.endsWith('.js'));
const exportsUnder = (layer) => Promise.all(filesUnder(layer).map((name) => import(path(`scripts/${layer}/${name}`))));

// What the files of scripts/host/ with scripts/doors/, and of scripts/features/, export, filled by loadSlowDoors().
export const host = {};
export const features = {};

export const loadFlags = () => import('../../scripts/host/flags.js');
