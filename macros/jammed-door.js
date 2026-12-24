// Slow Doors macro: Jammed door.
// [TEXT NEEDED 6]
// @name Jammed door
// @folder Locked doors
// @img icons/svg/anchor.svg
// @events locked
const SHOVES = 3;       // good shoves before it gives way, whoever makes them
const FORMULA = "1d20 + @abilities.str.mod";
const DC = 13;
const FLAVOR = "[TEXT NEEDED 7]";

const api = game.modules.get("slow-doors")?.api;
if (!api?.resolveDoor) return ui.notifications.warn("Slow Doors 2.1.0 or later is needed for this macro.");
const doorDoc = api.resolveDoor(scope);
if (!doorDoc) return ui.notifications.warn("Run this from a door's Locked event, or select a door first.");
if (doorDoc.ds !== CONST.WALL_DOOR_STATES.LOCKED) return;
const roller = canvas.tokens.controlled[0]?.actor ?? game.user.character;
if (!roller) return ui.notifications.warn("Select your token first.");

// The shoves are counted from the rolls in chat, which every player can add to and read. A player can't write to a door.
const earlier = game.messages.contents.map(m => m.flags?.world?.slowDoorsJam).filter(j => j?.door === doorDoc.uuid).at(-1);
const soFar = earlier && !earlier.free ? earlier.good : 0;

const roll = await new Roll(FORMULA, roller.getRollData()).evaluate();
const shoved = roll.total >= DC;
const good = soFar + (shoved ? 1 : 0), free = good >= SHOVES;
await roll.toMessage({
  speaker: ChatMessage.getSpeaker({ actor: roller }), flavor: `${FLAVOR} (DC ${DC}, ${good}/${SHOVES})`,
  flags: { world: { slowDoorsJam: { door: doorDoc.uuid, good, free } } }
});
if (free) await api.setDoorState(doorDoc.id, "open");
else api.rattle(doorDoc.id, { times: shoved ? 3 : 1, strength: shoved ? 0.2 + 0.3 * good / SHOVES : 0.1 });
