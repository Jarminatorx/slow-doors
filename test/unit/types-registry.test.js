import { describe, expect, it } from 'vitest';
import { DEFAULT_TYPE, FOUNDRY_TYPE, TYPES, keysWhere, typeOf } from '../../scripts/types/registry.js';
import { defineType } from '../../scripts/types/define.js';

const FIELDS = {
  key: 'string', label: 'string|null', imageFrom: 'string|null', texture: 'string', drawn: 'boolean', mural: 'string|null',
  peek: 'function|null', reveals: 'boolean', lightBlockers: 'function|null', ceiling: 'boolean', overhead: 'boolean', strength: 'boolean',
  barsGroup: 'boolean', pieceScale: 'boolean', fragments: 'boolean', ring: 'boolean', wings: 'boolean', arc: 'boolean', passThrough: 'object',
  closedPanel: 'boolean', proximity: 'boolean', slams: 'boolean', barred: 'boolean', slats: 'boolean', sinks: 'boolean', snapsShut: 'boolean',
  ease: 'string', shape: 'function', passShape: 'function', rattleShape: 'function|null', timing: 'function', explodesAt: 'function', roof: 'function|null', touch: 'function|null',
};
const PASS_FIELDS = {
  allowed: 'boolean', default: 'boolean', signed: 'boolean', amplitude: 'number', echoes: 'boolean', echo: 'number', turns: 'boolean', firstMs: 'number|null',
};

const kindOf = (value) => (value === null ? 'null' : typeof value);

function undeclared(object, fields, name) {
  const wrong = Object.entries(fields).filter(([field, kinds]) => !kinds.split('|').includes(kindOf(object[field]))).map(([field]) => `${name}.${field}`);
  const extra = Object.keys(object).filter((field) => !(field in fields)).map((field) => `${name}.${field} is no field`);
  return [...wrong, ...extra];
}

const sorted = (keys) => [...keys].sort();
const list = (text) => sorted(text.split(','));

describe('the door type registry', () => {
  it('lists Foundry\'s five types, then the added ones in the order of the Animation Type list', () => {
    expect(TYPES.map((type) => type.key)).toEqual([
      'swing', 'swivel', 'slide', 'ascend', 'descend', 'curtains', 'iris', 'louvres', 'garage', 'blast', 'scifi', 'revolving', 'airlock',
    ]);
  });

  it('has every type declare every field', () => {
    const faults = TYPES.flatMap((type) => [...undeclared(type, FIELDS, type.key), ...undeclared(type.passThrough ?? {}, PASS_FIELDS, `${type.key}.passThrough`)]);
    expect(faults).toEqual([]);
  });

  it('has the fallback declare the same fields, with no key', () => {
    expect(Object.keys(FOUNDRY_TYPE)).toEqual(Object.keys(FIELDS));
    expect(Object.keys(FOUNDRY_TYPE.passThrough)).toEqual(Object.keys(PASS_FIELDS));
    expect(FOUNDRY_TYPE.key).toBeNull();
  });

  it('fills the fields a type leaves out from the fallback', () => {
    const plain = defineType({ key: 'plain', passThrough: { echo: 2 } });
    const { key, passThrough, ...rest } = plain;
    const { key: none, passThrough: pass, ...fallback } = FOUNDRY_TYPE;
    expect(rest).toEqual(fallback);
    expect(passThrough).toEqual({ ...pass, echo: 2 });
    expect(Object.isFrozen(plain) && Object.isFrozen(passThrough)).toBe(true);
  });

  it('refuses a field no type has', () => {
    expect(() => defineType({ key: 'odd', hinge: 1 })).toThrow('odd: hinge is no field');
    expect(() => defineType({ key: 'odd', passThrough: { bounce: 1 } })).toThrow('odd.passThrough: bounce is no field');
  });

  it('names the missing field of a type that lacks one', () => {
    const { peek, ...rest } = typeOf('garage');
    expect(undeclared(rest, FIELDS, 'garage')).toEqual(['garage.peek']);
    expect(undeclared({ ...typeOf('garage'), hinge: 1 }, FIELDS, 'garage')).toEqual(['garage.hinge is no field']);
  });

  it('resolves a known key to its type and any other key to the fallback', () => {
    for (const type of TYPES) expect(typeOf(type.key)).toBe(type);
    for (const key of ['portal', '', undefined, null, 'constructor', 'toString']) expect(typeOf(key)).toBe(FOUNDRY_TYPE);
    expect(typeOf(DEFAULT_TYPE).key).toBe('swing');
  });

  it('holds types nobody can change', () => {
    for (const type of [...TYPES, FOUNDRY_TYPE]) {
      expect(Object.isFrozen(type)).toBe(true);
      expect(Object.isFrozen(type.passThrough)).toBe(true);
    }
    expect(Object.isFrozen(TYPES)).toBe(true);
  });

  it('borrows each added type\'s image from a Foundry type, and gives each a label', () => {
    for (const type of TYPES.filter((t) => t.imageFrom)) {
      expect(typeOf(type.imageFrom).imageFrom, type.key).toBeNull();
      expect(typeOf(type.imageFrom).drawn, type.key).toBe(true);
      expect(type.label, type.key).toMatch(/^SLOWDOORS\.AnimationTypes\.\w+$/);
    }
  });
});

