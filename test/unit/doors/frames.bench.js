import { bench, describe } from 'vitest';
import { Container, Edge, doorScene, installFoundry } from '../../support/foundry.js';
import { features, host, loadFlags, loadSlowDoors } from '../../support/slow-doors.js';

// Frame cost on a big scene: 3000 walls, 150 doors, 30 tokens, 40 far lights, 10 sounds.
const N_WALLS = 3000, N_DOORS = 150, FRAME_MS = 16;
const SENSE = { move: 20, sight: 20, light: 20, sound: 20 };

class CrossingEdge extends Edge {
  recordIntersections(o) { this.intersections ??= []; o.intersections ??= []; }
  removeIntersections() { this.intersections = []; }
}

const settings = { quality: 'medium' };
const heights = { read: false };
// tinybench times with performance.now, which installFoundry swaps for the manual clock.
const realNow = performance.now.bind(performance);
const env = installFoundry({ settings, user: { id: 'gm', isGM: true } });
// Plain functions: a spy records every call, which costs time and memory over thousands of iterations.
performance.now = () => env.clock.now;
Hooks.callAll = () => {};
const { wallDoc, mesh, flags } = doorScene();
await loadSlowDoors({
  penumbra: { isActive: () => false, readsHeightBounds: () => heights.read },
});
env.run('init');
const { doorFlags } = await loadFlags();

const { edges } = canvas;
const edgeFor = (id, c) => new CrossingEdge({ x: c[0], y: c[1] }, { x: c[2], y: c[3] }, { id, ...SENSE });
wallDoc.object.edge = edgeFor('door1', wallDoc.c);
edges.set('door1', wallDoc.object.edge);

let rnd = 3;
const R = () => (rnd = (rnd * 16807) % 2147483647) / 2147483647;
for (let i = 0; i < N_WALLS; i++) {
  const x = R() * 8000, y = R() * 8000;
  edges.set(`w${i}`, edgeFor(`w${i}`, [x, y, x + 100, y]));
}
edges.getEdges = () => new Set();

const docs = [wallDoc];
for (let i = 1; i < N_DOORS; i++) {
  const d = { ...wallDoc, id: `door${i}`, c: [i * 50, 4000, i * 50 + 100, 4000], flags: {} };
  const m = new Container();
  Object.assign(m, { texture: mesh.texture, scale: { x: 0.5, y: 0.1 }, renderable: true });
  canvas.primary.addChild(m);
  d.object = { document: d, edge: edgeFor(d.id, d.c), doorControl: { icon: {} }, doorMeshes: [m] };
  edges.set(d.id, d.object.edge);
  docs.push(d);
}

canvas.dimensions = { size: 100, distance: 5, distancePixels: 20 };
canvas.scene.grid = { distance: 5 };
canvas.scene.walls = new Map(docs.map((d) => [d.id, d]));
for (const d of docs) d.parent = canvas.scene;
const placeables = docs.map((d) => ({ isDoor: true, id: d.id, document: d, destroyed: false }));
for (let i = 0; i < N_WALLS; i++) {
  placeables.push({ isDoor: false, id: `w${i}`, document: { id: `w${i}`, door: 0, getFlag: () => undefined, c: [0, 0, 1, 1] } });
}
canvas.walls = { placeables, get: (id) => placeables.find((p) => p.id === id), get doors() { return placeables.filter((p) => p.isDoor); } };
canvas.tokens = { placeables: Array.from({ length: 30 }, (_, i) => ({ center: { x: i * 200, y: 3900 }, document: { hidden: false } })), controlled: [] };
const perceptionCalls = [];
canvas.perception.update = (f) => perceptionCalls.push(f);
const farLights = Array.from({ length: 40 }, (_, i) => ({ active: true, data: { x: 6000 + i * 20, y: 6000, radius: 300 } }));
canvas.effects = { lightSources: new Map(farLights.map((l, i) => [i, l])), darknessSources: new Map() };
canvas.sounds = { placeables: Array.from({ length: 10 }, (_, i) => ({ source: { active: true, data: { x: 7000, y: 7000 + i, radius: 400 } } })) };
game.users = { activeGM: game.user };

