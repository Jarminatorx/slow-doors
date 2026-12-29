// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DOOR_FAKES, fire, installWallWindow, mountWindow, tick } from '../support/wall-window.js';

const page = (door) => `<header class="window-header"><h1 class="window-title">Wall Configuration: w1</h1></header>
  <div class="window-content"><form><div data-application-part="body">
  <fieldset><legend>Wall Restrictions</legend><div class="form-group"><label>Sight</label><select name="sight"><option>1</option></select></div></fieldset>
  <fieldset><legend>Door Configuration</legend>
    <div class="form-group"><label>Door</label><select name="door"><option value="0" ${door ? '' : 'selected'}>None</option><option value="1" ${door ? 'selected' : ''}>Door</option></select></div>
  </fieldset>
  <fieldset><legend>Heights</legend>
    <div class="form-group"><label>Wall top</label><input name="flags.wall-profile.top" type="number" value="12"></div>
    <div class="form-group"><label>Wall bottom</label><input name="flags.wall-profile.bottom" type="number" value="0"></div>
  </fieldset>
  <fieldset><legend>Door Animation</legend>
    <div class="form-group"><label>Type</label><select name="animation.type"><option value="scifi" selected>s</option></select></div>
  </fieldset>
  <fieldset><legend>Levels</legend><div class="form-group"><label>Levels</label><select name="levels" multiple><option>a</option></select></div></fieldset>
  <fieldset><legend>Wall Coordinates</legend>
    <div class="form-group"><label>A</label><input type="number" name="c.0" value="0"><input type="number" name="c.1" value="0"></div>
  </fieldset>
  </div><footer data-application-part="footer"><button type="submit">Update Wall</button></footer></form></div>`;

const settings = {};
let env, kit, flags, wallDoc, writes, app, sheet, copied, pastes, selected;

const wallProfile = {
  active: true,
  api: {
    getWallBounds: ({ flags: { 'wall-profile': { top, bottom } } }) => ({ top: top ?? Infinity, bottom: bottom ?? -Infinity }),
    wallBoundsUpdate: (bottom, top) => ({
      'flags.wall-profile.bottom': Number.isFinite(bottom) ? bottom : null,
      'flags.wall-profile.top': Number.isFinite(top) ? top : null,
    }),
    wallConfigSection: (root) => root.querySelector('[name="flags.wall-profile.top"]')?.closest('fieldset') ?? null,
  },
};

const heights = () => app.querySelector('fieldset.sd-height');
const row = (k) => heights().querySelector(`[data-sd-height-row="${k}"]`);
const field = (k) => row(k).querySelector(`[name="sd-height-${k}"]`);
const box = (k) => row(k).querySelector('.sd-wbox');
const slider = (k) => row(k).querySelector('.sd-wslider');
const doorRows = () => [...heights().querySelectorAll('[data-sd-door]')];
const form = () => app.querySelector('[data-application-part="body"]');
const pinnedParts = (block) => [...block.children]
  .map((el) => (el.querySelector('.sd-name-block') ? 'Name' : el.querySelector('legend')?.textContent));
const enabledBox = () => app.querySelector('.slow-door-enabled-chk');

const render = async () => {
  env.draw(sheet);
  await tick();
};
const open = async (door) => {
  app = mountWindow(page(door));
  sheet = env.sheet(wallDoc, { element: app, title: 'Wall Configuration: w1' });
  foundry.applications.instances.clear();
  foundry.applications.instances.set('s', sheet);
  await render();
};
const reopen = () => {
  app.remove();
  return open(wallDoc.door > 0);
};
const typeIn = async (k, value) => {
  box(k).value = value;
  fire(box(k));
  await tick();
};
const drag = (k, position) => {
  slider(k).value = String(position);
  fire(slider(k), 'input');
};
const release = async (k) => {
  fire(slider(k));
  await tick();
};

