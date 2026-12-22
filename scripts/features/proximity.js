import { distanceToSegment } from "../core/segment.js";
import { doors } from "../host/doors.js";
import { doorFlags } from "../host/flags.js";
import { doorwayGap, tokenSpan } from "../host/heights.js";
import { MODULE_ID, isGloballyDisabled, log } from "../host/settings.js";
import { onFirstScene } from "../host/ticker.js";
import { doorTouchSegments } from "../doors/door-shapes.js";
import { isProximityDoor } from "../doors/door-state.js";

const PROXIMITY_CHECK_MS = 200;
let proximityElapsed = 0;
// Counts the checks: a door acts on its `near` of the check before, so one that was no proximity door then starts afresh.
let proximityCheck = 0;

// One client writes: the active GM's.
function isProximityWriter() {
  if (!game.user?.isGM) return false;
  const active = game.users?.activeGM;
  return !active || active === game.user;
}

// Acts on changes only, so a door opened or closed by hand is left alone. The tokens are read as drawn: a door opens as a
// token visibly arrives. A token reaches a door through the doorway's height band.
export function checkProximityDoors() {
  // PIXI hands a listener a frame ratio: read the ticker's own deltaMS.
  proximityElapsed += canvas.app?.ticker?.deltaMS ?? PROXIMITY_CHECK_MS;
  if (proximityElapsed < PROXIMITY_CHECK_MS) return;
  proximityElapsed = 0;
  if (!canvas.ready || isGloballyDisabled() || !isProximityWriter()) return;
  const d = canvas.dimensions;
  const perUnit = d?.distancePixels ?? (d ? d.size / d.distance : 0);
  // Any token, except ones the GM has hidden (invisible or stealthy tokens still count).
  const tokens = (canvas.tokens?.placeables ?? []).filter(t => !t.document?.hidden && t.center)
    .map(t => ({ c: t.center, span: tokenSpan(t.document) }));
  const { OPEN, CLOSED, LOCKED } = CONST.WALL_DOOR_STATES;
  const updates = [];
  proximityCheck++;
  for (const wall of canvas.walls.placeables) {
    const doc = wall.document;
    if (!isProximityDoor(doc)) continue;
    const reachUnits = doorFlags(doc).proximityDistance;
    const touch = doorTouchSegments(doc);
    const near = tokens.some(({ c, span }) => {
      const up = doorwayGap(doc, span);
      if (up > reachUnits) return false;
      const flat = Math.sqrt(reachUnits * reachUnits - up * up) * perUnit;
      return touch.some(seg => distanceToSegment(c, seg) <= flat);
    });
    const { caches } = doors.ensure(doc);
    const before = caches.nearCheck === proximityCheck - 1 ? caches.near : undefined;
    caches.near = near;
    caches.nearCheck = proximityCheck;
    if (before === undefined || before === near || doc.ds === LOCKED) continue; // only act on a change
    const ds = near ? OPEN : CLOSED;
    if (doc.ds !== ds) updates.push({ _id: doc.id, ds });
  }
  if (updates.length) {
    log(`proximity: ${updates.map(u => `${u._id}->${u.ds}`).join(", ")}`);
    canvas.scene.updateEmbeddedDocuments("Wall", updates, { slowDoorsProximity: true, render: false })
      .catch(err => console.error(`${MODULE_ID} | proximity door update failed:`, err));
  }
}

export const proximity = {
  id: "proximity",
  hooks: { canvasReady: onFirstScene(checkProximityDoors) }
};
