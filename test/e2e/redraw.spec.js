import { expect, test } from 'foundry-test';

const SCENE = '__e2e_redraw';

test.beforeEach(async ({ gmPage }) => {
  // Foundry refuses a scene switch while the first canvas loads, and that load may not have begun yet.
  await gmPage.waitForFunction(() => globalThis.game?.ready && !canvas.loading && (canvas.ready || !game.scenes.viewed));
  await gmPage.evaluate(async (name) => {
    const scene = await Scene.create({ name, width: 1000, height: 1000, padding: 0, walls: [{ c: [400, 500, 800, 500], door: 1 }] });
    await scene.view();
  }, SCENE);
  await gmPage.waitForFunction((name) => canvas.ready && canvas.scene?.name === name, SCENE);
});

test.afterEach(({ gmPage }) => gmPage.evaluate(async (name) => {
  for (const app of [...foundry.applications.instances.values()]) if (app.document?.documentName === 'Wall') await app.close();
  await Scene.deleteDocuments(game.scenes.filter((s) => s.name === name).map((s) => s.id));
}, SCENE));

test('a wall window drawn again and again keeps one set of listeners, and its rows follow the animation type', async ({ gmPage }) => {
  const out = await gmPage.evaluate(async () => {
    let held = 0;
    const add = EventTarget.prototype.addEventListener;
    EventTarget.prototype.addEventListener = function (type, listener, options) {
      if (this instanceof HTMLElement && this.classList.contains('application') && ['input', 'change'].includes(type) && options?.signal) {
        held++;
        options.signal.addEventListener('abort', () => held--);
      }
      return add.call(this, type, listener, options);
    };
    const { sheet } = canvas.walls.placeables[0].document, counts = [];
    for (let i = 0; i < 6; i++) {
      await sheet.render({ force: true });
      await new Promise((done) => setTimeout(done, 150));
      counts.push(held);
    }
    EventTarget.prototype.addEventListener = add;
    const select = sheet.element.querySelector('[name="animation.type"]'), wrong = [];
    const types = [...select.options].map((o) => o.value).filter(Boolean).slice(0, 5);
    for (const type of types) {
      select.value = type;
      select.dispatchEvent(new Event('change', { bubbles: true }));
      await new Promise((done) => setTimeout(done));
      for (const el of sheet.element.querySelectorAll('[data-sd-types]:not(.sd-row)')) {
        if (el.hidden === el.dataset.sdTypes.split(',').includes(type)) wrong.push([type, el.dataset.sdKey]);
      }
    }
    return { counts, types: types.length, groups: sheet.element.querySelectorAll('[data-sd-types]').length, wrong };
  });
  expect(out.types).toBeGreaterThan(1);
  expect(out.groups).toBeGreaterThan(0);
  expect(out.wrong).toEqual([]);
  expect(out.counts.at(-1)).toBe(out.counts[1]);
});

test('a live save that lands while the wall window closes is let go', async ({ gmPage }) => {
  const landed = await gmPage.evaluate(async () => {
    const wall = canvas.walls.placeables[0].document;
    await wall.sheet.render({ force: true });
    let state = null;
    const hook = Hooks.on('updateWall', () => { state = wall.sheet.state; });
    const closing = wall.sheet.close();
    while (wall.sheet.state !== -2) await new Promise((done) => setTimeout(done));
    await wall.update({ 'animation.texture': 'icons/svg/door-steel.svg' });
    await closing;
    Hooks.off('updateWall', hook);
    return { state, texture: wall.animation.texture };
  });
  expect(landed.state, 'the save landed while the window was closing').toBe(-2);
  expect(landed.texture).toBe('icons/svg/door-steel.svg');
});
