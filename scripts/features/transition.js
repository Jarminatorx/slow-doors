import { easeInOut } from "../core/ease.js";
import { DOOR_EVENT } from "../core/flag-schema.js";
import { durationMs } from "../core/swing-timing.js";
import { typeOf } from "../types/registry.js";
import { doors } from "../host/doors.js";
import { doorEdgeCollections, doorInView, edgeClassOf, setRealEdgeSense } from "../host/edges.js";
import { doorFlags, isDestroyedDoor } from "../host/flags.js";
import { getWallBounds } from "../host/heights.js";
import { refreshPerception } from "../host/perception.js";
import { MODULE_ID, debugEnabled, isGloballyDisabled, log } from "../host/settings.js";
import { markDoorBusy } from "../doors/busy-icon.js";
import { doorEvent, doorTiming } from "../doors/door-events.js";
import { drawRestImages } from "../doors/door-pictures.js";
import { deleteDoorEdgesOnly } from "../doors/door-pieces.js";
import { closeEcho, slamsShut, wantsCloseEcho } from "../doors/door-pushes.js";
import { doorBarLayout } from "../doors/door-shapes.js";
import { closedSense, doorAnimation } from "../doors/door-state.js";
import { run } from "../doors/movement.js";
import { refreshRestPanel } from "../doors/rest-panels.js";

// Traces the moving leaves with a panel of this module's own, which blocks throughout. Every client runs its own copy in
// response to the same replicated `ds`.
// Opening: the real Edge stops blocking the instant `ds` flips, so the panel keeps the doorway blocked until the leaf has
// moved, then stays as the open leaf.
// Closing: the real Edge blocks again at once, too early for the picture, so its sense is held open until the panel arrives.
export function animateDoorEdges(doorDoc, targetState, { userId = null, loop = false } = {}) {
  const opens = targetState === 1;
  const report = reportFor(userId);
  const finished = () => doorEvent(doorDoc, opens ? "opened" : "closed", report);
  // The timing stays as the movement starts; a frame reads every other setting itself.
  const { duration, strength, direction, animType } = doorAnimation(doorDoc);
  log(`animateDoorEdges: door=${doorDoc.id} targetState=${targetState} duration=${duration} strength=${strength} animType=${animType} direction=${direction}`);

  const door = doors.ensure(doorDoc);
  const interrupted = door.motion;
  const type = typeOf(animType);
  if (type.snapsShut && !opens) return snapShut(doorDoc, interrupted, finished);
  if (!doorInView(doorDoc)) return jumpUnseen(doorDoc, interrupted, duration, finished);
  const from = startOpenness(interrupted, opens);
  // Before the slam is read: a pushed door's motion names the mode its picture is drawn in.
  interrupted?.cancel("superseded");
  // The wall window's Loop plays no echoes, so a looped door closes at its usual ease.
  const echoes = !opens && !loop;
  const slams = echoes && slamsShut(doorDoc);
  if (!edgeClassOf(doorDoc)) {
    console.warn(`${MODULE_ID} | animateDoorEdges: no real edge found for door=${doorDoc.id}, aborting transition`);
    return;
  }
  logBounds(doorDoc);

  run(door, {
    targetState,
    duration,
    slam: slams,
    // Only closing needs the real Edge held open: opening, it stops blocking the instant `ds` flips.
    holds: !opens,
    motion: easedMotion(from, targetState, durationMs(duration), easeOf(type, slams)),
    onFrame: blastReporter(doorDoc, opens ? type.explodesAt({ duration }) : null, from, report),
    onEnd(outcome) {
      log(`animateDoorEdges: finishing door=${doorDoc.id} targetState=${targetState} outcome=${outcome}`);
      if (outcome !== "complete") return;
      finished();
      if (echoes) echoIfWanted(doorDoc);
    }
  });
}

const reportFor = userId => ({ runHere: userId === game.user?.id, userId });

// A newer transition reverses from wherever the running one had got to, over its own full duration.
function startOpenness(interrupted, opens) {
  if (Number.isFinite(interrupted?.openness)) return interrupted.openness;
  return opens ? 0 : 1;
}

