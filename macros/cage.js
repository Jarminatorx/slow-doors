// Slow Doors macro: Cage.
// A Sci-fi door whose pieces form a cage. This macro locks or frees its Closed
// Ring: locked, tokens can't slip through the ring of landed pieces.
// Run it from the hotbar with the door selected, or set DOOR to its Name. With
// CHECK on, a player must pass a roll first (D&D 5e's Intelligence here:
// change FORMULA for your system). A player's change goes to the GM.
// It can also sit in a door's Macros list (any event), e.g. on Opened.
// Freeing the ring also clears the Closed ring macro's glow, if one is showing.
// Suits Sci-fi doors (Slow Doors 1.47.34 or later).
// @name Cage
// @folder Door logic
// @img icons/svg/net.svg
// @events opened, manual
const DOOR = "";        // a door's Name; blank: the door the event came from, or the selected door
const SOLID = null;     // true: lock the cage, false: free it, null: switch it
const CHECK = false;    // roll before it switches
const FORMULA = "1d20 + @abilities.int.mod";
const DC = 15;

const MODULE = game.modules.get("slow-doors");
const api = MODULE?.api;
if (!api?.setSolid || foundry.utils.isNewerVersion("1.47.34", MODULE.version)) {
  return ui.notifications.warn("Slow Doors 1.47.34 or later is needed for this macro.");
}
const doorDoc = (DOOR ? api.findDoor(DOOR) : null)
  ?? (typeof door !== "undefined" ? door : null) ?? canvas.walls.controlled[0]?.document;
if (!doorDoc) return ui.notifications.warn(DOOR ? `No door named "${DOOR}" on this scene.` : "Select a door first, or set DOOR to its Name.");

if (CHECK) {
  const roller = canvas.tokens.controlled[0]?.actor ?? game.user.character;
  if (!roller) return ui.notifications.warn("Select your token first.");
  const roll = await new Roll(FORMULA, roller.getRollData()).evaluate();
  await roll.toMessage({ speaker: ChatMessage.getSpeaker({ actor: roller }), flavor: `Working the cage (DC ${DC})` });
  if (roll.total < DC) return;
}
const ring = SOLID ?? !(doorDoc.getFlag("slow-doors", "fragmentRing") === true);
await api.setSolid(doorDoc.id, { ring });
if (!ring && globalThis.Sequencer) Sequencer.EffectManager.endEffects({ name: `slow-doors-ring-${doorDoc.id}` });
