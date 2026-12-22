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
    for (const sp of img.loose ?? []) { try { sp.parent?.removeChild(sp); sp.destroy({ texture: false }); } catch { /* gone */ } }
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
function createDoorImages(door, mesh, meshes, mode, count) {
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
  // The size Foundry draws the door image at: the texture times each mesh's scale, a double door being two meshes.
  const closedLength = meshes.reduce((sum, m) => sum + Math.abs(frame.width * (m.scale?.x ?? 1)), 0);
  const closedThickness = Math.abs(frame.height * (mesh.scale?.y ?? 1));
  // Foundry draws a double door as the texture on each half, the right half mirrored, and Flip Door Texture as a mirrored thickness.
  const halves = meshes.length >= 2;
  const flipY = (mesh.scale?.y ?? 1) < 0 ? -1 : 1;
  const img = { container, sprites, textures, meshes, mode, count, base, closedLength, closedThickness, halves, flipY, overhead: false, fade: null };
  door.images = img;
  return img;
}

// The door's pieces, reused while they still fit. null, with Foundry's image showing, when there is nothing to draw with.
// `mode`: "core" for Foundry's own image, "slice" for the texture cut into one stretch per piece, "tile" for the whole
// texture on each piece.
function doorImageSet(door, count, mode) {
  const meshes = doorMeshesOf(door.doc);
  const mesh = meshes[0];
  if (mode === "core" || !mesh?.texture?.baseTexture?.valid || count < 1) {
    removeDoorImages(door);
    return null;
  }
  let img = door.images;
  if (!img || img.container.destroyed || img.mode !== mode || img.count !== count
      || img.base !== mesh.texture.baseTexture || img.meshes[0] !== mesh) {
    removeDoorImages(door);
    img = createDoorImages(door, mesh, meshes, mode, count);
  }
  for (const m of meshes) if (m.renderable) m.renderable = false;
  return img;
}

// Draws a shape's images, or puts Foundry's image back when it has none.
export function drawShapeImages(door, images, mode) {
  if (!images?.pieces?.length || isDestroyedDoor(door.doc)) return removeDoorImages(door);
  drawDoorPieces(door, images.pieces, mode, images);
}

const LIFT_SCALE_PER_DOOR_HEIGHT = 1 / 3;   // about two thirds bigger at the top of Height Scatter 200%

// Draws the door texture on `pieces`, [{ segment, window }]: `window` is the stretch of the closed door the piece shows,
// 0 at c[0] and 1 at c[2], mirrored when it runs backwards.
// A piece may bring: hidden, alpha, thickness (times the door's), heightPx, band ([from, to] share of the texture's
// thickness), mirror (the index of Foundry's mesh to copy), liftShare (drawn bigger, as seen from above) and elevation.
// Options: thickness, overhead, fade (the area under which the pieces fade: { x, y, r } or { x, y, ux, uy, halfLength,
// halfDepth }) and byHeight (each sprite sorts on its own among tokens and tiles, at its piece's elevation).
export function drawDoorPieces(door, pieces, mode, { thickness: thicknessScale = 1, overhead = false, fade = null, byHeight = false } = {}) {
  const doorDoc = door.doc;
  try {
    const img = doorImageSet(door, pieces.length, mode);
    if (!img) return;
    const loose = img.loose ??= new Set();
    const host = img.container.parent;
    if (!byHeight && loose.size) { for (const sp of loose) if (!sp.destroyed) img.container.addChild(sp); loose.clear(); }
    if (img.overhead !== overhead) {
      img.overhead = overhead;
      sortLike(img.container, img.meshes[0], overhead);
    }
    img.fade = fade;
    img.coordsKey = doorDoc.c.join(); // where it was drawn: a wall moved without a redraw shows up
    if (!fade && img.container.alpha !== 1) img.container.alpha = 1;
    const [x1, y1, x2, y2] = doorDoc.c;
    const wallLength = Math.hypot(x2 - x1, y2 - y1) || 1;
    // Foundry may draw the door a little longer than the wall: its scale keeps closed pieces in line with its image.
    const lengthScale = img.closedLength / wallLength;
    const thickness = Math.max(img.closedThickness * thicknessScale, 0.01);
    const frame = img.base && img.meshes[0]?.texture.frame;
    pieces.forEach(({ segment: [ax, ay, bx, by], window: [w0, w1], hidden, alpha = 1, thickness: pieceThickness = 1, heightPx, band, mirror }, i) => {
      const sprite = img.sprites[i];
      if (hidden) { sprite.visible = false; return; }
      if (mirror !== undefined) {
        const m = img.meshes[mirror] ?? img.meshes[0];
        if (img.mode === "slice" && frame) {
          const t = sprite.texture;
          t.frame.x = frame.x; t.frame.y = frame.y; t.frame.width = frame.width; t.frame.height = frame.height;
          t.updateUvs();
        }
        sprite.visible = true;
        sprite.anchor.set(m.anchor?.x ?? 0.5, m.anchor?.y ?? 0.5);
        sprite.position.set(m.position?.x ?? m.x ?? 0, m.position?.y ?? m.y ?? 0);
        if (m.pivot && sprite.pivot) sprite.pivot.set?.(m.pivot.x, m.pivot.y);
        sprite.rotation = m.rotation ?? 0;
        sprite.scale.x = m.scale?.x ?? 1;
        sprite.scale.y = m.scale?.y ?? 1;
        sprite.alpha = (m.alpha ?? 1) * alpha;
        return;
      }
      let lo = clamp01(Math.min(w0, w1)), hi = clamp01(Math.max(w0, w1));
      let mirrored = false;
      if (img.halves) {
        if ((lo + hi) / 2 <= 0.5) { lo = lo * 2; hi = Math.min(hi, 0.5) * 2; }
        else { [lo, hi] = [(1 - hi) * 2, (1 - Math.max(lo, 0.5)) * 2]; mirrored = true; }
      }
      if (img.mode === "slice") {
        if (hi - lo < 1e-4 || !frame) { sprite.visible = false; return; }
        const [b0, b1] = band ?? [0, 1];
        const t = sprite.texture;
        t.frame.x = frame.x + frame.width * lo;
        t.frame.y = frame.y + frame.height * b0;
        t.frame.width = frame.width * (hi - lo);
        t.frame.height = frame.height * Math.max(b1 - b0, 1e-3);
        t.updateUvs();
      }
      sprite.visible = true;
      sprite.position.set((ax + bx) / 2, (ay + by) / 2);
      sprite.rotation = Math.atan2(by - ay, bx - ax);
      const lifted = 1 + Math.max(pieces[i].liftShare ?? 0, 0) * LIFT_SCALE_PER_DOOR_HEIGHT;
      sprite.width = Math.max(Math.hypot(bx - ax, by - ay) * lengthScale * lifted, 0.01);
      sprite.height = Math.max((heightPx ?? thickness * pieceThickness) * lifted, 0.01);
      if (byHeight && host) {
        if (sprite.parent !== host) { host.addChild(sprite); loose.add(sprite); }
        sprite.elevation = Number.isFinite(pieces[i].elevation) ? pieces[i].elevation : (img.container.elevation ?? 0);
        sprite.sortLayer = img.container.sortLayer;
        sprite.sort = img.container.sort ?? 0;
        sprite.renderable = img.container.visible !== false;
        host.sortDirty = true;
      }
      const fade = byHeight && host ? opacity.get(sprite)?.fade ?? 1 : 1;
      opacity.set(sprite, { alpha, fade });
      sprite.alpha = alpha * fade;
      sprite.scale.x = Math.abs(sprite.scale.x) * ((w1 < w0) !== mirrored ? -1 : 1);
      sprite.scale.y = Math.abs(sprite.scale.y) * img.flipY;
    });
  } catch (err) {
    console.error(`${MODULE_ID} | door images failed; showing Foundry's door image instead:`, err);
    removeDoorImages(door);
  }
}

