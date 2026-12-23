import { distanceToSegment } from "../core/segment.js";
import { doors } from "../host/doors.js";
import { doorFlags } from "../host/flags.js";
import { doorwayGap, tokenSpan } from "../host/heights.js";
import { MODULE_ID, SOCKET, isGloballyDisabled, log } from "../host/settings.js";
import { onFirstScene } from "../host/ticker.js";
import { doorTouchSegments } from "../doors/door-shapes.js";
import { isProximityDoor } from "../doors/door-state.js";

const PROXIMITY_CHECK_MS = 200;
let proximityElapsed = 0;
// Counts the checks: a door acts on its `near` of the check before, so one that was no proximity door then starts afresh.
let proximityCheck = 0;

// One client watches a scene's doors, and only a client that views the scene has its tokens: the active GM's, else the
// first GM's there, else the first player's.
function watchesDoors() {
  const { activeGM } = game.users;
  if (!activeGM) return game.user.isGM;
  if (activeGM === game.user) return true;
  const sceneId = canvas.scene.id;
  if (activeGM.viewedScene === sceneId) return false;
  const here = game.users.filter(u => u.active && u.viewedScene === sceneId);
  const gms = here.filter(u => u.isGM);
  const [first] = (gms.length ? gms : here).sort((a, b) => (a.id < b.id ? -1 : 1));
  return first === game.user;
}

// A GM moves the doors; a player's client asks the active GM's to.
function moveDoors(updates) {
  if (!game.user.isGM) {
    for (const { _id, ds } of updates) {
      game.socket.emit(SOCKET, { action: "proximity", sceneId: canvas.scene.id, doorId: _id, near: ds === CONST.WALL_DOOR_STATES.OPEN });
    }
    return;
  }
  canvas.scene.updateEmbeddedDocuments("Wall", updates, { slowDoorsProximity: true, render: false })
    .catch(err => console.error(`${MODULE_ID} | proximity door update failed:`, err));
}

// Acts on changes only, so a door opened or closed by hand is left alone. The tokens are read as drawn: a door opens as a
// token visibly arrives. A token reaches a door through the doorway's height band.
export function checkProximityDoors() {
  // PIXI hands a listener a frame ratio: read the ticker's own deltaMS.
  proximityElapsed += canvas.app?.ticker?.deltaMS ?? PROXIMITY_CHECK_MS;
  if (proximityElapsed < PROXIMITY_CHECK_MS) return;
  proximityElapsed = 0;
  // Counted on every client, so one that takes over from another starts afresh.
  proximityCheck++;
  if (!canvas.ready || isGloballyDisabled() || !watchesDoors()) return;
  const d = canvas.dimensions;
  const perUnit = d?.distancePixels ?? (d ? d.size / d.distance : 0);
  // Any token, except ones the GM has hidden (invisible or stealthy tokens still count).
  const tokens = (canvas.tokens?.placeables ?? []).filter(t => !t.document?.hidden && t.center)
    .map(t => ({ c: t.center, span: tokenSpan(t.document) }));
  const { OPEN, CLOSED, LOCKED } = CONST.WALL_DOOR_STATES;
  const updates = [];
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
    moveDoors(updates);
  }
}

export const proximity = {
  id: "proximity",
  hooks: { canvasReady: onFirstScene(checkProximityDoors) }
};
