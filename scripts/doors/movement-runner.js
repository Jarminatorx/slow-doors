import { heldOpenSense, setRealEdgeSense } from "../host/edges.js";
import { edgesDue, movingRefresh, refreshPerception } from "../host/perception.js";
import { MODULE_ID } from "../host/settings.js";

const USUAL_FRAME_MS = 16.7;

const frameMs = () => canvas.app.ticker.deltaMS ?? USUAL_FRAME_MS;
const onCanvas = doc => canvas.ready && !!doc.parent?.walls?.has?.(doc.id);
const always = () => true;
const holdOpen = door => setRealEdgeSense(door.doc, heldOpenSense());

// Calls `frame(now)` on every tick, and `gone()` in its place once the door has left the canvas or `alive()` answers
// false. Answers the function that stops it.
function onTicks(doc, alive = always, frame, gone) {
  const tick = () => {
    if (!onCanvas(doc)) return gone();
    if (!alive()) return gone();
    frame(performance.now());
  };
  // HIGH: this frame's edges are in place before Foundry's render-flag pass.
  canvas.app.ticker.add(tick, undefined, PIXI.UPDATE_PRIORITY.HIGH);
  return () => canvas.app.ticker.remove(tick);
}

// `alive()` answers false once the look has lost its reason. The door's own movement draws in its place while one runs.
function easePicture(host, door, { motion, alive, onEnd }) {
  const begunAt = performance.now();
  let over = false;
  const end = reason => {
    if (over) return;
    over = true;
    stop();
    onEnd?.(reason);
  };
  const stop = onTicks(door.doc, alive, now => {
    const { done } = motion(now - begunAt, frameMs());
    if (!door.motion) host.drawRest(door);
    if (done) end("complete");
  }, () => end("ended"));
  return { cancel: end };
}

function move(host, door, spec) {
  const { motion: at, holds = false, returns = false, waitFor, onStart, onFrame, onEnd } = spec;
  const doc = door.doc;
  const requested = performance.now();
  let shut = null, last = null, begunAt = null, skipped = false, over = false;
  let stop = () => {};

  const skip = to => {
    // Kept as it was: a push skipped unseen reports the openness it was last drawn at, and its next seen frame waits its turn for edges.
    if (returns) return;
    last = to;
    skipped = true;
    onFrame?.(to.openness);
  };

  const paint = (to, edges) => {
    last = to;
    const shape = host.shape(door, motion, to);
    if (edges) host.lay(door, shape);
    else host.draw(door, shape);
    onFrame?.(to.openness);
  };

  // `first`: the frame a movement starts with. It and the last frame always run, and always lay edges.
  const frame = (to, now, first) => {
    const must = first || to.done;
    // Nobody here sees it and no light carries it into view.
    if (!must && host.unseen(door)) return skip(to);
    const edges = must || skipped || edgesDue(door, now);
    skipped = false;
    paint(to, edges);
    if (!edges) return;
    // The full refresh runs at the start and the end only: every frame, it queues more work than the renderer keeps up with.
    if (first) refreshPerception(door.doc);
    else movingRefresh(door);
  };

  const begin = () => {
    onStart?.(door);
    motion.graphic = spec.graphic ?? null;
    if (holds) {
      try { holdOpen(door); }
      catch (err) { console.error(`${MODULE_ID} | failed to hold the real edge open:`, err); }
    }
    shut = at(0, 0);
    frame(shut, performance.now(), true);
    begunAt = performance.now();
  };

  const settle = () => {
    if (returns && !canvas.ready) return;
    if (returns) host.backToRest(door);
    else if (motion.targetState === 0) host.shut(door);
    if (canvas.ready) refreshPerception(door.doc);
  };

  // `restore`: the door is still on the canvas and nobody else owns its cleanup.
  const end = (reason, restore = reason === "complete") => {
    if (over) return;
    over = true;
    stop();
    const finish = () => {
      // A movement that superseded this one may already own the record.
      if (door.motion === motion) door.motion = null;
      if (!door.motion) host.busy(door, false);
      if (restore) settle();
      onEnd?.(reason);
    };
    // Kept as it was: a movement that changes the door's state ends once its tick's work is done, after that frame's slowDoors.edgesChanged.
    if (returns) finish();
    else queueMicrotask(finish);
  };

  const safely = work => {
    try { work(); }
    catch (err) {
      console.error(`${MODULE_ID} | a door's frame failed, ending its movement early:`, err);
      end("ended", true);
    }
  };

  const motion = {
    targetState: spec.targetState ?? 0,
    duration: spec.duration,
    slam: spec.slam,
    coords: [...doc.c],
    get openness() { return last?.openness ?? 0; },
    // "superseded" or "cancelled": whoever cancels owns the cleanup.
    cancel: reason => end(reason, false),
    reapply() {
      if (begunAt === null) return [];
      if (holds) holdOpen(door);
      // Kept as it was: a push laid again lies shut until its next frame.
      if (returns) last = shut;
      return host.lay(door, host.shape(door, motion, last));
    }
  };

  door.motion?.cancel("superseded");
  door.motion = motion;
  if (!waitFor) safely(begin);
  if (over) return motion;

  stop = onTicks(doc, spec.alive, now => {
    // Wall ids repeat across copied scenes: an update of the other scene's wall takes the record with it.
    if (door.doc !== doc) door.doc = doc;
    if (begunAt === null) {
      if (waitFor(now - requested)) safely(begin);
      return;
    }
    host.busy(door, true);
    safely(() => {
      const to = at(now - begunAt, frameMs());
      frame(to, now, false);
      if (to.done) end("complete");
    });
  }, () => end("ended"));
  return motion;
}

/**
 * The one driver of every door movement. `run(door, spec)` answers the running motion.
 * `spec.motion(elapsedMs, frameMs)` answers `{ openness, done }` and an optional `shapeArgs`, which `host.shape` receives.
 *   targetState, duration, slam   what `door.motion` reports; a type's shape reads them
 *   holds      the real edge stays open while the door moves
 *   returns    the door's state stays as it was: the movement ends inside its last tick and the door goes back to rest
 *   waitFor(waitedMs)   the first frame waits for a tick on which this answers true; without it, it runs at once
 *   graphic    the mode the door's image is drawn in from its first frame, where it differs from the door's own
 *   picture    the movement draws the door at rest and lays nothing: no motion on the record, no edges, no perception
 *   alive(), onStart(door), onFrame(openness), onEnd(reason)
 * `host` is what the runner asks of its caller, each call taking the door's record: shape, lay, draw, drawRest,
 * unseen, busy, shut, backToRest.
 */
export function movementRunner(host) {
  return { run: (door, spec) => (spec.picture ? easePicture(host, door, spec) : move(host, door, spec)) };
}
