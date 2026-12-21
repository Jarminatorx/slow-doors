import { DOOR_EVENT } from "../core/flag-schema.js";
import { typeOf } from "../types/registry.js";
import { markDoorBusy } from "../host/busy-icon.js";
import { doorEvent, doorTiming } from "../host/door-events.js";
import { drawRestImages } from "../host/door-pictures.js";
import { deleteDoorEdgesOnly } from "../host/door-pieces.js";
import { closeEcho, slamsShut, wantsCloseEcho } from "../host/door-pushes.js";
import { doorBarLayout } from "../host/door-shapes.js";
import { closedSense, doorAnimation } from "../host/door-state.js";
import { doors } from "../host/doors.js";
import { doorEdgeCollections, doorInView, edgeClassOf, setRealEdgeSense } from "../host/edges.js";
import { doorFlags, isDestroyedDoor } from "../host/flags.js";
import { getWallBounds } from "../host/heights.js";
import { run } from "../host/movement.js";
import { refreshPerception } from "../host/perception.js";
import { refreshRestPanel } from "../host/rest-panels.js";
import { MODULE_ID, debugEnabled, isGloballyDisabled, log } from "../host/settings.js";

// Traces the moving leaves with a panel of this module's own, which blocks throughout. Every client runs its own copy in
// response to the same replicated `ds`.
// Opening: the real Edge stops blocking the instant `ds` flips, so the panel keeps the doorway blocked until the leaf has
// moved, then stays as the open leaf.
// Closing: the real Edge blocks again at once, too early for the picture, so its sense is held open until the panel arrives.
export function animateDoorEdges(doorDoc, targetState, { userId = null, loop = false } = {}) {
  const runHere = userId === game.user?.id;
  const finishedEvent = () => doorEvent(doorDoc, targetState === 1 ? "opened" : "closed", { runHere, userId });
  // The timing stays as the movement starts; a frame reads every other setting itself.
  const { duration, strength, direction, animType } = doorAnimation(doorDoc);
  log(`animateDoorEdges: door=${doorDoc.id} targetState=${targetState} duration=${duration} strength=${strength} animType=${animType} direction=${direction}`);

  // A newer transition on the same door replaces the running one and reverses
  // from wherever that one had got to (0 closed .. 1 open), over its own full duration.
  const door = doors.ensure(doorDoc);
  const interrupted = door.motion;
  const toOpenness = targetState === 1 ? 1 : 0;

  // Blast doors don't reassemble: closing is instant. The real Edge already
  // blocks (the door is closed), so just clear what the blast left behind.
  const type = typeOf(animType);
  if (type.snapsShut && targetState === 0) {
    interrupted?.cancel("superseded");
    try { setRealEdgeSense(doorDoc, closedSense(doorDoc)); } catch { /* best-effort */ }
    deleteDoorEdgesOnly(doorDoc.id);
    drawRestImages(doorDoc);
    if (!doors.motions.has(doorDoc.id)) markDoorBusy(doorDoc, false);
    if (canvas.ready) refreshPerception(doorDoc);
    log(`animateDoorEdges: blast door=${doorDoc.id} snapped closed`);
    finishedEvent();
    return;
  }
  // Nobody sees a door move on another scene or a level not being viewed:
  // it goes straight to its end state (no per-frame work), and its Opened /
  // Closed macro still fires when the animation would have finished.
  if (!doorInView(doorDoc)) {
    const ms = Number(duration) > 0 ? Number(duration) : 1500;
    if (doorDoc.parent === canvas.scene) {
      interrupted?.cancel("superseded");
      refreshRestPanel(doorDoc);
      markDoorBusy(doorDoc, false);
    }
    log(`animateDoorEdges: door=${doorDoc.id} not in view, jumped to its end state`);
    setTimeout(finishedEvent, ms);
    return;
  }
  const fromOpenness = Number.isFinite(interrupted?.openness) ? interrupted.openness : 1 - toOpenness;
  // Before the slam is read: a pushed door's motion names the mode its picture is drawn in.
  interrupted?.cancel("superseded");

  // Closing with a Closing Echo on a door we draw: it speeds up into the
  // frame (not while the wall window's Loop runs it: no echoes there).
  const slams = targetState === 0 && !loop && slamsShut(doorDoc);

  if (!edgeClassOf(doorDoc)) {
    console.warn(`${MODULE_ID} | animateDoorEdges: no real edge found for door=${doorDoc.id}, aborting transition`);
    return;
  }

  if (debugEnabled()) {
    const { bottom, top } = getWallBounds(doorDoc);
    const levels = doorEdgeCollections(doorDoc).map(c => c.level?.id ?? "(viewed)").join(",");
    log(`animateDoorEdges: door=${doorDoc.id} bounds=${bottom}..${top} levels=${levels} bars=${doorBarLayout(doorDoc).length}`);
  }

  // The blast event fires once, as the explosion starts.
  const explodesAt = targetState === 1 ? type.explodesAt({ duration }) : null;
  let exploded = explodesAt === null || fromOpenness >= explodesAt;

  const safeDuration = Number.isFinite(duration) && duration > 0 ? duration : 1500;
  const easeInOut = p => (p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2);
  // A type that times its own phases takes plain elapsed time.
  const ease = type.ease === "linear" ? (p => p) : slams ? (p => p * p) : easeInOut;

  run(door, {
    targetState,
    duration,
    slam: slams,
    // Only closing needs the real Edge held open: opening, it stops blocking the instant `ds` flips.
    holds: targetState === 0,
    motion(elapsed) {
      const linear = Math.min(elapsed / safeDuration, 1);
      return { openness: fromOpenness + (toOpenness - fromOpenness) * ease(linear), done: linear >= 1 };
    },
    onFrame(openness) {
      if (exploded || openness < explodesAt) return;
      exploded = true;
      doorEvent(doorDoc, DOOR_EVENT.blast, { runHere, userId });
    },
    onEnd(outcome) {
      log(`animateDoorEdges: finishing door=${doorDoc.id} targetState=${targetState} outcome=${outcome}`);
      if (outcome !== "complete") return;
      finishedEvent();
      if (targetState === 0 && !loop && !doors.motions.has(doorDoc.id) && wantsCloseEcho(doorDoc)) closeEcho(doorDoc);
    }
  });
}

