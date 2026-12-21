import { applyDestroyedLook, drawRestImages, wantsDoorImages } from "../host/door-pictures.js";
import { doors } from "../host/doors.js";
import { edgesGone } from "../host/edges.js";
import { doorMeshesOf, removeDoorImages } from "../host/images.js";
import { refreshPerception } from "../host/perception.js";
import { MODULE_ID } from "../host/settings.js";
import { onFirstScene } from "../host/ticker.js";

function isWallPreview(wall) {
  return !!(wall?.isPreview || wall?._original);
}

// Foundry redraws a door's image now and then, so ours goes back on top of the new one. A drag preview keeps Foundry's own.
export function syncRestImages(wall) {
  const doc = wall?.document;
  // A drag preview (a copy of the wall following the mouse) keeps Foundry's
  // own image; ours stay with the real wall, like Foundry's do.
  if (isWallPreview(wall)) return;
  if (!doc?.door || !canvas.ready || doors.motions.has(doc.id)) return;
  const img = doors.get(doc.id)?.images;
  if (img && !img.container.destroyed && img.meshes[0] === doorMeshesOf(doc)[0] && img.coordsKey === doc.c.join()) {
    for (const m of img.meshes) if (m.renderable) m.renderable = false;
    return;
  }
  if (img || wantsDoorImages(doc)) drawRestImages(doc);
}

const IMAGE_CHECK_FRAMES = 20; // about 3 times a second
let imageCheckFrame = 0;

// Foundry swaps a door's image at moments no hook reports: a texture that finished loading, a settings change, another
// module moving a wall's points without a redraw.
export function keepDoorImagesCurrent() {
  if (!canvas.ready || ++imageCheckFrame % IMAGE_CHECK_FRAMES) return;
  try {
    // Deleted walls: the scene's own wall list is the source of truth.
    const sceneWalls = canvas.scene?.walls;
    if (sceneWalls?.has) {
      const gone = [...doors].filter(door => (door.images || doors.motions.has(door.id)) && !sceneWalls.has(door.id));
      for (const door of gone) forgetDoor(door.id);
    }
    for (const wall of canvas.walls?.doors ?? []) {
      if (isWallPreview(wall) || wall.destroyed) continue;
      const doc = wall.document;
      if (doors.motions.has(doc.id)) continue;
      const img = doors.get(doc.id)?.images;
      if (!wantsDoorImages(doc)) { if (img) removeDoorImages(doors.get(doc.id)); continue; }
      const meshes = doorMeshesOf(doc), mesh = meshes[0];
      if (!mesh?.texture?.baseTexture?.valid) continue;
      if (!img || img.container.destroyed || img.meshes[0] !== mesh || img.base !== mesh.texture.baseTexture
          || img.coordsKey !== doc.c.join() || meshes.some(m => m.renderable)) drawRestImages(doc);
    }
  } catch (err) {
    console.error(`${MODULE_ID} | door image check failed:`, err);
  }
}

export function forgetDoor(id) {
  const had = doors.get(id)?.edges.length;
  doors.dispose(id);
  if (had) edgesGone(id);
}

function dropDeletedDoor(doc) {
  if (!canvas.ready || doc.parent !== canvas.scene) return;
  const had = doors.get(doc.id)?.edges.length;
  forgetDoor(doc.id);
  if (had) refreshPerception(doc);
}

function redrawImages(wall) {
  applyDestroyedLook(wall);
  syncRestImages(wall);
}

export const doorImages = {
  id: "door-images",
  hooks: {
    canvasReady: onFirstScene(keepDoorImagesCurrent),
    refreshWall: redrawImages,
    deleteWall: dropDeletedDoor
  }
};
