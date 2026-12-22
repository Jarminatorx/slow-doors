import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Container, Edge, doorScene, installFoundry } from '../../support/foundry.js';
import { features, host, loadSlowDoors } from '../../support/slow-doors.js';
import { registered } from '../../support/wall-profile.js';
import { barLayout } from '../../../scripts/core/bars.js';

// SD_EDGE_DUMP=<dir> writes every record in full, one file per type, to compare two trees edge by edge.
const DUMP = process.env.SD_EDGE_DUMP;

const KEYS = ['swing', 'swivel', 'slide', 'ascend', 'descend', 'curtains', 'iris', 'louvres', 'garage', 'blast', 'scifi', 'revolving', 'airlock', 'portal'];
const OPENNESS = [0, 0.25, 0.5, 0.75, 1];
const c = [0, 0, 120, 0];
const BARS = barLayout('door1', 4, 0.5, 0, 1, 120, 0);
const PREFIX = 'slow-doors-door1-';
const SENSE = { move: 20, sight: 20, light: 20, sound: 20 };

const VARIANTS = {
  plain: { flags: { revealDistance: 15 }, leaf: { strength: 1, direction: 1, duration: 1000 } },
  lit: {
    flags: { revealDistance: 15, blastRadius: 4, fragmentLift: 0.5 },
    leaf: { strength: 1, direction: 1, duration: 1000 }, bounds: { bottom: 0, top: 12 }, lights: true,
  },
  tuned: {
    flags: {
      revealDistance: 20, wings: 5, airlockArc: 200, airlockFlip: true, pieceScale: 1.5, fragmentLift: 0.6, fragmentDensity: 2,
      fragmentRandomness: 0.7, fragmentSeed: 7, spray: 'spiral', blastRadius: 4, bars: 6, doorTop: 10, doorBottom: 2, ceiling: true,
    },
    leaf: { strength: 0.7, direction: 2, duration: 2400 }, bounds: { bottom: 0, top: 20 }, lights: true,
  },
  ring: {
    flags: { revealDistance: 10, fragmentRing: true, fragmentLift: 0.4, pieceScale: 0.5, spray: 'inward', doorHeight: 12, ceiling: true, blastRadius: 3 },
    leaf: { strength: 1, direction: -1, duration: 600, slam: true }, bounds: { bottom: -5, top: 30 }, lights: true,
  },
  glass: {
    flags: { revealDistance: 15, fragmentRing: true, blastRadius: 2 },
    leaf: { strength: 1, direction: 1, duration: 1000 }, bounds: { bottom: 0, top: 12 }, lights: true, glass: 'gaps',
  },
  coarse: {
    flags: { revealDistance: 15, blastRadius: 4, fragmentLift: 0.5, fragmentRing: true },
    leaf: { strength: 1, direction: 1, duration: 1000 }, bounds: { bottom: 0, top: 12 }, lights: true, quality: 'low',
  },
  full: {
    flags: { revealDistance: 15, doorTop: 99999, fragmentLift: 0.5, blastRadius: 3, fragmentRing: true },
    leaf: { strength: 1, direction: 1, duration: 1000 }, lights: true,
  },
  glassBars: {
    flags: { revealDistance: 15 },
    leaf: { strength: 1, direction: 1, duration: 1000 }, glass: 'bars', sense: { move: 20, sight: 0, light: 0, sound: 20 },
  },
};

const settings = { quality: 'high' };
const heights = { read: false };
const murals = { tints: false, parts: 'bars' };
const wallMurals = {
  MODULE: 'penumbra-wall-murals',
  isActive: () => true,
  hasMural: () => murals.tints,
  tintsLight: () => murals.tints,
  drawsDoorSight: () => false,
  glassParts: () => murals.parts,
  touchesMural: () => false,
  doorSightCover: () => null,
};
let doc, flags;
const dump = {};

class Graphics extends Container {
  clear() {}
  lineStyle() {}
  beginFill() {}
  endFill() {}
  drawPolygon() {}
}

const plain = (_key, value) => {
  if (typeof value === 'number' && !Number.isFinite(value)) return String(value);
  if (value === undefined) return 'undefined';
  return value;
};

function use(name, key) {
  const variant = VARIANTS[name];
  for (const k of Object.keys(flags)) delete flags[k];
  Object.assign(flags, { enabled: true }, variant.flags);
  globalThis.WALL_BOUNDS = variant.bounds ? { door1: variant.bounds } : {};
  globalThis.WALL_HEIGHT_ON = !!variant.bounds;
  heights.read = !!variant.lights;
  settings.quality = variant.quality ?? 'high';
  Object.assign(murals, { tints: !!variant.glass, parts: variant.glass ?? 'bars' });
  doc.animation = { type: key, duration: variant.leaf.duration, strength: variant.leaf.strength, direction: variant.leaf.direction, double: false };
  return variant;
}

function bandOf(edge) {
  const band = host.pieceBand(edge);
  if (!band) return null;
  const { frame, ...rest } = band;
  return { ...rest, frame: frame ? { ...frame, roof: frame.roof ? 'roof' : null } : null };
}

