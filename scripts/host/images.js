import { FLAG_SCHEMA } from "../core/flag-schema.js";
import { clamp01, underArea } from "../core/segment.js";
import { realEdgeId } from "./edges.js";
import { doorFlags, isDestroyedDoor } from "./flags.js";
import { MODULE_ID } from "./settings.js";
import { wallDocOf } from "./walls.js";

// Foundry's own image of the door: one mesh, or two for a double door.
export function doorMeshesOf(doorDoc) {
  const meshes = doorDoc.object?.doorMeshes;
  if (!meshes) return [];
  return [...(meshes.values?.() ?? meshes)].filter(m => m && !m.destroyed);
}

export function removeDoorImages(door) {
  if (door?.images) dropImages(door);
}

// Takes the door's pieces off the canvas and shows Foundry's image again, unless the door is destroyed.
export function dropImages(door) {
  const img = door.images;
  door.images = null;
  const destroyed = isDestroyedDoor(wallDocOf(door.id));
  for (const m of img.meshes) if (!m.destroyed) m.renderable = !destroyed;
  try {
    for (const sp of img.loose) { try { sp.parent?.removeChild(sp); sp.destroy({ texture: false }); } catch { /* gone */ } }
    img.container.parent?.removeChild(img.container);
    img.container.destroy({ children: true, texture: false });
    for (const t of img.textures) t.destroy(false); // slice textures only, never the shared base
  } catch { /* canvas already torn down */ }
}

// The layer a container had before it was first sorted: what it goes back to from overhead when its mesh names no layer.
const ownLayer = new WeakMap();

// A sprite's { alpha, fade }: its piece's opacity and its overhead fade, kept apart so the fade never compounds across redraws.
const opacity = new WeakMap();

// Pieces layer as the door mesh does. `overhead` lifts them above tokens: a raised garage door, an open iris.
function sortLike(container, mesh, overhead) {
  if (!ownLayer.has(container)) ownLayer.set(container, container.sortLayer);
  container.sortLayer = ownLayer.get(container);
  for (const key of ["elevation", "sort", "sortLayer", "zIndex"]) if (mesh[key] !== undefined) container[key] = mesh[key];
  if (overhead) {
    const layers = foundry.canvas?.groups?.PrimaryCanvasGroup?.SORT_LAYERS;
    container.sortLayer = (layers?.WEATHER ?? 1000) - 1;
  }
  if (container.parent) container.parent.sortDirty = true;
}

// A record's images: { container, sprites, textures, meshes, mode, count, base, closedLength, closedThickness, halves,
// flipY, overhead, fade, loose, coordsKey }. They stay up while the door rests, with Foundry's own image hidden, so
// the door never switches between the two.
function createDoorImages(door, meshes, mode, count) {
  const mesh = meshes[0];
  const texture = mesh.texture;
  const base = texture.baseTexture, frame = texture.frame;
  const container = new PIXI.Container();
  const textures = [], sprites = [];
  for (let i = 0; i < count; i++) {
    let t = texture;
    if (mode === "slice") {
      // One texture per piece. Its frame is mutated in place every frame, so orig and uvs stay in step.
      t = new PIXI.Texture(base, new PIXI.Rectangle(frame.x, frame.y, frame.width, frame.height));
      textures.push(t);
    }
    const sprite = new PIXI.Sprite(t);
    sprite.anchor.set(0.5);
    container.addChild(sprite);
    sprites.push(sprite);
  }
  (mesh.parent ?? canvas.primary).addChild(container);
  sortLike(container, mesh, false);
  const scaleX = m => m.scale?.x ?? 1, scaleY = mesh.scale?.y ?? 1;
  door.images = {
    container, sprites, textures, meshes, mode, count, base,
    // The size Foundry draws the door image at: the texture times each mesh's scale, a double door being two meshes.
    closedLength: meshes.reduce((sum, m) => sum + Math.abs(frame.width * scaleX(m)), 0),
    closedThickness: Math.abs(frame.height * scaleY),
    // Foundry draws a double door as the texture on each half, the right half mirrored, and Flip Door Texture as a mirrored thickness.
    halves: meshes.length >= 2,
    flipY: scaleY < 0 ? -1 : 1,
    overhead: false, fade: null, loose: new Set()
  };
  return door.images;
}

