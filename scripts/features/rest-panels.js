import { doors } from "../host/doors.js";
import { syntheticEdgeIds } from "../host/edges.js";
import { changesFlags, doorFlags } from "../host/flags.js";
import { heightsChanged } from "../host/heights.js";
import { touchesMural } from "../host/murals.js";
import { isGloballyDisabled, log, registerSettings } from "../host/settings.js";
import { applyDestroyedLook } from "../doors/door-pictures.js";
import { reapplyEdges, refreshRestPanel, resetAllAnimations, restoreDoorPanels } from "../doors/rest-panels.js";

// Wall fields that change a resting panel's shape or sense.
const PANEL_FIELDS = ["c", "door", "dir", "threshold", "animation", "move", "sight", "light", "sound"];

function drawRest() {
  resetAllAnimations();
  restoreDoorPanels();
}

// V14 rebuilds every Level's edges from the walls when a scene's edges are initialized, which drops the edges of this module
// and gives the real ones their walls' senses again. No perception refresh here: the rebuild is part of one, and could
// re-enter it. The hook may fire before core adds the wall edges, so the next frame looks for what is missing.
function layAfterRebuild() {
  if (!canvas.ready) return; // the initial scene draw is handled by canvasReady
  const placed = reapplyEdges();
  if (!placed.length) return;
  log(`initializeEdges: re-applied ${placed.length} synthetic edge(s)`);
  canvas.app.ticker.addOnce(() => {
    const present = new Set(syntheticEdgeIds());
    const missing = placed.filter(id => !present.has(id));
    if (!missing.length) return;
    log(`initializeEdges: ${missing.length} synthetic edge(s) missing one frame later, re-applying (hook fired before the rebuild finished)`);
    reapplyEdges();
    // Perception already ran without these edges; queue a recompute so
    // sources see them again.
    canvas.perception.update({ initializeVision: true, initializeLighting: true, initializeSounds: true });
  }, undefined, PIXI.UPDATE_PRIORITY.HIGH);
}

// A change of the door's state is the transition's.
function followSettings(doc, change) {
  if (isGloballyDisabled() || change.ds !== undefined) return;
  doorFlags(doc); // Kept as it was: every update reads the flags before the panel comes down. The hook traces hold this order.
  const touchesPanel = changesFlags(change) || heightsChanged(change)
    || PANEL_FIELDS.some(k => k in change)
    // The door's mural may now draw the door's sight, or cast its light, or stop.
    || (!!doc.door && touchesMural(change));
  if (!touchesPanel) return;
  if (!doc.door && !doors.get(doc.id)?.pieces) return; // plain wall, nothing of ours on it
  if (doors.motions.has(doc.id)) return; // the running transition keeps its settings until it ends
  log(`updateWall: door=${doc.id} settings changed, rebuilding resting panel`);
  refreshRestPanel(doc);
  applyDestroyedLook(doc.object);
}

export const restPanels = {
  id: "rest-panels",
  registerSettings() {
    registerSettings(drawRest);
  },
  hooks: {
    canvasReady: drawRest,
    initializeEdges: layAfterRebuild,
    updateWall: followSettings
  }
};