function placed(shape, sense) {
  const ids = host.placeShape(host.doors.ensure(doc), shape, { ...sense });
  const edges = ids.map((id) => {
    const e = canvas.edges.get(id);
    return {
      id: id.slice(PREFIX.length), segment: [e.a.x, e.a.y, e.b.x, e.b.y], senses: [e.move, e.sight, e.light, e.sound],
      wall: e.object ? 1 : 0, direction: e.direction, reveal: e[host.REVEAL_TAG] ?? null, revealById: (host.doors.edge(id).tag ?? undefined) === e[host.REVEAL_TAG],
      light: e[host.LIGHT_TAG] === true, band: bandOf(e), profile: registered.get(id) ?? null, murals: host.doors.edge(id).piece ? host.doors.edge(id).door.id : null,
    };
  });
  const stray = [...canvas.edges.keys()].filter((id) => id.startsWith(PREFIX) && !ids.includes(id));
  const roof = host.doors.get('door1')?.roof?.roof ?? null;
  return { edges, stray, same: host.doors.get('door1').edges === ids, doorPieces: features.api.doorPieces('door1'), roof, images: shape.images ?? null };
}

function digest(records) {
  const text = JSON.stringify(records, plain);
  const count = records.reduce((n, r) => n + r.edges.length, 0);
  return `${createHash('sha1').update(text).digest('hex').slice(0, 16)} edges=${count}`;
}

function keep(key, name, id, records) {
  if (DUMP) (dump[key] ??= {})[`${name} | ${id}`] = JSON.parse(JSON.stringify(records, plain));
  return digest(records);
}

const leafOf = (variant, key, isDoubleDoor) => ({ ...variant.leaf, animType: key, isDoubleDoor });
const BAR_CASES = [['solid', [], true], ['barred', BARS, true], ['slipped', BARS, false]];

beforeAll(async () => {
  const env = installFoundry({ settings, modules: [['penumbra', { active: true, api: {} }]] });
  PIXI.Graphics = Graphics;
  ({ wallDoc: doc, flags } = doorScene({ c }));
  for (const k of Object.keys(flags)) delete flags[k];
  await loadSlowDoors({ penumbra: { MODULE: 'penumbra', isActive: () => true, readsHeightBounds: () => heights.read }, wallMurals });
  env.run('init');
  canvas.dimensions = { size: 100, distance: 5, distancePixels: 20 };
  canvas.scene = Object.assign(doc.parent, { levels: [], grid: { distance: 5 } });
  const wall = (id, wc) => ({ id, document: { id, door: 0, sight: 20, c: wc } });
  canvas.walls = {
    placeables: [{ id: 'door1', isDoor: true, document: doc }, wall('w1', [120, 0, 120, -80]), wall('w2', [-60, 40, 200, 90]), wall('w3', [0, 0, -50, 30])],
    get: (id) => (id === 'door1' ? { document: doc } : null),
  };
});

afterAll(() => {
  globalThis.WALL_BOUNDS = {};
  globalThis.WALL_HEIGHT_ON = false;
  if (!DUMP) return;
  mkdirSync(DUMP, { recursive: true });
  for (const [key, records] of Object.entries(dump)) writeFileSync(`${DUMP}/${key}.json`, JSON.stringify(records, null, 1));
});

describe.each(KEYS)('the edges of the %s type', (key) => {
  it.each(Object.keys(VARIANTS))('are the same at every openness, %s', (name) => {
    const variant = use(name, key);
    const sense = variant.sense ?? SENSE;
    const out = {};
    for (const target of [1, 0]) for (const double of [false, true]) for (const [barName, bars, barsSolid] of BAR_CASES) for (const passable of [false, true]) {
      flags.barsSolid = barsSolid;
      doc.animation.double = double;
      doc.ds = target;
      const records = OPENNESS.map((openness) => {
        const progress = target === 1 ? openness : 1 - openness;
        const shape = host.panelShape(host.doorView(doc, { coords: [...c], animation: leafOf(variant, key, double), bars, closing: target !== 1 }), target === 1 ? progress : 1 - progress);
        if (passable) shape.passable = true;
        return placed(shape, sense);
      });
      const id = `${target ? 'opening' : 'closing'} ${double ? 'double' : 'single'} ${barName}${passable ? ' passable' : ''}`;
      out[id] = keep(key, name, id, records);
    }
    doc.ds = 0;
    expect(out).toMatchSnapshot();
  });

  it.each(Object.keys(VARIANTS))('are the same when pushed through, %s', (name) => {
    const variant = use(name, key);
    const sense = variant.sense ?? SENSE;
    const out = {};
    for (const double of [false, true]) for (const [barName, bars, barsSolid] of BAR_CASES) for (const side of [1, -1]) for (const at of [0.3, 0.7]) {
      flags.barsSolid = barsSolid;
      doc.animation.double = double;
      const records = [0, 0.3, -0.3, 0.8, 1, -1].flatMap((s) => [true, false].map((passable) => {
        const shape = host.pushedShape(host.doorView(doc, { coords: [...c], animation: leafOf(variant, key, double), bars }), { s, side, at, gap: 35 });
        if (passable) shape.passable = true;
        return placed(shape, sense);
      }));
      const id = `${double ? 'double' : 'single'} ${barName} side ${side} at ${at}`;
      out[id] = keep(key, `${name} pushed`, id, records);
    }
    expect(out).toMatchSnapshot();
  });

  it('are the same for a shape with no frame', () => {
    const variant = use('lit', key);
    const out = {};
    for (const double of [false, true]) for (const [barName, bars, barsSolid] of BAR_CASES) {
      flags.barsSolid = barsSolid;
      doc.animation.double = double;
      const records = OPENNESS.map((openness) => placed(host.typeShape(host.doorView(doc, { coords: [...c], animation: leafOf(variant, key, double), bars }), openness), SENSE));
      const id = `${double ? 'double' : 'single'} ${barName}`;
      out[id] = keep(key, 'unframed', id, records);
    }
    expect(out).toMatchSnapshot();
  });
});