const drawable = (mesh, mode, count) => mode !== "core" && count >= 1 && !!mesh?.texture?.baseTexture?.valid;

function fits(img, mesh, mode, count) {
  if (!img || img.container.destroyed) return false;
  return img.mode === mode && img.count === count && img.base === mesh.texture.baseTexture && img.meshes[0] === mesh;
}

// The door's pieces, reused while they still fit. null, with Foundry's image showing, when there is nothing to draw with.
// `mode`: "core" for Foundry's own image, "slice" for the texture cut into one stretch per piece, "tile" for the whole
// texture on each piece.
function doorImageSet(door, count, mode) {
  const meshes = doorMeshesOf(door.doc);
  const mesh = meshes[0];
  if (!drawable(mesh, mode, count)) {
    removeDoorImages(door);
    return null;
  }
  if (!fits(door.images, mesh, mode, count)) {
    removeDoorImages(door);
    createDoorImages(door, meshes, mode, count);
  }
  for (const m of meshes) if (m.renderable) m.renderable = false;
  return door.images;
}

// Draws a shape's images, or puts Foundry's image back when it has none.
export function drawShapeImages(door, images, mode) {
  if (!images?.pieces?.length || isDestroyedDoor(door.doc)) return removeDoorImages(door);
  drawDoorPieces(door, images.pieces, mode, images);
}

const LIFT_SCALE_PER_DOOR_HEIGHT = 1 / 3;   // about two thirds bigger at the top of Height Scatter 200%

const WHOLE = { lo: 0, hi: 1 };

function showAsMesh(img, sprite, mesh, alpha) {
  if (img.mode === "slice") cutSlice(sprite.texture, img.frame, WHOLE);
  sprite.visible = true;
  sprite.anchor.set(mesh.anchor?.x ?? 0.5, mesh.anchor?.y ?? 0.5);
  sprite.position.set(mesh.position?.x ?? mesh.x ?? 0, mesh.position?.y ?? mesh.y ?? 0);
  if (mesh.pivot && sprite.pivot) sprite.pivot.set?.(mesh.pivot.x, mesh.pivot.y);
  sprite.rotation = mesh.rotation ?? 0;
  sprite.scale.x = mesh.scale?.x ?? 1;
  sprite.scale.y = mesh.scale?.y ?? 1;
  sprite.alpha = (mesh.alpha ?? 1) * alpha;
}

// The stretch of the texture a piece shows: { lo, hi, mirrored }. A double door maps each half onto the whole texture.
function textureSpan(halves, w0, w1) {
  const lo = clamp01(Math.min(w0, w1)), hi = clamp01(Math.max(w0, w1));
  if (!halves) return { lo, hi, mirrored: false };
  if ((lo + hi) / 2 <= 0.5) return { lo: lo * 2, hi: Math.min(hi, 0.5) * 2, mirrored: false };
  return { lo: (1 - hi) * 2, hi: (1 - Math.max(lo, 0.5)) * 2, mirrored: true };
}

// false: the stretch is too thin to cut.
function cutSlice(texture, frame, { lo, hi }, [b0, b1] = [0, 1]) {
  if (hi - lo < 1e-4 || !frame) return false;
  texture.frame.x = frame.x + frame.width * lo;
  texture.frame.y = frame.y + frame.height * b0;
  texture.frame.width = frame.width * (hi - lo);
  texture.frame.height = frame.height * Math.max(b1 - b0, 1e-3);
  texture.updateUvs();
  return true;
}

