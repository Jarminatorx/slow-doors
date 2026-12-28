import { vi } from 'vitest';
import { installFoundry } from './foundry.js';
import { installWindows, liveWall } from './live-wall.js';
import { lang, mountWindow } from './wall-window.js';
import { installWallProfile } from './wall-profile.js';

// Opens the wall window through slow-doors.js itself, on walls that keep their flags as Foundry does, and records every
// document update. Nothing here names a file of the window, so a recording outlives a move of its code.

const settings = { allDoors: true, compactWallConfig: true, quality: 'medium' };
const registered = [];
let env, seed, windows;

export const windowSettings = settings;
export const registeredSettings = registered;

const localize = (key) => {
  const value = key.split('.').reduce((o, p) => o?.[p], lang);
  return typeof value === 'string' ? value : key;
};

export async function installEntry() {
  customElements.define('range-picker', class extends HTMLElement { get value() { return Number(this.getAttribute('value')); } });
  customElements.define('file-picker', class extends HTMLElement {
    get name() { return this.getAttribute('name'); }
    get type() { return this.getAttribute('type') ?? 'any'; }
    get value() { return this.querySelector('input')?.value ?? this.getAttribute('value') ?? ''; }
    set value(value) {
      const box = this.querySelector('input');
      if (box) box.value = value ?? ''; else this.setAttribute('value', value ?? '');
    }
  });
  env = installFoundry({ settings, user: { id: 'gm', isGM: true } });
  vi.restoreAllMocks();
  CONFIG.Wall.animationTypes = Object.fromEntries(['swing', 'swivel', 'slide', 'ascend', 'descend']
    .map((key) => [key, { label: `WALL.ANIMATION_TYPES.${key.toUpperCase()}` }]));
  game.i18n = { localize, format: (key, data) => localize(key).replace(/\{(\w+)\}/g, (_, name) => data[name]) };
  game.settings.register = (module, key, config) => { registered.push([key, config]); };
  game.users = { activeGM: game.user };
  foundry.applications = { instances: new Map() };
  foundry.utils = { deepClone: structuredClone };
  windows = installWindows(env.run);
  globalThis.ui = { notifications: { warn() {}, info() {} } };
  globalThis.fromUuidSync = (uuid) => (uuid === 'Macro.trap' ? { name: 'Trap' } : null);
  canvas.scene = { grid: { units: 'ft', distance: 5 }, walls: new Map() };
  canvas.walls.controlled = [];
  await installWallProfile();
  await import('../../scripts/slow-doors.js');
  env.run('init');
  env.run('setup');
}

export const run = (...args) => env.run(...args);

export function resetWorld() {
  Object.assign(settings, { allDoors: true, compactWallConfig: true, globalDisable: false });
  game.user.isGM = true;
  globalThis.WALL_BOUNDS = {};
  canvas.walls.controlled = [];
  foundry.applications.instances.clear();
  localStorage.clear();
  seed = 0;
  vi.spyOn(Math, 'random').mockImplementation(() => (seed = (seed + 0.37) % 1));
}

const UPDATE_MS = 5; // Foundry applies an update after a round trip
const at = () => Math.round(performance.now());

export function makeWall({ id = 'wall1', door = 1, ds = 0, type = 'swing', animation = {}, flags = {}, bounds, neighbours = [] } = {}) {
  const writes = [];
  const wall = liveWall({
    id, door, ds, c: [0, 0, 100, 0], dir: 0, move: 20, sight: 20, light: 20, sound: 20, threshold: {}, doorSound: '',
    animation: { type, texture: null, duration: 500, strength: 1, direction: 1, double: false, flip: false, ...animation },
    flags: { 'slow-doors': structuredClone(flags), 'wall-profile': { ...bounds } },
  }, {
    run: env.run,
    wrote: (data, options) => writes.push({ ms: at(), data, options }),
    delay: () => new Promise((done) => setTimeout(done, UPDATE_MS)),
  });
  globalThis.WALL_BOUNDS[id] = {
    get bottom() { return wall.flags['wall-profile'].bottom ?? -Infinity; },
    get top() { return wall.flags['wall-profile'].top ?? Infinity; },
  };
  const walls = [wall, ...neighbours];
  walls.get = (key) => walls.find((w) => w.id === key);
  walls.has = (key) => !!walls.get(key);
  wall.parent = { id: 'scene', collection: { has: () => true }, grid: { units: 'ft', distance: 5 }, walls };
  wall.parent.updateEmbeddedDocuments = async (name, updates, options) => {
    for (const { _id, ...data } of updates) await walls.get(_id).update(data, options);
  };
  return { wall, writes };
}

const option = (value, chosen) => `<option value="${value}"${String(value) === String(chosen ?? '') ? ' selected' : ''}>${value}</option>`;
const select = (name, values, chosen) => `<div class="form-group"><label>${name}</label><div class="form-fields">
  <select name="${name}">${values.map((v) => option(v, chosen)).join('')}</select></div><p class="hint">About ${name}</p></div>`;
