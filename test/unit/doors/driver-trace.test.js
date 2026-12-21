import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { doorScene, installFoundry } from '../../support/foundry.js';
import { features, host, loadSlowDoors } from '../../support/slow-doors.js';
import { registered } from '../../support/wall-profile.js';
import { DOOR_EVENTS } from '../../../scripts/core/flag-schema.js';

// One line per frame: the door's state once the frame and its microtasks are done, then what the frame did, in order.
// `edges(-a +b #h)`: a edges dropped and b laid, with a hash of each edge and each word to Wall Profile, in order.

const FRAME = 16;
const settings = { quality: 'medium' };
const peek = { now: null };
let env, wallDoc, mesh, flags, token;
let did = [];

const hash = (text) => {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(16).padStart(8, '0');
};
const r2 = (n) => (Number.isFinite(n) ? Math.round(n * 100) / 100 : String(n));
const short = (id) => String(id).replace('slow-doors-door1-', '');
const sense = (e) => `${e.move}/${e.sight}/${e.light}/${e.sound}`;
const note = (entry) => did.push(entry);
const edgeOp = (op) => {
  const last = did.at(-1);
  if (last?.ops) last.ops.push(op); else did.push({ ops: [op] });
};
const written = (entry) => {
  if (!entry.ops) return entry;
  const dropped = entry.ops.filter((o) => o[0] === '-').length, laid = entry.ops.filter((o) => o[0] === '+').length;
  return `edges(-${dropped} +${laid} #${hash(entry.ops.join('|'))})`;
};

const PERCEPTION = { initializeVision: 'V', initializeLighting: 'L', initializeSounds: 'S', refreshOcclusion: 'O' };

beforeAll(async () => {
  env = installFoundry({ settings, user: { id: 'me', isGM: true } });
  ({ wallDoc, mesh, flags } = doorScene());
  await loadSlowDoors({ perceptive: { isActive: () => true, touches: (change) => 'peeked' in change, peek: () => peek.now } });
  env.run('init');

  canvas.scene.grid = { distance: 5 };
  canvas.scene.walls = new Map([['door1', wallDoc]]);
  canvas.scene.tokens = new Map();
  wallDoc.parent = canvas.scene;
  const placeable = { isDoor: true, id: 'door1', document: wallDoc };
  canvas.walls = { placeables: [placeable], doors: [placeable], get: (id) => (id === 'door1' ? placeable : null) };
  token = { name: 'T', width: 1, height: 1, parent: canvas.scene, getCenterPoint: (p) => ({ x: p.x + 50, y: p.y + 50 }), object: {} };
  wallDoc._onEdgeChange = () => note('onEdgeChange');

  const macro = { name: 'Any', documentName: 'Macro', execute: (ctx) => note(`macro ${ctx.event}`) };
  Object.assign(game, { users: { activeGM: game.user, get: (id) => ({ id }) }, macros: { getName: () => macro } });

  Hooks.callAll = (name, doc, ctx) => {
    if (name === 'slowDoors.edgesChanged') return note('changed');
    const { door, wall, event, token: by, user, ...detail } = ctx ?? {};
    note(`event ${event} user=${user?.id ?? '-'} token=${by?.name ?? '-'}${Object.keys(detail).length ? ` ${JSON.stringify(detail)}` : ''}`);
  };
  canvas.perception = {
    update: (asked) => note(`perceive ${Object.keys(PERCEPTION).filter((k) => asked[k]).map((k) => PERCEPTION[k]).join('')}(${Object.keys(asked).length})`),
    initialize: () => note('initialize'),
    applyRenderFlags: () => note('apply'),
  };
  canvas.visibility = { tokenVision: true, testVisibility: () => true, restrictVisibility: () => note('restrict'), refreshVisibility: () => note('visibility') };

  const { edges } = canvas;
  const set = edges.set.bind(edges), remove = edges.delete.bind(edges);
  edges.set = (id, e) => {
    if (id === 'door1') note(`real ${sense(e)}`);
    else edgeOp(`+${short(id)}:${[e.a.x, e.a.y, e.b.x, e.b.y].map(r2)}:${sense(e)}`);
    return set(id, e);
  };
  edges.delete = (id) => {
    if (edges.has(id)) edgeOp(`-${short(id)}`);
    return remove(id);
  };
  const register = registered.set.bind(registered), unregister = registered.delete.bind(registered);
  registered.set = (id, entry) => { edgeOp(`R${short(id)}:${JSON.stringify(entry, (_, v) => (typeof v === 'number' && !Number.isFinite(v) ? String(v) : v))}`); return register(id, entry); };
  registered.delete = (id) => { if (registered.has(id)) edgeOp(`U${short(id)}`); return unregister(id); };

  env.run('canvasReady');
});

