// Slow Doors macro: Relock on close.
// Put it in a door's Macros list and tick Closed. Whenever the door finishes
// closing, it locks again (a spring lock, a cell door, a vault).
// When a player closes it, the lock goes to the GM's computer, so a GM must
// be connected.
// Suits any door type.
// @name Relock on close
// @folder Door logic
// @img icons/svg/padlock.svg
// @events closed
const DELAY_MS = 300;   // a short click after it shuts

const api = game.modules.get("slow-doors")?.api;
if (!api?.resolveDoor) return ui.notifications.warn("Slow Doors 2.1.0 or later is needed for this macro.");
const doorDoc = api.resolveDoor(scope);
if (!doorDoc) return ui.notifications.warn("Run this from a door's Closed event, or select a door first.");

setTimeout(() => {
  if (doorDoc.ds !== CONST.WALL_DOOR_STATES.CLOSED) return;   // opened again, or already locked
  api.setDoorState(doorDoc.id, "locked");
}, DELAY_MS);
