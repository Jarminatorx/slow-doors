import { beforeAll, describe, expect, it } from 'vitest';
import { Container } from '../../support/foundry.js';
import { animatedDoor, play } from '../../support/animation.js';
import { features, host } from '../../support/slow-doors.js';

let env, wallDoc, mesh, flags, reset;

beforeAll(async () => {
  ({ env, wallDoc, mesh, flags, reset } = await animatedDoor());
});

const deg = (r) => Math.round(r * 180 / Math.PI);
const image = () => host.doors.get('door1')?.images;
const animate = (type, open, direction = 1) => {
  Object.assign(wallDoc.animation, { type, direction });
  features.animateDoorEdges(wallDoc, open);
};
const near = (a, b, tol) => Math.abs(a - b) < tol;
const SMALL = { size: 100 };
const FULL = { size: 100, distance: 5, distancePixels: 20 };

describe('louvres', () => {
  const seen = {};
  let img;

  beforeAll(async () => {
    reset({ dimensions: SMALL });
    animate('louvres', 1);
    env.step(500);
    img = image();
    seen.halfRenderable = mesh.renderable;
    seen.half = img.sprites.map((s) => ({ width: s.width, height: s.height }));
    await play(env, 6);
    seen.openImage = image();
    seen.open = seen.openImage.sprites.map((s) => ({ rotation: deg(s.rotation), height: s.height }));
    wallDoc.ds = 0;
    animate('louvres', 0);
    await play(env, 12);
    seen.closedImage = image();
    seen.closedRenderable = mesh.renderable;
    seen.closedRotations = img.sprites.map((s) => s.rotation);
    host.removeDoorImages(host.doors.get('door1'));
    seen.removed = { baseGone: mesh.texture.baseTexture.gone, renderable: mesh.renderable };
  });

  it('draws 10 pieces for 10 slats', () => {
    expect(img.sprites).toHaveLength(10);
  });

  it("hides Foundry's door image while the slats turn", () => {
    expect(seen.halfRenderable).toBe(false);
  });

  it('gives each piece its own tenth of the texture', () => {
    expect(img.textures.map((t) => Math.round(t.frame.x))).toEqual([0, 40, 80, 120, 160, 200, 240, 280, 320, 360]);
    expect(img.textures.filter((t) => !near(t.frame.width, 40, 1e-9))).toEqual([]);
  });

  it('makes each piece as long as Foundry draws a tenth of the door', () => {
    expect(seen.half.filter((s) => !near(s.width, 20, 1e-9))).toEqual([]);
  });

  it('half-thins the pieces at 45 degrees', () => {
    expect(Math.abs(seen.half[0].height - 30 * (1 - 0.85 * 0.5))).toBeLessThan(1e-6);
  });

  it('turns the pieces edge-on and thin when open, 15% of 30px', () => {
    expect(seen.openImage).toBe(img);
    expect(seen.open.filter((s) => s.rotation !== 90 || !near(s.height, 4.5, 1e-6))).toEqual([]);
  });

  it("keeps the pieces drawn and flush when closed, with no switch back to Foundry's image", () => {
    expect(seen.closedImage).toBe(img);
    expect(seen.closedRenderable).toBe(false);
    expect(seen.closedRotations).toEqual(seen.closedRotations.map(() => 0));
  });

  it("frees the slice textures on removal, keeps the shared door texture and brings Foundry's image back", () => {
    expect(img.textures.filter((t) => !t.gone)).toEqual([]);
    expect(seen.removed.baseGone).toBeFalsy();
    expect(seen.removed.renderable).toBe(true);
  });
});

describe('louvres drawn as tiles', () => {
  const seen = {};

  beforeAll(() => {
    reset({ flags: { graphic: 'tile' }, dimensions: SMALL });
    wallDoc.ds = 1;
    animate('louvres', 1);
    env.step(300);
    const img = image();
    seen.tile = { mode: img.mode, textures: img.textures.length, foreign: img.sprites.filter((s) => s.texture !== mesh.texture).length };
    flags.graphic = 'core';
    env.step(100);
    seen.core = { drawn: !!host.doors.get('door1')?.images, renderable: mesh.renderable };
  });

  it('shows the whole texture on every piece', () => {
    expect(seen.tile).toEqual({ mode: 'tile', textures: 0, foreign: 0 });
  });

  it('switches to Foundry mid-animation: no pieces, the normal door image', () => {
    expect(seen.core).toEqual({ drawn: false, renderable: true });
  });
});

