// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { DOOR_FAKES, fire, installWallWindow, mountWindow, tick } from '../support/wall-window.js';

const PAGE = `<div class="window-content"><form><div data-application-part="body">
  <fieldset><legend>Door Configuration</legend>
    <div class="form-group"><label>Door</label><select name="door"><option value="0">None</option><option value="1" selected>Door</option><option value="2">Secret</option></select></div>
    <div class="form-group"><label>State</label><select name="ds"><option value="0" selected>Closed</option><option value="1">Open</option><option value="2">Locked</option></select></div>
  </fieldset>
  <fieldset><legend>Door Animation</legend>
    <div class="form-group"><label>Type</label><select name="animation.type"><option value="" selected>None</option><option value="swing">s</option><option value="louvres">l</option><option value="revolving">r</option></select></div>
    <div class="form-group"><label>Texture</label><input type="text" name="animation.texture" value="mine.webp"></div>
  </fieldset>
  </div><footer data-application-part="footer"><button type="submit">Update Wall</button></footer></form></div>`;

const settings = { compactWallConfig: true };
let env, flags, wallDoc, writes, app, sheet, sec;

const F = (key) => sec.querySelector(`[name="flags.slow-doors.${key}"]`);
const dimmed = (key) => F(key).closest('.sd-row').classList.contains('sd-na');
const group = (key) => sec.querySelector(`[data-sd-key="${key}"]`);
const lastWrite = () => writes.pop()[0];
const setField = async (key, value) => {
  F(key).value = value;
  fire(F(key));
  await tick();
};
const pickType = async (type) => {
  const select = app.querySelector('[name="animation.type"]');
  select.value = type;
  fire(select);
  await tick();
};
const setBars = async (n) => {
  F('bars').value = String(n);
  fire(F('bars'), 'input');
  fire(F('bars'));
  await tick();
};

beforeAll(async () => {
  env = await installWallWindow({
    settings,
    fakes: DOOR_FAKES,
  });
  globalThis.ui = { notifications: { warn() {} } };
  globalThis.fromUuidSync = (uuid) => (uuid === 'Macro.abc' ? { name: 'Trap' } : null);
});

beforeEach(async () => {
  flags = {
    enabled: false, lockout: true, destroyed: false, graphic: null, revealDistance: 10, bars: 0, barRatio: 0.5,
    blastRadius: 2, spray: null, barRandomness: 0, barSeed: 5, fragmentRandomness: 0, fragmentSeed: 0,
    proximityDistance: 5, macros: { opened: 'Macro.abc' }, macroList: [{ macro: 'Macro.abc', events: ['opened', 'closed'] }],
    passThrough: null, echo: 2, closingEcho: 0, doorHeight: null, barsSolid: true, fragmentsSolid: false, wings: 4,
    doorTypeBefore: null,
  };
  writes = [];
  wallDoc = env.wall({ door: 1, animation: { type: '', texture: 'mine.webp', duration: 10 }, flags: { 'slow-doors': flags } }, writes);
  app = mountWindow(PAGE);
  sheet = env.sheet(wallDoc, { element: app });
  foundry.applications.instances.clear();
  foundry.applications.instances.set('x', sheet);
  env.draw(sheet);
  await tick();
  sec = app.querySelector('.slow-doors-config-fieldset');
});

afterEach(() => {
  vi.useRealTimers();
  app.remove();
  localStorage.clear();
});

describe('ticking Slow Doors on a door with no Animation Type', () => {
  it('fills in Swing, shows it on the form, and keeps the door\'s own image', async () => {
    F('enabled').checked = true;
    fire(F('enabled'));
    await tick();
    const on = writes.filter(([d]) => 'flags.slow-doors.enabled' in d).at(-1)[0];
    expect(on['animation.type']).toBe('swing');
    expect(app.querySelector('[name="animation.type"]').value).toBe('swing');
    expect(on).not.toHaveProperty(['animation.texture']);
  });
});

describe('bar randomness', () => {
  it('is dimmed, with its seed, below 2 bars', () => {
    expect(dimmed('barRandomness')).toBe(true);
    expect(dimmed('barSeed')).toBe(true);
  });

  it('is live with 5 bars', async () => {
    await setBars(5);
    expect(dimmed('barRandomness')).toBe(false);
  });

  it('is hidden on Louvres, whose bars are slats', async () => {
    await setBars(5);
    await pickType('louvres');
    expect(F('barRandomness').closest('.sd-row').hidden).toBe(true);
  });
});

describe('a revolving door', () => {
  beforeEach(async () => {
    await setBars(5);
    await pickType('revolving');
  });

  it('shows the Revolving group', () => {
    expect(group('sd:revolving').hidden).toBe(false);
  });

  it('hides Echo and the Bars group', () => {
    expect([F('echo').closest('.sd-row').hidden, group('sd:bars').hidden]).toEqual([true, true]);
  });

  it('does not list eleven types under Bars', () => {
    expect(group('sd:bars').querySelector('.sd-sub-note')).toBeNull();
  });
});

