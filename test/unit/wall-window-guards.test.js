// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { DOOR_FAKES, fire, installWallWindow, mountWindow, tick } from '../support/wall-window.js';

const PAGE = `<div class="window-content"><form><fieldset>
  <div class="form-group"><select name="door"><option value="0">None</option><option value="1">Door</option><option value="2">Secret</option></select></div>
</fieldset></form></div>`;

const settings = { liveWallConfig: true, compactWallConfig: false, allDoors: true };
let env, app, sheet, flags, writes, wallDoc;

const field = (key) => app.querySelector(`[name="flags.slow-doors.${key}"]`);
const open = async () => {
  env.hooks.renderWallConfig(sheet, app);
  await tick();
};

beforeAll(async () => {
  env = await installWallWindow({ settings, fakes: DOOR_FAKES });
});

beforeEach(async () => {
  flags = { enabled: true, bars: 3, name: 'Vault' };
  writes = [];
  wallDoc = {
    door: 1, ds: 0, animation: { type: 'swing' }, getFlag: (_, key) => flags[key], flags: { 'slow-doors': flags },
    update: async (data) => { writes.push(data); },
  };
  app = mountWindow(PAGE);
  sheet = { document: wallDoc, element: app, setPosition() {} };
  foundry.applications.instances.set('wall', sheet);
  await open();
});

afterEach(() => {
  foundry.applications.instances.clear();
  app.remove();
});

describe('a dragged slider', () => {
  const drag = (value) => {
    field('bars').value = value;
    fire(field('bars'), 'input');
  };

  it('writes nothing when it comes back to the stored value', async () => {
    drag('3');
    await tick(150);
    expect(writes).toEqual([]);
    drag('4');
    await tick(150);
    expect(writes).toEqual([{ 'flags.slow-doors.bars': 4 }]);
  });

  it('writes nothing once its section has been replaced', async () => {
    drag('4');
    await open();
    await tick(150);
    expect(writes).toEqual([]);
  });
});

it('leaves the old type unwritten when a secret door is destroyed', async () => {
  wallDoc.door = 2;
  const tickBox = app.querySelector('.slow-door-destroyed-chk');
  tickBox.checked = true;
  fire(tickBox);
  await tick();
  expect(writes).toEqual([{ door: 2, 'flags.slow-doors.destroyed': true }]);
});

describe('a change of the wall from elsewhere', () => {
  const rename = (name) => env.hooks.updateWall(wallDoc, { flags: { 'slow-doors': { name } } });

  it('fills the Name box, and leaves it alone while the user types in it', () => {
    rename('Crypt');
    expect(field('name').value).toBe('Crypt');
    field('name').focus();
    field('name').value = 'Cry';
    rename('Gate');
    expect(field('name').value).toBe('Cry');
  });

  it('redraws an open Walls tab for a new name or tick only', () => {
    class WallTab { rendered = true; render = vi.fn(); }
    const tab = new WallTab();
    foundry.applications.instances.set('tab', tab);
    env.hooks.updateWall(wallDoc, { ds: 1 });
    expect(tab.render).not.toHaveBeenCalled();
    rename('Crypt');
    env.hooks.updateWall(wallDoc, { flags: { 'slow-doors': { enabled: false } } });
    expect(tab.render).toHaveBeenCalledTimes(2);
  });
});
