import { deletePath, expand, flatten, getPath, same, setPath } from '../../node_modules/panel-kit/lib/paths.js';

// As much of a Foundry wall and its window as the panel kit's host uses. An update lands on the wall and is announced, as Foundry's does.

class ForcedDeletion {}
class ForcedReplacement {
  constructor(value) { this.value = value; }
  static create(value) { return new ForcedReplacement(value); }
}

class NumberField {
  constructor(more) { Object.assign(this, more); }
}
const NUMBERS = {
  'threshold.light': { positive: true }, 'threshold.sight': { positive: true }, 'threshold.sound': { positive: true },
  'animation.duration': { positive: true }, 'animation.strength': {},
};
const schema = { getField: (name) => (NUMBERS[name] ? new NumberField(NUMBERS[name]) : undefined) };

const sheetClass = () => class WallConfig {
  isEditable = true;
  rendered = false;
  state = 0;
  _preview = null;
  element = null;
  renders = 0;
  constructor(wall, more) { Object.assign(this, { document: wall }, more); }
  setPosition() {}
  render() { this.renders += 1; }
  async _createPreview() { return {}; }
  _previewChanges() {}
  _destroyPreview() {}
  async _processSubmitData(_event, _form, data, options) { return this.document.update(data, options); }
  async _preClose() { this._preview = null; }
};

const HOST = Symbol.for('rune-goblin.panel-host.1');

/** Puts the globals of the host in place. `run` calls the hooks. Answers how a window opens, redraws, submits and closes. */
export function installWindows(run) {
  delete globalThis[HOST];
  const WallConfig = sheetClass();
  Object.assign(foundry, {
    helpers: { SocketError: class extends Error {} },
    data: { operators: { ForcedDeletion, ForcedReplacement }, fields: { NumberField } },
    applications: { ...foundry.applications, sheets: { WallConfig } },
  });
  globalThis.libWrapper = {
    register(_module, path, fn) {
      const method = /^foundry\.applications\.sheets\.WallConfig\.prototype\.(\w+)$/.exec(path)?.[1];
      if (!method) return;
      const original = WallConfig.prototype[method];
      WallConfig.prototype[method] = function (...args) { return fn.call(this, original.bind(this), ...args); };
    },
  };
  return {
    sheet: (wall, more) => new WallConfig(wall, more),
    draw(app) {
      run('preRenderWallConfig', app, {}, { isFirstRender: !app.rendered, parts: ['body', 'footer'] });
      app.rendered = true;
      run('renderWallConfig', app, app.element);
    },
    async submit(app, data = {}) {
      await app._processSubmitData(new Event('submit'), app.element, data);
      await app._preClose({ submitted: true });
      app.rendered = false;
      run('closeWallConfig', app);
    },
    async close(app) {
      await app._preClose({});
      app.rendered = false;
      run('closeWallConfig', app);
    },
  };
}

const plain = (value) => (value instanceof ForcedDeletion ? '(deleted)' : value instanceof ForcedReplacement ? value.value : value);

// Answers whether the source differed, which is all that Foundry tells of an update.
function put(source, path, value) {
  const at = path.replace(/(^|\.)-=([^.]+)$/, '$1$2'), now = getPath(source, at);
  const isRemoval = value instanceof ForcedDeletion || at !== path;
  const changed = isRemoval ? now !== undefined : now === undefined || !same(now, plain(value));
  if (isRemoval) deletePath(source, at);
  else setPath(source, path, structuredClone(plain(value)));
  return changed;
}

/**
 * A wall that keeps `source` as Foundry keeps a document's. `run` calls the hooks, `wrote(data, options)` hears each update
 * as it leaves, and `delay()` is waited before it lands.
 */
export function liveWall(source, { run, wrote = () => {}, delay = async () => {}, ...more }) {
  const wall = {
    documentName: 'Wall', schema, isOwner: true, _source: source, collection: { has: () => true },
    getFlag(scope, key) { return source.flags[scope]?.[key]; },
    updateSource: (changes) => Object.fromEntries(Object.entries(flatten(changes)).filter(([path, value]) => put(source, path, value))),
    async update(data, options = {}) {
      const { panelSession, ...rest } = options;
      wrote(Object.fromEntries(Object.entries(data).map(([path, value]) => [path, structuredClone(plain(value))])), panelSession ? { ...rest, panelSession: 'this window' } : rest);
      await delay();
      const isNews = ([path, value]) => options.diff === false || value instanceof ForcedDeletion || path.includes('-=') || !same(getPath(source, path), plain(value)) || getPath(source, path) === undefined;
      const sent = Object.fromEntries(Object.entries(flatten(data)).filter(isNews));
      if (!Object.keys(sent).length) return undefined;
      run('updateWall', wall, expand(wall.updateSource(sent, options)), options, game.user.id);
      return wall;
    },
    ...more,
  };
  for (const key of ['id', 'door', 'ds', 'c', 'dir', 'move', 'sight', 'light', 'sound', 'threshold', 'doorSound', 'animation', 'flags', 'levels']) {
    Object.defineProperty(wall, key, { get: () => source[key], set: (value) => { source[key] = value; }, enumerable: true, configurable: true });
  }
  return wall;
}