describe('number fields', () => {
  it('saves Wings as a number', async () => {
    await setField('wings', '6');
    expect(lastWrite()).toEqual({ 'flags.slow-doors.wings': 6 });
  });

  it('saves a blank Walk-through Echo as the type\'s default (null)', async () => {
    await setField('echo', '');
    expect(lastWrite()).toEqual({ 'flags.slow-doors.echo': null });
  });

  it('cleans an untidy seed typed out of range to one write', async () => {
    await setField('barSeed', '-12.6');
    expect(F('barSeed').value).toBe('0');
    expect(writes).toHaveLength(1);
    expect(lastWrite()).toEqual({ 'flags.slow-doors.barSeed': 0 });
  });

  // The reader takes any whole number as a seed, so the box has no ceiling.
  it('keeps a seed above 9999, as a whole number', async () => {
    await setField('barSeed', '12345.6');
    expect(F('barSeed').value).toBe('12346');
    expect(writes).toHaveLength(1);
    expect(lastWrite()).toEqual({ 'flags.slow-doors.barSeed': 12346 });
  });
});

// 1.32: a list of entries, each a macro and the events it runs on.
describe('macros', () => {
  const entries = () => [...sec.querySelectorAll('.sd-macro-entry')];
  const slot = (i) => entries()[i].querySelector('.slow-door-macro');
  const ticked = (i) => [...entries()[i].querySelectorAll('.sd-macro-event:checked')].map((b) => b.dataset.event);
  const macroList = () => lastWrite()['flags.slow-doors.macroList'];
  const name = async (i, value) => {
    slot(i).value = value;
    fire(slot(i));
    await tick();
  };
  const addTorchFlare = async () => {
    sec.querySelector('.sd-macro-add').click();
    await tick();
    for (const ev of ['opening', 'opened']) {
      const box = entries()[1].querySelector(`.sd-macro-event[data-event="${ev}"]`);
      box.checked = true;
      fire(box);
      await tick();
    }
    await name(1, 'Torch flare');
  };

  it('lists a dropped macro by name, its events ticked', () => {
    expect(entries()).toHaveLength(1);
    expect(slot(0).value).toBe('Trap');
    expect(ticked(0)).toEqual(['opened', 'closed']);
  });

  it('saves nothing for an unchanged label', async () => {
    fire(slot(0));
    await tick();
    expect(writes).toHaveLength(0);
  });

  it('saves the whole list for a typed name, retiring the old per-event flag', async () => {
    await name(0, 'Creak');
    expect(lastWrite()).toEqual({
      'flags.slow-doors.macroList': [{ macro: 'Creak', events: ['opened', 'closed'] }],
      'flags.slow-doors.macros': null,
    });
  });

  it('saves a new entry when one is added', async () => {
    sec.querySelector('.sd-macro-add').click();
    await tick();
    expect(entries()).toHaveLength(2);
    expect(macroList()[1]).toEqual({ macro: '', events: [] });
  });

  it('saves a second macro with its own events, both on Opened', async () => {
    await name(0, 'Creak');
    await addTorchFlare();
    expect(macroList()).toEqual([
      { macro: 'Creak', events: ['opened', 'closed'] },
      { macro: 'Torch flare', events: ['opening', 'opened'] },
    ]);
  });

  it('gives no entry a name, so Update Wall leaves its boxes alone', async () => {
    await addTorchFlare();
    expect(sec.querySelectorAll('.sd-macro-entry [name]')).toHaveLength(0);
  });

  it('puts the list back when the window closes, on the screen and on the door', async () => {
    const before = structuredClone(flags.macroList);
    await name(0, 'Creak');
    await env.close(sheet);
    expect([flags.macroList, flags.macros]).toEqual([before, { opened: 'Macro.abc' }]);
    expect(slot(0).value).toBe('Trap');
  });

  it('removes an entry, and hides the \'no macros\' note while one is listed', async () => {
    await name(0, 'Creak');
    await addTorchFlare();
    entries()[0].querySelector('.sd-macro-remove').click();
    await tick();
    expect(macroList()).toEqual([{ macro: 'Torch flare', events: ['opening', 'opened'] }]);
    expect(sec.querySelector('.sd-macro-empty').hidden).toBe(true);
  });
});

describe('the door', () => {
  it('turns secret when Destroyed, remembering its old type, and the form\'s Door Type follows', async () => {
    const destroyed = sec.querySelector('.slow-door-destroyed-chk');
    destroyed.checked = true;
    fire(destroyed);
    await tick();
    expect(lastWrite()).toEqual({ door: 2, 'flags.slow-doors.destroyed': true, 'flags.slow-doors.doorTypeBefore': 1 });
    expect(app.querySelector('select[name="door"]').value).toBe('2');
  });

  it('keeps Door State in step while the window is open', () => {
    env.change(wallDoc, { ds: 1 });
    expect(app.querySelector('[name="ds"]').value).toBe('1');
  });

  it('loops: opens, waits, closes; unticked, back as it was', async () => {
    vi.useFakeTimers();
    const box = app.querySelector('.panel-footer-switch[data-panel-switch="loop"] input');
    box.checked = true;
    fire(box);
    await vi.advanceTimersByTimeAsync(1150);
    expect(writes.filter(([d]) => 'ds' in d).map(([d]) => d.ds).slice(0, 2)).toEqual([1, 0]);
    box.checked = false;
    fire(box);
    await vi.advanceTimersByTimeAsync(50);
    expect(wallDoc.ds).toBe(0);
  });
});
