// @vitest-environment jsdom
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { TYPES, fire, frames, hookNames, installScene, nextFrame, settleScene, traceOf, world } from '../support/hook-recorder.js';

// Recorded from the entry file before its listeners moved. The order of these lines is the order in which the module
// reacts to a hook, and a change to it is a change of behaviour.

const { docs, settings, peekers, murals, wrapped } = world;
let imported;

beforeAll(async () => {
  vi.spyOn(Math, 'random').mockReturnValue(0.37);
  ({ imported } = await installScene(() => import('../../scripts/slow-doors.js')));
});

const user = 'me';
const update = (doc, change, options = {}, by = user) => fire('updateWall', doc, change, options, by);

const API_NAMES = [
  'activeAnimations', 'leavesGlassViewToMurals', 'managesWall', 'doorPieces', 'findDoor', 'findWall', 'copyDoorSettings', 'pasteDoorSettings',
  'copiedDoorSettings', 'doorName', 'syntheticEdges', 'getWallBounds', 'canSeeThrough',
  'forceVisibilityRefresh', 'wallState', 'reapplyEdges', 'doorOpenness', 'isDoorMoving', 'doorTiming', 'doorLightBlockers', 'doorEvents',
  'runDoorMacro', 'resetAllAnimations', 'rattle', 'setSolid', 'setDoorState',
];

describe('startup', () => {
  it('writes nothing on import and listens to these hooks', () => {
    expect(imported).toEqual([]);
    expect(hookNames()).toMatchSnapshot();
  });

  it('runs init, setup, ready and the first two scenes', async () => {
    const banner = vi.spyOn(console, 'log').mockImplementation(() => {});
    const append = vi.spyOn(document.head, 'append');
    const trace = { init: await fire('init') };
    expect(banner).toHaveBeenCalledOnce();
    expect(append).toHaveBeenCalled();
    for (const invocation of [...wrapped.keys()]) expect(typeof wrapped.get(invocation)).toBe('function');
    trace.setup = await fire('setup');
    trace.ready = await fire('ready');
    peekers.add('curtains');
    trace.firstScene = await fire('canvasReady');
    trace.tearDown = await fire('canvasTearDown');
    nextFrame();
    trace.secondScene = await fire('canvasReady');
    expect(trace).toMatchSnapshot();
    const { api } = game.modules.get('slow-doors');
    const members = Object.getOwnPropertyDescriptors(api);
    expect(API_NAMES.map((name) => `${name} ${members[name].get ? 'getter' : typeof members[name].value}`)).toMatchSnapshot();
    expect(Object.keys(members).filter((name) => !API_NAMES.includes(name)).sort()).toEqual(['controlDoor', 'debug', 'getSolid', 'resolveDoor']);
  });

  it('keeps the order of the three calls of the banner, the settings and the style sheet', async () => {
    const order = [];
    vi.spyOn(console, 'log').mockImplementation(() => order.push('banner'));
    game.settings.register = (_, key) => order.push(key);
    const wrap = libWrapper.register;
    libWrapper.register = (_, target) => order.push(target.split('.').at(-1));
    document.getElementById('kit-styles-sd').remove();
    vi.spyOn(document.head, 'append').mockImplementation(() => order.push('styles'));
    const fresh = [];
    const { on, once } = Hooks;
    Hooks.on = Hooks.once = (name, fn) => { if (name === 'init') fresh.push(fn); };
    vi.resetModules();
    await import('../../scripts/slow-doors.js');
    for (const fn of fresh) fn();
    Object.assign(Hooks, { on, once });
    libWrapper.register = wrap;
    expect(order).toMatchSnapshot();
  });
});

