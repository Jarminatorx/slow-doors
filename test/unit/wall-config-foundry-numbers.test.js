// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DOOR_FAKES, fire, installWallWindow, mountWindow, tick } from '../support/wall-window.js';

const DURATION = 'animation.duration', STRENGTH = 'animation.strength', DISTANCE = 'threshold.light', TOP = 'flags.other-module.top';
const settings = {};
let env, app, sheet, wallDoc, writes;

const body = () => `<fieldset><legend>Restrictions</legend>
    <div class="form-group"><label for="w-light">Light</label><div class="form-fields"><select id="w-light" name="light"><option value="30" selected>Proximity</option></select><input type="number" name="${DISTANCE}" placeholder="ft" min="0" step="any" value="${wallDoc.threshold.light ?? ''}"></div></div>
    <div class="form-group"><label>Top</label><div class="form-fields"><input type="number" name="${TOP}" min="0" max="50" step="1" value="5"></div></div>
  </fieldset>
  <fieldset><legend>Door Configuration</legend>
    <div class="form-group"><label>Door</label><select name="door"><option value="0">None</option><option value="1" selected>Door</option></select></div>
    <div class="form-group"><label>Type</label><select name="animation.type"><option value="swing" selected>s</option><option value="blast">b</option></select></div>
  </fieldset>
  <fieldset class="door-animation"><legend>Door Animation</legend>
    <div class="form-group slim"><label for="w-duration">Duration</label><div class="form-fields"><input type="number" id="w-duration" name="${DURATION}" value="${wallDoc.animation.duration}" min="1" step="1"></div></div>
    <div class="form-group"><label for="w-strength">Strength</label><div class="form-fields"><range-picker id="w-strength" name="${STRENGTH}" value="${wallDoc.animation.strength}" min="0" max="2" step="0.05"></range-picker></div></div>
  </fieldset>`;
const field = (name) => app.querySelector(`[name="${name}"]`);
const row = (name) => field(name).closest('.form-group');
const box = (name) => row(name).querySelector('.panel-wbox');
const slider = (name) => row(name).querySelector('.panel-wslider');
const data = () => writes.map(([changes]) => changes);
const typeIn = async (name, value) => {
  box(name).value = value;
  fire(box(name));
  await tick(5);
};
const redraw = async () => {
  app.querySelector('[data-application-part="body"]').innerHTML = body();
  env.draw(sheet);
  await tick();
};