// A piece at its own height leaves the container and sorts among tokens and tiles.
function floatSprite(img, sprite, elevation) {
  const { container, host, loose } = img;
  if (sprite.parent !== host) { host.addChild(sprite); loose.add(sprite); }
  sprite.elevation = Number.isFinite(elevation) ? elevation : (container.elevation ?? 0);
  sprite.sortLayer = container.sortLayer;
  sprite.sort = container.sort ?? 0;
  sprite.renderable = container.visible !== false;
  host.sortDirty = true;
}

function setOpacity(sprite, alpha, floats) {
  const fade = floats ? opacity.get(sprite)?.fade ?? 1 : 1;
  opacity.set(sprite, { alpha, fade });
  sprite.alpha = alpha * fade;
}

function drawPiece(img, sprite, piece) {
  const { segment: [ax, ay, bx, by], window: [w0, w1], alpha = 1, thickness = 1 } = piece;
  if (piece.hidden) { sprite.visible = false; return; }
  if (piece.mirror !== undefined) return showAsMesh(img, sprite, img.meshes[piece.mirror] ?? img.meshes[0], alpha);
  const span = textureSpan(img.halves, w0, w1);
  if (img.mode === "slice" && !cutSlice(sprite.texture, img.frame, span, piece.band)) { sprite.visible = false; return; }
  sprite.visible = true;
  sprite.position.set((ax + bx) / 2, (ay + by) / 2);
  sprite.rotation = Math.atan2(by - ay, bx - ax);
  const lifted = 1 + Math.max(piece.liftShare ?? 0, 0) * LIFT_SCALE_PER_DOOR_HEIGHT;
  sprite.width = Math.max(Math.hypot(bx - ax, by - ay) * img.lengthScale * lifted, 0.01);
  sprite.height = Math.max((piece.heightPx ?? img.thickness * thickness) * lifted, 0.01);
  if (img.host) floatSprite(img, sprite, piece.elevation);
  setOpacity(sprite, alpha, !!img.host);
  sprite.scale.x = Math.abs(sprite.scale.x) * ((w1 < w0) !== span.mirrored ? -1 : 1);
  sprite.scale.y = Math.abs(sprite.scale.y) * img.flipY;
}

function gatherLoose({ container, loose }) {
  for (const sprite of loose) if (!sprite.destroyed) container.addChild(sprite);
  loose.clear();
}

// Sets what every piece of this frame shares. `host`: where pieces at their own height go, or null.
function prepare(img, doorDoc, { thickness = 1, overhead = false, fade = null, byHeight = false }) {
  if (!byHeight) gatherLoose(img);
  if (img.overhead !== overhead) {
    img.overhead = overhead;
    sortLike(img.container, img.meshes[0], overhead);
  }
  img.fade = fade;
  img.coordsKey = doorDoc.c.join(); // where it was drawn: a wall moved without a redraw shows up
  if (!fade && img.container.alpha !== 1) img.container.alpha = 1;
  const [x1, y1, x2, y2] = doorDoc.c;
  // Foundry may draw the door a little longer than the wall: its scale keeps closed pieces in line with its image.
  img.lengthScale = img.closedLength / (Math.hypot(x2 - x1, y2 - y1) || 1);
  img.thickness = Math.max(img.closedThickness * thickness, 0.01);
  img.frame = img.base && img.meshes[0]?.texture.frame;
  img.host = byHeight ? img.container.parent : null;
}