describe.each(TYPES)('the %s door', (type) => {
  let doc;
  beforeEach(async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    doc = docs.get(type);
    await settleScene();
    nextFrame();
  });

  it('reacts to each update of its wall', async () => {
    const trace = {};
    const step = async (name, act, rest = 14) => {
      trace[name] = await act();
      await frames(rest);
      nextFrame();
    };
    await step('settings', () => update(doc, { flags: { 'slow-doors': { bars: 0 } } }));
    await step('renamed', () => update(doc, { flags: { 'slow-doors': { name: 'Gate' } } }));
    await step('moved', () => update(doc, { c: doc.c }));
    await step('sense', () => update(doc, { sight: 20 }));
    await step('heights', () => update(doc, { flags: { 'wall-profile': { top: 9 } } }));
    await step('mural', () => update(doc, { flags: { 'penumbra-wall-murals': { mural: {} } } }));
    await step('nothing of ours', () => update(doc, { flags: { other: 1 } }));
    await step('new type', () => update(doc, { animation: { type } }));
    await step('new type by another user', () => update(doc, { animation: { type } }, {}, 'gm2'));
    await step('new type by a paste', () => update(doc, { animation: { type } }, { slowDoorsPaste: true }));
    peekers.add(doc.id);
    await step('peek', () => update(doc, { flags: { perceptive: { LockpeekedbyFlag: ['t1'] } } }), 25);
    await step('peek and a setting', () => update(doc, { flags: { perceptive: { x: 1 }, 'slow-doors': { bars: 0 } } }), 25);
    doc.ds = 1;
    await step('opened', () => update(doc, { ds: 1 }));
    doc.ds = 0;
    await step('closed, and half way opened', () => update(doc, { ds: 0 }), 4);
    doc.ds = 1;
    await step('opened by proximity', () => update(doc, { ds: 1 }, { slowDoorsProximity: true }));
    doc.ds = 2;
    await step('locked from open', () => update(doc, { ds: 2 }));
    doc.ds = 0;
    await step('unlocked', () => update(doc, { ds: 0 }));
    settings.globalDisable = true;
    await step('setting while disabled', () => update(doc, { flags: { 'slow-doors': { bars: 0 } } }));
    doc.ds = 1;
    await step('opened while disabled', () => update(doc, { ds: 1 }));
    expect(trace).toMatchSnapshot();
  });

  it('reacts to a setting changed while it moves, to a rebuild of the edges, and to its deletion', async () => {
    const trace = {};
    doc.ds = 1;
    await update(doc, { ds: 1 });
    await frames(3);
    nextFrame();
    trace.setting = await update(doc, { flags: { 'slow-doors': { bars: 0 } } });
    trace.rebuilt = await fire('initializeEdges');
    trace.refreshed = await fire('refreshWall', doc.object);
    trace.deleted = await fire('deleteWall', doc);
    trace.created = await fire('createWall', doc);
    expect(trace).toMatchSnapshot();
  });

  it('reacts to a click on its icon and to the question whether the icon shows', async () => {
    const trace = {};
    const click = () => traceOf(() => wrapped.get('_onMouseDown').call(doc.object.doorControl, () => {}, { preventDefault() {}, stopPropagation() {} }));
    doc.ds = 2;
    trace.locked = await click();
    trace.icon = await traceOf(() => wrapped.get('isVisible').call(doc.object.doorControl, () => false));
    expect(trace).toMatchSnapshot();
  });
});

