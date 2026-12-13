// Slow Doors macro: Rattle a locked door.
// Put it in a door's Macros list and tick Locked. When someone clicks the door
// while it's locked, it shakes in its frame for everyone on the scene (Foundry
// still plays its own locked-door sound and keeps it shut).
// Optional: set SOUND to a sound file for an extra rattle (it plays for
// everyone).
// Works on doors Slow Doors runs (not Blast or Revolving doors).
// @name Rattle locked door
// @folder Locked doors
// @img icons/svg/padlock.svg
// @events locked
const TIMES = 3;          // how many bounces (1-6)
const STRENGTH = 0.25;    // how far it moves (0.05-1)
const SOUND = "";         // e.g. "sounds/doors/industrial/lock.ogg"; blank for none

const api = game.modules.get("slow-doors")?.api;
if (!api?.rattle) return ui.notifications.warn("Slow Doors 1.47.0 or later is needed for this macro.");
const doorDoc = (typeof door !== "undefined" ? door : null) ?? canvas.walls.controlled[0]?.document;   // from the door's Locked event, or a selected wall when run by hand
if (!doorDoc) return ui.notifications.warn("Run this from a door's Locked event, or select a door first.");
api.rattle(doorDoc.id, { times: TIMES, strength: STRENGTH });
if (SOUND) {
  foundry.audio.AudioHelper.play({ src: SOUND, volume: 0.8, autoplay: true, loop: false }, true);
}
