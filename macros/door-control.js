// Slow Doors macro: Door control.
// A tool for other macros and modules: opens, closes, toggles, locks or
// unlocks doors by Name. Call it from Monk's Active Tile Triggers (Run Macro,
// arguments: the door name, then the action), from another macro:
//   game.macros.getName("Door control").execute({ doors: ["Trap door"], action: "open" })
// or run it from the hotbar with DOORS and ACTION set (or doors selected).
// A player's lock or unlock goes to the GM's computer, so a GM must be
// connected.
// Suits any door type.
// @name Door control
// @folder Tools
// @img icons/svg/door-exit.svg
// @events manual
const DOORS = [];          // door names, used when nothing is passed in; empty: the selected doors
const ACTION = "toggle";   // open, close, toggle, lock or unlock

const api = game.modules.get("slow-doors")?.api;
if (!api?.setDoorState) return ui.notifications.warn("Slow Doors 1.47.17 or later is needed for this macro.");
// What was passed in: { doors, action } from execute(), or MATT's arguments.
const given = (typeof scope !== "undefined" && scope) || {};
const margs = (typeof args !== "undefined" && Array.isArray(args)) ? args : [];
const doorNames = [given.doors ?? margs[0] ?? DOORS].flat().filter(Boolean);
const todo = String(given.action ?? margs[1] ?? ACTION).toLowerCase();

const docs = doorNames.length
  ? doorNames.map(n => api.findDoor(n) ?? (ui.notifications.warn(`Door control: no door named "${n}" on this scene.`), null)).filter(Boolean)
  : canvas.walls.controlled.filter(w => w.document.door).map(w => w.document);
if (!docs.length) return ui.notifications.warn("Door control: name some doors, or select them first.");

const S = CONST.WALL_DOOR_STATES;
for (const doc of docs) {
  const target = { open: "open", close: "closed", unlock: "closed", lock: "locked",
    toggle: doc.ds === S.OPEN ? "closed" : "open" }[todo];
  if (!target) return ui.notifications.warn(`Door control: "${todo}" isn't an action (open, close, toggle, lock, unlock).`);
  if (todo === "toggle" && doc.ds === S.LOCKED) continue;   // a locked door doesn't toggle
  if (todo === "unlock" && doc.ds !== S.LOCKED) continue;     // unlocking an open door shouldn't shut it
  await api.setDoorState(doc.id, target);
}
