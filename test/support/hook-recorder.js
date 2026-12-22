import { Container, Edge, Texture, installFoundry } from './foundry.js';
import { installWallProfile, providers, registered } from './wall-profile.js';

// A scene with a door of every type, driven through the entry file alone, with every write logged in the order it is
// made. Nothing here names a file that holds a reaction, so a recording outlives a move of its code.

export const TYPES = ['swing', 'swivel', 'slide', 'ascend', 'descend', 'curtains', 'iris', 'louvres', 'garage', 'blast', 'scifi', 'revolving', 'airlock', 'portal'];
const SENSE = { move: 20, sight: 20, light: 20, sound: 20 };
const FRAME = 16;
const settings = { quality: 'medium', allDoors: true, liveWallConfig: true, compactWallConfig: true };
const peekers = new Set();
const murals = { tints: new Set() };

let env, log = [];
const note = (entry) => log.push(entry);

const hash = (text) => {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(16).padStart(8, '0');
};
const plain = (_, v) => (typeof v === 'number' && !Number.isFinite(v) ? String(v) : v);
const r2 = (n) => Math.round(n * 100) / 100;
const sense = (e) => `${e.move}/${e.sight}/${e.light}/${e.sound}`;
const edgeOp = (op) => {
  const last = log.at(-1);
  if (last?.ops) last.ops.push(op); else log.push({ ops: [op] });
};
const written = (entry) => {
  if (!entry.ops) return entry;
  const count = (sign) => entry.ops.filter((o) => o[0] === sign).length;
  return `edges -${count('-')} +${count('+')} #${hash(entry.ops.join('|'))}`;
};
// The same line many times over, for one door after another, reads as one line with a count.
const folded = (lines) => lines.reduce((out, line) => {
  const last = out.at(-1);
  if (last?.line === line) last.times++; else out.push({ line, times: 1 });
  return out;
}, []).map(({ line, times }) => (times > 1 ? `${line} x${times}` : line));

// A cache dropped for every door, one door after another, reads as one line.
const DROPPED = [/^\w+\.caches\.(icon)=null$/, /^\w+\.caches\.(revealLimits|roomWalls)=null$/];
function gathered(lines) {
  const out = [];
  let run = null;
  for (const line of lines) {
    const kind = DROPPED.findIndex((pattern) => pattern.test(line));
    if (run && run.kind === kind) { run.lines.push(line); continue; }
    if (kind < 0) { run = null; out.push(line); continue; }
    out.push(run = { kind, lines: [line] });
  }
  return out.map((entry) => {
    if (typeof entry === 'string') return entry;
    const ids = new Set(entry.lines.map((line) => line.split('.')[0]));
    const keys = new Set(entry.lines.map((line) => line.split('.')[2]));
    return `${ids.size} doors drop ${[...keys].join(' ')} (${entry.lines.length})`;
  });
}

const valueOf = (v) => (v === null || v === undefined || typeof v !== 'object' ? String(v) : 'set');

function watchRecords(doors) {
  const ensure = doors.ensure.bind(doors);
  const watched = new WeakSet();
  doors.ensure = (doc) => {
    const door = ensure(doc);
    if (watched.has(door)) return door;
    watched.add(door);
    note(`${doc.id} record`);
    const id = doc.id;
    door.caches = new Proxy(door.caches, { set(target, key, value) { note(`${id}.caches.${key}=${key === 'nearCheck' ? 'n' : valueOf(value)}`); target[key] = value; return true; } });
    for (const key of ['motion', 'peek', 'images', 'roof', 'pieces']) {
      let held = door[key];
      Object.defineProperty(door, key, { get: () => held, set(value) { if (value !== held) note(`${id}.${key}=${valueOf(value)}`); held = value; } });
    }
    return door;
  };
}

function watchEdges() {
  const { edges } = canvas;
  const set = edges.set.bind(edges), remove = edges.delete.bind(edges);
  edges.set = (id, e) => {
    if (id.startsWith('slow-doors-')) edgeOp(`+${id}:${[e.a.x, e.a.y, e.b.x, e.b.y].map(r2)}:${sense(e)}`);
    else note(`${id} real ${sense(e)}`);
    return set(id, e);
  };
  edges.delete = (id) => { if (edges.has(id)) edgeOp(`-${id}`); return remove(id); };
  const register = registered.set.bind(registered), unregister = registered.delete.bind(registered);
  registered.set = (id, entry) => { edgeOp(`R${id}:${JSON.stringify(entry, plain)}`); return register(id, entry); };
  registered.delete = (id) => { if (registered.has(id)) edgeOp(`U${id}`); return unregister(id); };
}

