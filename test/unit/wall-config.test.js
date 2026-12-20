// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DOOR_DEPS, fire, installWallWindow, lang, mountWindow, tick, wallProfile } from '../support/wall-window.js';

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

const defaultFlags = () => ({
  enabled: true, lockout: false, destroyed: false, graphic: null, revealDistance: 10, bars: 3, barRatio: 0.35,
  blastRadius: 2, spray: null, barRandomness: 0.25, barSeed: 42, fragmentRandomness: 0.5, fragmentSeed: 7,
  proximityDistance: 5, macros: {}, passThrough: null, echo: null, closingEcho: 0, doorHeight: null,
  barsSolid: true, fragmentsSolid: false, wings: 4,
});

const settings = {};
let env, flags, writes, app, sheet, sec;

const F = (key) => sec.querySelector(`[name="flags.slow-doors.${key}"]`);
const boxOf = (key) => F(key).closest('.sd-wslide').querySelector('.sd-wbox');
const sliderOf = (key) => F(key).closest('.sd-wslide').querySelector('.sd-wslider');
const rowOf = (key) => F(key).closest('.sd-row');
const group = (key) => sec.querySelector(`[data-sd-key="${key}"]`);
const strengthRow = () => app.querySelector('[name="animation.strength"]').closest('.form-group');
const render = async () => {
  env.hooks.renderWallConfig(sheet, app);
  await tick();
  sec = app.querySelector('.slow-doors-config-fieldset');
};
const typeIn = async (key, value) => {
  boxOf(key).value = value;
  fire(boxOf(key));
  await tick();
};
const lastWrite = () => writes.pop()[0];

beforeAll(async () => {
  env = await installWallWindow({ settings, deps: { ...DOOR_DEPS, doorFlags: () => flags } });
});

beforeEach(async () => {
  for (const key of Object.keys(settings)) delete settings[key];
  Object.assign(settings, { liveWallConfig: true, compactWallConfig: true });
  flags = defaultFlags();
  writes = [];
  const wallDoc = {
    door: 1, ds: 0, animation: { type: 'ascend', duration: 500 }, parent: { grid: { units: 'ft' } },
    update: async (d, o) => { writes.push([d, o]); },
  };
  app = mountWindow(PAGE);
  sheet = { document: wallDoc, element: app, setPosition() {} };
  await render();
});

afterEach(() => {
  app.remove();
  localStorage.clear();
  game.modules.clear();
  game.modules.set('wall-profile', wallProfile);
  expect([...env.missing]).toEqual([]);
});

describe('installing', () => {
  it('injects the kit styles with the sd prefix', () => {
    expect(document.getElementById('kit-styles-sd')).not.toBeNull();
  });

  it('compacts Game Settings (kit.settings.compact)', () => {
    expect(env.hooks.renderSettingsConfig).toBeTypeOf('function');
  });

  it.each(['GlobalDisable', 'AllDoors', 'Quality', 'Debug', 'CompactWallConfig', 'LiveWallConfig'])(
    'gives the %s setting a short description',
    (key) => {
      expect(lang.SLOWDOORS.Settings[key].Short).toBeTruthy();
    },
  );
});

describe('the Slow Doors section', () => {
  it('sits right after Door Animation', () => {
    expect(sec).not.toBeNull();
    expect(sec.previousElementSibling.querySelector('legend').textContent).toContain('Door Animation');
  });

  it('compacts the window', () => {
    expect(app.classList.contains('sd-compact')).toBe(true);
  });

  it('collapses from its legend and from every sub-group head (Airlock 1.32; no See-through group since 1.47.32)', () => {
    expect(sec.querySelector(':scope > legend .sd-chev')).not.toBeNull();
    expect(sec.querySelectorAll('.sd-sub > .sd-sub-head .sd-chev')).toHaveLength(7);
  });

  it('puts the Loop switch beside Update Wall', () => {
    expect(app.querySelector('.sd-footer-row .sd-footer-switch[data-sd-switch="loop"]')).not.toBeNull();
  });

  it('keeps its fields out of the sheet\'s own submit', () => {
    for (const el of sec.querySelectorAll('input,select')) expect(el.getAttribute('form')).toBe('sd-detached');
    const submitted = [...app.querySelector('form').elements].filter((e) => e.name && e.closest('.sd-section'));
    expect(submitted).toEqual([]);
  });

  it('puts the kit\'s legend box on the title, keeping its old class and name (kit 1.5, 1.47.19)', () => {
    const box = sec.querySelector(':scope > legend > .sd-legend-toggle');
    expect(box).not.toBeNull();
    expect(box.classList.contains('slow-door-enabled-chk')).toBe(true);
    expect(box.name).toBe('flags.slow-doors.enabled');
  });

  it('names the Fragments types in the kit\'s sub-note', () => {
    expect(group('sd:fragments').querySelector(':scope > .sd-sub-head > .sd-sub-note')?.textContent).toBeTruthy();
  });

  it('turns a core hint into a (?) tooltip', () => {
    expect(app.querySelector('.form-group > label .sd-help[data-tooltip]')).not.toBeNull();
  });
});

