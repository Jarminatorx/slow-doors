// Slow Doors macro: Mind the door.
// Put it in a door's Macros list and tick Closing. If a visible token is
// standing in the doorway as the door starts to close, a warning goes to chat
// at once, and when the door shuts a crunch plays for everyone and chat says
// who got caught (if they are still there). The GM rules on what happens.
// Run it by hand with a door selected to see who is in its way.
// Suits heavy doors: Slide, Ascend, Descend, Garage, Sci-fi, Airlock.
// @name Mind the door
// @folder Door logic
// @img icons/svg/hazard.svg
// @events closing
const REACH = 0.5;    // how close to the door counts as "in the doorway", in grid squares
const SOUND = "";     // a crunch for when it shuts; blank for none
const WARN = "The door is closing!";

const api = game.modules.get("slow-doors")?.api;
if (!api?.doorTiming) return ui.notifications.warn("Slow Doors 1.47.0 or later is needed for this macro.");
const doorDoc = (typeof door !== "undefined" ? door : null) ?? canvas.walls.controlled[0]?.document;
if (!doorDoc) return ui.notifications.warn("Run this from a door's Closing event, or select a door first.");
const t = (typeof timing !== "undefined" && timing) ? timing : api.doorTiming(doorDoc.id, false);

// Distance from a point to the door's line, in pixels.
const [ax, ay, bx, by] = doorDoc.c;
function distance({ x, y }) {
  const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy || 1;
  const k = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / len2));
  return Math.hypot(x - (ax + k * dx), y - (ay + k * dy));
}
// Only tokens this user can see, so chat never gives a hidden one away.
const inTheWay = () => canvas.tokens.placeables.filter(tk => tk.visible && !tk.document.hidden
  && distance(tk.center) <= REACH * canvas.grid.size + Math.min(tk.w, tk.h) / 2);

const first = inTheWay();
if (!first.length) return;
ChatMessage.create({ content: `${WARN} (${first.map(tk => tk.name).join(", ")})` });
setTimeout(() => {
  const caught = inTheWay().filter(tk => first.includes(tk));
  if (!caught.length) return;
  if (SOUND) foundry.audio.AudioHelper.play({ src: SOUND, volume: 0.9, autoplay: true, loop: false }, true);
  ChatMessage.create({ content: `${caught.map(tk => tk.name).join(", ")} ${caught.length > 1 ? "are" : "is"} caught in the closing door.` });
}, t?.duration ?? 1500);
