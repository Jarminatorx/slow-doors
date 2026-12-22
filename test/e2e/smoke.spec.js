import { test, expect } from 'foundry-test';

const SCENE = '__e2e_slow_doors_smoke';

test.afterEach(async ({ gmPage }) => {
  await gmPage.evaluate(async (name) => {
    const ids = game.scenes.filter((s) => s.name === name).map((s) => s.id);
    await Scene.deleteDocuments(ids);
  }, SCENE);
});

test('Slow Doors loads and its wall window section opens', async ({ gmPage, moduleId }) => {
  const api = await gmPage.evaluate((id) => typeof game.modules.get(id).api, moduleId);
  expect(api).toBe('object');

  const sheetId = await gmPage.evaluate(async (name) => {
    const scene = await Scene.create({ name, width: 1400, height: 1000, padding: 0 });
    await scene.view();
    const [wall] = await scene.createEmbeddedDocuments('Wall', [{ c: [500, 500, 700, 500], door: CONST.WALL_DOOR_TYPES.DOOR }]);
    await wall.sheet.render({ force: true });
    return wall.sheet.id;
  }, SCENE);

  const sheet = gmPage.locator(`[id="${sheetId}"]`);
  await expect(sheet).toBeVisible();
  await expect(sheet.locator('fieldset.slow-doors-config-fieldset')).toBeVisible();
});
