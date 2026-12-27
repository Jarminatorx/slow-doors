// @vitest-environment jsdom
import { beforeAll, beforeEach, expect, it } from 'vitest';
import { fire, installWallWindow, mountWindow, tick } from '../support/wall-window.js';

const PAGE = `<div class="window-content"><form><div data-application-part="body"><fieldset>
  <div class="form-group"><select name="door"><option value="0">None</option><option value="1" selected>Door</option></select></div>
  <div class="form-group"><select name="flags.perceptive.DoorMovementFlag"><option value="none">None</option><option value="swing" selected>Swing</option></select></div>
</fieldset></div></form></div>`;

const settings = { compactWallConfig: false };
let env, app, sheet;
const movement = () => app.querySelector('[name="flags.perceptive.DoorMovementFlag"]');

beforeAll(async () => { env = await installWallWindow({ settings, modules: new Map([['perceptive', { active: true }]]) }); });

beforeEach(async () => {
  document.body.replaceChildren();
  const wall = env.wall({ door: 1, animation: { type: 'swing' }, flags: { 'slow-doors': { enabled: true, name: 'Vault' }, perceptive: { DoorMovementFlag: 'swing' } } });
  app = mountWindow(PAGE);
  sheet = env.sheet(wall, { element: app });
  env.draw(sheet);
  await tick();
});

it("locks Perceptive's door movement while Slow Doors moves the door", async () => {
  expect(movement().disabled).toBe(true);
  const enabled = app.querySelector('.slow-door-enabled-chk');
  enabled.checked = false;
  fire(enabled);
  await tick();
  expect(movement().disabled).toBe(false);
});

it('leaves it alone on a wall that is no door', async () => {
  const door = app.querySelector('[name="door"]');
  door.value = '0';
  fire(door);
  await tick();
  expect(movement().disabled).toBe(false);
});
