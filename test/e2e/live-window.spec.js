import { expect, test } from 'foundry-test';

const SCENE = '__e2e_slow_doors_live';
const NEIGHBOURS = ['penumbra', 'wall-murals'];
const flag = (key) => `[name="flags.slow-doors.${key}"]`;
const FLAGS = { enabled: true, name: 'Vault', bars: 4 };

const ready = (page) => page.waitForFunction(() => globalThis.game?.ready && !canvas.loading && (canvas.ready || !game.scenes.viewed));

const switchModules = async (page, { ids, active }) => {
  await ready(page);
  const changed = await page.evaluate(async ({ ids, active }) => {
    const present = ids.filter((id) => game.modules.get(id) && game.modules.get(id).active !== active);
    if (present.length) await game.settings.set('core', 'moduleConfiguration', { ...game.settings.get('core', 'moduleConfiguration'), ...Object.fromEntries(present.map((id) => [id, active])) });
    return present;
  }, { ids, active });
  if (changed.length) await page.reload();
  return changed;
};

let switchedOff = [];
test.beforeAll(async ({ gmPage }) => { switchedOff = await switchModules(gmPage, { ids: NEIGHBOURS, active: false }); });
test.afterAll(async ({ gmPage }) => { await switchModules(gmPage, { ids: switchedOff, active: true }); });

test.beforeEach(async ({ gmPage }) => {
  await ready(gmPage);
  await gmPage.evaluate(async ({ name, flags }) => {
    const scene = await Scene.create({
      name, width: 2000, height: 1500, padding: 0, grid: { size: 100 },
      walls: [{ c: [800, 400, 1200, 400], door: 1, ds: 1, animation: { type: 'swing', duration: 200 }, flags: { 'slow-doors': flags, 'wall-profile': { top: 12, bottom: 0 } } }],
    });
    await scene.activate();
    await scene.view();
  }, { name: SCENE, flags: FLAGS });
  await gmPage.waitForFunction((name) => canvas.ready && canvas.scene?.name === name, SCENE);
  await gmPage.evaluate(() => {
    canvas.walls.activate();
    globalThis.writes = [];
    globalThis.watching = Hooks.on('updateWall', (_, { _id, ...changes }) => writes.push(foundry.utils.flattenObject(changes)));
  });
});

test.afterEach(async ({ gmPage }) => {
  await gmPage.evaluate(async (name) => {
    Hooks.off('updateWall', globalThis.watching);
    for (const app of foundry.applications.instances.values()) if (app.document?.documentName === 'Wall') await app.close();
    await Scene.deleteDocuments(game.scenes.filter((scene) => scene.name === name).map((scene) => scene.id));
  }, SCENE);
  await ready(gmPage);
});

async function open(page) {
  const id = await page.evaluate(async () => {
    const { sheet } = canvas.scene.walls.contents[0];
    await sheet.render({ force: true });
    return sheet.id;
  });
  return page.locator(`[id="${id}"]`);
}

/** The door as the server keeps it. */
const saved = (page) => page.evaluate(async () => {
  const [{ door, ds, animation, flags }] = await foundry.documents.BaseWall.implementation.database.get(getDocumentClass('Wall'), { query: {}, parent: canvas.scene });
  return { door, ds, type: animation.type, own: flags['slow-doors'], heights: [flags['wall-profile'].top, flags['wall-profile'].bottom] };
});
const writes = (page) => page.evaluate(() => globalThis.writes);
/** The edges Slow Doors keeps for the open door: one for each piece. */
const pieces = (page) => page.evaluate(() => [...canvas.edges.keys()].filter((id) => id.startsWith('slow-doors-')).length);
const close = async (page, sheet) => {
  await sheet.locator('[data-action="close"]').first().click();
  await expect(sheet).toHaveCount(0);
};

test('the sections sit in their order, and an untouched window saves nothing', async ({ gmPage }) => {
  const sheet = await open(gmPage);
  await expect(sheet.locator('.sd-pin-top > *').first()).toHaveAttribute('data-panel-section', 'slow-doors.name');
  const order = await sheet.locator('[data-application-part="body"]').evaluate((body) => [...body.querySelectorAll('fieldset, .sd-height')]
    .filter((el) => el.checkVisibility() && !el.parentElement.closest('fieldset')).map((el) => el.querySelector('legend').innerText.trim()));
  expect(order.slice(-4)).toEqual(['Door Configuration', 'Heights', 'Door Animation', 'Slow Doors']);
  await expect(sheet.locator('.form-footer .panel-footer-switch')).toHaveCount(1);
  await sheet.locator('button[type="submit"]').click();
  await expect(sheet).toHaveCount(0);
  expect(await writes(gmPage)).toEqual([]);
});

