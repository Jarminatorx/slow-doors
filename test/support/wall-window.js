import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { vi } from 'vitest';
import { api } from './wall-profile.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');

export const lang = JSON.parse(readFileSync(join(root, 'lang/en.json'), 'utf8'));

export const DOOR_FAKES = {
  isProximityDoor: () => false,
  autoDoorName: () => '',
  typeTexture: () => 'modules/slow-doors/assets/door.webp',
  doorDisplayName: () => null,
  copyDoorSettings() {},
  pasteDoorSettings() {},
  copiedDoorSettings: () => null,
  selectedDoors: () => [],
};

const FAKED = {
  'door-state.js': ['isProximityDoor'],
  'door-names.js': ['autoDoorName', 'typeTexture', 'doorDisplayName'],
  'copied-door.js': ['copyDoorSettings', 'pasteDoorSettings', 'copiedDoorSettings', 'selectedDoors'],
};

export const wallProfile = { active: true, api };

// Stubs Foundry for the wall window, imports it, installs it with
// `fakes` in place of the door functions it names, and runs its init hook. Each lang key looked up and missing from
// lang/en.json lands in `missing`. `settings` is read live, so a test may
// change it between renders.
export async function installWallWindow({ fakes = DOOR_FAKES, settings, modules = new Map(), scene = { grid: { units: 'ft' } } }) {
  if (!customElements.get('file-picker')) customElements.define('file-picker', class extends HTMLElement { get name() { return this.getAttribute('name'); } });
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
    settings: { settings: new Map(), register() {}, get: (m, k) => settings[k] },
  };
  globalThis.CONST = {
    WALL_DOOR_TYPES: { NONE: 0, DOOR: 1, SECRET: 2 },
    WALL_DOOR_STATES: { CLOSED: 0, OPEN: 1, LOCKED: 2 },
  };
  globalThis.CONFIG = { Wall: { animationTypes: {} } };
  globalThis.canvas = { scene };
  globalThis.foundry = { applications: { instances: new Map() } };
  for (const [file, names] of Object.entries(FAKED)) {
    const path = join(root, 'scripts/doors', file);
    vi.doMock(path, async () => ({ ...(await vi.importActual(path)), ...Object.fromEntries(names.map((name) => [name, fakes[name]])) }));
  }
  const { wallWindow } = await import('../../scripts/ui/wall-window/index.js');
  Object.assign(hooks, wallWindow.hooks);
  wallWindow.init();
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