describe('fields shown', () => {
  it('keeps the bar ratio as a share in the field (kit 1.5\'s scale) and shows it in %', () => {
    expect(F('barRatio').value).toBe('0.35');
    expect(boxOf('barRatio').value).toBe('35');
  });

  it('has no single Door Height row (1.44: Door Top / Bottom under Heights)', () => {
    expect(F('doorHeight')).toBeNull();
  });

  it('shows a blank Piece Scale as Auto with the slider at 100%', () => {
    expect(F('pieceScale').value).toBe('');
    expect(boxOf('pieceScale').placeholder).toBe('Auto');
    expect(sliderOf('pieceScale').value).toBe(String((100 - 10) / (400 - 10)));
  });

  it('has Height Scatter and Ceiling rows', () => {
    expect(F('fragmentLift')).not.toBeNull();
    expect(F('ceiling')).not.toBeNull();
  });

  it('shows the walk-through echo default for a door that is not curtains', () => {
    expect(F('echo').placeholder).toBe('0');
  });

  it('shows Closing Echo 0 as Off', () => {
    expect(F('closingEcho').closest('.sd-slide').querySelector('.sd-unit').textContent).toBe('Off');
  });

  it('ticks solid bars, and walk through as the type\'s default', () => {
    expect(F('barsSolid').checked).toBe(true);
    expect(F('passThrough').checked).toBe(true);
  });

  it('has no See-through, See-through Parts, Tint, Strength or Frost rows, and no See-through group (1.47.32)', () => {
    for (const key of ['glass', 'glassBars', 'glassColor', 'glassStrength', 'glassFrost']) expect(F(key)).toBeNull();
    expect(group('sd:glass')).toBeNull();
  });

  it('shows no See-through group with a Wall Murals mural on the door either (Murals decides)', async () => {
    game.modules.set('penumbra-wall-murals', { active: true, api: { tintsLight: () => true } });
    await render();
    expect(app.querySelector('.sd-sub[data-sd-key="sd:glass"]')).toBeNull();
  });

  it('has no Solid fragments row (1.47.35)', () => {
    expect(F('fragmentsSolid')).toBeNull();
  });

  it('has no Bars Image row or Bars from Image tick, even with the old setting on (1.47.28: Wall Murals\' now)', async () => {
    settings.imageBars = true;
    await render();
    expect(app.querySelector('[name="flags.slow-doors.barsImage"]')).toBeNull();
    expect(app.querySelector('[name="flags.slow-doors.imageBars"]')).toBeNull();
  });
});

describe('relevance on an Ascend door', () => {
  it('keeps Reveal Distance live', () => {
    expect(rowOf('revealDistance').classList.contains('sd-na')).toBe(false);
  });

  it('dims Piece Scale and the Fragments and Revolving groups', () => {
    expect(rowOf('pieceScale').classList.contains('sd-na')).toBe(true);
    expect(group('sd:fragments').classList.contains('sd-na')).toBe(true);
    expect(group('sd:revolving').classList.contains('sd-na')).toBe(true);
  });

  it('keeps the kit\'s slider attribute apart from the dimming class', () => {
    const dimmed = [...sec.querySelectorAll('.sd-slider, .sd-wslider')].filter((s) => s.classList.contains('sd-na'));
    expect(dimmed).toEqual([]);
  });

  it('keeps core Strength live', () => {
    expect(strengthRow().classList.contains('sd-na')).toBe(false);
  });
});

