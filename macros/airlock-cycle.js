// Slow Doors macro: Airlock cycle.
// Put it in both doors' Macros lists and tick Opening, and set PARTNER in
// each copy to the other door's Name. When one door starts to open, the other
// closes, so the two are never open together.
// Suits pairs of Airlock, Sci-fi or Iris doors (or any pair). A locked
// partner is left alone.
// @name Airlock cycle
// @folder Door logic
// @img icons/svg/radiation.svg
// @events opening
const PARTNER = "Airlock outer";   // the other door's Name

const api = game.modules.get("slow-doors")?.api;
if (!api?.setDoorState) return ui.notifications.warn("Slow Doors 1.47.17 or later is needed for this macro.");
const doorDoc = (typeof door !== "undefined" ? door : null) ?? canvas.walls.controlled[0]?.document;
if (!doorDoc) return ui.notifications.warn("Run this from a door's Opening event, or select a door first.");
const partner = api.findDoor(PARTNER);
if (!partner) return ui.notifications.warn(`Airlock cycle: no door named "${PARTNER}" on this scene.`);
if (partner.id === doorDoc.id) return ui.notifications.warn("Airlock cycle: PARTNER is this door's own name.");
if (partner.ds === CONST.WALL_DOOR_STATES.OPEN) await api.setDoorState(partner.id, "closed");