describe('double curtains, reversed so they gather to the middle', () => {
  const seen = {};
  let img, folds;

  beforeAll(async () => {
    reset({ animation: { type: 'curtains', direction: 2, double: true }, dimensions: SMALL });
    wallDoc.ds = 1;
    animate('curtains', 1, 2);
    env.step(500);
    img = image();
    folds = img.sprites.filter((s) => s.visible).map((s) => ({ scaleX: s.scale.x }));
    await play(env, 6);
    seen.openDrawn = !!host.doors.get('door1')?.images;
    seen.openRenderable = mesh.renderable;
    wallDoc.ds = 0;
    animate('curtains', 0, 2);
    await play(env, 12);
    seen.closedDrawn = !!host.doors.get('door1')?.images;
    seen.closedRenderable = mesh.renderable;
    seen.closedYs = image().sprites.map((s) => s.y);
  });

  it('gives each fold a piece of the texture', () => {
    expect(folds.length).toBeGreaterThan(10);
  });

  it('shows the whole 400px texture once across the fold pieces', () => {
    expect(Math.abs(img.textures.reduce((a, t) => a + t.frame.width, 0) - 400)).toBeLessThan(1e-6);
  });

  it('mirrors the half running the other way', () => {
    expect(folds.some((s) => s.scaleX < 0)).toBe(true);
    expect(folds.some((s) => s.scaleX > 0)).toBe(true);
  });

  it('keeps open curtains bunched as pieces', () => {
    expect(seen.openDrawn).toBe(true);
    expect(seen.openRenderable).toBe(false);
  });

  it('keeps flat pleat pieces drawn when closed', () => {
    expect(seen.closedDrawn).toBe(true);
    expect(seen.closedRenderable).toBe(false);
    expect(seen.closedYs.filter((y) => Math.abs(y) >= 1e-9)).toEqual([]);
  });
});

describe('iris', () => {
  const seen = {};
  let img;

  beforeAll(async () => {
    reset({ animation: { type: 'iris' }, dimensions: SMALL });
    wallDoc.ds = 1;
    animate('iris', 1);
    env.step(20);
    img = image();
    seen.startBlades = img?.sprites.length;
    seen.startRenderable = mesh.renderable;
    env.step(480);
    seen.halfLayer = img.container.sortLayer;
    await play(env, 6);
    seen.openImage = image();
    seen.openRenderable = mesh.renderable;
    seen.open = img.sprites.map((s) => ({ visible: s.visible, r: Math.hypot(s.x - 100, s.y) }));
    wallDoc.ds = 0;
    animate('iris', 0);
    await play(env, 12);
    seen.closedImage = image();
    seen.closedYs = img.sprites.map((s) => s.y);
    seen.closedLayer = img.container.sortLayer;
  });

  it('draws 8 blades from the very start', () => {
    expect(seen.startBlades).toBe(8);
    expect(seen.startRenderable).toBe(false);
  });

  it('lifts the blades overhead once opening', () => {
    expect(seen.halfLayer).toBe(999);
  });

  it('keeps the blades in their ring when fully open, with no Foundry ghost', () => {
    expect(seen.openImage).toBe(img);
    expect(seen.openRenderable).toBe(false);
    expect(seen.open.filter((s) => !s.visible)).toEqual([]);
  });

  it('sits the blades on the 115px ring', () => {
    expect(seen.open.filter((s) => !near(s.r, 115, 1e-6))).toEqual([]);
  });

  it('brings the blades back into the doorway when closed, no longer overhead', () => {
    expect(seen.closedImage).toBe(img);
    expect(seen.closedYs.filter((y) => Math.abs(y) >= 1e-6)).toEqual([]);
    expect(seen.closedLayer).not.toBe(999);
  });
});

describe('garage', () => {
  const seen = {};
  let img;

  beforeAll(async () => {
    reset({ animation: { type: 'garage' }, dimensions: FULL });
    wallDoc.ds = 1;
    animate('garage', 1);
    env.step(500);
    img = image();
    seen.half = img.sprites.map((s) => ({ visible: s.visible, height: s.height, y: s.y }));
    seen.halfLayer = img.container.sortLayer;
    await play(env, 6);
    seen.openDrawn = !!host.doors.get('door1')?.images;
    seen.open = img.sprites.map((s) => ({ visible: s.visible, height: s.height, y: s.y }));
    wallDoc.ds = 0;
    wallDoc.animation.direction = 2;
    animate('garage', 0, 2);
    env.step(200);
    seen.reversedY = image().sprites[1].y;
    await play(env, 11);
    seen.closedDrawn = !!host.doors.get('door1')?.images;
    seen.closed = img.sprites.map((s) => s.visible);
    seen.closedRenderable = mesh.renderable;
  });

  it('keeps the door edge in the doorway half open', () => {
    expect(seen.half).toHaveLength(5);
    expect(seen.half[0]).toMatchObject({ visible: true, height: 30 });
  });

  // 11ft = 220px, 4 panels of 55px; half open (eased 0.5) the door has travelled 110px: the top 2 panels are flat.
  it('lays the top panels flat on the tracks while the rest still go up', () => {
    expect(Math.abs(seen.half[1].height - 55)).toBeLessThan(1e-6);
    expect(Math.abs(seen.half[1].y - 82.5)).toBeLessThan(1e-6);
    expect(Math.abs(seen.half[2].y - 27.5)).toBeLessThan(1e-6);
    expect(seen.half[3].visible).toBe(false);
  });

  it('gives each panel its band of the texture', () => {
    expect(img.textures[1].frame.height).toBe(75);
    expect(img.textures[2].frame.y).toBe(75);
  });

  it('draws above tokens', () => {
    expect(seen.halfLayer).toBe(999);
  });

  it('lays the panels end to end when open, 11ft = 220px in', () => {
    expect(seen.openDrawn).toBe(true);
    expect(seen.open[0].visible).toBe(false);
    expect(Math.max(...seen.open.slice(1).map((s) => s.y + s.height / 2))).toBe(220);
  });

  it('takes the other side as inside with Open Direction reversed', () => {
    expect(seen.reversedY).toBeLessThan(0);
  });

  it('leaves just the door in the doorway when closed, still drawn by Slow Doors', () => {
    expect(seen.closedDrawn).toBe(true);
    expect(seen.closed).toEqual([true, false, false, false, false]);
    expect(seen.closedRenderable).toBe(false);
  });
});