beforeEach(() => {
  features.api.resetAllAnimations();
  for (const k of Object.keys(flags)) delete flags[k];
  Object.assign(flags, { enabled: true, lockout: true, macroList: [{ macro: 'Any', events: [...DOOR_EVENTS] }] });
  Object.assign(wallDoc, { ds: 0, door: 1 });
  wallDoc.animation = { type: 'swing', duration: 500, strength: 1, direction: 1, double: false };
  settings.quality = 'medium';
  peek.now = null;
  delete canvas.effects;
  canvas.scene.walls.set('door1', wallDoc);
  token.object.center = { x: 100, y: 0 };
  features.forgetDoor('door1');
  host.restoreDoorPanels();
});

const flush = () => new Promise((r) => setTimeout(r, 0));

function state() {
  const door = host.doors.get('door1');
  const motion = features.api.activeAnimations.get('door1');
  const img = door?.images;
  const picture = img
    ? hash(JSON.stringify([img.mode, mesh.renderable, img.sprites.map((s) => [s.visible, r2(s.x), r2(s.y), r2(s.rotation), r2(s.width), r2(s.height), r2(s.alpha), Math.sign(s.scale.x)])]))
    : mesh.renderable ? 'foundry' : 'none';
  const real = wallDoc.object.edge;
  const synthetic = [...canvas.edges.keys()].filter((id) => id !== 'door1').length;
  return [
    `open=${r2(Math.round(features.api.doorOpenness('door1') * 1e4) / 100)}%`,
    motion ? `motion=${motion.targetState}/${motion.duration}/${motion.slam ? 'slam' : '-'}/${motion.graphic ?? '-'}` : 'rest',
    `busy=${wallDoc.object.doorControl.icon.tint === 0x404040 ? 1 : 0}`,
    `real=${sense(real)}`,
    `edges=${synthetic}`,
    `pic=${picture}`,
    door?.roof ? 'roof' : null,
    door?.peek ? `peek=${r2(door.peek.amount)}` : null,
    `tickers=${env.tickers.size}`,
  ].filter(Boolean).join(' ');
}

// Runs `act`, lets its microtasks settle, and answers the line for it.
async function beat(label, act) {
  did = [];
  act();
  await flush();
  return `${label} | ${state()} | ${did.map(written).join(', ')}`;
}

async function play(lines, frames) {
  for (let i = 0; i < frames; i++) {
    canvas.app.ticker.deltaMS = FRAME;
    lines.push(await beat(`t=${String(env.clock.now + FRAME).padStart(5, '0')}`, () => env.step(FRAME)));
  }
}

const click = (ds, options = {}) => () => { wallDoc.ds = ds; env.run('updateWall', wallDoc, { ds }, options, 'me'); };
const animate = (type, more = {}) => { wallDoc.animation = { type, duration: 500, strength: 1, direction: 1, double: false, ...more }; };
const rest = (ds = 0) => { wallDoc.ds = ds; features.api.resetAllAnimations(); host.restoreDoorPanels(); };
const cross = (x = 100) => () => env.run('moveToken', token,
  { origin: { x: x - 50, y: -150 }, destination: { x: x - 50, y: 50 }, passed: { waypoints: [{ x: x - 50, y: 50 }] } }, {}, { id: 'me' });
const rect = (x, y, w, h) => ({
  points: [x, y, x + w, y, x + w, y + h, x, y + h],
  bounds: { x, y, width: w, height: h },
  contains: (px, py) => px >= x && px <= x + w && py >= y && py <= y + h,
});
const lookFrom = (los) => { canvas.effects = { visionSources: new Map([['t', { active: true, los }]]), lightSources: new Map() }; };
const FAR = rect(3000, 3000, 100, 100), HERE = rect(0, -100, 200, 200);

// Starts the clock at 0 for each trace, so the lines read as time into the movement.
async function trace(steps) {
  env.clock.now = 0;
  const lines = [];
  for (const step of steps) {
    if (typeof step === 'number') await play(lines, step);
    else lines.push(await beat(step[0], step[1]));
  }
  return lines;
}

const WHOLE = 36; // 500 ms at 16 ms a frame, and four frames more

