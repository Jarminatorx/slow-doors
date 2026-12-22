import { doors } from "../host/doors.js";
import { doorFlags } from "../host/flags.js";
import { isGloballyDisabled, log } from "../host/settings.js";
import { wrap } from "../host/wrap.js";
import { doorEvent } from "../doors/door-events.js";

function clickDoor(wrapped, event) {
  if (isGloballyDisabled()) return wrapped(event);
  const doc = this.wall?.document || this.document;
  if (!doc) return wrapped(event);
  if (doc.ds === CONST.WALL_DOOR_STATES.LOCKED && doorFlags(doc).enabled) {
    doorEvent(doc, "locked", { runHere: true, userId: game.user?.id ?? null });
  }
  if (doors.motions.has(doc.id) && doorFlags(doc).lockout) {
    log(`click on door=${doc.id} blocked by lockout (mid-transition)`);
    event.preventDefault();
    event.stopPropagation();
    return false;
  }
  return wrapped(event);
}

export const doorClicks = {
  id: "door-clicks",
  init() {
    // MIXED: a click on a locked-out door never reaches core.
    wrap("foundry.canvas.containers.DoorControl.prototype._onMouseDown", clickDoor, "MIXED");
  }
};
