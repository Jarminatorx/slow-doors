// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DOOR_FAKES, fire, installWallWindow, mountWindow, tick } from '../support/wall-window.js';

const DURATION = 'animation.duration', STRENGTH = 'animation.strength';
const settings = {};
let env, app, sheet, wallDoc, writes, kit;

const body = () => `<fieldset><legend>Door Configuration</legend>
    <div class="form-group"><label>Door</label><select name="door"><option value="0">None</option><option value="1" selected>Door</option></select></div>
    <div class="form-group"><label>Type</label><select name="animation.type"><option value="swing" selected>s</option><option value="blast">b</option></select></div>
  </fieldset>
  <fieldset class="door-animation"><legend>Door Animation</legend>
    <div class="form-group slim"><label for="w-duration">Duration</label><div class="form-fields"><input type="number" id="w-duration" name="${DURATION}" value="${wallDoc.animation.duration}" min="1" step="1"></div></div>
    <div class="form-group"><label for="w-strength">Strength</label><div class="form-fields"><range-picker id="w-strength" name="${STRENGTH}" value="${wallDoc.animation.strength}" min="0" max="2" step="0.05"></range-picker></div></div>
  </fieldset>`;
const field = (name) => app.querySelector(`[name="${name}"]`);
const row = (name) => field(name).closest('.form-group');
const box = (name) => row(name).querySelector('.sd-wbox');
const slider = (name) => row(name).querySelector('.sd-wslider');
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
  ({ kit } = await import('../../scripts/ui/panel.js'));
});

beforeEach(async () => {
  settings.compactWallConfig = true;
  writes = [];
  wallDoc = env.wall({ door: 1, animation: { type: 'swing', duration: 750, strength: 1 }, flags: { 'slow-doors': { enabled: true, name: 'Vault', lockout: true } } }, writes);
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
    expect(row(name).querySelectorAll('.sd-wslider')).toHaveLength(1);
    expect(document.activeElement).toBe(box(name));
  });
});

it('gives 250 to 3000 ms most of Duration\'s travel, and takes any longer time in the box', async () => {
  const at = kit.weightedOf(field(DURATION));
  expect(at.position(3000) - at.position(250)).toBeGreaterThan(0.5);
  await typeIn(DURATION, '15000');
  expect(data()).toEqual([{ [DURATION]: 15000 }]);
  expect(app.querySelector('.sd-warning').hidden).toBe(false);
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
