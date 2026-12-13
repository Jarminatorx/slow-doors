// Slow Doors macro: Knock.
// Put it in a door's Macros list and tick Locked. Clicking the locked door
// knocks: the door shudders a little for everyone, a knock sound plays for
// everyone, and the GM gets a whisper saying who knocked on which door.
// Suits any door Slow Doors runs (no rattle on Blast or Revolving doors; the
// sound and whisper still happen).
// @name Knock
// @folder Locked doors
// @img icons/svg/door-closed.svg
// @events locked
const KNOCKS = 3;              // how many knocks
const GAP_MS = 280;            // time between knocks
const SOUND_SET = "woodHeavy"; // one of Foundry's door sounds (CONFIG.Wall.doorSounds); its Close sound is the knock
const SOUND = "";              // or your own knock file, e.g. "assets/sounds/knock.ogg" (overrides SOUND_SET)
const VOLUME = 0.5;
const TELL_GM = true;          // whisper the GM who knocked

const api = game.modules.get("slow-doors")?.api;
if (!api?.rattle) return ui.notifications.warn("Slow Doors 1.47.0 or later is needed for this macro.");
const doorDoc = (typeof door !== "undefined" ? door : null) ?? canvas.walls.controlled[0]?.document;
if (!doorDoc) return ui.notifications.warn("Run this from a door's Locked event, or select a door first.");
const by = (typeof user !== "undefined" && user) ? user : game.user;

// One sound from Foundry's door sounds (a set may list several files).
const pick = s => Array.isArray(s) ? s[Math.floor(Math.random() * s.length)] : s;
const src = SOUND || pick(CONFIG.Wall.doorSounds?.[SOUND_SET]?.close);

api.rattle(doorDoc.id, { times: Math.min(KNOCKS, 6), strength: 0.1 });
if (src) {
  for (let i = 0; i < KNOCKS; i++) {
    setTimeout(() => foundry.audio.AudioHelper.play({ src, volume: VOLUME, autoplay: true, loop: false }, true), i * GAP_MS);
  }
}
if (TELL_GM && !by.isGM) {
  const who = by.character?.name ?? by.name;
  const doorName = api.doorName(doorDoc.id) || "a locked door";
  ChatMessage.create({ content: `${who} knocks on ${doorName}.`, whisper: game.users.filter(u => u.isGM).map(u => u.id) });
}