describe('the clicked transition, frame by frame', () => {
  it('opens a swing door', async () => {
    expect(await trace([['open', click(1)], WHOLE])).toMatchSnapshot();
  });

  it('closes a swing door', async () => {
    rest(1);
    expect(await trace([['close', click(0)], WHOLE])).toMatchSnapshot();
  });

  it('closes a door clicked while it opens', async () => {
    expect(await trace([['open', click(1)], 12, ['close', click(0)], WHOLE])).toMatchSnapshot();
  });

  it('opens a door clicked while it closes', async () => {
    rest(1);
    expect(await trace([['close', click(0)], 12, ['open', click(1)], WHOLE])).toMatchSnapshot();
  });

  it('stops at a reset', async () => {
    expect(await trace([['open', click(1)], 12, ['reset', () => features.api.resetAllAnimations()], 4])).toMatchSnapshot();
  });

  it('lays its edges again when asked to', async () => {
    rest(1);
    expect(await trace([['close', click(0)], 12, ['reapply', () => features.api.reapplyEdges()], 4])).toMatchSnapshot();
  });

  it('ends when its wall is deleted', async () => {
    const gone = () => { canvas.scene.walls.delete('door1'); env.run('deleteWall', wallDoc); };
    expect(await trace([['open', click(1)], 12, ['delete', gone], 4])).toMatchSnapshot();
  });

  it('skips the frames nobody here sees', async () => {
    lookFrom(HERE);
    const steps = [['open', click(1)], 6, ['look away', () => lookFrom(FAR)], 12, ['look back', () => lookFrom(HERE)], WHOLE - 18];
    expect(await trace(steps)).toMatchSnapshot();
  });

  it('skips to its last frame when nobody looks back', async () => {
    lookFrom(FAR);
    expect(await trace([['close', (rest(1), click(0))], WHOLE])).toMatchSnapshot();
  });

  describe.each(['low', 'medium', 'high'])('at quality %s', (level) => {
    it.each(['swing', 'scifi', 'curtains'])('opens and closes a %s door', async (type) => {
      settings.quality = level;
      animate(type);
      rest(0);
      expect(await trace([['open', click(1)], WHOLE, ['close', click(0)], WHOLE])).toMatchSnapshot();
    });
  });

  it.each(['ascend', 'garage', 'iris', 'louvres', 'airlock', 'revolving', 'slide'])('opens and closes a %s door', async (type) => {
    animate(type);
    rest(0);
    expect(await trace([['open', click(1)], WHOLE, ['close', click(0)], WHOLE])).toMatchSnapshot();
  });

  it('blasts a Blast door open and snaps it shut', async () => {
    animate('blast');
    rest(0);
    expect(await trace([['open', click(1)], WHOLE, ['close', click(0)], 4])).toMatchSnapshot();
  });

  it('snaps a Blast door shut while it blasts', async () => {
    animate('blast');
    rest(0);
    expect(await trace([['open', click(1)], 12, ['close', click(0)], 4])).toMatchSnapshot();
  });

  it('skips a blast nobody here sees and still fires its event', async () => {
    animate('blast');
    rest(0);
    lookFrom(FAR);
    expect(await trace([['open', click(1)], WHOLE])).toMatchSnapshot();
  });

  it('slams a door with a Closing Echo and echoes', async () => {
    flags.closingEcho = 2;
    rest(1);
    expect(await trace([['close', click(0)], WHOLE + 60])).toMatchSnapshot();
  });

  it('closes a looped door with no slam and no echo', async () => {
    flags.closingEcho = 2;
    rest(1);
    expect(await trace([['close', click(0, { slowDoorsLoop: true })], WHOLE])).toMatchSnapshot();
  });

  it('opens and closes a barred door, which keeps its panel shut', async () => {
    flags.bars = 4;
    rest(0);
    expect(await trace([['open', click(1)], WHOLE, ['close', click(0)], WHOLE])).toMatchSnapshot();
  });

  it('opens a door another player clicked', async () => {
    const other = () => { wallDoc.ds = 1; env.run('updateWall', wallDoc, { ds: 1 }, { slowDoorsProximity: true }, 'gm2'); };
    expect(await trace([['open', other], WHOLE])).toMatchSnapshot();
  });
});

