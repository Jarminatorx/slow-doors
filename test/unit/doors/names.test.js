import fs from 'node:fs';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { installFoundry } from '../../support/foundry.js';
import { features, host, loadSlowDoors } from '../../support/slow-doors.js';

let env, scene;

const labels = {
  'WALL.Swing': 'Swing',
  'WALL.Slide': 'Slide',
  'SLOWDOORS.AnimationTypes.Garage': 'Garage Door',
  'SLOWDOORS.AnimationTypes.Scifi': 'Sci-fi',
};

beforeAll(async () => {
  env = installFoundry({ user: { id: 'me', isGM: true } });
  CONFIG.Wall.animationTypes = {
    swing: { label: 'WALL.Swing' },
    slide: { label: 'WALL.Slide' },
    garage: { label: 'SLOWDOORS.AnimationTypes.Garage' },
    scifi: { label: 'SLOWDOORS.AnimationTypes.Scifi' },
  };
  game.i18n.localize = (k) => labels[k] ?? k;
  scene = { walls: [] };
  Object.defineProperty(canvas, 'scene', { get: () => scene, configurable: true });
  canvas.walls = { get: (id) => ({ document: scene.walls.find((w) => w.id === id) }) };
  await loadSlowDoors();
});

beforeEach(() => { scene.walls.length = 0; });

const wall = (id, type, flags = {}) => {
  const w = {
    id, parent: scene, animation: { type }, flags: { 'slow-doors': { enabled: true, ...flags } }, writes: [],
    getFlag(_, k) { return this.flags['slow-doors'][k]; },
    update(d) {
      this.writes.push(d);
      for (const [k, v] of Object.entries(d)) {
        if (k.startsWith('flags.slow-doors.')) this.flags['slow-doors'][k.slice(17)] = v;
        if (k === 'animation.texture') this.animation.texture = v;
      }
    },
  };
  scene.walls.push(w);
  return w;
};

const changeType = (w, type, userId = 'me') => {
  w.animation.type = type;
  env.run('updateWall', w, { animation: { type } }, {}, userId);
};

describe('automatic names', () => {
  it('names the first slide door Slide door 01', () => {
    expect(host.autoDoorName(wall('a', 'slide'))).toBe('Slide door 01');
  });

  it('keeps a label that already says door', () => {
    expect(host.autoDoorName(wall('g', 'garage'))).toBe('Garage Door 01');
  });

  it('names a Sci-fi door', () => {
    expect(host.autoDoorName(wall('s', 'scifi'))).toBe('Sci-fi door 01');
  });

  it('recognises automatic names', () => {
    expect(host.isAutoDoorName('Slide door 01')).toBe(true);
    expect(host.isAutoDoorName('garage door 12')).toBe(true);
    expect(host.isAutoDoorName('Vault')).toBe(false);
    expect(host.isAutoDoorName(null)).toBe(true);
  });

  describe('in a scene with Slide door 01 and Slide door 07', () => {
    let a, b;

    beforeEach(() => {
      a = wall('a', 'slide', { name: 'Slide door 01' });
      b = wall('b', 'slide', { name: 'Slide door 07' });
    });

    it('numbers the next door after the highest in the scene', () => {
      expect(host.autoDoorName(wall('c', 'slide'))).toBe('Slide door 08');
    });

    it('finds a door by name in any case', () => {
      expect(host.findDoorByName('slide DOOR 07', scene)).toBe(b);
      expect(host.findDoorByName('nope', scene)).toBeNull();
    });

    it('finds doors and names through the API', () => {
      expect(features.api.findDoor('Slide door 01')).toBe(a);
      expect(features.api.doorName('b')).toBe('Slide door 07');
    });

    it('renames a door with an automatic name when its type changes', () => {
      changeType(a, 'garage');
      expect(a.flags['slow-doors'].name).toBe('Garage Door 01');
    });
  });

  it('keeps a typed name when the type changes', () => {
    const v = wall('v', 'swing', { name: 'Vault' });
    changeType(v, 'slide');
    expect(v.flags['slow-doors'].name).toBe('Vault');
  });

  it("leaves another user's type change for that user to write", () => {
    const o = wall('o', 'swing', { name: 'Swing door 01' });
    changeType(o, 'slide', 'someone-else');
    expect(o.writes).toEqual([]);
  });
});

describe('type images (1.33)', () => {
  it("switches the door image while it is one of the module's own", () => {
    const t1 = wall('t1', 'swing', { name: 'Vault' });
    t1.animation.texture = 'modules/slow-doors/assets/door.webp';
    changeType(t1, 'curtains');
    expect(t1.animation.texture).toBe('modules/slow-doors/assets/samples/curtains-velvet.webp');
    changeType(t1, 'garage');
    expect(t1.animation.texture).toMatch(/samples\/garage-steel\.webp$/);
  });

  it("keeps the user's own image", () => {
    const t2 = wall('t2', 'swing');
    t2.animation.texture = 'worlds/mine/my-door.webp';
    changeType(t2, 'slide');
    expect(t2.animation.texture).toBe('worlds/mine/my-door.webp');
  });

  it("gives a door with no image yet the type's own", () => {
    const t3 = wall('t3', 'swing');
    t3.animation.texture = '';
    changeType(t3, 'airlock');
    expect(t3.animation.texture).toMatch(/samples\/airlock-hull\.webp$/);
  });

  it('leaves a door Slow Doors does not run alone', () => {
    const t4 = wall('t4', 'swing');
    t4.flags['slow-doors'].enabled = false;
    t4.animation.texture = 'modules/slow-doors/assets/door.webp';
    changeType(t4, 'iris');
    expect(t4.writes).toEqual([]);
  });

  const types = ['swing', 'swivel', 'slide', 'ascend', 'descend', 'curtains', 'louvres', 'iris', 'garage', 'blast', 'scifi', 'revolving', 'airlock'];
  it.each(types)('%s: its image exists', (type) => {
    const file = new URL(`../../../${host.typeTexture(type).replace('modules/slow-doors/', '')}`, import.meta.url);
    expect(fs.existsSync(file)).toBe(true);
  });
});
