// Slow Doors macro: Pick the lock.
// Put it in a door's Macros list and tick Locked. Clicking the locked door
// rolls a check for the clicker's selected token (or their character). On a
// success the door unlocks (and opens, if OPEN_ON_SUCCESS); on a failure it
// rattles. Every click is a new try.
// A player's unlock goes to the GM's computer, so a GM must be connected.
// Suits any door type. The roll is D&D 5e's Dexterity; change FORMULA for
// your system.
// @name Pick the lock
// @folder Locked doors
// @img icons/svg/padlock.svg
// @events locked
const FORMULA = "1d20 + @abilities.dex.mod";  // the check, with the actor's roll data
const DC = 15;
const OPEN_ON_SUCCESS = false;                 // true: the door swings open as well
const FLAVOR = "Picking the lock";

const api = game.modules.get("slow-doors")?.api;
if (!api?.setDoorState) return ui.notifications.warn("Slow Doors 1.47.17 or later is needed for this macro.");
const doorDoc = (typeof door !== "undefined" ? door : null) ?? canvas.walls.controlled[0]?.document;
if (!doorDoc) return ui.notifications.warn("Run this from a door's Locked event, or select a door first.");
const roller = canvas.tokens.controlled[0]?.actor ?? game.user.character;
if (!roller) return ui.notifications.warn("Select your token first.");

const roll = await new Roll(FORMULA, roller.getRollData()).evaluate();
await roll.toMessage({ speaker: ChatMessage.getSpeaker({ actor: roller }), flavor: `${FLAVOR} (DC ${DC})` });
if (roll.total >= DC) await api.setDoorState(doorDoc.id, OPEN_ON_SUCCESS ? "open" : "closed");
else api.rattle(doorDoc.id, { times: 2, strength: 0.15 });
