// Slow Doors macro: Bash it down.
// Put it in a door's Macros list and tick Locked. Clicking the locked door
// rolls a Strength check. On a success the door bursts open: make it a Blast
// door and it explodes (pair it with Bash sounds and Blast aftermath). On a
// failure there is a thud for everyone, the door shakes (not Blast doors,
// which can't rattle) and, with Sequencer, the screen shakes too.
// A player's success goes to the GM's computer, so a GM must be connected.
// The roll is D&D 5e's Strength; change FORMULA for your system.
// @name Bash it down
// @folder Locked doors
// @img icons/svg/lightning.svg
// @events locked
// @needs Sequencer (optional, for the screen shake)
const FORMULA = "1d20 + @abilities.str.mod";
const DC = 18;
const FLAVOR = "Bashing the door";
const SOUND_SET = "woodHeavy";   // Foundry door sounds; its Close sound is the thud
const SHAKE = true;              // shake everyone's screen on a failed bash (needs Sequencer)

const api = game.modules.get("slow-doors")?.api;
if (!api?.setDoorState) return ui.notifications.warn("Slow Doors 1.47.17 or later is needed for this macro.");
const doorDoc = (typeof door !== "undefined" ? door : null) ?? canvas.walls.controlled[0]?.document;
if (!doorDoc) return ui.notifications.warn("Run this from a door's Locked event, or select a door first.");
const roller = canvas.tokens.controlled[0]?.actor ?? game.user.character;
if (!roller) return ui.notifications.warn("Select your token first.");

const roll = await new Roll(FORMULA, roller.getRollData()).evaluate();
await roll.toMessage({ speaker: ChatMessage.getSpeaker({ actor: roller }), flavor: `${FLAVOR} (DC ${DC})` });
if (roll.total >= DC) {
  await api.setDoorState(doorDoc.id, "open");
  return;
}
const pick = s => Array.isArray(s) ? s[Math.floor(Math.random() * s.length)] : s;
const thud = pick(CONFIG.Wall.doorSounds?.[SOUND_SET]?.close);
if (thud) foundry.audio.AudioHelper.play({ src: thud, volume: 0.9, autoplay: true, loop: false }, true);
api.rattle(doorDoc.id, { times: 2, strength: 0.5 });   // does nothing on a Blast door
if (SHAKE && globalThis.Sequence) {
  try { await new Sequence().canvasPan().shake({ duration: 300, strength: 6 }).play(); }
  catch (err) { console.warn("Bash it down: this Sequencer has no screen shake", err); }
}