describe('Animation Type changes', () => {
  const pickType = async (type) => {
    const select = app.querySelector('[name="animation.type"]');
    select.value = type;
    fire(select);
    await tick();
  };

  it('moves relevance to a Blast door, core Strength included', async () => {
    await pickType('blast');
    expect(group('sd:fragments').classList.contains('sd-na')).toBe(false);
    expect(rowOf('revealDistance').classList.contains('sd-na')).toBe(true);
    expect(strengthRow().classList.contains('sd-na')).toBe(true);
  });

  it('follows with the curtains echo default', async () => {
    await pickType('curtains');
    expect(F('echo').placeholder).toBe('1');
  });
});

describe('sliders', () => {
  const drag = (percent) => {
    sliderOf('barRatio').value = String((percent - 5) / (95 - 5));
    fire(sliderOf('barRatio'), 'input');
  };

  it('moves only the box while dragging, and writes the share once on release', async () => {
    drag(50);
    expect(boxOf('barRatio').value).toBe('50');
    expect(F('barRatio').value).toBe('0.5');
    expect(writes).toHaveLength(0);
    fire(sliderOf('barRatio'));
    await tick();
    expect(writes.pop()).toEqual([{ 'flags.slow-doors.barRatio': 0.5 }, { render: false }]);
  });

  // 1.47.39: while dragging, the value is saved as it goes (at most every 120 ms).
  it('saves a dragged slider before release, at most every 120 ms, then the latest value', async () => {
    drag(75);
    await tick();
    expect(writes).toHaveLength(1);
    expect(writes.pop()).toEqual([{ 'flags.slow-doors.barRatio': 0.75 }, { render: false }]);
    drag(60);
    await tick();
    expect(writes).toHaveLength(0);
    await tick(140);
    expect(writes.pop()?.[0]).toEqual({ 'flags.slow-doors.barRatio': 0.6 });
  });
});

