import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { Container, doorScene, installFoundry } from '../../support/foundry.js';
import { loadSlowDoors } from '../../support/slow-doors.js';

let env, SD, wallDoc, mesh, flags;
const flush = () => new Promise((r) => setTimeout(r, 0));
const louvres = { type: 'louvres', duration: 1000, strength: 1, direction: 1 };

beforeAll(async () => {
  env = installFoundry();
  ({ wallDoc, mesh, flags } = doorScene());
  canvas.scene = Object.assign(wallDoc.parent, { levels: [] });
  SD = await loadSlowDoors({ libWrapper: { isActive: () => true, register: () => true } });
  env.run('init');
  canvas.walls = { placeables: [{ isDoor: true, id: 'door1', document: wallDoc }], get: (id) => (id === 'door1' ? { document: wallDoc } : null) };
  wallDoc.object.isDoor = true;
  wallDoc.object.id = 'door1';
});

const snap = () => {
  const i = SD.doorImages.get('door1');
  if (!i) return 'none';
  return i.sprites.map((s) => (s.visible ? [s.x, s.y, s.width, s.height, s.rotation].map((v) => v.toFixed(2)).join('/') : '-')).join(' ');
};
const run = async (ms) => { for (let t = 0; t < ms; t += 100) env.step(100); await flush(); };

beforeEach(() => {
  SD.api.resetAllAnimations();
  for (const k of Object.keys(flags)) delete flags[k];
  Object.assign(flags, { enabled: true, lockout: true });
  wallDoc.ds = 0;
  wallDoc.animation = { ...louvres };
  wallDoc.object.doorMeshes = [mesh];
  canvas.dimensions = { size: 100, distance: 5, distancePixels: 20 };
});

const cases = ['louvres', 'curtains', 'iris', 'garage', 'blast', 'scifi']
  .flatMap((type) => ['tile', 'slice'].map((graphic) => ({ type, graphic })));

it.each(cases)('$type door as $graphic draws one picture from rest through opening and closing', async ({ type, graphic }) => {
  flags.graphic = graphic;
  wallDoc.animation = { type, duration: 1000, strength: 1, direction: 1 };
  SD.restoreDoorPanels();
  const rest = snap();
  expect(rest, 'pieces drawn while closed at rest').not.toBe('none');
  expect(mesh.renderable, "Foundry's image hidden at rest").toBe(false);

  wallDoc.ds = 1;
  SD.animateDoorEdges(wallDoc, 1, 1000, 1, type, 1);
  expect(snap(), 'first frame of opening looks exactly like the resting door').toBe(rest);
  await run(1200);
  expect(SD.doorImages.has('door1'), 'still ours when open').toBe(true);
  expect(mesh.renderable, 'no Foundry ghost when open').toBe(false);

  const openRest = snap();
  SD.restoreDoorPanels();
  expect(snap(), 'open at rest redraws the same').toBe(openRest);
  if (type === 'blast') return;

  wallDoc.ds = 0;
  SD.animateDoorEdges(wallDoc, 0, 1000, 1, type, 1);
  expect(snap(), 'closing starts from the open picture').toBe(openRest);
  await run(1200);
  expect(snap(), 'closed again looks like it started').toBe(rest);
});

it("shows Foundry's image at rest in Foundry mode", () => {
  flags.graphic = 'core';
  SD.restoreDoorPanels();
  expect(SD.doorImages.has('door1')).toBe(false);
  expect(mesh.renderable).toBe(true);
});

describe('a door Foundry redraws with a new image', () => {
  let before, mesh3;

  beforeEach(() => {
    SD.restoreDoorPanels();
    before = SD.doorImages.get('door1');
    mesh3 = new Container();
    mesh3.texture = mesh.texture; mesh3.scale = mesh.scale; mesh3.renderable = true;
    canvas.primary.addChild(mesh3);
    wallDoc.object.doorMeshes = [mesh3];
    env.run('refreshWall', wallDoc.object);
  });

  it('rebuilds the pieces on the new image, which stays hidden', () => {
    expect(SD.doorImages.get('door1')).not.toBe(before);
    expect(SD.doorImages.get('door1').meshes[0]).toBe(mesh3);
    expect(mesh3.renderable).toBe(false);
  });

  it("undoes a refresh that shows Foundry's image again", () => {
    mesh3.renderable = true;
    env.run('refreshWall', wallDoc.object);
    expect(mesh3.renderable).toBe(false);
  });

  it("shows Foundry's image once Slow Doors is off for the door", () => {
    flags.enabled = false;
    env.run('refreshWall', wallDoc.object);
    SD.api.resetAllAnimations();
    SD.restoreDoorPanels();
    expect(SD.doorImages.has('door1')).toBe(false);
    expect(mesh3.renderable).toBe(true);
  });
});

it('reports openness mid-way and at rest open', async () => {
  wallDoc.ds = 1;
  SD.animateDoorEdges(wallDoc, 1, 1000, 1, 'louvres', 1);
  env.step(500);
  const o = SD.api.doorOpenness('door1');
  expect(o).toBeGreaterThan(0.3);
  expect(o).toBeLessThan(0.7);
  expect(SD.api.isDoorMoving('door1')).toBe(true);
  await run(600);
  expect(SD.api.doorOpenness('door1')).toBe(1);
  expect(SD.api.isDoorMoving('door1')).toBe(false);
});
