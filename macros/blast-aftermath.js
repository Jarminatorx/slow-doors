// Slow Doors macro: Blast aftermath.
// Put it in a Blast door's Macros list and tick Blast. The moment the door
// explodes, everyone sees a flash, a cloud of smoke that drifts off slowly and
// a scatter of debris, and every screen shakes.
// Needs Sequencer, and the JB2A effects (free or Patreon) for the default
// files: change the file constants to any Sequencer database path or webm.
// Suits Blast doors.
// @name Blast aftermath
// @folder Effects
// @img icons/svg/fire.svg
// @events blast
// @needs Sequencer and JB2A
const FLASH = "jb2a.explosion.01.orange";       // blank for none
const SMOKE = "jb2a.smoke.puff.centered.grey";  // blank for none
const DEBRIS = "";                              // a debris or rubble effect, blank for none
const SMOKE_MS = 8000;                          // how long the smoke hangs
const SIZE = 3;                                 // effect size, in grid squares
const SHAKE = true;
const SOUND = "";                               // a boom; blank for none (Bash sounds has one too)

const api = game.modules.get("slow-doors")?.api;
if (!api?.rattle) return ui.notifications.warn("Slow Doors 1.47.0 or later is needed for this macro.");
if (!globalThis.Sequence) return ui.notifications.warn("Blast aftermath needs the Sequencer module.");
const doorDoc = (typeof door !== "undefined" ? door : null) ?? canvas.walls.controlled[0]?.document;
if (!doorDoc) return ui.notifications.warn("Run this from a door's Blast event, or select a door first.");

// A file that Sequencer can play (a path, or a database entry that exists).
const usable = f => f && (f.includes("/") || Sequencer.Database.entryExists(f) || (console.warn(`Blast aftermath: Sequencer has no "${f}" (is JB2A installed?)`), false));
const [ax, ay, bx, by] = doorDoc.c;
const middle = { x: (ax + bx) / 2, y: (ay + by) / 2 };
const width = Math.hypot(bx - ax, by - ay);

const seq = new Sequence();
if (usable(FLASH)) seq.effect().file(FLASH).atLocation(middle).size(SIZE, { gridUnits: true });
if (SOUND) seq.sound().file(SOUND);
if (SHAKE) { try { seq.canvasPan().shake({ duration: 800, strength: 12 }); } catch { /* older Sequencer: no shake */ } }
if (usable(DEBRIS)) {
  // A few bits along the doorway, flung either side.
  for (let i = 0; i < 4; i++) {
    const k = Math.random() - 0.5;
    const at = { x: middle.x + (bx - ax) * k + (Math.random() - 0.5) * width * 0.6, y: middle.y + (by - ay) * k + (Math.random() - 0.5) * width * 0.6 };
    seq.effect().file(DEBRIS).atLocation(at).size(SIZE / 3, { gridUnits: true }).randomRotation().belowTokens().delay(100 * i);
  }
}
if (usable(SMOKE)) {
  seq.effect().file(SMOKE).atLocation(middle).size(SIZE * 1.5, { gridUnits: true })
    .duration(SMOKE_MS).fadeIn(300).fadeOut(SMOKE_MS / 2).opacity(0.8).delay(150);
}
await seq.play();
