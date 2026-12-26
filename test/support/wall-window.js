import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { vi } from 'vitest';
import { installWindows, liveWall } from './live-wall.js';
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

// Stubs Foundry for the wall window, imports it, installs it in the panel kit's own host with
// `fakes` in place of the door functions it names, and runs its init hook. Each lang key looked up and missing from
// lang/en.json lands in `missing`. `settings` is read live, so a test may
// change it between renders.
export async function installWallWindow({ fakes = DOOR_FAKES, settings, modules = new Map(), scene = { grid: { units: 'ft' } } }) {
  customElements.define('file-picker', class extends HTMLElement { get name() { return this.getAttribute('name'); } });
  if (!modules.has('wall-profile')) modules.set('wall-profile', wallProfile);
  const hooks = new Map();
  const run = (name, ...args) => { for (const fn of hooks.get(name) ?? []) fn(...args); };
  const missing = new Set();
  const localize = (key) => {
    const value = key.split('.').reduce((o, p) => o?.[p], lang);
    if (typeof value !== 'string') missing.add(key);
    return value ?? key;
  };
  const on = (name, fn) => { hooks.set(name, [...hooks.get(name) ?? [], fn]); };
  globalThis.Hooks = { on, once: on, off() {} };
  globalThis.game = {
    user: { id: 'gm', isGM: true },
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
  const { sheet, draw, submit, close } = installWindows(run);
  for (const [file, names] of Object.entries(FAKED)) {
    const path = join(root, 'scripts/doors', file);
    vi.doMock(path, async () => ({ ...(await vi.importActual(path)), ...Object.fromEntries(names.map((name) => [name, fakes[name]])) }));
  }
  const { offerWallWindow, wallWindow } = await import('../../scripts/ui/wall-window/index.js');
  offerWallWindow();
  wallWindow.init();
  for (const [name, fn] of Object.entries(wallWindow.hooks)) on(name, fn);
  run('init');
  run('setup');
  const parent = { id: 'scene', grid: { units: 'ft' }, collection: { has: () => true }, walls: { has: () => true } };
  return {
    missing, localize, run, sheet, draw, submit, close,
    /** `writes` takes each update as [data, options]. */
    wall: (source, writes = [], more = {}) => liveWall({ id: 'w1', ds: 0, c: [0, 0, 10, 0], ...source }, { run, wrote: (...write) => { writes.push(write); }, parent, ...more }),
    /** Another user's change of the wall. */
    change(wall, changes) {
      wall.updateSource(changes);
      run('updateWall', wall, changes, {}, 'someone');
    },
  };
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
