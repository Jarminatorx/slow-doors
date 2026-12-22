import { createHash } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { installFoundry } from '../../support/foundry.js';
import { host, loadSlowDoors } from '../../support/slow-doors.js';
import { barLayout } from '../../../scripts/core/bars.js';

const KEYS = ['swing', 'swivel', 'slide', 'ascend', 'descend', 'curtains', 'iris', 'louvres', 'garage', 'blast', 'scifi', 'revolving', 'airlock', 'portal'];
const OPENNESS = [0, 0.25, 0.5, 0.75, 1];
const c = [0, 0, 120, 0];
const BARS = barLayout('door1', 4, 0.5, 0, 1, 120, 0);

const VARIANTS = {
  plain: { flags: { revealDistance: 15 }, leaf: { strength: 1, direction: 1, duration: 1000 }, bounds: null },
  tuned: {
    flags: {
      revealDistance: 20, wings: 5, airlockArc: 200, airlockFlip: true, pieceScale: 1.5, fragmentLift: 0.6, fragmentDensity: 2,
      fragmentRandomness: 0.7, fragmentSeed: 7, spray: 'spiral', blastRadius: 4, bars: 6, doorTop: 10, doorBottom: 2, ceiling: true,
    },
    leaf: { strength: 0.7, direction: 2, duration: 2400 },
    bounds: { bottom: 0, top: 20 },
  },
  ring: {
    flags: { revealDistance: 10, fragmentRing: true, fragmentLift: 0.4, pieceScale: 0.5, spray: 'inward', doorHeight: 12, ceiling: true },
    leaf: { strength: 1, direction: -1, duration: 600, slam: true },
    bounds: { bottom: -5, top: 30 },
  },
};

const settings = { quality: 'medium' };
const flags = {};
const doc = { id: 'door1', door: 1, ds: 0, c, animation: {}, getFlag: (_, k) => flags[k] };

const plain = (_key, value) => {
  if (typeof value === 'number' && !Number.isFinite(value)) return String(value);
  if (value === undefined) return 'undefined';
  if (typeof value === 'function') return 'function';
  return value;
};

function digest(value) {
  const text = JSON.stringify(value, plain);
  const count = (key) => (Array.isArray(value?.[key]) ? value[key].length : '-');
  const isShape = value && !Array.isArray(value) && typeof value === 'object';
  const sizes = isShape && 'pieces' in value && 'images' in value ? ` pieces=${count('pieces')} drawn=${value.images?.pieces?.length ?? '-'}` : '';
  return `${createHash('sha1').update(text).digest('hex').slice(0, 16)}${sizes}`;
}

function use(name, key) {
  const variant = VARIANTS[name];
  for (const k of Object.keys(flags)) delete flags[k];
  Object.assign(flags, { enabled: true }, variant.flags);
  globalThis.WALL_BOUNDS = variant.bounds ? { door1: variant.bounds } : {};
  doc.animation = { type: key, duration: variant.leaf.duration, strength: variant.leaf.strength, direction: variant.leaf.direction, double: false };
  return variant;
}

const leafOf = (variant, key, isDoubleDoor) => ({ ...variant.leaf, animType: key, isDoubleDoor });

beforeAll(async () => {
  const env = installFoundry({ settings });
  await loadSlowDoors();
  env.run('init');
  canvas.dimensions = { size: 100, distance: 5, distancePixels: 20 };
  canvas.scene.grid = { distance: 5 };
  const wall = (id, wc) => ({ id, document: { id, door: 0, sight: 20, c: wc } });
  canvas.walls = {
    placeables: [{ id: 'door1', isDoor: true, document: doc }, wall('w1', [120, 0, 120, -80]), wall('w2', [-60, 40, 200, 90]), wall('w3', [0, 0, -50, 30])],
    get: (id) => (id === 'door1' ? { document: doc } : null),
  };
});

afterAll(() => { globalThis.WALL_BOUNDS = {}; });

describe.each(KEYS)('the %s type', (key) => {
  it.each(Object.keys(VARIANTS))('takes the same shape at every openness, %s', (name) => {
    const variant = use(name, key);
    const out = {};
    for (const quality of name === 'plain' ? ['medium', 'low'] : ['medium']) {
      settings.quality = quality;
      for (const target of [1, 0]) for (const double of [false, true]) for (const bars of [[], BARS]) for (const openness of OPENNESS) {
        const id = `${quality} ${target ? 'opening' : 'closing'} ${double ? 'double' : 'single'} ${bars.length ? 'barred' : 'solid'} ${openness}`;
        const progress = target === 1 ? openness : 1 - openness;
        out[id] = digest(host.typeShape(host.doorView(doc, { coords: [...c], animation: leafOf(variant, key, double), bars, closing: target !== 1 }), target === 1 ? progress : 1 - progress));
      }
    }
    settings.quality = 'medium';
    expect(out).toMatchSnapshot();
  });

  it.each(Object.keys(VARIANTS))('takes the same shape when pushed through, %s', (name) => {
    const variant = use(name, key);
    const out = {};
    for (const double of [false, true]) for (const bars of [[], BARS]) for (const side of [1, -1]) for (const at of [0.3, 0.7]) for (const s of [0, 0.3, -0.3, 0.8, 1, -1]) {
      const id = `${double ? 'double' : 'single'} ${bars.length ? 'barred' : 'solid'} side ${side} at ${at} push ${s}`;
      out[id] = digest(host.pushedShape(host.doorView(doc, { coords: [...c], animation: leafOf(variant, key, double), bars }), { s, side, at, gap: 35 }));
    }
    expect(out).toMatchSnapshot();
  });

  it.each(Object.keys(VARIANTS))('keeps its light blockers, touch segments, timing and peek, %s', (name) => {
    use(name, key);
    const out = {};
    for (const quality of ['medium', 'high', 'low']) {
      settings.quality = quality;
      for (const openness of [-0.2, ...OPENNESS, 1.3]) out[`lights ${quality} ${openness}`] = digest(host.lightBlockers(host.doorView(doc, { coords: [...c], animation: { animType: key } }), openness));
    }
    settings.quality = 'medium';
    for (const enabled of [true, false]) {
      flags.enabled = enabled;
      out[`touch enabled=${enabled}`] = digest(host.doorTouchSegments(doc));
    }
    flags.enabled = true;
    for (const duration of [undefined, 600, 1000, 2400, 6000]) {
      doc.animation.duration = duration;
      for (const opening of [true, false]) out[`timing ${duration} ${opening}`] = JSON.stringify(host.doorTiming(doc, opening));
    }
    for (const double of [false, true]) {
      doc.animation.double = double;
      for (const side of [1, -1]) for (const amount of [0, 0.5, 1]) {
        const id = `peek ${double ? 'double' : 'single'} side ${side} amount ${amount}`;
        out[id] = digest(host.peekImages(doc, { amount, at: 0.3, side, size: 0.2 }));
      }
    }
    expect(out).toMatchSnapshot();
  });
});
