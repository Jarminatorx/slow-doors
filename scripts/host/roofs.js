import { onRoofSide, pointInPolygon } from "../core/segment.js";
import { doorFlags } from "./flags.js";
import { eyeOf, heightsApply } from "./heights.js";
import { doorMeshesOf } from "./images.js";
import { MODULE_ID } from "./settings.js";
import { wallDocOf } from "./walls.js";

const ROOF_FILL = 0x3b3f46, ROOF_EDGE = 0x1f2125;

// A roofed door's roof, drawn over its footprint at Door Top for this client. `roof`: { polygon, top, wallTop, angle }, or null to drop it.
export function syncRoof(door, roof) {
  const doorDoc = door.doc;
  if (!roof || typeof PIXI?.Graphics !== "function") {
    if (door.roof) dropRoof(door);
    return;
  }
  let entry = door.roof;
  if (!entry || entry.g.destroyed) {
    const g = new PIXI.Graphics();
    const mesh = doorMeshesOf(doorDoc)[0];
    (mesh?.parent ?? canvas.primary)?.addChild(g);
    // Just under tokens at the same elevation: showRoofs sets its elevation so the viewing tokens draw above it.
    const layers = foundry.canvas?.groups?.PrimaryCanvasGroup?.SORT_LAYERS;
    g.sortLayer = (layers?.TOKENS ?? 700) - 1;
    g.elevation = roof.top;
    if (g.parent) g.parent.sortDirty = true;
    g.visible = false;
    entry = { g, roof, key: "", doorId: doorDoc.id };
    door.roof = entry;
  }
  entry.roof = roof;
  entry.overhead = doorFlags(doorDoc).roofOverhead;
  entry.fadeTo = doorFlags(doorDoc).overheadOpacity;
  const image = doorFlags(doorDoc).roofImage;
  const key = roof.polygon.map(p => p.map(v => Math.round(v)).join(",")).join(";") + `|${image ?? ""}`;
  if (key !== entry.key) {
    entry.key = key;
    entry.g.clear();
    entry.g.lineStyle?.(2, ROOF_EDGE, 1);
    entry.g.beginFill(ROOF_FILL, 1);
    entry.g.drawPolygon(roof.polygon.flat());
    entry.g.endFill();
    syncRoofImage(entry, roof, image);
  }
}

// The Roof Image, cut to the roof's outline. The plain roof shows until it loads, and if it cannot.
function syncRoofImage(entry, roof, src) {
  const old = entry.image;
  if (old && old.src === src) return placeRoofImage(entry, roof);
  if (old) {
    if (!old.sprite.destroyed) old.sprite.destroy({ texture: false });
    if (!old.mask.destroyed) old.mask.destroy();
    entry.image = null;
  }
  if (!src || typeof PIXI?.Sprite !== "function") return;
  const load = foundry.canvas?.loadTexture ?? globalThis.loadTexture;
  if (typeof load !== "function") return;
  const want = src;
  Promise.resolve(load(src)).then(texture => {
    const doc = wallDocOf(entry.doorId);
    if (!texture || entry.g.destroyed || (doc && doorFlags(doc).roofImage !== want)) return;
    const sprite = new PIXI.Sprite(texture), mask = new PIXI.Graphics();
    sprite.anchor?.set(0.5);
    sprite.mask = mask;
    entry.g.addChild(mask, sprite);
    entry.image = { src: want, sprite, mask };
    placeRoofImage(entry, entry.roof);
  }).catch(err => console.warn(`${MODULE_ID} | roof image ${src} didn't load:`, err));
}

function placeRoofImage(entry, roof) {
  const img = entry.image;
  if (!img || !roof?.polygon?.length) return;
  const a = roof.angle ?? 0, ca = Math.cos(-a), sa = Math.sin(-a);
  const pts = roof.polygon.map(([x, y]) => [x * ca - y * sa, x * sa + y * ca]);
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
  const cb = Math.cos(a), sb = Math.sin(a);
  img.sprite.position.set(cx * cb - cy * sb, cx * sb + cy * cb);
  img.sprite.rotation = a;
  img.sprite.width = Math.max(maxX - minX, 1);
  img.sprite.height = Math.max(maxY - minY, 1);
  img.mask.clear();
  img.mask.beginFill(0xffffff, 1);
  img.mask.drawPolygon(roof.polygon.flat());
  img.mask.endFill();
}

export function dropRoof(door) {
  const entry = door.roof;
  door.roof = null;
  if (!entry.g.destroyed) { entry.g.parent?.removeChild(entry.g); entry.g.destroy?.({ children: true, texture: false }); }
}

export function anyRoof(doors) {
  for (const door of doors) if (door.roof) return true;
  return false;
}

// A roof shows for the viewing tokens whose eye sees its top: above it on its side of the wall, or above the whole wall.
// It sits just under the lowest such token, so tokens lower down, inside, stay under it. It never shows without
// height-aware sight. An overhead roof shows to everyone and fades while one of the tokens is under it.
export function showRoofs(doors, tokens) {
  const heights = heightsApply();
  for (const door of doors) {
    const entry = door.roof;
    if (!entry) continue;
    if (entry.g.destroyed) { door.roof = null; continue; }
    const roof = entry.roof;
    const sees = t => {
      const eye = eyeOf(t) ?? -Infinity;
      if (!(eye > roof.top)) return false;
      if (eye > roof.wallTop) return true;
      const c = t.center ?? t.document;
      return !Number.isFinite(c?.x) || !Number.isFinite(c?.y) || onRoofSide(roof, c);
    };
    const above = heights ? tokens.filter(sees) : [];
    if (!above.length && entry.overhead) {
      if (!entry.g.visible) entry.g.visible = true;
      const under = tokens.some(t => {
        const c = t.center, eye = eyeOf(t) ?? (Number(t.document?.elevation) || 0);
        return c && eye <= roof.top && pointInPolygon(roof.polygon, c.x, c.y);
      });
      const alpha = under ? entry.fadeTo : 1;
      if (entry.g.alpha !== alpha) entry.g.alpha = alpha;
      if (entry.g.elevation !== roof.top) { entry.g.elevation = roof.top; if (entry.g.parent) entry.g.parent.sortDirty = true; }
      continue;
    }
    if (entry.g.alpha !== 1) entry.g.alpha = 1;
    const shown = above.length > 0;
    if (entry.g.visible !== shown) entry.g.visible = shown;
    if (!shown) continue;
    const lowest = Math.min(...above.map(t => Number(t.document?.elevation) || 0));
    const elevation = Math.min(roof.top, lowest - 0.01);
    if (entry.g.elevation !== elevation) {
      entry.g.elevation = elevation;
      if (entry.g.parent) entry.g.parent.sortDirty = true;
    }
  }
}