beforeAll(async () => {
  window.innerWidth = 1200;
  window.innerHeight = 900;
  env = await installWallWindow({
    settings,
    modules: new Map([['wall-profile', wallProfile]]),
    scene: { grid: { units: 'ft', distance: 5 } },
    fakes: {
      ...DOOR_FAKES,
      autoDoorName: (doc, type = doc.animation.type) => `${type} door 01`,
      doorDisplayName: () => flags.name,
      copyDoorSettings: (doc) => (copied = { from: 'Sci-fi door 01', doc }),
      copiedDoorSettings: () => copied,
      pasteDoorSettings: async (docs) => { pastes.push(docs); return docs.length; },
      selectedDoors: () => selected,
    },
  });
  ({ kit } = await import('../../scripts/ui/panel.js'));
});

beforeEach(() => {
  for (const key of Object.keys(settings)) delete settings[key];
  Object.assign(settings, { compactWallConfig: true });
  flags = { enabled: true, lockout: false, name: null, doorTop: null, doorBottom: null, doorHeight: 8, bars: 0, barRatio: 0.5 };
  writes = [];
  wallDoc = env.wall({ door: 1, animation: { type: 'scifi', duration: 500 }, flags: { 'slow-doors': flags, 'wall-profile': { top: 12, bottom: 0 } } }, writes);
  copied = null;
  pastes = [];
  selected = [];
});

afterEach(() => {
  app.remove();
  document.querySelectorAll('.sd-field-menu').forEach((m) => m.remove());
  localStorage.clear();
  expect([...env.missing]).toEqual([]);
});

