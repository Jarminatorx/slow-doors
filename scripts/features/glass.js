import { doors } from "../host/doors.js";
import { isGlassDoor } from "../host/edges.js";
import { DOOR_SIGHT_CHANGED, GLASS_CHANGED } from "../host/murals.js";
import { refreshPerception } from "../host/perception.js";
import { isGloballyDisabled } from "../host/settings.js";
import { wallDocOf } from "../host/walls.js";
import { refreshRestPanel } from "../doors/rest-panels.js";

function seeThroughChanged(doc) {
  const now = isGlassDoor(doc);
  const { caches } = doors.ensure(doc);
  const was = caches.seeThrough;
  caches.seeThrough = now;
  return was !== undefined && was !== now;
}

// A mural's Glass box changed. Murals names the wall by document, placeable or id, and names none for every wall. A door
// is placed again only when its see-through answer changed.
export function onMuralGlassChanged(wall) {
  const named = typeof wall === "string" ? wallDocOf(wall)
    : wall?.document ?? (wall?.documentName === "Wall" || wall?.c ? wall : null);
  const docs = named ? [named] : (canvas.walls?.placeables ?? []).map(w => w.document);
  for (const doc of docs) {
    if (!doc?.door || !seeThroughChanged(doc)) continue;
    if (!doors.motions.has(doc.id) && !isGloballyDisabled()) refreshRestPanel(doc);
  }
}

export const glass = {
  id: "glass",
  hooks: {
    [GLASS_CHANGED]: onMuralGlassChanged,
    // A door whose sight Murals starts or stops drawing is swept again, so its pieces come back or go on the same frame.
    [DOOR_SIGHT_CHANGED]: () => refreshPerception()
  }
};
