// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { installEntry, makeWall, registeredSettings, resetWorld, run, settle, windowOf, windowSettings } from '../support/window-recorder.js';

// The kit numbers its fields in one run across windows, so a number says only how many tests came before.
expect.addSnapshotSerializer({
  test: (value) => typeof value === 'string' && /sd-(field|hint)-\d/.test(value),
  serialize: (value, config, indentation, depth, refs, printer) => printer(value.replace(/(sd-(?:field|hint))-\d+/g, '$1-n'), config, indentation, depth, refs),
});

const TYPES = ['swing', 'swivel', 'slide', 'ascend', 'descend', 'curtains', 'iris', 'louvres', 'garage', 'blast', 'scifi', 'revolving', 'airlock'];
const PLAIN = { door: 0, type: '' };
const NAMED = { name: 'Vault' };
const EVERY_FLAG = {
  enabled: true, lockout: false, name: 'Vault', graphic: 'slice', revealDistance: 25, pieceScale: 1.5, overheadOpacity: 0.6,
  doorBottom: 1, doorTop: 7, bars: 5, barRatio: 0.4, barRandomness: 0.3, barSeed: 12, barsSolid: false, blastRadius: 4, spray: 'omni', destroyed: true,
  doorTypeBefore: 1, fragmentRandomness: 0.7, fragmentSeed: 9, fragmentDensity: 0.8, fragmentLift: 0.2, fragmentRing: true, ringRoof: true,
  ceiling: true, ceilingHolds: true, roofImage: 'roof.webp', roofOverhead: true, wings: 5, airlockArc: 250, airlockFlip: true, proximity: true,
  proximityDistance: 9, passThrough: true, echo: 3, closingEcho: 2, macroList: [{ macro: 'Macro.trap', events: ['opened'] }, { macro: 'Creak', events: [] }]
};

let page;
const open = async (wall) => {
  page = windowOf(makeWall({ flags: NAMED, bounds: { bottom: 0, top: 12 }, ...wall }));
  await page.open();
  return page;
};

