// Slow Doors macro: Glitching door.
// Put it in a Sci-fi door's Macros list and tick Opening (and Closing, if you
// like). While the door moves, sparks crackle across the doorway a few times
// at random, with a buzz, for everyone. It doesn't change how the door moves.
// Needs Sequencer, and JB2A for the default spark file: change SPARKS to any
// Sequencer database path or webm.
// Suits Sci-fi, Airlock and Iris doors.
// @name Glitching door
// @folder Effects
// @img icons/svg/lightning.svg
// @events opening, closing
// @needs Sequencer and JB2A
const SPARKS = "jb2a.static_electricity.01.blue";
const BURSTS = 3;     // how many crackles while it moves
const BUZZ = "";      // a buzz or zap sound; blank for none
const CHANCE = 1;     // 0-1: how often the door glitches at all (0.3 = about one time in three)

const api = game.modules.get("slow-doors")?.api;
if (!api?.doorTiming) return ui.notifications.warn("Slow Doors 1.47.0 or later is needed for this macro.");
if (!globalThis.Sequence) return ui.notifications.warn("Glitching door needs the Sequencer module.");
const doorDoc = (typeof door !== "undefined" ? door : null) ?? canvas.walls.controlled[0]?.document;
if (!doorDoc) return ui.notifications.warn("Run this from a door's Opening event, or select a door first.");
if (Math.random() > CHANCE) return;
if (!SPARKS.includes("/") && !Sequencer.Database.entryExists(SPARKS)) {
  return ui.notifications.warn(`Glitching door: Sequencer has no "${SPARKS}" (is JB2A installed?)`);
}
const opening = typeof event === "string" ? event !== "closing" : true;
const t = (typeof timing !== "undefined" && timing) ? timing : api.doorTiming(doorDoc.id, opening);
const duration = Math.max(t?.duration ?? 1500, 300);

const [ax, ay, bx, by] = doorDoc.c;
const seq = new Sequence();
for (let i = 0; i < BURSTS; i++) {
  const at = Math.random() * duration * 0.8;   // somewhere in the movement
  seq.effect().file(SPARKS).atLocation({ x: ax, y: ay }).stretchTo({ x: bx, y: by }).duration(400).fadeOut(150).delay(at);
  if (BUZZ) seq.sound().file(BUZZ).volume(0.6).delay(at);
}
await seq.play();
