// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { DOOR_FAKES, fire, installWallWindow, mountWindow, tick } from '../support/wall-window.js';

const PAGE = `<div class="window-content"><form><div data-application-part="body"><fieldset>
  <div class="form-group"><select name="door"><option value="0">None</option><option value="1">Door</option><option value="2">Secret</option></select></div>
</fieldset></div></form></div>`;

const settings = { compactWallConfig: false, allDoors: true };
let env, app, sheet, flags, updates, wallDoc;
const writes = () => updates.map(([data]) => data);

const field = (key) => app.querySelector(`[name="flags.slow-doors.${key}"]`);
const open = async () => {
  env.draw(sheet);
  await tick();
};

beforeAll(async () => {
  env = await installWallWindow({ settings, fakes: DOOR_FAKES });
});

beforeEach(async () => {
  flags = { enabled: true, bars: 3, name: 'Vault' };
  updates = [];
  wallDoc = env.wall({ door: 1, animation: { type: 'swing' }, flags: { 'slow-doors': flags } }, updates);
  app = mountWindow(PAGE);
  sheet = env.sheet(wallDoc, { element: app });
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

  it('writes nothing while it moves, and its value once at rest', async () => {
    drag('5');
    drag('4');
    await tick(150);
    expect(writes()).toEqual([]);
    fire(field('bars'));
    await tick(150);
    expect(writes()).toEqual([{ 'flags.slow-doors.bars': 4 }]);
  });

  it('keeps its value, in one write, when the window redraws in the middle of it', async () => {
    drag('4');
    await open();
    await tick(150);
    expect(writes()).toEqual([{ 'flags.slow-doors.bars': 4 }]);
    expect(field('bars').value).toBe('4');
  });
});

it('leaves the old type unwritten when a secret door is destroyed', async () => {
  wallDoc.door = 2;
  const tickBox = app.querySelector('.slow-door-destroyed-chk');
  tickBox.checked = true;
  fire(tickBox);
  await tick();
  expect(writes()).toEqual([{ door: 2, 'flags.slow-doors.destroyed': true }]);
});

describe('a change of the wall from elsewhere', () => {
  const rename = (name) => env.change(wallDoc, { flags: { 'slow-doors': { name } } });

  it('fills the Name box, and leaves it alone while the user types in it', () => {
    rename('Crypt');
    expect(field('name').value).toBe('Crypt');
    field('name').focus();
    field('name').value = 'Cry';
    fire(field('name'), 'input');
    rename('Gate');
    expect(field('name').value).toBe('Cry');
  });

  it('redraws an open Walls tab for a new name or tick only', () => {
    class WallTab { rendered = true; render = vi.fn(); }
    const tab = new WallTab();
    foundry.applications.instances.set('tab', tab);
    env.change(wallDoc, { ds: 1 });
    expect(tab.render).not.toHaveBeenCalled();
    rename('Crypt');
    env.change(wallDoc, { flags: { 'slow-doors': { enabled: false } } });
    expect(tab.render).toHaveBeenCalledTimes(2);
  });
});
