import { describe, expect, it } from 'vitest';
import { DEFAULT_TYPE, FOUNDRY_TYPE, TYPES, keysWhere, typeOf } from '../../scripts/types/registry.js';

const FIELDS = {
  key: 'string', label: 'string|null', imageFrom: 'string|null', texture: 'string', drawn: 'boolean', mural: 'string|null',
  peek: 'boolean', reveals: 'boolean', lightBlockers: 'boolean', ceiling: 'boolean', overhead: 'boolean', strength: 'boolean',
  bars: 'boolean', pieceScale: 'boolean', fragments: 'boolean', ring: 'boolean', wings: 'boolean', arc: 'boolean', passThrough: 'object',
};
const PASS_FIELDS = { allowed: 'boolean', default: 'boolean', signed: 'boolean', amplitude: 'number', echoes: 'boolean', echo: 'number' };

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

  it('names the missing field of a type that lacks one', () => {
    const { peek, ...rest } = typeOf('garage');
    expect(undeclared(rest, FIELDS, 'garage')).toEqual(['garage.peek']);
    expect(undeclared({ ...typeOf('garage'), shape: 1 }, FIELDS, 'garage')).toEqual(['garage.shape is no field']);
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
    ['PEEK_TYPES', (t) => t.peek, 'curtains,louvres'],
    ['DOOR_LIGHT_TYPES', (t) => t.lightBlockers, 'ascend,descend,garage,iris'],
    ['SKIP_REVEAL_TYPES and REVEAL_TYPES', (t) => t.reveals, 'ascend,descend,garage,iris'],
    ['CEILING_TYPES and the four ceiling rows', (t) => t.ceiling, 'airlock,revolving'],
    ['SIGNED_PASS_TYPES', (t) => t.passThrough.signed, 'swing,swivel,curtains,louvres'],
    ['PASS_THROUGH_DEFAULT_TYPES', (t) => t.passThrough.default, 'curtains,louvres,scifi,revolving'],
    ['NO_STRENGTH_TYPES', (t) => !t.strength, 'iris,garage,blast,scifi,revolving,airlock'],
    ['PASS_TYPES', (t) => t.passThrough.allowed, 'swing,swivel,slide,ascend,descend,curtains,louvres,iris,garage,scifi,revolving,airlock'],
    ['ECHO_TYPES', (t) => t.passThrough.echoes, 'swing,swivel,slide,ascend,descend,curtains,louvres,iris,garage,scifi,airlock'],
    ['SCALE_TYPES', (t) => t.pieceScale, 'iris,scifi'],
    ['FRAGMENT_TYPES', (t) => t.fragments, 'blast,scifi'],
    ['BAR_TYPES', (t) => t.bars, 'swing,swivel,slide,ascend,descend,curtains,louvres,iris,garage,blast,scifi'],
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
    const { passThrough, ...rest } = FOUNDRY_TYPE;
    expect(rest).toEqual({
      key: null, label: null, imageFrom: null, texture: 'door.webp', drawn: false, mural: null, peek: false, reveals: false,
      lightBlockers: false, ceiling: false, overhead: false, strength: true, bars: false, pieceScale: false, fragments: false,
      ring: false, wings: false, arc: false,
    });
    expect(passThrough).toEqual({ allowed: true, default: false, signed: false, amplitude: 0.75, echoes: true, echo: 0 });
  });
});
