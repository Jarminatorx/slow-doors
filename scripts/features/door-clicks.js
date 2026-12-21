import { doorEvent } from "../host/door-events.js";
import { doors } from "../host/doors.js";
import { doorFlags } from "../host/flags.js";
import { isGloballyDisabled, log } from "../host/settings.js";
import { wrap } from "../host/wrap.js";

function clickDoor(wrapped, event) {
  if (isGloballyDisabled()) return wrapped(event);
  const id = this.wall?.id || this.document?.id;
  // A click on a locked door: the Locked event, for the clicker's macros.
  const clicked = this.wall?.document || this.document;
  if (clicked?.ds === CONST.WALL_DOOR_STATES.LOCKED && doorFlags(clicked).enabled) {
    doorEvent(clicked, "locked", { runHere: true, userId: game.user?.id ?? null });
  }
  if (id && doors.motions.has(id)) {
    const wallDoc = this.wall?.document || this.document;
    if (wallDoc && doorFlags(wallDoc).lockout) {
      log(`click on door=${id} blocked by lockout (mid-transition)`);
      event.preventDefault();
      event.stopPropagation();
      return false;
    }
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