describe('the pass-through, frame by frame', () => {
  const walkThrough = (type, more = {}, extra = {}) => {
    Object.assign(flags, { passThrough: true, echo: 2, ...more });
    animate(type, extra);
    rest(0);
  };

  it('pushes saloon doors when the token arrives', async () => {
    walkThrough('swing', {}, { double: true });
    token.object.center = { x: 100, y: -400 };
    const arrive = () => { token.object.center = { x: 100, y: 0 }; };
    expect(await trace([['cross', cross()], 4, ['arrive', arrive], 70])).toMatchSnapshot();
  });

  it('gives up waiting for a token that never arrives', async () => {
    walkThrough('swing');
    token.object.center = { x: 100, y: -400 };
    env.clock.now = 0;
    const lines = [await beat('cross', cross())];
    for (let i = 0; i < 7; i++) lines.push(await beat(`t=${env.clock.now + 1000}`, () => env.step(1000)));
    expect(lines).toMatchSnapshot();
  });

  describe.each(['low', 'medium', 'high'])('at quality %s', (level) => {
    it.each(['curtains', 'louvres', 'slide'])('pushes a %s door', async (type) => {
      settings.quality = level;
      walkThrough(type, { echo: 1 });
      expect(await trace([['cross', cross(60)], 60])).toMatchSnapshot();
    });
  });

  it('turns a shut revolving door', async () => {
    Object.assign(flags, { wings: 4 });
    animate('revolving');
    rest(0);
    expect(await trace([['cross', cross()], WHOLE])).toMatchSnapshot();
  });

  it('turns an open revolving door', async () => {
    Object.assign(flags, { wings: 4 });
    animate('revolving');
    rest(1);
    expect(await trace([['cross', cross()], WHOLE])).toMatchSnapshot();
  });

  it('draws a door of Foundry\'s image itself while it is pushed', async () => {
    walkThrough('swing', { graphic: 'core', echo: 0 });
    expect(await trace([['cross', cross()], 24])).toMatchSnapshot();
  });

  it('pushes a barred door and lays its shut panel again', async () => {
    walkThrough('swing', { bars: 4, echo: 0 });
    expect(await trace([['cross', cross()], 24])).toMatchSnapshot();
  });

  it('rattles a shut door', async () => {
    expect(await trace([['rattle', () => features.api.rattle('door1', { times: 2, strength: 0.25 })], 24])).toMatchSnapshot();
  });

  it('skips the frames nobody here sees', async () => {
    walkThrough('swing');
    lookFrom(HERE);
    expect(await trace([['cross', cross()], 6, ['look away', () => lookFrom(FAR)], 12, ['look back', () => lookFrom(HERE)], 50])).toMatchSnapshot();
  });

  it('skips to its last frame when nobody looks back', async () => {
    walkThrough('curtains', { echo: 0 });
    lookFrom(FAR);
    expect(await trace([['cross', cross(60)], 24])).toMatchSnapshot();
  });

  it('gives way to a click', async () => {
    walkThrough('swing');
    expect(await trace([['cross', cross()], 10, ['open', click(1)], WHOLE])).toMatchSnapshot();
  });

  it('stops at a reset', async () => {
    walkThrough('swing');
    expect(await trace([['cross', cross()], 10, ['reset', () => features.api.resetAllAnimations()], 4])).toMatchSnapshot();
  });

  it('lays its edges again when asked to, waiting and pushed', async () => {
    walkThrough('swing');
    token.object.center = { x: 100, y: -400 };
    const arrive = () => { token.object.center = { x: 100, y: 0 }; };
    const again = () => features.api.reapplyEdges();
    expect(await trace([['cross', cross()], 2, ['reapply', again], 2, ['arrive', arrive], 10, ['reapply', again], 4])).toMatchSnapshot();
  });
});

describe('the peek, frame by frame', () => {
  const peekChange = () => env.run('updateWall', wallDoc, { peeked: true }, {}, 'gm');
  const start = () => { peek.now = { at: 0.3, size: 0.1, tokenIds: [] }; peekChange(); };
  const stop = () => { peek.now = null; peekChange(); };

  it('eases a curtain in and out', async () => {
    animate('curtains');
    rest(0);
    expect(await trace([['peek', start], 22, ['unpeek', stop], 22])).toMatchSnapshot();
  });

  it('turns back when the peek ends half way in', async () => {
    animate('louvres');
    rest(0);
    expect(await trace([['peek', start], 8, ['unpeek', stop], 12])).toMatchSnapshot();
  });

  it('ends when the door opens', async () => {
    animate('curtains');
    rest(0);
    expect(await trace([['peek', start], 8, ['open', click(1)], WHOLE])).toMatchSnapshot();
  });

  it('draws nothing while the door is pushed', async () => {
    Object.assign(flags, { passThrough: true, echo: 0 });
    animate('curtains');
    rest(0);
    expect(await trace([['cross', cross(60)], 4, ['peek', start], 30])).toMatchSnapshot();
  });

  it('shows at once on a scene drawn while someone peeks', async () => {
    animate('curtains');
    rest(0);
    peek.now = { at: 0.3, size: 0.1, tokenIds: [] };
    const drawn = () => env.run('canvasReady');
    expect(await trace([['scene drawn', drawn], 3])).toMatchSnapshot();
  });
});