describe('a door\'s window', () => {
  beforeEach(async () => {
    await open(true);
    writes.length = 0;
  });

  it('puts Loop on the kit\'s footer switch', () => {
    expect(app.querySelector('.panel-footer-switch[data-panel-switch="loop"]')).not.toBeNull();
  });

  describe('pinned block', () => {
    it('comes first in the form as the kit\'s pinned block', () => {
      const pinned = app.querySelector('form').firstElementChild;
      expect(pinned.classList.contains('sd-pin-top')).toBe(true);
      expect(app.classList.contains('sd-pinned-top')).toBe(true);
    });

    it('holds Name, Wall Coordinates and Levels in that order', () => {
      expect(pinnedParts(app.querySelector('.sd-pin-top'))).toEqual(['Name', 'Wall Coordinates', 'Levels']);
    });

    it('keeps Foundry\'s own fields in the form', () => {
      const pinned = app.querySelector('.sd-pin-top');
      expect(pinned.querySelector('[name="c.0"]')).not.toBeNull();
      expect(pinned.querySelector('[name="levels"]')).not.toBeNull();
    });

    // 1.47.14: a redraw that keeps the form (a document update while the window
    // is open; Wall Profile's Live Wall Points) leaves the last render's
    // Coordinates / Levels in the pinned block.
    it('pins the fresh Coordinates and Levels once each on a redraw that keeps the form, dropping the stale ones', async () => {
      const fresh = document.createElement('div');
      fresh.innerHTML = page(true).replace('name="c.0" value="0"', 'name="c.0" value="77"');
      for (const el of [...form().children]) if (!el.classList.contains('sd-pin-top')) el.remove();
      form().append(...fresh.querySelector('[data-application-part="body"]').children);
      await render();
      const block = app.querySelector('.sd-pin-top');
      expect(pinnedParts(block)).toEqual(['Name', 'Wall Coordinates', 'Levels']);
      expect(app.querySelectorAll('[name="c.0"]')).toHaveLength(1);
      expect(app.querySelectorAll('[name="levels"]')).toHaveLength(1);
      expect(block.querySelector('[name="c.0"]').value).toBe('77');
      expect(app.querySelectorAll('.sd-name-block')).toHaveLength(1);
    });
  });

  describe('pinned block with Foundry 14\'s Wall Coordinates, a box with an id and no name', () => {
    const row = (value) => `<div class="form-group"><label for="W-1-coordinates">Wall Coordinates</label><div class="form-fields"><input id="W-1-coordinates" type="text" value="${value}" disabled></div></div>`;
    const redraw = async (value) => {
      const fresh = document.createElement('div');
      fresh.innerHTML = page(true).replace(/<fieldset><legend>Wall Coordinates[\s\S]*?<\/fieldset>/, row(value));
      for (const el of [...form().children]) if (!el.classList.contains('sd-pin-top')) el.remove();
      form().append(...fresh.querySelector('[data-application-part="body"]').children);
      await render();
    };

    it('holds the row once, and the fresh one after a redraw that keeps the form', async () => {
      app.querySelector('.sd-pin-top').remove();
      for (const value of ['one', 'two']) {
        await redraw(value);
        const block = app.querySelector('.sd-pin-top');
        expect([...block.children].map((el) => /Wall Coordinates/.test(el.textContent))).toEqual([false, true, false]);
        expect(app.querySelectorAll('#W-1-coordinates')).toHaveLength(1);
        expect(block.querySelector('#W-1-coordinates').value).toBe(value);
      }
    });

    // Monk's Wall Enhancement adds its pencil on each render, after the first row's box, before Slow Doors' turn.
    it('keeps one button another module adds to the row, however often the window redraws', async () => {
      app.querySelector('.sd-pin-top').remove();
      await redraw('zero');
      let clicks = 0;
      for (const value of ['one', 'two', 'three']) {
        const pencil = document.createElement('button');
        pencil.className = 'edit-wall-points';
        pencil.addEventListener('click', () => { clicks += 1; });
        app.querySelector('.sd-pin-top #W-1-coordinates').after(pencil);
        await redraw(value);
        expect(app.querySelectorAll('.edit-wall-points')).toHaveLength(1);
        expect(app.querySelector('#W-1-coordinates').nextElementSibling.className).toBe('edit-wall-points');
        expect(app.querySelector('#W-1-coordinates').value).toBe(value);
      }
      app.querySelector('.edit-wall-points').click();
      expect(clicks).toBe(1);
    });
  });

  describe('section order', () => {
    it('runs Door Configuration, Heights, Door Animation, Slow Doors', () => {
      const order = [...form().querySelectorAll('fieldset')].filter((el) => !el.closest('.sd-pin-top, [hidden], [data-panel-hide]')).map((f) => {
        if (f.classList.contains('slow-doors-config-fieldset')) return 'Slow Doors';
        if (f.classList.contains('sd-height')) return 'Ours';
        return f.querySelector('legend')?.textContent.trim();
      });
      const iDoor = order.indexOf('Door Configuration');
      expect(order.slice(iDoor, iDoor + 4)).toEqual(['Door Configuration', 'Ours', 'Door Animation', 'Slow Doors']);
    });

    it('hides Wall Profile\'s own section and keeps its boxes out of Update Wall', () => {
      const theirs = app.querySelector('input[name="flags.wall-profile.top"]').closest('fieldset');
      expect(theirs.closest('[data-panel-hide]')).not.toBeNull();
      for (const input of theirs.querySelectorAll('input')) expect(input.disabled).toBe(true);
    });

    it('keeps Name out of the Slow Doors section', () => {
      expect(app.querySelectorAll('.slow-doors-config-fieldset [name="flags.slow-doors.name"]')).toHaveLength(0);
    });
  });

  describe('Heights', () => {
    it('shows the wall\'s top and bottom', () => {
      expect(field('wallTop').value).toBe('12');
      expect(box('wallTop').value).toBe('12');
      expect(field('wallBottom').value).toBe('0');
    });

    it('hides the named field', () => {
      expect(field('wallTop').hidden).toBe(true);
    });

    it('shows Door Top\'s Auto value and rests its slider there', () => {
      expect(field('doorTop').value).toBe('');
      expect(box('doorTop').placeholder).toBe('8');
      expect(Number(slider('doorTop').value)).toBeCloseTo(kit.weightedOf(field('doorTop')).position(8), 9);
    });

    it('shows Door Bottom\'s Auto as the wall\'s bottom', () => {
      expect(box('doorBottom').placeholder).toBe('0');
    });

    it('shows live door rows on a Slow Doors door', () => {
      for (const r of doorRows()) {
        expect(r.hidden).toBe(false);
        expect(r.classList.contains('sd-na')).toBe(false);
      }
    });

    it('keeps the wall rows live with Wall Profile', () => {
      expect(row('wallTop').classList.contains('sd-na')).toBe(false);
      expect(row('wallBottom').classList.contains('sd-na')).toBe(false);
    });

    it('uses the kit\'s weighted sliders, not its linear ones', () => {
      expect(heights().querySelector('.sd-slider')).toBeNull();
    });

    it('reaches 200 ft on Wall Top\'s slider before ∞, with 20 ft halfway', () => {
      const wt = kit.weightedOf(field('wallTop'));
      expect(wt.valueAt(0.9999)).toBeGreaterThanOrEqual(199.5);
      expect(wt.valueAt(1)).toBeNull();
      expect(wt.valueAt(0.5)).toBe(20);
    });

    it('steps by 0.1 under 2 ft and by 0.5 under 20 ft (1.47.0)', () => {
      const wt = kit.weightedOf(field('wallTop'));
      expect(wt.valueAt(wt.position(0.33))).toBe(0.3);
      expect(wt.valueAt(wt.position(7.3))).toBe(7.5);
    });

    it('reaches below the floor on Wall Bottom, with 0 a fifth of the way along and -∞ at the far left', () => {
      const wb = kit.weightedOf(field('wallBottom'));
      expect(wb.valueAt(0.1)).toBeLessThan(-1);
      expect(wb.position(0)).toBeCloseTo(0.2, 9);
      expect(wb.valueAt(0)).toBeNull();
    });

    it('saves a drag of Wall Top once, at rest, through Wall Profile\'s api', async () => {
      drag('wallTop', 0.3);
      const dragged = Number(field('wallTop').value);
      expect(dragged).toBeGreaterThan(0);
      expect(dragged).toBeLessThan(12);
      expect(box('wallTop').value).toBe(String(dragged));
      drag('wallTop', 0.31);
      drag('wallTop', 0.32);
      await tick(5);
      expect(writes).toEqual([]);
      await release('wallTop');
      const top = Number(field('wallTop').value);
      expect(writes).toEqual([[{ 'flags.wall-profile.bottom': 0, 'flags.wall-profile.top': top }, expect.objectContaining({ render: false })]]);
    });

    it('keeps Door Top\'s Auto within a lowered wall', async () => {
      drag('wallTop', 0.3);
      await release('wallTop');
      expect(Number(box('doorTop').placeholder)).toBeLessThanOrEqual(Number(field('wallTop').value) + 1e-9);
    });

    it('saves no limit (null) at the far right end, shown as ∞', async () => {
      drag('wallTop', 1);
      await release('wallTop');
      expect(field('wallTop').value).toBe('');
      expect(box('wallTop').value).toBe('∞');
      expect(writes.at(-1)[0]['flags.wall-profile.top']).toBeNull();
    });

    it('takes a Wall Top typed in the box', async () => {
      await typeIn('wallTop', '10');
      expect(field('wallTop').value).toBe('10');
    });

    it('clamps a Door Top typed past the wall\'s top, retiring the old Door Height', async () => {
      await typeIn('wallTop', '10');
      writes.length = 0;
      await typeIn('doorTop', '14');
      expect(writes.at(-1)[0]).toEqual({ 'flags.slow-doors.doorTop': 10, 'flags.slow-doors.doorHeight': null });
      expect(field('doorTop').value).toBe('10');
      expect(box('doorTop').value).toBe('10');
    });

    it('brings the old Door Height back when the window closes', async () => {
      await typeIn('doorTop', '9');
      expect([flags.doorTop, flags.doorHeight]).toEqual([9, null]);
      await env.close(sheet);
      expect([flags.doorTop, flags.doorHeight]).toEqual([null, 8]);
    });

    it('keeps every other slider still while a wall height moves', async () => {
      await typeIn('doorTop', '9');
      await typeIn('doorBottom', '2');
      const places = () => ['wallBottom', 'doorTop', 'doorBottom'].map((k) => slider(k).value);
      const before = places();
      for (const top of ['5', '40', '12']) {
        await typeIn('wallTop', top);
        expect(places()).toEqual(before);
      }
    });

    it('puts one height at one place on Wall Top, Door Top and Door Bottom', () => {
      const places = ['wallTop', 'doorTop', 'doorBottom'].map((k) => kit.weightedOf(field(k)).position(6));
      expect(places[1]).toBeCloseTo(places[0], 1);
      expect(places[2]).toBeCloseTo(places[0], 1);
    });

    it('keeps a door height that a lowered wall limits, and says what applies', async () => {
      await typeIn('doorTop', '11');
      const note = () => row('doorTop').querySelector('.sd-limit');
      expect(note().hidden).toBe(true);
      writes.length = 0;
      await typeIn('wallTop', '6');
      expect([field('doorTop').value, box('doorTop').value, note().hidden, note().textContent]).toEqual(['11', '11', false, 'Limited to 6 ft']);
      expect(writes.flatMap(([data]) => Object.keys(data)).filter((path) => path.includes('door'))).toEqual([]);
      await typeIn('wallTop', '12');
      expect([box('doorTop').value, note().hidden, flags.doorTop]).toEqual(['11', true, 11]);
    });

    it('brings a Door Bottom dragged past the wall\'s top back to it on release', async () => {
      drag('doorBottom', 1);
      expect(row('doorBottom').querySelector('.sd-limit').hidden).toBe(false);
      await release('doorBottom');
      expect(field('doorBottom').value).toBe('12');
      expect(flags.doorBottom).toBe(12);
      expect(row('doorBottom').querySelector('.sd-limit').hidden).toBe(true);
    });

    it('holds a door height to the wall\'s exact top', async () => {
      await typeIn('wallTop', '10.3');
      await typeIn('doorTop', '14');
      expect(flags.doorTop).toBe(10.3);
    });

    it('holds a typed wall height at the other one, which keeps its number', async () => {
      await typeIn('wallBottom', '40');
      await tick(5);
      expect(wallDoc.flags['wall-profile']).toEqual({ top: 12, bottom: 12 });
      expect([box('wallBottom').value, box('wallTop').value]).toEqual(['12', '12']);
    });

    it('stops a dragged wall height at the other one, which keeps its number', async () => {
      drag('wallBottom', 0.6);
      expect([field('wallBottom').value, box('wallBottom').value]).toEqual(['12', '12']);
      drag('wallBottom', 0.3);
      const dragged = Number(field('wallBottom').value);
      await release('wallBottom');
      await tick(5);
      expect(dragged).toBeLessThan(12);
      expect(wallDoc.flags['wall-profile']).toEqual({ top: 12, bottom: dragged });
      expect(field('wallTop').value).toBe('12');
    });
  });

  describe('Enabled', () => {
    it('sits on the section\'s title (1.47.0)', () => {
      expect(enabledBox().closest('legend')).not.toBeNull();
      expect(enabledBox().closest('fieldset.slow-doors-config-fieldset')).not.toBeNull();
    });

    it('does not fold the section when clicked', () => {
      enabledBox().dispatchEvent(new Event('click', { bubbles: true }));
      expect(enabledBox().closest('fieldset').classList.contains('sd-collapsed')).toBe(false);
    });

    it('dims the door rows while Slow Doors is off', async () => {
      enabledBox().checked = false;
      fire(enabledBox());
      await tick();
      for (const r of doorRows()) expect(r.classList.contains('sd-na')).toBe(true);
    });
  });

  describe('right-click menu', () => {
    const menuOn = async (el) => {
      el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 10, clientY: 10 }));
      await tick();
      return document.querySelector('.sd-field-menu');
    };
    const button = (menu, text) => [...menu.querySelectorAll('button')].find((b) => b.textContent.includes(text));
    const legend = () => app.querySelector('.slow-doors-config-fieldset > legend');
    const copy = async () => {
      button(await menuOn(legend()), 'Copy this door\'s settings').click();
      await tick();
    };

    it('opens on the Slow Doors title, with nothing to paste yet', async () => {
      const menu = await menuOn(legend());
      expect(menu).not.toBeNull();
      expect(button(menu, 'Paste settings (nothing copied yet)').disabled).toBe(true);
    });

    it('copies this door\'s settings', async () => {
      await copy();
      expect(copied?.doc).toBe(wallDoc);
    });

    it('cannot paste to selected doors with none selected', async () => {
      await copy();
      expect(button(await menuOn(legend()), 'Paste to selected doors (0)').disabled).toBe(true);
    });

    it('pastes onto this door and redraws the window to show it', async () => {
      await copy();
      button(await menuOn(legend()), 'Paste settings from Sci-fi door 01').click();
      await tick();
      expect(pastes.pop()).toEqual([wallDoc]);
      expect(sheet.renders).toBe(1);
    });

    it('pastes onto the selected doors', async () => {
      await copy();
      selected = [{ id: 'x' }, { id: 'y' }];
      button(await menuOn(legend()), 'Paste to selected doors (2)').click();
      await tick();
      expect(pastes.pop()).toHaveLength(2);
    });

    it('gives a field its own menu to copy one value', async () => {
      const bars = app.querySelector('.slow-doors-config-fieldset [name="flags.slow-doors.bars"]');
      expect(button(await menuOn(bars.closest('.sd-row')), 'Copy value')).toBeDefined();
    });
  });
});

