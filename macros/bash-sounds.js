// Slow Doors macro: Bash sounds.
// Put it in a Blast door's Macros list and tick Opening. A thud plays on each
// bash of the door's animation (louder as the bashes get harder) and a boom
// when it explodes, for everyone. With Sequencer, each bash also shakes the
// screen a little and the blast shakes it hard.
// Run it by hand with a Blast door selected to hear the timing.
// Suits Blast doors (other types have no bashes, so only BOOM plays, at the
// end of the opening).
// @name Bash sounds
// @folder Sound and shake
// @img icons/svg/sound.svg
// @events opening
// @needs Sequencer (optional, for the shakes)
const SOUND_SET = "woodHeavy";  // Foundry door sounds; its Close sound is the bash
const BASH = "";                // or your own bash file (overrides SOUND_SET)
const BOOM = "";                // a file for the explosion; blank for none
const VOLUME = 0.9;
const SHAKE = true;             // needs Sequencer

const api = game.modules.get("slow-doors")?.api;
if (!api?.doorTiming) return ui.notifications.warn("Slow Doors 1.47.0 or later is needed for this macro.");
const doorDoc = (typeof door !== "undefined" ? door : null) ?? canvas.walls.controlled[0]?.document;
if (!doorDoc) return ui.notifications.warn("Run this from a door's Opening event, or select a door first.");
// From the Opening event, or worked out from the door when run by hand.
const t = (typeof timing !== "undefined" && timing) ? timing : api.doorTiming(doorDoc.id, true);
if (typeof t !== "object") return ui.notifications.warn("That door has no timing.");

const pick = s => Array.isArray(s) ? s[Math.floor(Math.random() * s.length)] : s;
const bashSrc = BASH || pick(CONFIG.Wall.doorSounds?.[SOUND_SET]?.close);
const play = (src, volume) => src && foundry.audio.AudioHelper.play({ src, volume, autoplay: true, loop: false }, true);
const shake = (duration, strength) => {
  if (!SHAKE || !globalThis.Sequence) return;
  try { new Sequence().canvasPan().shake({ duration, strength }).play(); } catch { /* older Sequencer: no shake */ }
};

for (const { at, strength } of t.bashes ?? []) {
  setTimeout(() => { play(bashSrc, VOLUME * (0.5 + 0.5 * strength)); shake(200, 2 + 6 * strength); }, at);
}
const boomAt = t.blast ?? t.duration;
setTimeout(() => { play(BOOM, VOLUME); shake(600, 12); }, boomAt);