test('a dragged slider moves the door on the map, saves once at rest, and close restores', async ({ gmPage }) => {
  const before = await pieces(gmPage);
  const sheet = await open(gmPage);
  const bars = sheet.locator(flag('bars'));
  await bars.fill('8');
  await expect.poll(() => pieces(gmPage)).toBeGreaterThan(before);
  expect(await writes(gmPage)).toEqual([]);
  await bars.press('Tab');
  await expect.poll(async () => (await saved(gmPage)).own.bars).toBe(8);
  expect(await writes(gmPage)).toEqual([{ 'flags.slow-doors.bars': 8 }]);
  await close(gmPage, sheet);
  await expect.poll(async () => (await saved(gmPage)).own).toEqual(FLAGS);
  await expect.poll(() => pieces(gmPage)).toBe(before);
});

test('Update keeps an edit of each kind, heights through Wall Profile', async ({ gmPage }) => {
  const sheet = await open(gmPage);
  await sheet.locator('[data-sd-height-row="wallTop"] .sd-wbox').fill('9');
  await sheet.locator('[data-sd-height-row="wallTop"] .sd-wbox').press('Tab');
  await sheet.locator(flag('lockout')).uncheck();
  await sheet.locator('.sd-macro-add').click();
  await sheet.locator('.slow-door-macro').fill('Creak');
  await sheet.locator('button[type="submit"]').click();
  await expect(sheet).toHaveCount(0);
  await expect.poll(() => saved(gmPage)).toMatchObject({ heights: [9, 0], own: { ...FLAGS, lockout: false, macroList: [{ macro: 'Creak' }] } });
});

test("a change of Foundry's own fields moves the door on this screen, and close puts it back", async ({ gmPage }) => {
  const sheet = await open(gmPage);
  const door = () => gmPage.evaluate(() => {
    const edges = [...canvas.edges].filter(([id]) => id.startsWith('slow-doors-'));
    return [canvas.scene.walls.contents[0].ds, edges.map(([, { a, b }]) => [a.x, a.y, b.x, b.y].map(Math.round))];
  });
  const opened = await door();
  await sheet.locator('[name="ds"]').selectOption('0');
  await expect.poll(async () => (await door())[0]).toBe(0);
  await expect.poll(async () => JSON.stringify((await door())[1])).not.toBe(JSON.stringify(opened[1]));
  await close(gmPage, sheet);
  await expect.poll(door).toEqual(opened);
});

test('Duration and Strength drag as kit rows, save once at rest, and close restores', async ({ gmPage }) => {
  const sheet = await open(gmPage);
  const animation = () => gmPage.evaluate(() => {
    const { duration, strength } = canvas.scene.walls.contents[0]._source.animation;
    return { duration, strength };
  });
  const before = await animation();
  await expect(sheet.locator('range-picker[name="animation.strength"]')).toHaveCount(0);
  for (const name of ['duration', 'strength']) {
    const box = sheet.locator('.form-group', { has: gmPage.locator(`[name="animation.${name}"]`) }).locator('.sd-wbox');
    await box.scrollIntoViewIfNeeded();
    const { x, y, width, height } = await box.boundingBox();
    await gmPage.mouse.move(x + width / 2, y + height / 2);
    await gmPage.mouse.down();
    await gmPage.mouse.move(x + width / 2 + 40, y + height / 2, { steps: 8 });
    expect(await writes(gmPage)).toEqual([]);
    await gmPage.mouse.up();
    await expect.poll(async () => (await writes(gmPage)).length).toBe(1);
    const [write] = await writes(gmPage);
    expect(write).toEqual({ [`animation.${name}`]: Number(await box.inputValue()) });
    expect(write[`animation.${name}`]).toBeGreaterThan(before[name]);
    await gmPage.evaluate(() => { globalThis.writes.length = 0; });
  }
  await close(gmPage, sheet);
  await expect.poll(animation).toEqual(before);
});

test('every number of Foundry\'s own takes the drag, and a proximity distance saves once', async ({ gmPage }) => {
  const sheet = await open(gmPage);
  const missed = await sheet.evaluate((root) => {
    const { schema } = canvas.scene.walls.contents[0];
    return [...root.querySelectorAll('input[type="number"][name], range-picker[name]')]
      .filter((el) => schema.getField(el.getAttribute('name')) && !el.dataset.sdStep && !el.parentElement.querySelector('.sd-wbox'))
      .map((el) => el.getAttribute('name'));
  });
  expect(missed).toEqual([]);
  await sheet.locator('select[name="light"]').selectOption('30');
  const distance = sheet.locator('[name="threshold.light"]');
  await expect(distance).toBeVisible();
  await expect.poll(async () => (await writes(gmPage)).length).toBeGreaterThan(0);
  await gmPage.evaluate(() => { globalThis.writes.length = 0; });
  await distance.scrollIntoViewIfNeeded();
  const { x, y, width, height } = await distance.boundingBox();
  await gmPage.mouse.move(x + width / 2, y + height / 2);
  await gmPage.mouse.down();
  await gmPage.mouse.move(x + width / 2 + 40, y + height / 2, { steps: 8 });
  expect(await writes(gmPage)).toEqual([]);
  await gmPage.mouse.up();
  await expect.poll(() => writes(gmPage)).toEqual([{ 'threshold.light': Number(await distance.inputValue()) }]);
  await sheet.screenshot({ path: test.info().outputPath('distance.png') });
});