// The state each door was last seen in, so a shut door being locked or unlocked replays no closing. A door not seen yet
// animates on any change.
function noteDoorStates() {
  for (const w of canvas.walls?.placeables ?? []) if (w.document?.door) doors.ensure(w.document).caches.seenState = w.document.ds;
}

function noteNewDoor(doc) { if (doc?.door) doors.ensure(doc).caches.seenState = doc.ds; }

function forgetState(doc) {
  const door = doors.get(doc?.id);
  if (door) door.caches.seenState = undefined;
}

// A change between closed and locked: nothing moves.
function lockOnlyChange(before, after) {
  const { OPEN } = CONST.WALL_DOOR_STATES;
  return before !== undefined && before !== OPEN && after !== OPEN;
}

function followState(doc, change, options, userId) {
  if (isGloballyDisabled() || change.ds === undefined) return;
  const { enabled } = doorFlags(doc);
  log(`updateWall: door=${doc.id} ds->${change.ds} enabled=${enabled}`);
  const door = doors.ensure(doc);
  const before = door.caches.seenState;
  door.caches.seenState = change.ds;
  if (!enabled) return;
  if (lockOnlyChange(before, change.ds)) { log(`updateWall: door=${doc.id} locked / unlocked while shut, nothing moves`); return; }
  door.peek = null; // opening ends a peek; the animation takes over
  if (isDestroyedDoor(doc)) { // nothing to animate; it keeps blocking nothing
    doors.motions.get(doc.id)?.cancel("cancelled");
    refreshRestPanel(doc);
    return;
  }
  const targetState = change.ds === CONST.WALL_DOOR_STATES.OPEN ? 1 : 0; // locked = closed
  const runHere = userId === game.user?.id;
  if (options?.slowDoorsProximity) doorEvent(doc, "proximity", { runHere, userId });
  doorEvent(doc, targetState === 1 ? "opening" : "closing", { runHere, userId, detail: { timing: doorTiming(doc, targetState === 1) } });
  animateDoorEdges(doc, targetState, { userId, loop: !!options?.slowDoorsLoop });
}

export const transition = {
  id: "transition",
  hooks: {
    canvasReady: noteDoorStates,
    createWall: noteNewDoor,
    deleteWall: forgetState,
    updateWall: followState
  }
};
