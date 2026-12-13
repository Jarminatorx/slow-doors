// Slow Doors macro: Chain reaction.
// Put it in a door's Macros list and tick Opened and Closed. When this door
// finishes opening, the doors named in NEXT open one after another; when it
// finishes closing, they close. Give each door a Name in its Slow Doors
// section. Doors already where they should be are skipped, so two doors may
// list each other.
// Run it by hand with a door selected to send its current state down the chain.
// Suits any door type (a gate run, a row of blast shutters, a portcullis
// that follows the drawbridge). A locked door in the chain is opened by the
// GM's computer, so a GM must be connected; a player can open unlocked ones.
// @name Chain reaction
// @folder Door logic
// @img icons/svg/clockwork.svg
// @events opened, closed
const NEXT = ["Gate 2", "Gate 3"];  // door names, in order
const STEP_MS = 600;                // pause before each next door
const SAME_WAY = true;              // false: opening this one closes the others, and the other way round

const api = game.modules.get("slow-doors")?.api;
if (!api?.setDoorState) return ui.notifications.warn("Slow Doors 1.47.17 or later is needed for this macro.");
const doorDoc = (typeof door !== "undefined" ? door : null) ?? canvas.walls.controlled[0]?.document;
if (!doorDoc) return ui.notifications.warn("Run this from a door's Opened or Closed event, or select a door first.");
const S = CONST.WALL_DOOR_STATES;
const ev = typeof event === "string" ? event : (doorDoc.ds === S.OPEN ? "opened" : "closed");
if (ev !== "opened" && ev !== "closed") return;
const open = (ev === "opened") === SAME_WAY;
const ds = open ? S.OPEN : S.CLOSED, state = open ? "open" : "closed";

const missing = [];
for (const [i, name] of NEXT.entries()) {
  const next = api.findDoor(name);
  if (!next) { missing.push(name); continue; }
  setTimeout(async () => {
    if (next.ds === ds) return;
    await api.setDoorState(next.id, state);
  }, (i + 1) * STEP_MS);
}
if (missing.length) ui.notifications.warn(`Chain reaction: no door named ${missing.map(n => `"${n}"`).join(", ")} on this scene.`);
