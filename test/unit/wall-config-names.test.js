// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { HOST_FAKES, fire, installWallWindow, mountWindow } from '../support/wall-window.js';

const PAGE = `<div class="window-content"><form>
  <fieldset><legend>Door Configuration</legend>
    <div class="form-group"><label>Door</label><select name="door"><option value="0">None</option><option value="1" selected>Door</option></select><p class="hint">Door hint</p></div>
  </fieldset>
  <fieldset><legend>Door Animation</legend>
    <div class="form-group"><label>Type</label><select name="animation.type"><option value="ascend" selected>a</option><option value="blast">b</option><option value="curtains">c</option></select></div>
    <div class="form-group"><label>Strength</label><input type="number" name="animation.strength" value="1"></div>
    <div class="form-group"><label>Duration</label><input type="number" name="animation.duration" value="500"></div>
  </fieldset>
  <footer><button type="submit">Update Wall</button></footer></form></div>`;

const settings = { liveWallConfig: true, compactWallConfig: true };
let env, flags, wallDoc, writes, app, sheet;

const tick = (ms = 0) => vi.advanceTimersByTimeAsync(ms);
const nameBox = () => app.querySelector('[name="flags.slow-doors.name"]');
const typeName = async (name) => {
  nameBox().value = name;
  fire(nameBox());
  await tick();
};
const render = async () => {
  env.hooks.renderWallConfig(sheet, app);
  await tick();
};

beforeAll(async () => {
  env = await installWallWindow({
    settings,
    fakes: { ...HOST_FAKES, autoDoorName: (doc, type = doc.animation.type) => `${type} door 01` },
  });
});

beforeEach(async () => {
  vi.useFakeTimers();
  flags = {
    enabled: true, lockout: false, destroyed: false, graphic: null, revealDistance: 10, bars: 3, barRatio: 0.35,
    blastRadius: 2, spray: null, barRandomness: 0.25, barSeed: 42, fragmentRandomness: 0.5, fragmentSeed: 7,
    proximityDistance: 5, macros: {}, passThrough: null, echo: null, closingEcho: 0, doorHeight: null, name: null,
    barsSolid: true, fragmentsSolid: false, wings: 4,
  };
  writes = [];
  wallDoc = {
    door: 1, ds: 0, animation: { type: 'ascend', duration: 500 }, parent: { grid: { units: 'ft' } },
    getFlag: (_, key) => flags[key],
    update: async (d, o) => { writes.push([d, o]); },
  };
  app = mountWindow(PAGE);
  sheet = { document: wallDoc, element: app, setPosition() {} };
  foundry.applications.instances.clear();
  foundry.applications.instances.set('s', sheet);
  await render();
});

afterEach(() => {
  vi.useRealTimers();
  app.remove();
  localStorage.clear();
  expect([...env.missing]).toEqual([]);
});

it('injects the kit styles with the sd prefix', () => {
  expect(document.getElementById('kit-styles-sd')).not.toBeNull();
});

describe('the Name row', () => {
  it('names a pre-1.31 door when its window opens, saving without re-rendering', () => {
    expect(nameBox()).not.toBeNull();
    expect(nameBox().value).toBe('ascend door 01');
    expect(writes).toContainEqual([expect.objectContaining({ 'flags.slow-doors.name': 'ascend door 01' }), { render: false }]);
  });

  describe('on a named door', () => {
    beforeEach(() => {
      flags.name = 'ascend door 01';
      writes.length = 0;
    });

    it('saves a typed name, trimmed', async () => {
      await typeName('  Vault  ');
      expect(writes.map(([d]) => d)).toContainEqual(expect.objectContaining({ 'flags.slow-doors.name': 'Vault' }));
    });

    it('puts the automatic name back in a cleared box', async () => {
      await typeName('  Vault  ');
      await typeName('');
      expect(nameBox().value).toBe('ascend door 01');
    });

    it('shows a rename from elsewhere (a type change) in the open window', () => {
      env.hooks.updateWall(wallDoc, { flags: { 'slow-doors': { name: 'blast door 01' } } });
      expect(nameBox().value).toBe('blast door 01');
    });
  });
});

describe('scroll position', () => {
  let top, content;
  const userScroll = (value) => {
    content.dispatchEvent(new Event('wheel', { bubbles: true }));
    top = value;
    content.dispatchEvent(new Event('scroll'));
  };
  // Clicking the door on the canvas re-renders the window: Foundry rebuilds the content at the top.
  const rerenderAtTop = async () => {
    top = 0;
    await render();
    await tick(80);
  };

  // jsdom has no layout: give the scroller a scrollTop to keep, and make it
  // taller inside than out (the kit's keepScroll skips elements that can't scroll).
  beforeEach(() => {
    top = 0;
    content = app.querySelector('.window-content');
    Object.defineProperty(content, 'scrollTop', { get: () => top, set: (v) => { top = v; }, configurable: true });
    Object.defineProperty(content, 'scrollHeight', { get: () => 2000, configurable: true });
    Object.defineProperty(content, 'clientHeight', { get: () => 500, configurable: true });
  });

  it('survives a re-render, ignoring a reset that is not the user\'s (1.47.0)', async () => {
    userScroll(240);
    await tick(1000);
    top = 0;
    content.dispatchEvent(new Event('scroll'));
    await rerenderAtTop();
    expect(top).toBe(240);
  });

  it('remembers the user\'s latest scrolling', async () => {
    userScroll(240);
    await tick(1000);
    await rerenderAtTop();
    userScroll(90);
    await tick(1000);
    await rerenderAtTop();
    expect(top).toBe(90);
  });

  it('undoes a scroll nobody asked for at once (1.47.3)', async () => {
    userScroll(90);
    await tick(1000);
    top = 0;
    content.dispatchEvent(new Event('scroll'));
    expect(top).toBe(90);
  });
});