// A Blast door stays in pieces until it shuts, and shuts at once. The real Edge already blocks.
function snapShut(doorDoc, interrupted, finished) {
  interrupted?.cancel("superseded");
  try { setRealEdgeSense(doorDoc, closedSense(doorDoc)); } catch { /* best-effort */ }
  deleteDoorEdgesOnly(doorDoc.id);
  drawRestImages(doorDoc);
  if (!doors.motions.has(doorDoc.id)) markDoorBusy(doorDoc, false);
  if (canvas.ready) refreshPerception(doorDoc);
  log(`animateDoorEdges: blast door=${doorDoc.id} snapped closed`);
  finished();
}

// Nobody sees a door move on another scene or an unviewed level: it goes straight to its end state, and its Opened or
// Closed macro still fires when the animation would have finished.
function jumpUnseen(doorDoc, interrupted, duration, finished) {
  if (doorDoc.parent === canvas.scene) {
    interrupted?.cancel("superseded");
    refreshRestPanel(doorDoc);
    markDoorBusy(doorDoc, false);
  }
  log(`animateDoorEdges: door=${doorDoc.id} not in view, jumped to its end state`);
  setTimeout(finished, durationMs(duration));
}

function logBounds(doorDoc) {
  if (!debugEnabled()) return;
  const { bottom, top } = getWallBounds(doorDoc);
  const levels = doorEdgeCollections(doorDoc).map(c => c.level?.id ?? "(viewed)").join(",");
  log(`animateDoorEdges: door=${doorDoc.id} bounds=${bottom}..${top} levels=${levels} bars=${doorBarLayout(doorDoc).length}`);
}

const linear = p => p, speedingUp = p => p * p;

// A type that times its own phases takes plain elapsed time.
function easeOf(type, slams) {
  if (type.ease === "linear") return linear;
  return slams ? speedingUp : easeInOut;
}

const easedMotion = (from, to, ms, ease) => elapsed => {
  const share = Math.min(elapsed / ms, 1);
  return { openness: from + (to - from) * ease(share), done: share >= 1 };
};

// The blast event fires once, as the explosion starts.
function blastReporter(doorDoc, explodesAt, from, report) {
  let exploded = explodesAt === null || from >= explodesAt;
  return openness => {
    if (exploded || openness < explodesAt) return;
    exploded = true;
    doorEvent(doorDoc, DOOR_EVENT.blast, report);
  };
}

function echoIfWanted(doorDoc) {
  if (!doors.motions.has(doorDoc.id) && wantsCloseEcho(doorDoc)) closeEcho(doorDoc);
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

// Nothing to animate: a destroyed door keeps blocking nothing.
function restDestroyed(doc) {
  doors.motions.get(doc.id)?.cancel("cancelled");
  refreshRestPanel(doc);
}

function announce(doc, opens, options, userId) {
  const report = reportFor(userId);
  if (options?.slowDoorsProximity) doorEvent(doc, "proximity", report);
  doorEvent(doc, opens ? "opening" : "closing", { ...report, detail: { timing: doorTiming(doc, opens) } });
}

function followState(doc, change, options, userId) {
  if (isGloballyDisabled() || change.ds === undefined) return;
  const { enabled } = doorFlags(doc);
  log(`updateWall: door=${doc.id} ds->${change.ds} enabled=${enabled}`);
  const door = doors.ensure(doc);
  const before = door.caches.seenState;
  door.caches.seenState = change.ds;
  if (!enabled) return;
  if (lockOnlyChange(before, change.ds)) return log(`updateWall: door=${doc.id} locked / unlocked while shut, nothing moves`);
  door.peek = null; // opening ends a peek; the animation takes over
  if (isDestroyedDoor(doc)) return restDestroyed(doc);
  const opens = change.ds === CONST.WALL_DOOR_STATES.OPEN; // locked = closed
  announce(doc, opens, options, userId);
  animateDoorEdges(doc, opens ? 1 : 0, { userId, loop: !!options?.slowDoorsLoop });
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
