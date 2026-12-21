import { vi } from 'vitest';
import { installWallProfile } from './wall-profile.js';

const root = new URL('../../', import.meta.url);
const path = (p) => new URL(p, root).pathname;

const quiet = {
  libWrapper: { register: () => {} },
  penumbra: { MODULE: 'penumbra', isActive: () => false, readsHeightBounds: () => false },
  perceptive: { isActive: () => false, touches: () => false, peek: () => null },
};

// Imports slow-doors.js once per test file and returns its _test internals.
// Call installFoundry() first: the module registers hooks at import. Each
// compat module is a stub by default; pass an object to replace the stub, or
// 'real' to load the module itself (it then reads game.modules). Wall Profile
// is always the real compat module over test/support/wall-profile.js.
export async function loadSlowDoors({ libWrapper, penumbra, perceptive, wallMurals = 'real', wallConfig } = {}) {
  globalThis.libWrapper = libWrapper ?? quiet.libWrapper;
  const pick = { penumbra, perceptive };
  for (const [name, file] of [['penumbra', 'penumbra'], ['perceptive', 'perceptive']]) {
    const stub = pick[name] ?? quiet[name];
    if (stub !== 'real') vi.doMock(path(`compat/${file}.js`), () => stub);
  }
  if (wallMurals !== 'real') vi.doMock(path('compat/wall-murals.js'), () => wallMurals);
  vi.doMock(path('wall-config.js'), () => ({ installWallConfigUI: wallConfig ?? vi.fn() }));
  await installWallProfile();
  const mod = await import('../../slow-doors.js');
  return mod._test;
}

// host/flags.js registers a hook at import, so it loads after installFoundry().
export const loadFlags = () => import('../../scripts/host/flags.js');