function wallDoc(id, c, door, type, flags) {
  const doc = {
    id, c, door, ds: 0, dir: 0, threshold: {}, ...SENSE, documentName: 'Wall', flags: { 'slow-doors': flags },
    animation: { type, texture: null, duration: 160, strength: 1, direction: 1, double: false },
    getFlag(scope, key) {
      if (scope === 'slow-doors' && key === 'macros') note(`${id} flags read`); // read once per whole read of a door's flags
      return this.flags[scope]?.[key];
    },
    async update(data, options) { note(`${id}.update ${JSON.stringify(data)} ${JSON.stringify(options) ?? ''}`.trim()); },
    canUserModify: () => true,
    _onEdgeChange() { note(`${id} onEdgeChange`); },
  };
  const mesh = new Container();
  Object.assign(mesh, { texture: new Texture({ valid: true }, { x: 0, y: 0, width: 400, height: 300 }), scale: { x: 0.5, y: 0.1 }, renderable: true, elevation: 0, sort: 5 });
  canvas.primary.addChild(mesh);
  const icon = {};
  let filters = null;
  Object.defineProperty(icon, 'filters', { get: () => filters, set(v) { filters = v; note(`${id} icon ${v ? 'greyed' : 'clear'}`); } });
  doc.object = {
    id, isDoor: door > 0, document: doc, doorMeshes: door ? [mesh] : [], doorControl: { icon },
    edge: new Edge({ x: c[0], y: c[1] }, { x: c[2], y: c[3] }, { id, ...SENSE }),
  };
  doc.object.doorControl.wall = doc.object;
  doc.parent = canvas.scene;
  return doc;
}

// Foundry's own dispatch, once() included. Answers what the listeners answered, falsy answers left out.
function installHooks() {
  const events = new Map();
  const add = (once) => (name, fn) => {
    if (!events.has(name)) events.set(name, []);
    events.get(name).push({ fn, once });
  };
  globalThis.Hooks = {
    on: add(false), once: add(true),
    onError: (where, err) => { throw err; },
    callAll(name, doc, context) {
      if (name === 'slowDoors.edgesChanged') return note(`changed ${doc.id}`);
      const { door, wall, event, token, user, ...detail } = context ?? {};
      return note(`event ${event} ${doc.id} user=${user?.id ?? '-'} token=${token?.name ?? '-'} ${JSON.stringify(detail)}`);
    },
  };
  return {
    names: () => [...events.keys()].sort(),
    fire(name, args) {
      const answers = [];
      for (const entry of [...events.get(name) ?? []]) {
        if (entry.once) events.set(name, events.get(name).filter((e) => e !== entry));
        const answer = entry.fn(...args);
        if (answer === false) answers.push(answer);
      }
      return answers;
    },
  };
}

const flush = () => new Promise((r) => setTimeout(r, 0));
let hooks;

/** Everything `act` writes, in order, until its microtasks have run. */
export async function traceOf(act) {
  log = [];
  await act();
  await flush();
  const lines = gathered(folded(log.map(written)));
  log = [];
  return lines;
}

export const hookNames = () => hooks.names();

export function fire(name, ...args) {
  return traceOf(() => { for (const answer of hooks.fire(name, args)) note(`answered ${answer}`); });
}

export async function frames(count) {
  for (let i = 0; i < count; i++) {
    canvas.app.ticker.lastTime = env.clock.now + FRAME;
    env.step(FRAME);
    await flush();
  }
}

export const nextFrame = () => { canvas.app.ticker.lastTime += 1; };

export const world = { settings, peekers, murals, docs: new Map(), wrapped: new Map(), registered: new Map(), receive: null, token: null };

function watchHost() {
  const ticker = canvas.app.ticker;
  const { add, remove } = ticker;
  Object.assign(ticker, {
    lastTime: 0, deltaMS: FRAME,
    add(fn, context, priority) { note(`ticker + ${fn.name} ${priority ?? ''}`.trim()); return add(fn); },
    remove(fn) { note(`ticker - ${fn.name}`); return remove(fn); },
    addOnce(fn, context, priority) { note(`ticker once ${priority}`); },
  });
  canvas.perception = {
    update: (asked) => note(`perceive ${hash(JSON.stringify(asked))}`),
    initialize: () => note('perceive initialize'),
    applyRenderFlags: () => note('perceive apply'),
  };
  canvas.visibility = {
    tokenVision: true, testVisibility: () => true,
    refreshVisibility: () => note('visibility refresh'), restrictVisibility: () => note('visibility restrict'),
  };
}

