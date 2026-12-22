// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DOOR_EVENTS, FLAG_SCHEMA } from '../../scripts/core/flag-schema.js';
import { DOOR_FAKES, fire, installWallWindow, lang, mountWindow, tick, wallProfile } from '../support/wall-window.js';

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
  env = await installWallWindow({ settings, fakes: DOOR_FAKES });
});

beforeEach(async () => {
  for (const key of Object.keys(settings)) delete settings[key];
  Object.assign(settings, { liveWallConfig: true, compactWallConfig: true });
  flags = defaultFlags();
  writes = [];
  const wallDoc = {
    door: 1, ds: 0, animation: { type: 'ascend', duration: 500 }, parent: { grid: { units: 'ft' } },
    getFlag: (_, key) => flags[key],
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

  it('compacts Slow Doors\' rows of Game Settings, and no other module\'s', () => {
    const page = document.createElement('div');
    page.innerHTML = ['slow-doors.debug', 'other.debug'].map((name) => `<div class="form-group"><label>Row</label><input name="${name}"><p class="hint">First. Second.</p></div>`).join('');
    env.hooks.renderSettingsConfig({}, page);
    expect([...page.children].map((row) => row.classList.contains('sd-setting'))).toEqual([true, false]);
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

describe('limits from the flag schema', () => {
  const SLIDERS = ['revealDistance', 'bars', 'barRandomness', 'blastRadius', 'fragmentRandomness', 'wings', 'airlockArc',
    'proximityDistance', 'echo', 'closingEcho'];
  const PERCENTS = ['pieceScale', 'overheadOpacity', 'barRatio', 'fragmentDensity', 'fragmentLift'];
  const SEEDS = ['barSeed', 'fragmentSeed'];
  const linked = (key) => sec.querySelector(`input[type="range"][data-sd-for="flags.slow-doors.${key}"]`);
  const shownRange = (key) => JSON.parse(F(key).closest('[data-sd-weighted]').dataset.sdWeighted);

  it('gives every number flag but the retired doorHeight a control', () => {
    const numbers = Object.keys(FLAG_SCHEMA).filter((key) => FLAG_SCHEMA[key].kind === 'number');
    expect([...SLIDERS, ...PERCENTS, ...SEEDS, 'doorHeight'].sort()).toEqual(numbers.sort());
    for (const key of [...SLIDERS, ...PERCENTS, ...SEEDS]) expect(F(key), key).not.toBeNull();
  });

  it.each(SLIDERS)('runs the %s slider between the schema\'s limits', (key) => {
    const { min, max, round } = FLAG_SCHEMA[key];
    expect([Number(linked(key).min), Number(linked(key).max)]).toEqual([min, max]);
    if (round) expect(linked(key).step).toBe('1');
  });

  it.each(PERCENTS)('runs the %s slider between the schema\'s limits, as percentages', (key) => {
    const { min, max } = FLAG_SCHEMA[key];
    const shown = shownRange(key);
    expect([shown.min, shown.max, shown.scale]).toEqual([Math.round(min * 100), Math.round(max * 100), 100]);
  });

  // The reader takes any whole number as a seed, so the box has a floor and no ceiling.
  it.each(SEEDS)('keeps the %s box at or above the schema\'s minimum, with no maximum', (key) => {
    expect(FLAG_SCHEMA[key].max).toBeUndefined();
    expect(F(key).dataset.sdMin).toBe(String(FLAG_SCHEMA[key].min));
    expect(F(key).dataset.sdMax).toBeUndefined();
    expect(F(key).dataset.sdStep).toBe('1');
  });

  it('keeps each slider\'s own step', () => {
    const steps = Object.fromEntries(SLIDERS.map((key) => [key, Number(linked(key).step)]));
    expect(steps).toEqual({ revealDistance: 5, bars: 1, barRandomness: 0.05, blastRadius: 1, fragmentRandomness: 0.05,
      wings: 1, airlockArc: 5, proximityDistance: 1, echo: 1, closingEcho: 1 });
    for (const key of PERCENTS) expect(shownRange(key).step, key).toBe(5);
  });

  it.each(['overheadOpacity', 'fragmentDensity'])('shows the schema\'s default as the placeholder of %s', (key) => {
    expect(boxOf(key).placeholder).toBe(String(FLAG_SCHEMA[key].default * 100));
  });

  it('gives the other percentages no placeholder', () => {
    for (const key of ['barRatio', 'fragmentLift']) expect(boxOf(key).placeholder, key).toBe('');
  });

  it.each(['graphic', 'spray'])('offers the schema\'s options for %s, after the default', (key) => {
    expect([...F(key).options].map((o) => o.value)).toEqual(['', ...FLAG_SCHEMA[key].options]);
  });

  it('offers every door event to a macro', async () => {
    sec.querySelector('.sd-macro-add').click();
    await tick();
    const events = [...sec.querySelectorAll('.sd-macro-entry:last-child .sd-macro-event')].map((b) => b.dataset.event);
    expect(events).toEqual(DOOR_EVENTS);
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

  it('ticks solid bars', () => {
    expect(F('barsSolid').checked).toBe(true);
  });

  it('ticks Walk Through as the type\'s default: off for Ascend, on for Curtains', async () => {
    expect(F('passThrough').checked).toBe(false);
    sheet.document.animation.type = 'curtains';
    await render();
    expect(F('passThrough').checked).toBe(true);
  });

  it('keeps a stored Walk Through over the type\'s default', async () => {
    flags.passThrough = true;
    await render();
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

describe('the door types each row applies to', () => {
  const typesOf = (el) => el.closest('[data-sd-types]').dataset.sdTypes.split(',').sort();
  const list = (text) => text.split(',').sort();
  const ALL_BUT_BLAST = 'swing,swivel,slide,ascend,descend,curtains,louvres,iris,garage,scifi,revolving,airlock';
  const ECHOING = 'swing,swivel,slide,ascend,descend,curtains,louvres,iris,garage,scifi,airlock';

  it.each([
    ['revealDistance', 'ascend,descend,garage,iris'],
    ['pieceScale', 'iris,scifi'],
    ['ceiling', 'airlock,revolving'],
    ['ceilingHolds', 'airlock,revolving'],
    ['roofImage', 'airlock,revolving'],
    ['roofOverhead', 'airlock,revolving'],
    ['overheadOpacity', 'airlock,revolving,iris,garage,scifi,blast'],
    ['fragmentRing', 'scifi'],
    ['ringRoof', 'scifi'],
    ['passThrough', ALL_BUT_BLAST],
    ['echo', ECHOING],
    ['closingEcho', ECHOING],
  ])('the %s row', (key, types) => {
    expect(typesOf(F(key))).toEqual(list(types));
  });

  it.each([
    ['sd:bars', 'swing,swivel,slide,ascend,descend,curtains,louvres,iris,garage,blast,scifi'],
    ['sd:fragments', 'blast,scifi'],
    ['sd:revolving', 'revolving'],
    ['sd:airlock', 'airlock'],
  ])('the %s group', (key, types) => {
    expect(list(group(key).dataset.sdTypes)).toEqual(list(types));
  });

  it('marks no other row or group', () => {
    expect(sec.querySelectorAll('[data-sd-types]').length).toBe(16);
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
    const { max } = FLAG_SCHEMA.bars;
    F('bars').value = String(max + 79);
    fire(F('bars'));
    await tick();
    expect(F('bars').value).toBe(String(max));
    expect(writes).toHaveLength(1);
    expect(lastWrite()).toEqual({ 'flags.slow-doors.bars': max });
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
