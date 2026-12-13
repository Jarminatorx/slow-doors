// Slow Doors macro: Alarm.
// Put it in a door's Macros list and tick Proximity (a door that opens when
// someone comes near) or Opening (someone opened it). When the door opens, an
// alarm sounds for everyone and the GM gets a whisper. With Sequencer, a
// warning light flashes over the door for everyone.
// It goes off once per COOLDOWN seconds, however often the door opens.
// Suits Sci-fi, Airlock and Iris doors (any door works).
// @name Alarm
// @folder Sound and shake
// @img icons/svg/hazard.svg
// @events proximity, opening
// @needs Sequencer and JB2A (optional, for the light)
const SOUND = "sounds/notify.wav";   // the alarm; something louder of your own is better
const REPEATS = 3;                   // times the sound plays
const GAP_MS = 700;
const LIGHT = "jb2a.markers.light.complete.red";   // a Sequencer database path or file; blank for none
const LIGHT_MS = 4000;
const COOLDOWN = 20;                 // seconds
const TELL_GM = true;

const api = game.modules.get("slow-doors")?.api;
if (!api?.rattle) return ui.notifications.warn("Slow Doors 1.47.0 or later is needed for this macro.");
const doorDoc = (typeof door !== "undefined" ? door : null) ?? canvas.walls.controlled[0]?.document;
if (!doorDoc) return ui.notifications.warn("Run this from a door's Proximity or Opening event, or select a door first.");
// Proximity fires on closing too: only an opening sets it off.
if (typeof event === "string" && event === "proximity" && doorDoc.ds !== CONST.WALL_DOOR_STATES.OPEN) return;
const now = Date.now();
if (now - (doorDoc._sdAlarmAt ?? 0) < COOLDOWN * 1000) return;
doorDoc._sdAlarmAt = now;

const [ax, ay, bx, by] = doorDoc.c;
const middle = { x: (ax + bx) / 2, y: (ay + by) / 2 };
for (let i = 0; i < REPEATS; i++) {
  setTimeout(() => foundry.audio.AudioHelper.play({ src: SOUND, volume: 0.9, autoplay: true, loop: false }, true), i * GAP_MS);
}
if (LIGHT && globalThis.Sequence) {
  if (LIGHT.includes("/") || Sequencer.Database.entryExists(LIGHT)) {
    new Sequence().effect().file(LIGHT).atLocation(middle).size(2, { gridUnits: true })
      .duration(LIGHT_MS).fadeIn(200).fadeOut(500).play();
  } else console.warn(`Alarm: Sequencer has no "${LIGHT}" (is JB2A installed?)`);
}
if (TELL_GM) {
  ChatMessage.create({ content: `Alarm: ${api.doorName(doorDoc.id) || "a door"} opened.`, whisper: game.users.filter(u => u.isGM).map(u => u.id) });
}