beforeAll(installEntry);
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance', 'Date'] });
  resetWorld();
});
afterEach(() => {
  page?.app.element?.remove();
  document.querySelectorAll('.sd-field-menu').forEach((el) => el.remove());
  page = null;
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const OUTLINED = 'fieldset, footer, .sd-pin-top, .sd-name-block, .form-group, .sd-row, .sd-sub';
const depth = (el) => (el.parentElement?.closest(OUTLINED) ? 1 + depth(el.parentElement.closest(OUTLINED)) : 0);
const titleOf = (el) => (el.querySelector('legend, label, .sd-label, .sd-sub-head')?.textContent.trim().replace(/\s+/g, ' ') ?? '');
// Where each row stands and whether it shows, once the layout pass has run.
const outline = () => page.all(OUTLINED)
  .map((el) => `${'  '.repeat(depth(el))}${el.className || el.tagName} "${titleOf(el)}"${el.hidden || el.matches('[data-panel-hide]') ? ' hidden' : ''}`);
const shown = () => Object.fromEntries(page.all('[name]').map((el) => [el.getAttribute('name'),
  { value: el.type === 'checkbox' ? el.checked : el.value ?? el.getAttribute('value'), placeholder: el.placeholder, disabled: el.disabled }]));
const dimmed = () => page.all('.sd-na').map(titleOf);
const unused = () => page.all('.slow-doors-config-fieldset [hidden]:is(.sd-row, .sd-sub), [data-panel-hide]').map(titleOf);

const walls = [...TYPES.map((type) => [type, { type }]), ['a plain wall', PLAIN]];

describe.each(walls)('the window of %s', (name, wall) => {
  it('builds the same parts and lays them out the same', async () => {
    await open(wall);
    expect({ built: page.built, outline: outline(), shown: shown(), classes: page.app.element.className, writes: page.writes }).toMatchSnapshot();
  });

  it('writes the same update from every control', async () => {
    await open(wall);
    const record = {};
    for (const el of page.all('.sd-section [name]')) {
      const value = el.type === 'checkbox' ? !el.checked : el.tagName === 'SELECT' ? el.options[el.options.length - 1].value : el.tagName === 'FILE-PICKER' ? 'new.webp' : '3';
      record[el.getAttribute('name')] = await page.writesOf(() => page.put(el, value));
    }
    expect({ record, shown: shown(), dimmed: dimmed(), unused: unused() }).toMatchSnapshot();
  });
});

it.each(['blast', 'garage', 'revolving', 'curtains'])('shows every stored flag of %s', async (type) => {
  await open({ type, door: 2, flags: EVERY_FLAG });
  expect({ built: page.built, shown: shown(), dimmed: dimmed(), unused: unused() }).toMatchSnapshot();
});

describe('a control given odd values', () => {
  const numbers = ['revealDistance', 'bars', 'barRandomness', 'barSeed', 'blastRadius', 'wings', 'airlockArc', 'echo', 'closingEcho'];
  const percents = ['pieceScale', 'overheadOpacity', 'barRatio', 'fragmentDensity', 'fragmentLift'];

  it.each(numbers)('cleans %s', async (key) => {
    await open({ type: 'blast' });
    const record = {};
    for (const value of ['', '-5', '2.4', '99999', '4']) {
      record[value] = { writes: await page.writesOf(() => page.put(page.flag(key), value)), left: page.flag(key).value };
    }
    expect(record).toMatchSnapshot();
  });

  it.each(percents)('cleans %s', async (key) => {
    await open({ type: 'blast' });
    const box = page.flag(key).closest('.sd-wslide').querySelector('.sd-wbox');
    const record = {};
    for (const value of ['', '-5', '33.3', '99999', '40']) {
      record[value] = { writes: await page.writesOf(() => page.put(box, value)), left: [page.flag(key).value, box.value] };
    }
    record.field = await page.writesOf(() => page.put(page.flag(key), '99'));
    expect(record).toMatchSnapshot();
  });

  it.each(['wallTop', 'wallBottom', 'doorTop', 'doorBottom'])('cleans %s', async (key) => {
    await open({ flags: { ...NAMED, doorHeight: 9 } });
    const box = page.field(`sd-height-${key}`).closest('.sd-row').querySelector('.sd-wbox');
    const record = {};
    for (const value of ['5', '-3', '40', '6.27', '∞', '']) {
      record[value] = { writes: await page.writesOf(() => page.put(box, value)), shown: page.all('[data-sd-height-row]').map((row) => {
        const [wbox, slider] = ['.sd-wbox', '.sd-wslider'].map((s) => row.querySelector(s));
        return [row.dataset.sdHeightRow, row.querySelector('[name]').value, wbox.value, wbox.placeholder, slider.value];
      }) };
    }
    expect(record).toMatchSnapshot();
  });
});

describe('a dragged slider', () => {
  const drag = (slider, positions) => page.writesOf(async () => {
    for (const position of positions) {
      slider.value = String(position);
      page.fire(slider, 'input');
      await settle(50);
    }
    page.fire(slider, 'change');
  });

  it('saves on the same beat', async () => {
    await open({ type: 'blast' });
    const linked = page.$('input[type="range"][data-sd-for="flags.slow-doors.bars"]');
    const weighted = (name) => page.field(name).closest('.sd-row').querySelector('.sd-wslider');
    expect({
      bars: await drag(linked, [2, 3, 4, 5, 6, 7, 8]),
      overheadOpacity: await drag(weighted('flags.slow-doors.overheadOpacity'), [0.1, 0.2, 0.3, 0.4, 0.5]),
      wallTop: await drag(weighted('sd-height-wallTop'), [0.1, 0.15, 0.2, 0.25, 0.3]),
      doorBottom: await drag(weighted('sd-height-doorBottom'), [0.1, 0.2, 0.3, 1])
    }).toMatchSnapshot();
  });
});

describe('turning Slow Doors on', () => {
  it.each([
    ['fills in type, image and name', { type: '', flags: { enabled: false } }],
    ['keeps an image of the user\'s', { type: 'iris', animation: { texture: 'mine.webp' }, flags: { enabled: false } }],
    ['replaces an image of another type', { type: 'iris', animation: { texture: 'modules/slow-doors/assets/door.webp' }, flags: { enabled: false } }]
  ])('%s', async (name, wall) => {
    await open(wall);
    const on = await page.writesOf(() => page.put(page.flag('enabled'), true));
    const off = await page.writesOf(() => page.put(page.flag('enabled'), false));
    expect({ on, off, shown: shown() }).toMatchSnapshot();
  });

  it('follows the world for a wall that becomes a door, once after a redraw and after a repeated render', async () => {
    await open({ ...PLAIN, flags: {} });
    const first = await page.writesOf(() => page.put(page.field('door'), '1'));
    Object.assign(page.wall, { door: 0, animation: { type: '' } });
    page.wall.flags['slow-doors'] = {};
    await page.redraw();
    await page.render();
    const again = await page.writesOf(() => page.put(page.field('door'), '1'));
    const back = await page.writesOf(() => page.put(page.field('door'), '0'));
    expect({ first, again, back, outline: outline(), shown: shown() }).toMatchSnapshot();
  });

  it('leaves a new door with a tick of its own as it is', async () => {
    await open({ ...PLAIN, flags: { ...NAMED, enabled: true } });
    expect(await page.writesOf(() => page.put(page.field('door'), '1'))).toMatchSnapshot();
  });

  it('leaves a new door alone while the world\'s setting is off', async () => {
    windowSettings.allDoors = false;
    await open({ ...PLAIN, flags: {} });
    expect({ writes: await page.writesOf(() => page.put(page.field('door'), '1')), shown: shown() }).toMatchSnapshot();
  });
});

it('writes Destroyed and its return', async () => {
  await open();
  const box = page.$('.slow-door-destroyed-chk');
  const record = [];
  for (const on of [true, false]) record.push(await page.writesOf(() => page.put(box, on)), page.field('door').value);
  expect(record).toMatchSnapshot();
});

it('names a door when its window opens, and answers a typed and a cleared name', async () => {
  await open({ type: 'garage', flags: {}, neighbours: [makeWall({ id: 'other', flags: { name: 'Garage door 04' } }).wall] });
  const opened = [...page.writes];
  const typed = await page.writesOf(() => page.put(page.flag('name'), '  Gate '));
  const cleared = await page.writesOf(() => page.put(page.flag('name'), ''));
  page.fire(page.flag('name'), 'focus');
  expect({ opened: opened.map(({ data, options }) => [data, options]), typed, cleared, shown: page.flag('name').value, placeholder: page.flag('name').placeholder }).toMatchSnapshot();
});

it('writes the macro list', async () => {
  await open({ flags: { ...NAMED, macros: { opened: 'Macro.trap' } } });
  const slot = () => page.all('.slow-door-macro').at(-1);
  const drop = (data) => {
    const event = new Event('drop', { bubbles: true, cancelable: true });
    event.dataTransfer = { getData: () => data };
    slot().dispatchEvent(event);
  };
  const steps = {
    add: () => page.$('.sd-macro-add').click(),
    name: () => page.put(slot(), ' Creak '),
    tickEvent: () => page.put(page.all('.sd-macro-event').at(-1), true),
    drop: () => drop(JSON.stringify({ type: 'Macro', uuid: 'Macro.trap' })),
    dropJunk: () => drop('junk'),
    sameLabel: () => page.put(slot(), 'Trap'),
    remove: () => page.$('.sd-macro-remove').click(),
    removeLast: () => page.$('.sd-macro-remove').click()
  };
  const record = {};
  for (const [name, act] of Object.entries(steps)) record[name] = await page.writesOf(act);
  expect({ record, html: page.$('[data-sd-key="sd:macros"]').outerHTML }).toMatchSnapshot();
});

it('writes a rerolled seed', async () => {
  await open();
  const record = {};
  for (const button of page.all('.sd-reroll')) record[button.dataset.sdSeed] = await page.writesOf(() => button.click());
  expect(record).toMatchSnapshot();
});

describe('Foundry\'s own fields', () => {
  const values = { move: '0', sight: '10', 'threshold.light': '7', dir: '2', ds: '1', doorSound: 'metal', 'animation.type': 'blast', 'animation.flip': true,
    'animation.double': true, 'animation.direction': '-1', 'animation.duration': '20000', 'animation.strength': '', 'animation.texture': 'new.webp', door: '2', levels: 'b' };
  const changeAll = async () => {
    const record = {};
    for (const [name, value] of Object.entries(values)) record[name] = await page.writesOf(() => page.put(page.field(name), value));
    return record;
  };

  it('save as they change', async () => {
    await open();
    expect({ record: await changeAll(), dimmed: dimmed(), warning: page.$('.sd-warning').outerHTML }).toMatchSnapshot();
  });

  it('save once each after a second render', async () => {
    await open();
    await page.render();
    expect(await changeAll()).toMatchSnapshot();
  });

  it('save nothing before Update for a player, or for a wall of another\'s', async () => {
    game.user.isGM = false;
    await open();
    expect(Object.values(await changeAll()).flat()).toEqual([]);
    game.user.isGM = true;
    page.app.element.remove();
    page = windowOf(makeWall());
    page.app.isEditable = false;
    await page.open();
    expect(Object.values(await changeAll()).flat()).toEqual([]);
  });
});

it('hides what each picked type leaves unused', async () => {
  await open({ flags: { ...NAMED, bars: 3 } });
  const record = {};
  for (const type of [...TYPES, '']) {
    await page.put(page.field('animation.type'), type);
    record[type] = { dimmed: dimmed(), unused: unused(), echo: page.flag('echo').placeholder };
  }
  expect(record).toMatchSnapshot();
});

describe('Loop', () => {
  const box = () => page.$('.panel-footer-switch input');

  it('swings, waits out a change of the picture, and puts the door back', async () => {
    await open();
    expect(await page.writesOf(async () => {
      await page.put(box(), true);
      await settle(1900);
      await page.put(page.field('animation.double'), true);
      await settle(2600);
      await page.put(box(), false);
      await page.put(box(), true);
      await settle(700);
      await page.put(box(), false);
    })).toMatchSnapshot();
  });

  it('stops when the window closes, and runs again in the reopened one', async () => {
    await open();
    const closed = await page.writesOf(async () => {
      await page.put(box(), true);
      await settle(100);
      await page.close();
    }, 3000);
    await page.open();
    const reopened = await page.writesOf(async () => {
      await page.put(box(), true);
      await settle(1200);
      await page.put(box(), false);
    });
    expect({ closed, ds: page.wall.ds, reopened }).toMatchSnapshot();
  });

  it('keeps its tick through a render, stops on a wall that is no door, and refuses a locked door', async () => {
    await open();
    const record = [];
    await page.put(box(), true);
    await page.render();
    record.push(box().checked);
    record.push(await page.writesOf(() => page.put(page.field('door'), '0')), box());
    await page.put(page.field('door'), '1');
    page.wall.ds = 2;
    record.push(await page.writesOf(() => page.put(box(), true)), box().checked);
    expect(record).toMatchSnapshot();
  });
});

it('widens a window once, over a close too', async () => {
  await open();
  page.app.position.width = 500;
  await page.render();
  await page.close();
  await page.open();
  expect(page.app.widths).toEqual([560]);
});

describe('changes from elsewhere', () => {
  it('reach the open window', async () => {
    await open();
    page.wall.ds = 1;
    page.wall.animation.texture = 'other.webp';
    page.wall.flags['slow-doors'].name = 'North gate';
    run('updateWall', page.wall, { ds: 1, flags: { 'slow-doors': { name: 'North gate' } }, animation: { texture: 'other.webp' } }, {}, 'someone');
    await settle(400);
    expect({ shown: shown(), title: page.$('.window-title').textContent, picker: page.field('animation.texture').outerHTML }).toMatchSnapshot();
  });

  it.each(['.door-animation', '.sd-height'])('settle the order again on the next render when %s moved to the end', async (moved) => {
    await open();
    page.$('.standard-form.scrollable').append(page.$(moved).closest('[data-panel-section]') ?? page.$(moved));
    await page.render();
    expect(outline()).toMatchSnapshot();
  });

  it('are answered in a redrawn form', async () => {
    await open();
    await page.redraw();
    expect({ outline: outline(), writes: await page.writesOf(() => page.put(page.flag('bars'), '4')) }).toMatchSnapshot();
  });
});

describe('the right-click menu', () => {
  const menuOn = async (el) => {
    el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 10, clientY: 10 }));
    await settle();
    return document.querySelector('.sd-field-menu');
  };
  const pick = async (el, index) => { (await menuOn(el)).querySelectorAll('button')[index].click(); await settle(); };
  const legend = () => page.$('.slow-doors-config-fieldset > legend');

  it('copies and pastes a door and a value', async () => {
    const other = makeWall({ id: 'other', type: 'slide', flags: { name: 'Slide door 01', bars: 2 } });
    await open({ type: 'garage', flags: { ...NAMED, enabled: true, bars: 7 }, neighbours: [other.wall] });
    const before = (await menuOn(legend())).outerHTML;
    await pick(legend(), 0);
    canvas.walls.controlled = [{ document: page.wall }, { document: other.wall }];
    const after = (await menuOn(legend())).outerHTML;
    const own = await page.writesOf(() => pick(legend(), 1));
    const rendersAfterOwn = page.app.renders;
    const many = await page.writesOf(() => pick(legend(), 2));
    const row = (key) => page.flag(key).closest('.sd-row');
    const field = (await menuOn(row('bars'))).outerHTML;
    await pick(row('bars'), 0);
    const value = await page.writesOf(() => pick(row('wings'), 1));
    expect({ before, after, own, rendersAfterOwn, many, renders: page.app.renders, other: other.writes.map(({ data, options }) => [data, options]), field, value }).toMatchSnapshot();
  });
});

describe('a window with less in it', () => {
  it.each([
    ['without the compact layout', () => { windowSettings.compactWallConfig = false; }],
    ['for a player', () => { game.user.isGM = false; }],
    ['with Slow Doors disabled', () => { windowSettings.globalDisable = true; }]
  ])('%s', async (name, arrange) => {
    game.settings.settings.set('slow-doors.globalDisable', {});
    arrange();
    await open();
    expect({ outline: outline(), html: page.app.element.outerHTML }).toMatchSnapshot();
  });
});

it('shows a door\'s name in the Walls tab', () => {
  const { wall } = makeWall({ flags: NAMED });
  canvas.scene.walls = new Map([['wall1', wall]]);
  const tab = document.createElement('section');
  tab.innerHTML = '<ol><li data-entry-id="wall1" title="wall1"><span>wall1</span></li><li data-entry-id="x"><span>x</span></li></ol>';
  run('renderWallTab', { element: tab }, tab);
  expect(tab.innerHTML).toMatchSnapshot();
});

it('registers the five settings in the order Foundry lists them', () => {
  expect(registeredSettings).toMatchSnapshot();
});