function watchModule() {
  let api;
  const module = { title: 'Slow Doors', version: 'x' };
  Object.defineProperty(module, 'api', { get: () => api, set(value) { api = value; note('api set'); } });
  game.modules.set('slow-doors', module);
  game.settings.register = (_, key, config) => { note(`setting ${key}`); world.registered.set(key, config); };
  game.settings.settings = { has: () => true };
  game.settings.get = (_, key) => settings[key] ?? false;
  game.socket = { on: (name, fn) => { note(`socket on ${name}`); world.receive = fn; }, emit: (name, message) => note(`socket emit ${JSON.stringify(message)}`) };
  globalThis.libWrapper = { register: (id, target, fn, type, options) => { world.wrapped.set(target.split('.').at(-1), fn); note(`wrap ${target} ${type} ${JSON.stringify(options)}`); } };
  const types = CONFIG.Wall.animationTypes = {};
  for (const key of TYPES.slice(0, 5)) types[key] = { label: `core.${key}`, animate() {} };
  CONFIG.Wall.animationTypes = new Proxy(types, { set(target, key, value) { note(`type ${key} ${value.label}`); target[key] = value; return true; } });
  const setProvider = providers.set.bind(providers);
  providers.set = (id, answers) => { note(`provider ${id} ${Object.keys(answers)}`); return setProvider(id, answers); };
}

function buildScene() {
  Object.assign(canvas.scene, { id: 's1', grid: { distance: 5, units: 'ft' }, tokens: new Map(), walls: new Map() });
  canvas.scene.updateEmbeddedDocuments = async (name, updates, options) => note(`scene.update ${JSON.stringify(updates)} ${JSON.stringify(options)}`);
  canvas.dimensions = { size: 100, distance: 5, distancePixels: 20 };
  canvas.grid = { distance: 5, size: 100 };
  const macroList = [{ macro: 'Any', events: ['opening', 'closing', 'locked', 'proximity'] }];
  TYPES.forEach((type, i) => {
    const flags = { enabled: true, lockout: true, macroList };
    if (type === 'curtains') flags.passThrough = true;
    if (type === 'airlock') Object.assign(flags, { ceiling: true, ceilingHolds: true, doorTop: 8 });
    if (type === 'slide') flags.bars = 4;
    world.docs.set(type, wallDoc(type, [i * 400, 0, i * 400 + 200, 0], 1, type, flags));
  });
  world.docs.set('wall', wallDoc('wall', [0, 0, 0, 300], 0, undefined, {}));
  for (const doc of world.docs.values()) {
    canvas.scene.walls.set(doc.id, doc);
    canvas.edges.set(doc.id, doc.object.edge);
  }
  canvas.scene.walls[Symbol.iterator] = function () { return this.values(); };
  const placeables = [...world.docs.values()].map((doc) => doc.object);
  canvas.walls = { placeables, controlled: [], get: (id) => placeables.find((w) => w.id === id) ?? null, get doors() { return placeables.filter((w) => w.isDoor); } };
  world.token = {
    id: 't1', name: 'Tess', x: 0, y: 0, elevation: 0, width: 1, height: 1, parent: canvas.scene, documentName: 'Token',
    getCenterPoint: (p) => ({ x: p.x + 50, y: p.y + 50 }),
    async move(waypoints) { note(`token move ${JSON.stringify(waypoints)}`); },
  };
  world.token.object = { id: 't1', document: world.token, center: { x: 2100, y: 0 }, x: 0, y: 0 };
  canvas.scene.tokens.set('t1', world.token);
  canvas.tokens = { placeables: [world.token.object], controlled: [], get: (id) => (id === 't1' ? world.token.object : null) };
}

/** Loads the entry file on a scene with a door of every type. No hook has run yet. */
export async function installScene(importEntry) {
  env = installFoundry({
    user: { id: 'me', isGM: true },
    modules: [
      ['penumbra', { active: true, api: {} }],
      ['perceptive', { active: true, api: { PerceptiveFlags: { isLockpeekedby: (wall) => peekers.has(wall.id), LockPeekingPosition: () => 0.3, LockPeekingSize: () => 0.1 } } }],
      ['penumbra-wall-murals', { active: true, api: { tintsLight: (wall) => murals.tints.has(wall.id) } }],
    ],
  });
  world.env = env;
  hooks = installHooks();
  watchModule();
  await installWallProfile();
  Object.assign(game, { users: { activeGM: game.user, get: (id) => ({ id }) }, macros: { getName: () => ({ name: 'Any', documentName: 'Macro', execute: (c) => note(`macro ${c.event} ${c.door.id}`) }) } });
  globalThis.ui = { notifications: { warn: (text) => note(`warn ${text}`) }, controls: { controls: {} } };
  class WallTab { rendered = true; render() { note('Walls tab drawn'); } }
  foundry.applications = { instances: new Map([['walls', new WallTab()]]) };
  game.scenes = { get: (id) => (id === 's1' ? canvas.scene : null) };
  buildScene();
  watchHost();
  watchEdges();
  const { doors } = await import('../../scripts/host/doors.js');
  watchRecords(doors);
  log = [];
  await importEntry();
  return { imported: folded(log.map(written)) };
}

/** Every door shut and at rest as the scene drew it, with nothing left running. */
export async function settleScene() {
  settings.globalDisable = false;
  peekers.clear();
  murals.tints.clear();
  world.token.object.center = { x: 2100, y: 0 };
  for (const doc of world.docs.values()) doc.ds = 0;
  nextFrame();
  await fire('canvasReady');
  await frames(1);
}