function fadeOf(doorId) {
  const doc = wallDocOf(doorId);
  const usual = FLAG_SCHEMA.overheadOpacity.default;
  try { return doc ? doorFlags(doc).overheadOpacity : usual; } catch { return usual; }
}

// Foundry hides its door image whenever its own visibility test of the door fails, and a moving panel sits where it
// tests. So the pieces show when Foundry shows its image, or when the door is on the viewed level, except a secret
// door hidden from a player.
function doorImageShown(doc, img) {
  const mesh = img.meshes[0];
  if (!mesh || mesh.destroyed) return true;
  if (mesh.visible !== false) return true;
  if (!doc) return false;
  if (Number(doc.door) === (CONST.WALL_DOOR_TYPES?.SECRET ?? 2) && !game.user?.isGM) return false;
  return !!canvas.edges?.has?.(realEdgeId(doc));
}

// A door that changes level or visibility shows a few frames later at most.
const SHOWN_CHECK_FRAMES = 6;

let shownCheckFrame = 0;

// Every frame: pieces drawn overhead fade like Foundry's overhead tiles while one of the viewing tokens is under them.
// `viewers()` answers those tokens.
export function fadeDoorImages(doors, viewers) {
  const checkShown = ++shownCheckFrame % SHOWN_CHECK_FRAMES === 0;
  for (const { id, images: img } of doors) {
    if (!img) continue;
    if (checkShown || doors.motions.has(id)) {
      const shown = doorImageShown(wallDocOf(id), img);
      if (img.container.visible !== shown) img.container.visible = shown;
      for (const sp of img.loose ?? []) if (sp.renderable !== shown) sp.renderable = shown;
    }
    if (img.loose?.size && !img.container.destroyed) {
      // A piece at its own height fades while a viewing token, lower than it, is under it.
      const tokens = viewers();
      for (const sp of img.loose) {
        if (sp.destroyed || !sp.visible) continue;
        const e = Number(sp.elevation);
        const reach = Math.max(Math.abs(sp.width), Math.abs(sp.height)) / 2;
        const under = Number.isFinite(e) && tokens.some(t => {
          const c = t.center;
          if (!c || Math.hypot(c.x - sp.x, c.y - sp.y) > reach + (t.w ?? t.width ?? 0) / 4) return false;
          return (Number(t.document?.elevation) || 0) < e;   // the piece draws over this token
        });
        const target = under ? fadeOf(id) : 1;
        const { alpha = 1, fade: f = 1 } = opacity.get(sp) ?? {};
        const next = Math.abs(f - target) > 0.01 ? f + (target - f) * 0.15 : target;
        if (next !== f) { opacity.set(sp, { alpha, fade: next }); sp.alpha = alpha * next; }
      }
    }
    if (!img.fade || img.container.destroyed) continue;
    const tokens = viewers();
    const target = tokens.some(t => t.center && underArea(img.fade, t.center)) ? fadeOf(id) : 1;
    const alpha = img.container.alpha ?? 1;
    if (Math.abs(alpha - target) > 0.01) img.container.alpha = alpha + (target - alpha) * 0.15;
    else if (alpha !== target) img.container.alpha = target;
  }
}