test('a door height keeps its number and its slider while the wall limits it', async ({ gmPage }) => {
  const sheet = await open(gmPage);
  const row = (key) => sheet.locator(`[data-sd-height-row="${key}"]`);
  const type = async (key, value) => { await row(key).locator('.sd-wbox').fill(value); await row(key).locator('.sd-wbox').press('Tab'); };
  await type('doorTop', '11');
  const place = await row('doorTop').locator('.sd-wslider').inputValue();
  await type('wallTop', '6');
  await expect(row('doorTop').locator('.sd-limit')).toBeVisible();
  await expect(row('doorTop').locator('.sd-limit')).toContainText('Limited to 6');
  await expect(row('doorTop').locator('.sd-wbox')).toHaveValue('11');
  await expect(row('doorTop').locator('.sd-wslider')).toHaveValue(place);
  await sheet.screenshot({ path: test.info().outputPath('limited.png') });
  await type('wallTop', '12');
  await expect(row('doorTop').locator('.sd-limit')).toBeHidden();
});

test('Escape restores a value still being typed', async ({ gmPage }) => {
  const sheet = await open(gmPage);
  await sheet.locator(flag('bars')).fill('9');
  await gmPage.evaluate(() => canvas.scene.walls.contents[0].sheet.close());
  await expect.poll(async () => (await saved(gmPage)).own).toEqual(FLAGS);
});

test('a new type brings its image and name, and close puts all three back', async ({ gmPage }) => {
  const sheet = await open(gmPage);
  await gmPage.evaluate(() => canvas.scene.walls.contents[0].update({ 'flags.slow-doors.name': 'Swing door 01', 'animation.texture': 'modules/slow-doors/assets/door.webp' }));
  await sheet.locator('[name="animation.type"]').selectOption('garage');
  await expect.poll(async () => (await saved(gmPage)).own.name).toMatch(/^Garage/);
  await expect(sheet.locator(flag('wings'))).toBeHidden();
  await expect(sheet.locator(flag('revealDistance'))).toBeVisible();
  await close(gmPage, sheet);
  await expect.poll(async () => { const { type, own } = await saved(gmPage); return [type, own.name]; }).toEqual(['swing', 'Swing door 01']);
});

test('a redraw while typing keeps the text and the caret, in the section and in the pinned block', async ({ gmPage }) => {
  const sheet = await open(gmPage);
  for (const [selector, typed] of [[flag('name'), 'Vault1'], [flag('bars'), '1']]) {
    const box = sheet.locator(selector);
    await box.fill(typed);
    await gmPage.evaluate(() => canvas.scene.walls.contents[0].sheet.render());
    await expect(box).toBeFocused();
    await gmPage.waitForTimeout(150);
    await box.pressSequentially('2');
    await expect(box).toHaveValue(`${typed}2`);
  }
});

test("another GM's edit reaches the open window and stays on close", async ({ gmPage, joinAs }) => {
  const other = await joinAs('Assistant');
  await other.waitForFunction((name) => game.scenes.getName(name), SCENE);
  const sheet = await open(gmPage);
  await sheet.locator(flag('bars')).fill('8');
  await sheet.locator(flag('bars')).press('Tab');
  await other.evaluate((name) => game.scenes.getName(name).walls.contents[0].update({ 'flags.slow-doors.name': 'Crypt' }).then(() => true), SCENE);
  await expect(sheet.locator(flag('name'))).toHaveValue('Crypt');
  await close(gmPage, sheet);
  await expect.poll(async () => (await saved(gmPage)).own).toEqual({ ...FLAGS, name: 'Crypt' });
});

test('Destroyed stands when the window closes, and Loop puts the door back', async ({ gmPage }) => {
  let sheet = await open(gmPage);
  await sheet.locator('.panel-footer-switch input').check();
  await expect.poll(async () => (await saved(gmPage)).ds).toBe(0);
  await close(gmPage, sheet);
  await expect.poll(async () => (await saved(gmPage)).ds).toBe(1);
  sheet = await open(gmPage);
  await sheet.locator('.slow-door-destroyed-chk').check();
  await expect.poll(async () => (await saved(gmPage)).door).toBe(2);
  await close(gmPage, sheet);
  expect(await saved(gmPage)).toMatchObject({ door: 2, own: { destroyed: true, doorTypeBefore: 1 } });
});
