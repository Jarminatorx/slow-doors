// Slow Doors macro: Auto-close.
// Put it in a door's Macros list and tick Opened. Once the door has finished
// opening, it closes itself again after DELAY seconds (unless someone has
// closed it, or it is moving, by then).
// Suits any door type. Proximity doors already close themselves; use it on
// clicked doors. The timer runs on the computer of whoever opened the door:
// if they reload before it fires, the door stays open.
// @name Auto-close
// @folder Door logic
// @img icons/svg/door-exit.svg
// @events opened
const DELAY = 6;   // seconds the door stays open

const api = game.modules.get("slow-doors")?.api;
if (!api?.resolveDoor) return ui.notifications.warn("Slow Doors 2.1.0 or later is needed for this macro.");
const doorDoc = api.resolveDoor(scope);
if (!doorDoc) return ui.notifications.warn("Run this from a door's Opened event, or select a door first.");

// A newer opening replaces an older timer (kept on this computer only).
const stamp = (doorDoc._sdAutoClose = Symbol("auto-close"));
setTimeout(async () => {
  if (doorDoc._sdAutoClose !== stamp) return;
  if (doorDoc.ds !== CONST.WALL_DOOR_STATES.OPEN || api.isDoorMoving(doorDoc.id)) return;
  await api.setDoorState(doorDoc.id, "closed");
}, DELAY * 1000);