host.restoreDoorPanels();
for (let i = 0; i < 20; i++) env.step(FRAME_MS);

// Each run starts door1 opening over 2000 ms and measures 60 frames of it
// (the animation's ticker alone), so every sample is a moving-door frame.
let anim = null;
const moving = (type, { nearLight = false } = {}) => ({
  now: realNow,
  time: 0,
  iterations: 60,
  warmupTime: 0,
  warmupIterations: 0,
  setup: () => {
    canvas.effects.lightSources.set('near', { active: nearLight, data: { x: 200, y: 50, radius: 300 } });
    flags.blastRadius = 10;
    wallDoc.animation = { type, duration: 2000, strength: 1, direction: 1 };
    wallDoc.c = [0, 0, 400, 0];
    features.api.resetAllAnimations();
    wallDoc.ds = 0;
    host.restoreDoorPanels();
    wallDoc.ds = 1;
    features.animateDoorEdges(wallDoc, 1);
    env.step(FRAME_MS);
    perceptionCalls.length = 0;
    anim = [...env.tickers].pop();
  },
  teardown: (task, mode) => {
    if (mode !== 'run') return;
    const synth = [...edges.keys()].filter((k) => k.startsWith('slow-doors-'));
    const n = (k) => perceptionCalls.filter((c) => c[k]).length;
    console.log(`${task.name}: ${synth.length} edges (${synth.filter((k) => k.endsWith('-lit')).length} light-only); `
      + `sight rebuilt ${n('initializeVision')}, lights ${n('initializeLightSources')}, sounds ${n('initializeSounds')}, occlusion ${n('refreshOcclusion')}`);
  },
});
const frame = () => { env.clock.now += FRAME_MS; anim({ deltaMS: FRAME_MS }); };

describe('idle', () => {
  const idle = { now: realNow, teardown: () => { perceptionCalls.length = 0; } };
  bench('keep images current (per frame)', () => { features.keepDoorImagesCurrent(); }, idle);
  bench('fade overhead doors (per frame)', () => { features.fadeOverheadDoors(); }, idle);
  bench('proximity check (every 200 ms)', () => { features.checkProximityDoors({ deltaMS: 250 }); }, idle);
});

// The stub ticker has no lastTime, so every call reads the flags afresh.
describe('the flag reader', () => {
  bench('every flag of one door, uncached', () => { doorFlags(wallDoc); }, { now: realNow });
});

describe('a moving door: our work per frame', () => {
  bench('scifi', frame, moving('scifi'));
  bench('scifi, a light nearby', frame, moving('scifi', { nearLight: true }));
  bench('swing', frame, moving('swing'));
  bench('curtains', frame, moving('curtains'));
});

// 1.44: Height Scatter / Piece Scale on a sci-fi door, with Penumbra reading heights.
describe('a moving sci-fi door, a light nearby, Penumbra reading heights', () => {
  for (const quality of ['high', 'medium', 'low']) {
    for (const [label, lift, scale] of [['plain', 0, null], ['Height Scatter 100%', 1, null], ['Scatter + Piece Scale 50%', 1, 0.5]]) {
      const base = moving('scifi', { nearLight: true });
      bench(`${quality}, ${label}`, frame, {
        ...base,
        setup: (...args) => {
          heights.read = true;
          settings.quality = quality;
          Object.assign(flags, { fragmentLift: lift, pieceScale: scale });
          base.setup(...args);
        },
        teardown: (...args) => {
          base.teardown(...args);
          heights.read = false;
          settings.quality = 'medium';
          Object.assign(flags, { fragmentLift: 0, pieceScale: null });
        },
      });
    }
  }
});