describe('the hooks of tokens, walls and other modules', () => {
  beforeEach(async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    await settleScene();
    nextFrame();
  });

  it('answers each', async () => {
    const { token } = world;
    const wall = docs.get('wall');
    const trace = {};
    trace.controlToken = await fire('controlToken', token.object, true);
    trace.updateToken = await fire('updateToken', token, { x: 1 }, {}, user);
    trace.refreshToken = await fire('refreshToken', token.object);
    trace.refreshTokenAgain = await fire('refreshToken', token.object);
    token.object.x = 500;
    trace.refreshTokenMoved = await fire('refreshToken', token.object);
    await settleScene();
    trace.refreshTokenOnNextScene = await fire('refreshToken', token.object);
    trace.createWall = await fire('createWall', wall);
    trace.updateWall = await update(wall, { sight: 0 });
    trace.wallMadeDoor = await update(Object.assign(wall, { door: 1 }), { door: 1 });
    trace.wallAgain = await update(Object.assign(wall, { door: 0 }), { door: 0 });
    trace.deleteWallOfAnotherScene = await fire('deleteWall', { ...docs.get('swing'), parent: {} });
    trace.refreshWall = await fire('refreshWall', wall.object);
    const up = 12 * 400 + 50;
    const rise = { origin: { x: up, y: -50, elevation: 0 }, pending: { waypoints: [{ x: up, y: -50, elevation: 20 }] } };
    trace.preMoveToken = await fire('preMoveToken', token, rise);
    trace.preMoveTokenFlat = await fire('preMoveToken', token, { origin: { x: 0, y: 0, elevation: 0 }, destination: { x: 50, y: 0, elevation: 0 } });
    const across = 5 * 400 + 50;
    trace.moveToken = await fire('moveToken', token, { origin: { x: across, y: -150 }, destination: { x: across, y: 50 }, passed: { waypoints: [{ x: across, y: 50 }] } }, {}, { id: user });
    await frames(3);
    trace.canvasTearDown = await fire('canvasTearDown');
    expect(trace).toMatchSnapshot();
  });

  it('answers a changed world setting and the socket', async () => {
    const { registered, receive } = world;
    const trace = {};
    settings.globalDisable = true;
    trace.disabled = await traceOf(() => registered.get('globalDisable').onChange(true));
    settings.globalDisable = false;
    trace.enabled = await traceOf(() => registered.get('globalDisable').onChange(false));
    trace.everyDoorOff = await traceOf(() => registered.get('allDoors').onChange(false));
    trace.everyDoorOn = await traceOf(() => registered.get('allDoors').onChange(true));
    const ask = (message) => traceOf(() => receive({ sceneId: 's1', doorId: 'swing', ...message }));
    trace.rattle = await ask({ action: 'rattle', options: { times: 1 } });
    trace.rattleElsewhere = await ask({ action: 'rattle', sceneId: 's2' });
    trace.setSolid = await ask({ action: 'setSolid', bars: false, ring: true });
    trace.setSolidNothing = await ask({ action: 'setSolid', bars: 'no' });
    trace.setDoorState = await ask({ action: 'setDoorState', state: 'open' });
    trace.setDoorStateSame = await ask({ action: 'setDoorState', state: 'closed' });
    trace.unknown = await ask({ action: 'explode' });
    expect(trace).toMatchSnapshot();
  });

  it('answers Wall Murals', async () => {
    const trace = {};
    await fire('penumbraWallMurals.glassChanged');
    murals.tints.add('swing').add('iris');
    trace.oneWall = await fire('penumbraWallMurals.glassChanged', 'swing');
    trace.everyWall = await fire('penumbraWallMurals.glassChanged');
    trace.doorSight = await fire('penumbraWallMurals.doorSightChanged');
    expect(trace).toMatchSnapshot();
  });

  it('runs the frame checks in the order the first scene added them', async () => {
    await frames(14);
    world.token.object.center = { x: 10 * 400 + 100, y: 0 };
    docs.get('swing').object.doorMeshes[0].renderable = true;
    const trace = await traceOf(() => frames(24));
    expect(trace).toMatchSnapshot();
  });

  it('draws the window parts and the Walls tab', async () => {
    const doc = docs.get('swing');
    doc.flags['slow-doors'].name = 'Vault';
    nextFrame();
    const tab = document.createElement('div');
    tab.innerHTML = '<li data-entry-id="swing">Wall swing</li>';
    const app = { document: doc, title: 'Wall Configuration: swing', position: { width: 600 }, setPosition() {}, element: document.createElement('div') };
    app.element.innerHTML = '<header class="window-header"><h1 class="window-title">Wall Configuration: swing</h1></header>';
    document.body.append(app.element);
    foundry.applications.instances.set('w', app);
    const trace = {};
    trace.renderWallTab = await fire('renderWallTab', {}, tab);
    trace.renderWallConfig = await fire('renderWallConfig', app, app.element);
    trace.title = app.element.querySelector('h1').textContent;
    trace.tab = tab.textContent;
    trace.label = [wrapped.get('_getEntryLabel')(() => 'own', doc), wrapped.get('_getEntryLabel')(() => 'own', docs.get('iris'))];
    doc.flags['slow-doors'].name = 'Gate';
    trace.renamed = await update(doc, { flags: { 'slow-doors': { name: 'Gate' } } });
    trace.titleAfter = app.element.querySelector('h1').textContent;
    trace.closeWallConfig = await fire('closeWallConfig', app);
    trace.renderSettingsConfig = await fire('renderSettingsConfig', {}, document.createElement('div'));
    foundry.applications.instances.delete('w');
    delete doc.flags['slow-doors'].name;
    expect(trace).toMatchSnapshot();
  });
});
