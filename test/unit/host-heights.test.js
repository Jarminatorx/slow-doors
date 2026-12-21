import { readFileSync } from 'node:fs';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';

const mods = new Map();
let wp, api;
const token = (eye, elevation = 0) => ({ eye, elevation });

beforeAll(async () => {
  globalThis.game = { modules: { get: (id) => mods.get(id) } };
  globalThis.Hooks = { on() {} };
  wp = await import('../../scripts/host/heights.js');
});

beforeEach(() => {
  api = {
    eye: (t) => t.eye,
    floorAt: (context) => context.poly.floor,
    heightsApply: (scene) => scene === 'on',
    blocks: (span, bounds) => span.b >= bounds.bottom && span.t <= bounds.top,
  };
  mods.set('wall-profile', { active: true, api });
});

describe('Wall Profile\'s answers as Slow Doors asks for them', () => {
  it('passes its calls to the api, arguments and answers', () => {
    expect(wp.heightsApply('on')).toBe(true);
    expect(wp.heightsApply('off')).toBe(false);
    expect(wp.blocks({ b: 5, t: 5 }, { bottom: 0, top: 8 })).toBe(true);
  });

  it('asks the api at each call', () => {
    api.heightsApply = () => true;
    expect(wp.heightsApply('off')).toBe(true);
  });

  it('gives a token\'s eye, and none for no token or an eye that is no number', () => {
    expect(wp.eyeOf(token(5.3))).toBe(5.3);
    expect(wp.eyeOf(null)).toBeNull();
    expect(wp.eyeOf(token(NaN))).toBeNull();
  });

  it('asks for the floor behind a wall by the sweep', () => {
    expect(wp.floorAt({ floor: 3 })).toBe(3);
  });

  it('gives a token\'s height as its eye above its feet', () => {
    expect(wp.tokenHeight(token(17, 10))).toBe(7);
  });

  it('gives no height to a token whose eye is at its feet or unknown', () => {
    expect(wp.tokenHeight(token(10, 10))).toBeNull();
    expect(wp.tokenHeight(token(NaN, 10))).toBeNull();
  });
});

describe('the modules heights need', () => {
  it('requires libWrapper and Wall Profile from 0.8.0', () => {
    const { requires } = JSON.parse(readFileSync(new URL('../../module.json', import.meta.url), 'utf8')).relationships;
    expect(requires.map((r) => r.id)).toEqual(['lib-wrapper', 'wall-profile']);
    expect(requires[1].compatibility.minimum).toBe('0.8.0');
  });

  it('counts Penumbra as the reader of light edges with heights', () => {
    expect(wp.readsHeightBounds()).toBe(false);
    mods.set('penumbra', { active: true });
    expect(wp.readsHeightBounds()).toBe(true);
    mods.delete('penumbra');
  });
});
