// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { installEntry, makeWall, resetWorld, run, settle, windowOf } from '../support/window-recorder.js';

const { OPEN, CLOSED, LOCKED } = { CLOSED: 0, OPEN: 1, LOCKED: 2 };
let page, warn;

const open = async (wall = {}) => {
  page = windowOf(makeWall({ flags: { name: 'Vault' }, bounds: { bottom: 0, top: 12 }, ...wall }));
  await page.open();
};

beforeAll(installEntry);
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance', 'Date'] });
  resetWorld();
  warn = vi.fn();
  globalThis.ui = { ...globalThis.ui, notifications: { warn, info: vi.fn() } };
});
afterEach(() => {
  page.app.element?.remove();
  vi.useRealTimers();
});

describe('Bars at 0', () => {
  const unit = () => page.$('[name="flags.slow-doors.bars"]').closest('.sd-slide').querySelector('.sd-unit').textContent;
  const bars = (value) => page.put(page.$('[name="flags.slow-doors.bars"]'), String(value));

  it('reads Auto on a door of slats, and only there', async () => {
    await open({ type: 'louvres' });
    expect(unit()).toBe('Auto');
    await bars(1);
    expect(unit()).toBe('');
    await bars(0);
    expect(unit()).toBe('Auto');
  });

  it('reads nothing on a swing door', async () => {
    await open({ type: 'swing' });
    expect(unit()).toBe('');
  });
});

describe('Loop', () => {
  const box = () => page.$('.panel-footer-switch input');

  it('says why it refuses a locked door', async () => {
    await open({ ds: LOCKED });
    await page.put(box(), true);
    expect(box().checked).toBe(false);
    expect(warn).toHaveBeenCalledExactlyOnceWith('Slow Doors: unlock the door to loop it.');
  });

  it.each([
    ['while the door is being put back', 100],
    ['while its first step is on its way', 1]
  ])('ticked again %s, still ends on the state the door had', async (_, ranFor) => {
    await open();
    box().click();
    await settle(ranFor);
    box().click();
    box().click();
    await settle(600);
    expect({ ticked: box().checked, ds: page.wall.ds }).toEqual({ ticked: true, ds: OPEN });
    box().click();
    await settle(100);
    expect({ ticked: box().checked, ds: page.wall.ds }).toEqual({ ticked: false, ds: CLOSED });
    page.writes.length = 0;
    await settle(5000);
    expect(page.writes).toEqual([]);
  });

  it('stays off when it is unticked again before the door is back', async () => {
    await open();
    box().click();
    await settle(100);
    for (let i = 0; i < 3; i++) box().click();
    await settle(3000);
    expect({ ticked: box().checked, ds: page.wall.ds }).toEqual({ ticked: false, ds: CLOSED });
  });
});

describe('the order of the sections', () => {
  const titles = () => page.all('fieldset > legend').map((el) => el.textContent.trim().replace(/\s+/g, ' '));
  const order = ['Door Configuration', 'Heights', 'Door Animation', 'Slow Doors'];
  const doorTitles = () => titles().map((title) => order.find((name) => title.startsWith(name))).filter(Boolean);

  it("puts Slow Doors under Foundry's Door Animation", async () => {
    await open();
    expect(doorTitles()).toEqual(order);
  });

  it('stays right under a Door Animation that moved, after the next render', async () => {
    await open();
    const form = page.$('[data-application-part="body"]');
    form.append(page.$('fieldset.door-animation'));
    await page.render();
    expect(doorTitles()).toEqual(order);
  });

  it('leaves Door Animation in place, so its file picker is not rebuilt', async () => {
    page = windowOf(makeWall());
    const removed = [];
    const watch = new MutationObserver((records) => removed.push(...records.flatMap((r) => [...r.removedNodes])));
    watch.observe(document.body, { childList: true, subtree: true });
    await page.open();
    expect(removed).not.toContain(page.$('fieldset.door-animation'));
    watch.disconnect();
  });
});

describe('A change from elsewhere', () => {
  const shownAfterChange = async (closing) => {
    await open();
    if (closing) await page.app._preClose({});
    page.wall.animation.texture = 'other.webp';
    run('updateWall', page.wall, { animation: { texture: 'other.webp' } }, {}, 'someone');
    await settle(400);
    return page.field('animation.texture').value === 'other.webp';
  };

  it('reaches an open window and leaves a closing one alone', async () => {
    expect([await shownAfterChange(false), await shownAfterChange(true)]).toEqual([true, false]);
  });
});
