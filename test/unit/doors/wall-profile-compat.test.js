import { beforeAll, beforeEach, describe, expect, it } from 'vitest';

// compat/wall-profile.js: heights come only through Wall Profile's api, asked
// for at each call; without it, walls are full height and nothing has an eye.
const mods = new Map();
let wp;
const wall = { id: 'w' };
const token = (eye, elevation = 0) => ({ eye, document: { documentName: 'Token', elevation } });
const sweep = (object, type = 'sight') => ({ config: { type, source: { object } } });
const box = (name) => ({ closest: (sel) => (sel === 'fieldset' ? { name } : null) });
const root = { querySelector: (sel) => (sel.includes('input[name="flags.wall-profile.top"]') ? box('theirs') : null) };

beforeAll(async () => {
  globalThis.game = { modules: { get: (id) => mods.get(id) } };
  globalThis.canvas = { scene: {}, grid: { distance: 5 } };
  wp = await import('../../../compat/wall-profile.js');
});

describe('without Wall Profile', () => {
  beforeEach(() => mods.clear());

  it('applies no heights (Foundry\'s walls block at every height)', () => {
    expect(wp.isActive()).toBe(false);
    expect(wp.heightsApply()).toBe(false);
  });

  it('treats walls as full height', () => {
    expect(wp.getWallBounds(wall)).toMatchObject({ bottom: -Infinity, top: Infinity });
  });

  it('has nothing to save', () => {
    expect(wp.wallBoundsData(0, 10)).toEqual({});
  });

  it('gives no eye, span or floor', () => {
    expect(wp.eyeOf(token(5.3))).toBeNull();
    expect(wp.sourceSpan(sweep(token(5.3)))).toBeNull();
    expect(wp.floorAt({})).toBeNull();
  });

  it('takes a token\'s height from its depth, else none', () => {
    expect(wp.tokenHeight({ depth: 2 })).toBe(10);
    expect(wp.tokenHeight({})).toBeNull();
  });

  it('applies no heights when installed but not active', () => {
    mods.set('wall-profile', { active: false, api: { heightsApply: () => true } });
    expect(wp.heightsApply()).toBe(false);
  });
});