describe('a token under a raised garage door', () => {
  let img;
  const fade = () => { for (let i = 0; i < 40; i++) features.fadeOverheadDoors(); };

  const tokenAt = (y, isOwner = true) => { canvas.tokens.placeables = [{ isOwner, center: { x: 100, y } }]; };

  beforeAll(async () => {
    reset({ animation: { type: 'garage' }, dimensions: FULL });
    wallDoc.ds = 1;
    animate('garage', 1);
    await play(env, 11);
    img = image();
  });

  it('fades the area of the raised door', () => {
    expect(img.fade?.halfDepth).toBe(110);
  });

  it('fades while your token is underneath, to the 25% Overhead Opacity default', () => {
    tokenAt(60);
    fade();
    expect(Math.abs(img.container.alpha - 0.25)).toBeLessThan(1e-9);
  });

  it('turns solid again when the token walks out', () => {
    tokenAt(60);
    fade();
    expect(img.container.alpha).toBeLessThan(1);
    tokenAt(-60);
    fade();
    expect(img.container.alpha).toBe(1);
  });

  it("stays solid under someone else's token", () => {
    tokenAt(-60);
    fade();
    tokenAt(60, false);
    fade();
    expect(img.container.alpha).toBe(1);
  });
});

describe('double louvres from two meshes, the right half mirrored and the texture flipped', () => {
  let img, frames;

  beforeAll(() => {
    reset({ dimensions: FULL });
    const mesh2 = new Container();
    Object.assign(mesh2, { texture: mesh.texture, scale: { x: -0.25, y: 0.1 }, renderable: true });
    canvas.primary.addChild(mesh2);
    mesh.scale = { x: 0.25, y: -0.1 }; // each half drawn 100px long; Flip Door Texture on
    wallDoc.object.doorMeshes = [mesh, mesh2];
    wallDoc.animation = { type: 'louvres', duration: 1000, strength: 1, direction: 1, double: true };
    wallDoc.ds = 1;
    animate('louvres', 1);
    env.step(300);
    img = image();
    frames = img.textures.map((t) => [Math.round(t.frame.x), Math.round(t.frame.width)]);
  });

  it('shows the whole texture on each half, the right half as its mirror', () => {
    expect(frames.slice(0, 5).map((f) => f[0])).toEqual([0, 80, 160, 240, 320]);
    expect(frames.slice(5).map((f) => f[0])).toEqual([320, 240, 160, 80, 0]);
  });

  it('mirrors the right half pieces', () => {
    expect(img.sprites.map((s) => s.scale.x > 0)).toEqual([true, true, true, true, true, false, false, false, false, false]);
  });

  it('follows Flip Door Texture', () => {
    expect(img.sprites.filter((s) => s.scale.y >= 0)).toEqual([]);
  });

  it('spans the door with both halves together', () => {
    expect(Math.abs(img.closedLength - 200)).toBeLessThan(1e-9);
    expect(img.sprites.filter((s) => !near(s.width, 20, 1e-9))).toEqual([]);
  });
});

// 1.47.5: pieces at their own height keep their overhead fade across redraws.
describe('loose pieces at their own height', () => {
  const pieces = () => [0, 1, 2].map((i) => ({ segment: [i * 60, 0, i * 60 + 50, 0], window: [i / 3, (i + 1) / 3], alpha: 1, elevation: 20 }));
  let sprite;

  beforeAll(() => {
    reset();
    host.drawDoorPieces(host.doors.ensure(wallDoc), pieces(), 'slice', { byHeight: true });
    sprite = image().sprites[0];
  });

  it('draws a loose piece at full opacity', () => {
    expect(sprite.alpha).toBe(1);
  });

  it('keeps the fade across redraws, with no compounding and no full-opacity frame', () => {
    const under = [{ center: { x: sprite.x, y: sprite.y }, document: { elevation: 0 } }];
    for (let k = 0; k < 60; k++) host.fadeDoorImages(host.doors, () => under);
    expect(Math.abs(sprite.alpha - 0.25)).toBeLessThan(1e-9);
    for (let k = 0; k < 5; k++) host.drawDoorPieces(host.doors.ensure(wallDoc), pieces(), 'slice', { byHeight: true });
    expect(Math.abs(sprite.alpha - 0.25)).toBeLessThan(1e-9);
  });
});