const number = (name, value) => `<div class="form-group"><label>${name}</label><div class="form-fields">
  <input type="number" name="${name}" value="${value ?? ''}" step="any"></div></div>`;
const tick = (name, on) => `<div class="form-group"><label>${name}</label><div class="form-fields">
  <input type="checkbox" name="${name}"${on ? ' checked' : ''}></div></div>`;

// Foundry 14's templates/scene/wall-config.hbs in outline, with Wall Profile's section after it.
const body = (w) => `<div class="standard-form scrollable" data-application-part="body">
  <p class="hint">Instructions</p>
  <div class="form-group"><label>Wall Coordinates</label><div class="form-fields"><input type="text" value="[0, 0]" disabled></div></div>
  ${select('levels', ['a', 'b'], 'a')}
  <fieldset><legend>Restrictions</legend>${['move', 'sight', 'light', 'sound'].map((s) => select(s, [0, 10, 20], w[s])).join('')}
    ${number('threshold.light')}${select('dir', [0, 1, 2], w.dir)}</fieldset>
  <fieldset><legend>Door Configuration</legend>${select('door', [0, 1, 2], w.door)}${select('ds', [0, 1, 2], w.ds)}
    ${select('doorSound', ['', 'metal'], w.doorSound)}${select('animation.type', ['', ...Object.keys(CONFIG.Wall.animationTypes)], w.animation.type)}</fieldset>
  <fieldset class="door-animation"><legend>Door Animation</legend>
    <div class="form-group"><label>Texture</label><div class="form-fields"><file-picker name="animation.texture" type="image" value="${w.animation.texture ?? ''}"><input type="text" value="${w.animation.texture ?? ''}"></file-picker></div></div>
    ${tick('animation.flip', w.animation.flip)}${tick('animation.double', w.animation.double)}${select('animation.direction', [-1, 1], w.animation.direction)}
    ${number('animation.duration', w.animation.duration)}<div class="form-group"><label>animation.strength</label><div class="form-fields"><range-picker name="animation.strength" value="${w.animation.strength}" min="0" max="2" step="0.05"></range-picker></div></div></fieldset>
  <fieldset><legend>Wall Profile</legend>${number('flags.wall-profile.top')}${number('flags.wall-profile.bottom')}</fieldset>
</div>
<footer class="form-footer" data-application-part="footer"><button type="submit"><span>Update Wall</span></button></footer>`;

const frame = (w) => `<header class="window-header"><h1 class="window-title">Wall Configuration: ${w.id}</h1></header>
<form class="window-content standard-form">${body(w)}</form>`;

const OURS = '.sd-name-block, fieldset.sd-height, .slow-doors-config-fieldset';

export const settle = (ms = 0) => vi.advanceTimersByTimeAsync(ms);

/** One wall's window. `built` holds the HTML of the module's parts as its render hook left them, before the layout pass. */
export function windowOf({ wall, writes }) {
  const app = windows.sheet(wall, {
    id: `WallConfig-${wall.id}`, title: `Wall Configuration: ${wall.id}`, position: { width: 480 }, widths: [],
    setPosition(position) {
      if (position?.width === undefined) return;
      this.position.width = position.width;
      this.widths.push(position.width);
    },
  });
  const page = {
    app, wall, writes, built: null,
    async open() {
      app.element = mountWindow(frame(wall));
      foundry.applications.instances.set(app.id, app);
      await page.render();
    },
    async render() {
      windows.draw(app);
      page.built = page.all(OURS).map((el) => el.outerHTML);
      await settle();
    },
    async redraw() {
      app.element.querySelector('form').innerHTML = body(wall);
      await page.render();
    },
    async close(how = 'close') {
      const closed = windows[how](app);
      await settle(20);
      await closed;
      app.element.remove();
      foundry.applications.instances.delete(app.id);
      app.element = null;
    },
    $: (selector) => app.element.querySelector(selector),
    all: (selector) => [...app.element.querySelectorAll(selector)],
    field: (name) => page.$(`[name="${name}"]`),
    flag: (key) => page.field(`flags.slow-doors.${key}`),
    fire(el, type) { el.dispatchEvent(new Event(type, { bubbles: true })); },
    async put(el, value) {
      if (el.type === 'checkbox') el.checked = value;
      else el.value = value;
      page.fire(el, 'input');
      page.fire(el, 'change');
      await settle();
    },
    /** What `act` wrote, once every pending save has run. `ms` counts from the act. */
    async writesOf(act, wait = 400) {
      writes.length = 0;
      const from = at();
      await act();
      await settle(wait);
      return writes.splice(0).map(({ ms, data, options }) => ({ ms: ms - from, data, options }));
    },
  };
  return page;
}