// The memberships of the 20 lookup tables the registry replaced, and of the type lists the wall window wrote on its rows.
describe('the registry answers as the lookup tables did', () => {
  const where = (test) => sorted(keysWhere(test));

  it.each([
    ['MURAL_MAPPED_TYPES', (t) => t.mural !== null, 'swing,swivel,slide,ascend,descend,garage,louvres,curtains,airlock,scifi,blast'],
    ['MURAL_OWN_TYPES', (t) => t.mural === 'pieces', 'louvres,curtains,airlock,scifi,blast'],
    ['one rising panel in doorPieces', (t) => t.mural === 'panel', 'ascend,descend,garage'],
    ['leaves in doorPieces', (t) => t.mural === 'leaves', 'swing,swivel,slide'],
    ['IMAGE_DOOR_TYPES', (t) => t.imageFrom !== null, 'louvres,curtains,iris,garage,blast,scifi,revolving,airlock'],
    ['CORE_DOOR_TYPES', (t) => t.imageFrom === null, 'swing,swivel,slide,ascend,descend'],
    ['DRAWN_DOOR_TYPES', (t) => t.drawn, 'louvres,curtains,iris,garage,blast,scifi,revolving,airlock,swing,swivel,slide,ascend,descend'],
    ['PEEK_TYPES', (t) => t.peek !== null, 'curtains,louvres'],
    ['DOOR_LIGHT_TYPES', (t) => t.lightBlockers !== null, 'ascend,descend,garage,iris'],
    ['SKIP_REVEAL_TYPES and REVEAL_TYPES', (t) => t.reveals, 'ascend,descend,garage,iris'],
    ['CEILING_TYPES and the four ceiling rows', (t) => t.ceiling, 'airlock,revolving'],
    ['SIGNED_PASS_TYPES', (t) => t.passThrough.signed, 'swing,swivel,curtains,louvres'],
    ['PASS_THROUGH_DEFAULT_TYPES', (t) => t.passThrough.default, 'curtains,louvres,scifi,revolving'],
    ['NO_STRENGTH_TYPES', (t) => !t.strength, 'iris,garage,blast,scifi,revolving,airlock'],
    ['PASS_TYPES', (t) => t.passThrough.allowed, 'swing,swivel,slide,ascend,descend,curtains,louvres,iris,garage,scifi,revolving,airlock'],
    ['ECHO_TYPES', (t) => t.passThrough.echoes, 'swing,swivel,slide,ascend,descend,curtains,louvres,iris,garage,scifi,airlock'],
    ['a rattle of their own', (t) => t.rattleShape !== null, 'blast'],
    ['SCALE_TYPES', (t) => t.pieceScale, 'iris,scifi'],
    ['FRAGMENT_TYPES', (t) => t.fragments, 'blast,scifi'],
    ['BAR_TYPES', (t) => t.barsGroup, 'swing,swivel,slide,ascend,descend,curtains,louvres,iris,garage,blast,scifi'],
    ['the Overhead Opacity row', (t) => t.overhead, 'airlock,revolving,iris,garage,scifi,blast'],
    ['the Closed Ring rows', (t) => t.ring, 'scifi'],
    ['the Revolving group', (t) => t.wings, 'revolving'],
    ['the Airlock group', (t) => t.arc, 'airlock'],
    ['an echo of 1 when unset', (t) => t.passThrough.echo === 1, 'curtains'],
  ])('%s', (_name, test, members) => {
    expect(where(test)).toEqual(list(members));
  });

  it('TYPE_TEXTURES', () => {
    expect(Object.fromEntries(TYPES.map((t) => [t.key, t.texture]))).toEqual({
      swing: 'door.webp', swivel: 'samples/swing-painted-panel.webp', slide: 'samples/slide-shoji.webp',
      ascend: 'samples/ascend-portcullis.webp', descend: 'samples/descend-stone-slab.webp',
      curtains: 'samples/curtains-velvet.webp', louvres: 'samples/louvres-wood.webp', iris: 'samples/iris-steel.webp',
      garage: 'samples/garage-steel.webp', blast: 'samples/blast-hazard.webp', scifi: 'samples/scifi-cyan.webp',
      revolving: 'samples/revolving-glass.webp', airlock: 'samples/airlock-hull.webp',
    });
    expect(FOUNDRY_TYPE.texture).toBe('door.webp');
  });

  it('PASS_AMPLITUDE, with 0.75 for a type the table left out', () => {
    expect(Object.fromEntries(TYPES.map((t) => [t.key, t.passThrough.amplitude]))).toEqual({
      swing: 0.9, swivel: 0.6, curtains: 1, louvres: 1,
      slide: 0.75, ascend: 0.75, descend: 0.75, iris: 0.75, garage: 0.75, blast: 0.75, scifi: 0.75, revolving: 0.75, airlock: 0.75,
    });
    expect(FOUNDRY_TYPE.passThrough.amplitude).toBe(0.75);
  });

  it('the addType calls', () => {
    expect(TYPES.filter((t) => t.imageFrom).map((t) => [t.key, t.imageFrom, t.label])).toEqual([
      ['curtains', 'slide', 'SLOWDOORS.AnimationTypes.Curtains'],
      ['iris', 'ascend', 'SLOWDOORS.AnimationTypes.Iris'],
      ['louvres', 'swivel', 'SLOWDOORS.AnimationTypes.Louvres'],
      ['garage', 'ascend', 'SLOWDOORS.AnimationTypes.Garage'],
      ['blast', 'ascend', 'SLOWDOORS.AnimationTypes.Blast'],
      ['scifi', 'ascend', 'SLOWDOORS.AnimationTypes.Scifi'],
      ['revolving', 'swivel', 'SLOWDOORS.AnimationTypes.Revolving'],
      ['airlock', 'slide', 'SLOWDOORS.AnimationTypes.Airlock'],
    ]);
  });

  it('a type from another module answers as it did when no table listed it', () => {
    const { passThrough, shape, passShape, timing, explodesAt, ...rest } = FOUNDRY_TYPE;
    expect(rest).toEqual({
      key: null, label: null, imageFrom: null, texture: 'door.webp', drawn: false, mural: null, peek: null, reveals: false,
      lightBlockers: null, ceiling: false, overhead: false, strength: true, barsGroup: false, pieceScale: false, fragments: false,
      ring: false, wings: false, arc: false, closedPanel: false, proximity: false, slams: true, barred: true, slats: false,
      sinks: false, snapsShut: false, ease: 'inOut', rattleShape: null, roof: null, touch: null,
    });
    expect(passThrough).toEqual({ allowed: true, default: false, signed: false, amplitude: 0.75, echoes: true, echo: 0, turns: false, firstMs: null });
  });
});