describe('a plain wall\'s window', () => {
  const nameBox = () => app.querySelector('[name="flags.slow-doors.name"]');

  beforeEach(() => {
    wallDoc.door = 0;
    flags.enabled = false;
    return open(false);
  });

  it('pins Name at the top, with its placeholder', () => {
    expect(nameBox().closest('.sd-pin-top')).not.toBeNull();
    expect(nameBox().placeholder).toBe(env.localize('SLOWDOORS.WallConfig.NamePlaceholder'));
  });

  it('gives a plain wall no automatic name', () => {
    expect(writes).toHaveLength(0);
  });

  it('saves a typed name, trimmed, without re-rendering', async () => {
    nameBox().value = ' North Wall ';
    fire(nameBox());
    await tick();
    expect(writes.at(-1)).toEqual([{ 'flags.slow-doors.name': 'North Wall' }, expect.objectContaining({ render: false })]);
  });

  it('shows its name in the window title', () => {
    env.change(wallDoc, { flags: { 'slow-doors': { name: 'North Wall' } } });
    expect(app.querySelector('.window-title').textContent).toBe('Wall Configuration: North Wall');
  });

  it('saves a cleared name as no name', async () => {
    env.change(wallDoc, { flags: { 'slow-doors': { name: 'North Wall' } } });
    nameBox().value = '';
    fire(nameBox());
    await tick();
    expect(writes.at(-1)[0]).toEqual({ 'flags.slow-doors.name': null });
  });

  it('shows no door rows', () => {
    for (const r of doorRows()) expect(r.hidden).toBe(true);
  });

  it('pins nothing and puts Name first when not compact', async () => {
    settings.compactWallConfig = false;
    await render();
    expect(app.querySelector('.sd-pin-top')).toBeNull();
    expect(form().firstElementChild.firstElementChild.classList.contains('sd-name-block')).toBe(true);
  });

  // 1.47.3: a door never ticked shows the world's "Slow Doors for Every Door".
  describe('a door never ticked', () => {
    beforeEach(() => {
      delete flags.enabled;
      settings.allDoors = true;
      return reopen();
    });

    it('shows ticked while Every Door is on, so saving does not turn it off', () => {
      expect(enabledBox().checked).toBe(true);
    });

    it('is not dimmed while the tick shows on (1.47.5)', () => {
      expect(app.querySelector('.slow-doors-config-fieldset').classList.contains('sd-off')).toBe(false);
    });

    it('comes on as if ticked when a door type is picked, without writing the tick', async () => {
      const door = app.querySelector('select[name="door"]');
      const type = app.querySelector('select[name="animation.type"]');
      const none = document.createElement('option');
      none.value = '';
      type.prepend(none);
      const swing = document.createElement('option');
      swing.value = 'swing';
      type.append(swing);
      env.change(wallDoc, { animation: { type: null } });
      type.value = '';
      door.value = '1';
      writes.length = 0;
      fire(door);
      await tick();
      expect(writes).toHaveLength(1);
      expect(writes[0][0]['animation.type']).toBe('swing');
      expect(writes[0][0]).not.toHaveProperty(['flags.slow-doors.enabled']);
      expect(type.value).toBe('swing');
    });

    it('shows unticked while Every Door is off', async () => {
      settings.allDoors = false;
      await reopen();
      expect(enabledBox().checked).toBe(false);
    });

    it('lets its own tick win', async () => {
      settings.allDoors = false;
      flags.enabled = true;
      await reopen();
      expect(enabledBox().checked).toBe(true);
    });
  });
});

