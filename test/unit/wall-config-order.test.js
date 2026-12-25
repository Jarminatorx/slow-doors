// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DOOR_FAKES, installWallWindow, mountWindow, tick } from '../support/wall-window.js';

const ID = 'lxifFRPlsy84hHJI';
const PAGE = `<header class="window-header"><h1 class="window-title">Wall Configuration: ${ID}</h1></header>
  <div class="window-content"><form><div data-application-part="body">
  <fieldset><legend>Door Configuration</legend>
    <div class="form-group"><label>Door</label><select name="door"><option value="0">None</option><option value="1" selected>Door</option></select></div>
  </fieldset>
  <fieldset><legend>Wall Restrictions</legend><div class="form-group"><label>Sight</label><select name="sight"><option>1</option></select></div></fieldset>
  <fieldset><legend>Something Else</legend><div class="form-group"><label>X</label><input name="x"></div></fieldset>
  <fieldset><legend>Door Animation</legend>
    <div class="form-group"><label>Type</label><select name="animation.type"><option value="garage" selected>g</option></select></div>
  </fieldset>
  </div><footer data-application-part="footer"><button type="submit">Update Wall</button></footer></form></div>`;

const settings = { compactWallConfig: true };
const flags = {
  enabled: true, lockout: false, destroyed: false, graphic: null, revealDistance: 10, bars: 3, barRatio: 0.35,
  blastRadius: 2, spray: null, barRandomness: 0.25, barSeed: 42, fragmentRandomness: 0.5, fragmentSeed: 7,
  proximityDistance: 5, macros: {}, passThrough: null, echo: null, closingEcho: 0, doorHeight: null, name: 'Garage Door 03',
  barsSolid: true, fragmentsSolid: false, wings: 4,
};
let env, wallDoc, app, sheet;

const fieldsets = () => [...app.querySelectorAll('form fieldset')];
const legends = () => fieldsets().map((f) => f.querySelector('legend')?.textContent.trim() ?? f.className);

beforeAll(async () => {
  env = await installWallWindow({
    settings,
    fakes: {
      ...DOOR_FAKES,
      autoDoorName: (doc, type = doc.animation.type) => `${type} door 01`,
      doorDisplayName: (doc) => (doc?.door ? flags.name : null),
    },
  });
});

beforeEach(async () => {
  wallDoc = env.wall({ id: ID, door: 1, animation: { type: 'garage', duration: 500 }, flags: { 'slow-doors': flags } });
  app = mountWindow(PAGE);
  sheet = env.sheet(wallDoc, { element: app, title: `Wall Configuration: ${ID}` });
  env.draw(sheet);
  await tick();
});

afterEach(() => {
  app.remove();
  localStorage.clear();
  expect([...env.missing]).toEqual([]);
});

it('injects the kit styles with the sd prefix', () => {
  expect(document.getElementById('kit-styles-sd')).not.toBeNull();
});

describe('section order (1.33)', () => {
  it('puts Heights right under Door Configuration, and Slow Doors right under Door Animation', () => {
    const iDoor = legends().indexOf('Door Configuration');
    const iHeight = legends().indexOf('Heights');
    const iAnim = legends().indexOf('Door Animation');
    expect(iHeight).toBe(iDoor + 1);
    expect(fieldsets().findIndex((f) => f.classList.contains('slow-doors-config-fieldset'))).toBe(iAnim + 1);
  });

  it('follows Door Animation to the bottom of the form on the next render', async () => {
    app.querySelector('[data-application-part="body"]').append(fieldsets()[legends().indexOf('Door Animation')]);
    env.draw(sheet);
    await tick();
    expect(legends().slice(-2)).toEqual(['Door Animation', legends().at(-1)]);
    expect(fieldsets().at(-1).classList.contains('slow-doors-config-fieldset')).toBe(true);
  });
});

describe('the door\'s Name', () => {
  it('replaces the id in the window title', () => {
    expect(app.querySelector('.window-title').textContent).toBe('Wall Configuration: Garage Door 03');
  });

  it('replaces the id on the Walls tab', () => {
    canvas.scene.walls = new Map([[ID, wallDoc]]);
    const tab = document.createElement('section');
    tab.innerHTML = `<ol><li data-entry-id="${ID}"><span class="name">${ID}</span></li><li data-entry-id="other"><span>other</span></li></ol>`;
    env.run('renderWallTab', { element: tab }, tab);
    expect(tab.querySelector('.name').textContent).toBe('Garage Door 03');
  });
});