// Draws the door texture on `pieces`, [{ segment, window }]: `window` is the stretch of the closed door the piece shows,
// 0 at c[0] and 1 at c[2], mirrored when it runs backwards.
// A piece may bring: hidden, alpha, thickness (times the door's), heightPx, band ([from, to] share of the texture's
// thickness), mirror (the index of Foundry's mesh to copy), liftShare (drawn bigger, as seen from above) and elevation.
// Options: thickness, overhead, fade (the area under which the pieces fade: { x, y, r } or { x, y, ux, uy, halfLength,
// halfDepth }) and byHeight (each sprite sorts on its own among tokens and tiles, at its piece's elevation).
export function drawDoorPieces(door, pieces, mode, options = {}) {
  try {
    const img = doorImageSet(door, pieces.length, mode);
    if (!img) return;
    prepare(img, door.doc, options);
    for (let i = 0; i < pieces.length; i++) drawPiece(img, img.sprites[i], pieces[i]);
  } catch (err) {
    console.error(`${MODULE_ID} | door images failed; showing Foundry's door image instead:`, err);
    removeDoorImages(door);
  }
}

function fadeOf(doorId) {
  const doc = wallDocOf(doorId);
  return doc ? doorFlags(doc).overheadOpacity : FLAG_SCHEMA.overheadOpacity.default;
}

const hiddenSecret = doc => Number(doc.door) === CONST.WALL_DOOR_TYPES.SECRET && !game.user?.isGM;

// Foundry hides its door image whenever its own visibility test of the door fails, and a moving panel sits where it
// tests. So the pieces show when Foundry shows its image, or when the door is on the viewed level, except a secret
// door hidden from a player.
function doorImageShown(doc, img) {
  const mesh = img.meshes[0];
  if (!mesh || mesh.destroyed || mesh.visible !== false) return true;
  if (!doc || hiddenSecret(doc)) return false;
  return !!canvas.edges?.has?.(realEdgeId(doc));
}

// A door that changes level or visibility shows a few frames later at most.
const SHOWN_CHECK_FRAMES = 6;
const FADE_STEP = 0.15;

let shownCheckFrame = 0;

const eased = (from, to) => (Math.abs(from - to) > 0.01 ? from + (to - from) * FADE_STEP : to);

function syncShown(id, img) {
  const shown = doorImageShown(wallDocOf(id), img);
  if (img.container.visible !== shown) img.container.visible = shown;
  for (const sprite of img.loose) if (sprite.renderable !== shown) sprite.renderable = shown;
}

// The piece draws over a token that stands under it, lower than it.
function coversToken(sprite, token) {
  const c = token.center;
  const reach = Math.max(Math.abs(sprite.width), Math.abs(sprite.height)) / 2;
  if (!c || Math.hypot(c.x - sprite.x, c.y - sprite.y) > reach + (token.w ?? token.width ?? 0) / 4) return false;
  return (Number(token.document?.elevation) || 0) < sprite.elevation;
}

function fadeLoose(id, img, tokens) {
  for (const sprite of img.loose) {
    if (sprite.destroyed || !sprite.visible) continue;
    const under = Number.isFinite(Number(sprite.elevation)) && tokens.some(t => coversToken(sprite, t));
    const { alpha = 1, fade = 1 } = opacity.get(sprite) ?? {};
    const next = eased(fade, under ? fadeOf(id) : 1);
    if (next === fade) continue;
    opacity.set(sprite, { alpha, fade: next });
    sprite.alpha = alpha * next;
  }
}

function fadeContainer(id, img, tokens) {
  const target = tokens.some(t => t.center && underArea(img.fade, t.center)) ? fadeOf(id) : 1;
  const alpha = img.container.alpha ?? 1;
  const next = eased(alpha, target);
  if (next !== alpha) img.container.alpha = next;
}

// Every frame: pieces drawn overhead fade like Foundry's overhead tiles while one of the viewing tokens is under them.
// `viewers()` answers those tokens.
export function fadeDoorImages(doors, viewers) {
  const checkShown = ++shownCheckFrame % SHOWN_CHECK_FRAMES === 0;
  for (const { id, images: img } of doors) {
    if (!img) continue;
    if (checkShown || doors.motions.has(id)) syncShown(id, img);
    if (img.container.destroyed) continue;
    if (img.loose.size) fadeLoose(id, img, viewers());
    if (img.fade) fadeContainer(id, img, viewers());
  }
}
