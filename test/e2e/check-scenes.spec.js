import { expect, test } from 'foundry-test';

const TEST = 'Slow Doors – Doors';

const clear = (page) => page.evaluate(async (name) => {
  await Scene.deleteDocuments(game.scenes.filter((s) => s.flags['guided-test']?.checks?.test === name).map((s) => s.id));
  // Importing the whole compendium puts its scenes' folder in one named for the compendium.
  const names = [name, game.packs.get('slow-doors.check-scenes').title];
  await Folder.deleteDocuments(game.folders.filter((f) => f.type === 'Scene' && names.includes(f.name)).map((f) => f.id));
}, TEST);

test.beforeEach(({ gmPage }) => clear(gmPage));
test.afterEach(({ gmPage }) => clear(gmPage));

test('the compendium imports every scene, and viewing one opens its checks', async ({ gmPage }) => {
  // Foundry refuses a scene switch while the first canvas loads, and that load may not have begun yet.
  await gmPage.waitForFunction(() => !canvas.loading && (canvas.ready || !game.scenes.viewed));
  await gmPage.evaluate(async () => {
    const { viewScene } = await import('/modules/slow-doors/checks/panel/scripts/build.js');
    const scenes = await game.packs.get('slow-doors.check-scenes').importAll();
    // A world with no scene in view opens the first import by itself, so this waits for the canvas.
    await viewScene(scenes.find((s) => s.name === 'Every door type'));
  });
  const panel = gmPage.locator('#guided-test');
  await expect(panel).toHaveCount(1);
  await expect(panel.locator('.gt-item')).toHaveCount(22);
  await panel.locator('.gt-go').click();
  await expect(panel.locator('.gt-picked')).toHaveText('1a · Every door shut');
  await expect(panel.locator('.gt-busy')).toHaveCount(0);
  await expect(gmPage.locator('.notification.error')).toHaveCount(0);
});

test('the settings button lists the tests by module, and choosing one imports and opens it', async ({ gmPage }) => {
  await gmPage.waitForFunction(() => !canvas.loading && (canvas.ready || !game.scenes.viewed));
  await gmPage.evaluate(() => game.settings.sheet.render({ force: true }));
  const settings = gmPage.locator('#settings-config');
  await settings.locator('[data-tab="slow-doors"]').first().click();
  await settings.locator('button[data-key="slow-doors.guided-test"]').click();
  const panel = gmPage.locator('#guided-test');
  await expect(panel.locator('.window-title')).toHaveText('Test scenes');
  await panel.locator('.gt-panel section', { has: gmPage.locator('h4', { hasText: 'Slow Doors' }) }).locator('.gt-test').click();
  await expect(panel.locator('.window-title')).toHaveText(TEST, { timeout: 20_000 });
  await expect(panel.locator('.gt-item')).toHaveCount(22);

  await panel.locator('.gt-picker').click();
  await panel.locator('.gt-turn').click();
  await expect(panel.locator('.gt-test.current')).toHaveText(/^Doors/);
  await panel.locator('.gt-turn').click();
  await expect(panel.locator('.gt-item')).toHaveCount(22);
  await expect(panel).toHaveCount(1);
  await gmPage.evaluate(() => game.settings.sheet.close());
});