beforeAll(async () => {
  customElements.define('range-picker', class extends HTMLElement {
    #value;
    get name() { return this.getAttribute('name'); }
    get value() { return this.#value ?? Number(this.getAttribute('value')); }
    set value(value) {
      this.#value = Number(value);
      for (const type of ['input', 'change']) fire(this, type);
    }
  });
  env = await installWallWindow({ settings, fakes: DOOR_FAKES });
});

beforeEach(async () => {
  settings.compactWallConfig = true;
  writes = [];
  wallDoc = env.wall({ door: 1, threshold: { light: 10 }, animation: { type: 'swing', duration: 750, strength: 1 }, flags: { 'slow-doors': { enabled: true, name: 'Vault', lockout: true } } }, writes);
  app = mountWindow(`<div class="window-content"><form><div data-application-part="body"></div><footer data-application-part="footer"><button type="submit">Update Wall</button></footer></form></div>`);
  sheet = env.sheet(wallDoc, { element: app });
  await redraw();
  writes.length = 0;
});

afterEach(() => {
  app.remove();
  localStorage.clear();
});

describe.each([[DURATION, '750', 1200], [STRENGTH, '1', 1.5]])('%s', (name, opened, typed) => {
  it('shows a slider and a box, tied to its label', () => {
    expect([box(name).value, field(name).hidden]).toEqual([opened, true]);
    expect(app.querySelector(`#${row(name).querySelector('label').htmlFor}`)).toBe(box(name));
  });

  it('previews a drag and saves it once, on release', async () => {
    for (const place of ['0.6', '0.65', '0.7']) {
      slider(name).value = place;
      fire(slider(name), 'input');
    }
    await tick(5);
    expect(data()).toEqual([]);
    fire(slider(name));
    await tick(5);
    expect(data()).toEqual([{ [name]: Number(field(name).value) }]);
    expect(Number(field(name).value)).not.toBe(Number(opened));
  });

  it('takes a typed value, and close puts the first one back', async () => {
    await typeIn(name, String(typed));
    expect(data()).toEqual([{ [name]: typed }]);
    await env.close(sheet);
    expect(data().at(-1)).toEqual({ [name]: Number(opened) });
  });

  it('shows another\'s change', () => {
    env.change(wallDoc, { [name]: typed });
    expect(box(name).value).toBe(String(typed));
  });

  it('keeps one slider, the focus and a typed value through a redraw', async () => {
    const typing = box(name);
    typing.focus();
    typing.value = String(typed);
    env.run('preRenderWallConfig', sheet, {}, { parts: ['body', 'footer'] });
    fire(typing);   // as Chrome does when a focused box leaves the page
    app.querySelector('[data-application-part="body"]').innerHTML = body();
    env.run('renderWallConfig', sheet, app);
    await tick();
    expect(box(name)).not.toBe(typing);
    expect(field(name).value).toBe(String(typed));
    expect(row(name).querySelectorAll('.panel-wslider')).toHaveLength(1);
    expect(document.activeElement).toBe(box(name));
  });
});

it('gives 250 to 3000 ms most of Duration\'s travel, and takes any longer time in the box', async () => {
  const placeOf = async (ms) => { await typeIn(DURATION, ms); return Number(slider(DURATION).value); };
  expect(await placeOf('3000') - await placeOf('250')).toBeGreaterThan(0.5);
  writes.length = 0;
  await typeIn(DURATION, '15000');
  expect(data()).toEqual([{ [DURATION]: 15000 }]);
  expect(app.querySelector('.sd-warning').hidden).toBe(false);
});

const pointer = (el, type, clientX, buttons = 1) => el.dispatchEvent(Object.assign(new MouseEvent(type, { bubbles: true, button: 0, buttons, clientX }), { pointerId: 1 }));

describe('a distance with no maximum', () => {
  it('drags without a slider, and saves once on release', async () => {
    const input = field(DISTANCE);
    expect([input.hidden, row(DISTANCE).querySelector('.panel-wslider')]).toEqual([false, null]);
    pointer(input, 'pointerdown', 0);
    for (const x of [4, 12, 20]) pointer(document, 'pointermove', x);
    await tick(5);
    expect([input.value, data()]).toEqual(['15', []]);
    pointer(document, 'pointerup', 20, 0);
    await tick(5);
    expect(data()).toEqual([{ [DISTANCE]: 15 }]);
  });

  it('stops above 0, which Foundry refuses', async () => {
    pointer(field(DISTANCE), 'pointerdown', 0);
    pointer(document, 'pointermove', -400);
    pointer(document, 'pointerup', -400, 0);
    await tick(5);
    expect(Number(field(DISTANCE).value)).toBeGreaterThan(0);
  });

  it('may be cleared', async () => {
    field(DISTANCE).value = '';
    fire(field(DISTANCE));
    await tick(5);
    expect(data()).toEqual([{ [DISTANCE]: null }]);
  });
});

it('leaves another module\'s number as it was', () => {
  const input = field(TOP);
  expect([input.hidden, input.step, input.dataset.panelStep, row(TOP).querySelector('.panel-wslider')]).toEqual([false, '1', undefined, null]);
});

it('hides Strength on a type without it, through a redraw', async () => {
  const type = app.querySelector('[name="animation.type"]');
  expect(row(STRENGTH).closest('[data-panel-hide]')).toBeNull();
  type.value = 'blast';
  fire(type);
  await tick(5);
  expect(row(STRENGTH).closest('[data-panel-hide]')).not.toBeNull();
  await redraw();
  expect(row(STRENGTH).closest('[data-panel-hide]')).not.toBeNull();
});
