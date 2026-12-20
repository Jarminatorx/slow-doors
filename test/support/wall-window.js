import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { api } from './wall-profile.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');

export const lang = JSON.parse(readFileSync(join(root, 'lang/en.json'), 'utf8'));

export const DOOR_EVENTS = ['opening', 'opened', 'closing', 'closed', 'passThrough', 'proximity', 'blast'];

export const DOOR_DEPS = {
  MODULE_ID: 'slow-doors',
  isGloballyDisabled: () => false,
  MAX_BARS: 12,
  MAX_REVEAL_DISTANCE: 60,
  MAX_BLAST_RADIUS: 10,
  MAX_PROXIMITY_DISTANCE: 30,
  DOOR_EVENTS,
  isProximityDoor: () => false,
  MAX_DOOR_HEIGHT: 40,
  autoDoorHeight: () => 8,
  doorLightAvailable: () => true,
  MAX_ECHO: 6,
  isPassThroughDefault: () => true,
  MIN_WINGS: 3,
  MAX_WINGS: 6,
  DEFAULT_WINGS: 4,
};

export const wallProfile = { active: true, api };

// Stubs Foundry for the wall window, imports wall-config.js, installs it with
// deps and runs its init hook. Each lang key looked up and missing from
// lang/en.json lands in `missing`. `settings` is read live, so a test may
// change it between renders.
export async function installWallWindow({ deps, settings, modules = new Map(), scene = { grid: { units: 'ft' } } }) {
  if (!modules.has('wall-profile')) modules.set('wall-profile', wallProfile);
  const hooks = {};
  const missing = new Set();
  const localize = (key) => {
    const value = key.split('.').reduce((o, p) => o?.[p], lang);
    if (typeof value !== 'string') missing.add(key);
    return value ?? key;
  };
  globalThis.Hooks = { once: (n, f) => (hooks[n] = f), on: (n, f) => (hooks[n] = f) };
  globalThis.game = {
    user: { isGM: true },
    modules,
    i18n: { localize, format: (k, d) => localize(k).replace(/\{(\w+)\}/g, (_, x) => d[x]) },
    settings: { register() {}, get: (m, k) => settings[k] },
  };
  globalThis.CONST = {
    WALL_DOOR_TYPES: { NONE: 0, DOOR: 1, SECRET: 2 },
    WALL_DOOR_STATES: { CLOSED: 0, OPEN: 1, LOCKED: 2 },
  };
  globalThis.canvas = { scene };
  globalThis.foundry = { applications: { instances: new Map() } };
  const { installWallConfigUI } = await import('../../wall-config.js');
  installWallConfigUI(deps);
  hooks.init();
  return { hooks, missing, localize };
}

export function mountWindow(html) {
  const app = document.createElement('div');
  app.className = 'application';
  app.innerHTML = html;
  document.body.append(app);
  return app;
}

export const fire = (el, type = 'change') => el.dispatchEvent(new Event(type, { bubbles: true }));

export const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));