describe('with Wall Profile active', () => {
  let asked, advancedVision, api;

  beforeEach(() => {
    asked = [];
    advancedVision = true;
    api = {
      heightsApply: (scene) => { asked.push(scene); return advancedVision; },
      getWallBounds: (w) => (w.id === 'w' ? { bottom: 0, top: 12 } : { bottom: -Infinity, top: Infinity }),
      wallBoundsUpdate: (bottom, top) => ({
        'flags.wall-profile.bottom': Number.isFinite(bottom) ? bottom : null,
        'flags.wall-profile.top': Number.isFinite(top) ? top : null,
      }),
      eye: (t) => t.eye ?? t.document?.eye,
      sourceBounds: (o) => ({ bottom: o.document.elevation, top: o.document.rangeTop ?? o.document.elevation }),
      floorAt: ({ poly }) => poly.floor,
    };
    mods.set('wall-profile', { active: true, api });
  });

  it('applies heights with Advanced Vision on', () => {
    expect(wp.isActive()).toBe(true);
    expect(wp.heightsApply()).toBe(true);
  });

  it('applies no heights with Advanced Vision off for the scene', () => {
    advancedVision = false;
    expect(wp.heightsApply()).toBe(false);
  });

  it('passes a scene through', () => {
    const scene = {};
    wp.heightsApply(scene);
    expect(asked.at(-1)).toBe(scene);
  });

  it('gives a wall the api\'s bounds', () => {
    expect(wp.getWallBounds(wall)).toMatchObject({ bottom: 0, top: 12 });
  });

  it('gives full height for no limit, or no wall', () => {
    expect(wp.getWallBounds({ id: 'x' }).top).toBe(Infinity);
    expect(wp.getWallBounds(null).bottom).toBe(-Infinity);
  });

  it('saves bounds as the api\'s update data (no limit = null)', () => {
    expect(wp.wallBoundsData(2, Infinity)).toMatchObject({ 'flags.wall-profile.bottom': 2, 'flags.wall-profile.top': null });
  });

  it('sees a change to the bounds, nested or flat', () => {
    expect(wp.touchesBounds({ flags: { 'wall-profile': { top: 9 } } })).toBeTruthy();
    expect(wp.touchesBounds({ 'flags.wall-profile.bottom': 1 })).toBeTruthy();
  });

  it('ignores other changes', () => {
    expect(wp.touchesBounds({ flags: { 'slow-doors': { name: 'x' } } })).toBeFalsy();
    expect(wp.touchesBounds(null)).toBeFalsy();
  });

  describe('the span Wall Profile tests a sweep with', () => {
    it('is a token\'s eye for its sight (b = t)', () => {
      expect(wp.sourceSpan(sweep(token(5.3)))).toStrictEqual({ b: 5.3, t: 5.3 });
    });

    it('runs from a token\'s feet to its eye for its move', () => {
      expect(wp.sourceSpan(sweep(token(15.3, 10), 'move'))).toStrictEqual({ b: 10, t: 15.3 });
    });

    it('runs from a light\'s elevation to its Range top', () => {
      expect(wp.sourceSpan(sweep({ document: { elevation: 10, rangeTop: 30 } }))).toStrictEqual({ b: 10, t: 30 });
    });

    it('is none with no object', () => {
      expect(wp.sourceSpan({ origin: {} })).toBeNull();
    });

    it('is the span Wall Profile recorded for the sweep, when there is one', () => {
      const poly = sweep({ document: { elevation: 10, rangeTop: 30 } });
      api.sweepSpan = (p) => (p === poly ? { b: 7, t: 7 } : null);
      expect(wp.sourceSpan(poly)).toStrictEqual({ b: 7, t: 7 });
    });

    it('is none for a token with no eye', () => {
      expect(wp.sourceSpan(sweep(token(undefined)))).toBeNull();
    });
  });

  it('blocks when the eye is within the band (b >= bottom && t <= top)', () => {
    const s = { b: 5.3, t: 5.3 };
    expect(wp.blocksSpan(s, 0.5, 57)).toBe(true);
    expect(wp.blocksSpan(s, 0, 0.5)).toBe(false);
  });

  it('gives a token\'s eye from the api, from a Token or its document', () => {
    expect(wp.eyeOf(token(5.3))).toBe(5.3);
    expect(wp.eyeOf({ document: { eye: 7 } })).toBe(7);
    expect(wp.eyeOf(null)).toBeNull();
  });

  it('gives the api\'s floor, or none', () => {
    expect(wp.floorAt({ floor: 3 })).toBe(3);
    expect(wp.floorAt({})).toBeNull();
  });

  it('gives a token\'s height as its eye above its feet', () => {
    expect(wp.tokenHeight({ eye: 17, elevation: 10, depth: 2 })).toBe(7);
  });

  it('gives a token with no eye its depth for height', () => {
    expect(wp.tokenHeight({ elevation: 10, depth: 2 })).toBe(10);
  });

  it('finds Wall Profile\'s fieldset in the wall window by its boxes', () => {
    expect(wp.configSection(root)?.name).toBe('theirs');
  });

  it('finds no fieldset without a window', () => {
    expect(wp.configSection(null)).toBeNull();
  });

  it('falls back to full height when the api throws', () => {
    api.getWallBounds = () => { throw new Error('boom'); };
    expect(wp.getWallBounds(wall).top).toBe(Infinity);
  });

  it('gives no floor when the api lacks floorAt', () => {
    delete api.floorAt;
    expect(wp.floorAt({ floor: 3 })).toBeNull();
  });

  it('applies no heights and finds no section once turned off later', () => {
    expect(wp.heightsApply()).toBe(true);
    mods.delete('wall-profile');
    expect(wp.heightsApply()).toBe(false);
    expect(wp.configSection(root)).toBeNull();
  });
});