describe('writes', () => {
  it('clamps a number typed out of range, in one write', async () => {
    F('bars').value = '99';
    fire(F('bars'));
    await tick();
    expect(F('bars').value).toBe('12');
    expect(writes).toHaveLength(1);
    expect(lastWrite()).toEqual({ 'flags.slow-doors.bars': 12 });
  });

  it('saves Piece Scale as a share of the percentage typed', async () => {
    await typeIn('pieceScale', '250');
    expect(lastWrite()).toEqual({ 'flags.slow-doors.pieceScale': 2.5 });
  });

  it('saves a cleared Piece Scale as Auto (null)', async () => {
    await typeIn('pieceScale', '250');
    await typeIn('pieceScale', '');
    expect(lastWrite()).toEqual({ 'flags.slow-doors.pieceScale': null });
  });

  it('keeps Piece Scale within 10-400 %', async () => {
    await typeIn('pieceScale', '900');
    expect(lastWrite()).toEqual({ 'flags.slow-doors.pieceScale': 4 });
    expect(boxOf('pieceScale').value).toBe('400');
  });

  it('saves Height Scatter as a share', async () => {
    await typeIn('fragmentLift', '150');
    expect(lastWrite()).toEqual({ 'flags.slow-doors.fragmentLift': 1.5 });
  });

  it('shows Overhead Opacity in % and saves a share', async () => {
    await typeIn('overheadOpacity', '60');
    expect(lastWrite()).toEqual({ 'flags.slow-doors.overheadOpacity': 0.6 });
  });

  it('saves Ceiling as a boolean', async () => {
    F('ceiling').checked = true;
    fire(F('ceiling'));
    await tick();
    expect(lastWrite()).toEqual({ 'flags.slow-doors.ceiling': true });
  });

  it('drops Closing Echo\'s Off above 0', async () => {
    F('closingEcho').value = '2';
    fire(F('closingEcho'), 'input');
    fire(F('closingEcho'));
    await tick();
    expect(F('closingEcho').closest('.sd-slide').querySelector('.sd-unit').textContent).toBe('');
    expect(lastWrite()).toEqual({ 'flags.slow-doors.closingEcho': 2 });
  });

  it('saves a blank select as null and a checkbox as a boolean', async () => {
    F('graphic').value = 'tile';
    fire(F('graphic'));
    F('graphic').value = '';
    fire(F('graphic'));
    F('fragmentRing').checked = true;
    fire(F('fragmentRing'));
    await tick();
    expect(writes.map((w) => w[0])).toEqual([
      { 'flags.slow-doors.graphic': 'tile' },
      { 'flags.slow-doors.graphic': null },
      { 'flags.slow-doors.fragmentRing': true },
    ]);
  });

  it('saves a file picker as trimmed text', async () => {
    const pick = app.querySelector('file-picker[name="flags.slow-doors.roofImage"]');
    expect(pick).not.toBeNull();
    pick.value = ' my/roof.webp ';
    fire(pick);
    await tick();
    expect(lastWrite()).toEqual({ 'flags.slow-doors.roofImage': 'my/roof.webp' });
  });

  it('dims the section when Enabled goes off, and fills in the door image when it comes back on', async () => {
    F('enabled').checked = false;
    fire(F('enabled'));
    await tick();
    expect(sec.classList.contains('sd-off')).toBe(true);
    expect(lastWrite()).toEqual({ 'flags.slow-doors.enabled': false });
    F('enabled').checked = true;
    fire(F('enabled'));
    await tick();
    expect(lastWrite()).toEqual({
      'flags.slow-doors.enabled': true,
      'animation.texture': 'modules/slow-doors/assets/door.webp',
    });
  });

  it.each(['barSeed', 'fragmentSeed'])('rerolls %s to a whole number from 1 to 9999', async (key) => {
    sec.querySelector(`.sd-reroll[data-sd-seed="${key}"]`).click();
    await tick();
    const seed = lastWrite()[`flags.slow-doors.${key}`];
    expect(Number.isInteger(seed)).toBe(true);
    expect(seed).toBeGreaterThanOrEqual(1);
    expect(seed).toBeLessThanOrEqual(9999);
  });
});

describe('the rest of the window', () => {
  it('remembers a collapsed sub-group under its old key', () => {
    group('sd:bars').querySelector('.sd-sub-head').click();
    expect(group('sd:bars').classList.contains('sd-collapsed')).toBe(true);
    expect(JSON.parse(localStorage.getItem('slow-doors.wallConfig.collapsed'))['sd:bars']).toBe(true);
  });

  it('warns about a long lockout', async () => {
    F('lockout').checked = true;
    app.querySelector('[name="animation.duration"]').value = '15000';
    fire(F('lockout'));
    await tick();
    expect(sec.querySelector('.sd-warning').hidden).toBe(false);
  });

  describe('door type None', () => {
    beforeEach(() => {
      const door = app.querySelector('select[name="door"]');
      door.value = '0';
      fire(door);
    });

    it('hides the section and the Loop switch', () => {
      expect(sec.hidden).toBe(true);
      expect(app.querySelector('.sd-footer-switch[data-sd-switch="loop"]').hidden).toBe(true);
    });

    it('does not stack sections on a re-render', async () => {
      await render();
      expect(app.querySelectorAll('.slow-doors-config-fieldset')).toHaveLength(1);
      expect(app.querySelectorAll('.sd-name-block')).toHaveLength(1);
      expect(app.querySelectorAll('fieldset.sd-height')).toHaveLength(1);
      expect(app.querySelectorAll('.sd-footer-switch')).toHaveLength(1);
    });

    it('keeps Heights for a plain wall, without door rows, its wall rows live', async () => {
      await render();
      const heights = app.querySelector('fieldset.sd-height');
      expect(heights.hidden).toBe(false);
      for (const row of heights.querySelectorAll('[data-sd-door]')) expect(row.hidden).toBe(true);
      for (const key of ['wallTop', 'wallBottom']) {
        expect(heights.querySelector(`[data-sd-height-row="${key}"]`).classList.contains('sd-na')).toBe(false);
      }
    });
  });
});