describe('the registry answers as the type tests did', () => {
  const where = (test) => sorted(keysWhere(test));
  const others = (members) => sorted(TYPES.map((t) => t.key).filter((key) => !members.split(',').includes(key)));

  it.each([
    ['keepsClosedPanel', (t) => t.closedPanel, 'revolving,airlock'],
    ['the Proximity default', (t) => t.proximity, 'scifi'],
    ['the sinking panel in doorPieces', (t) => t.sinks, 'descend'],
    ['the instant close and the image that snaps back', (t) => t.snapsShut, 'blast'],
    ['plain elapsed time in animateDoorEdges', (t) => t.ease === 'linear', 'blast,scifi'],
    ['Bars as the slat count', (t) => t.slats, 'louvres'],
    ['a push that turns the door, open or shut', (t) => t.passThrough.turns, 'revolving'],
    ['the quick push of fabric, 500 ms', (t) => t.passThrough.firstMs === 500, 'curtains,louvres'],
    ['doorRoof', (t) => t.roof !== null, 'airlock,revolving'],
    ['doorTouchSegments and the shell points of doorControlRetest', (t) => t.touch !== null, 'airlock'],
    ['peekImages', (t) => t.peek !== null, 'curtains,louvres'],
  ])('%s', (_name, test, members) => {
    expect(where(test)).toEqual(list(members));
  });

  it.each([
    ['slamsShut', (t) => t.slams, 'ascend,descend'],
    ['doorBarLayout, which lays no bars', (t) => t.barred, 'louvres,blast,scifi,airlock'],
    ['half the door\'s duration for the first swing of a push', (t) => t.passThrough.firstMs === null, 'curtains,louvres'],
  ])('%s, for every type but these', (_name, test, members) => {
    expect(where(test)).toEqual(others(members));
  });

  it('a roof belongs to a type that takes a ceiling', () => {
    expect(where((t) => t.roof !== null)).toEqual(where((t) => t.ceiling));
  });

  it('every type but Blast never bursts and takes its duration both ways', () => {
    for (const type of [...TYPES.filter((t) => t.key !== 'blast'), FOUNDRY_TYPE]) {
      expect(type.explodesAt({ duration: 3000 }), type.key).toBeNull();
      for (const opening of [true, false]) expect(type.timing({ duration: 3000 }, opening), type.key).toEqual({ duration: 3000, bashes: [], blast: null });
      expect(type.timing({}, true).duration, type.key).toBe(1500);
    }
  });

  it('Blast bashes, bursts and closes in no time', () => {
    const blast = typeOf('blast');
    expect(blast.explodesAt({ duration: 3000 })).toBeCloseTo(2500 / 3000, 12);
    expect(blast.timing({ duration: 3000 }, true)).toMatchObject({ duration: 3000, blast: 2500 });
    expect(blast.timing({ duration: 3000 }, true).bashes).toHaveLength(6);
    expect(blast.timing({ duration: 3000 }, false)).toEqual({ duration: 0, bashes: [], blast: null });
  });

  it('a type from another module stands still, clicked or pushed', () => {
    const door = { coords: [0, 0, 100, 0], bars: [], isDoubleDoor: true };
    const still = { pieces: [{ role: 'leaf', id: 'leafA', segment: [0, 0, 100, 0], window: [0, 1] }, { role: 'leaf', id: 'leafB', segment: [0, 0, 100, 0], window: [0, 1] }] };
    expect(FOUNDRY_TYPE.shape(door, 0.5, {})).toMatchObject(still);
    expect(FOUNDRY_TYPE.passShape(door, { s: 0.5, side: 1, at: 0.5, gap: 0 }, {})).toMatchObject(still);
  });
});