describe("in Foundry's Wall Palette", () => {
  const stored = (name) => app.querySelector(`[name="${name}"]`);
  let changed;
  const openPalette = async (dirty = new Set()) => {
    app.remove();
    app = mountWindow(page(true));
    changed = [];
    app.addEventListener('change', (ev) => changed.push(ev.target.name));
    sheet = Object.assign(env.sheet(wallDoc, { element: app, title: 'Wall Palette' }), { isSelect: true, _dirtyFields: dirty });
    foundry.applications.instances.set('s', sheet);
    await render();
  };
  it("passes each height on to the field the palette saves", async () => {
    await open(true);
    await openPalette();
    await typeIn('wallTop', '9');
    await typeIn('doorTop', '6');
    expect(stored('flags.wall-profile.top')).toMatchObject({ value: '9', disabled: false });
    expect(stored('flags.slow-doors.doorTop')).toMatchObject({ value: '6', disabled: false, hidden: true });
    expect(changed).toEqual(expect.arrayContaining(['flags.wall-profile.top', 'flags.slow-doors.doorTop']));
  });
  it("shows the heights of the walls selected next, and keeps an edit not yet applied", async () => {
    await open(true);
    const dirty = new Set();
    await openPalette(dirty);
    const other = env.wall({ id: 'w2', door: 1, flags: { 'wall-profile': { top: 30, bottom: 2 } } });
    sheet.document = other;
    await render();
    expect([field('wallTop').value, field('wallBottom').value]).toEqual(['30', '2']);
    await typeIn('wallTop', '20');
    dirty.add('flags.wall-profile.top');
    await render();
    expect([field('wallTop').value, stored('flags.wall-profile.top').value]).toEqual(['20', '20']);
    stored('flags.wall-profile.top').disabled = true;
    app.querySelector('form').addEventListener('submit', (ev) => ev.preventDefault());
    app.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    expect([stored('flags.wall-profile.top').disabled, stored('flags.wall-profile.bottom').disabled]).toEqual([false, true]);
  });
});
