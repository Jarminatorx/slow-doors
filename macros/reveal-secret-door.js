// Slow Doors macro: Reveal secret door.
// [TEXT NEEDED 1]
// @name Reveal secret door
// @folder Door logic
// @img icons/svg/eye.svg
// @events manual
// @needs Sequencer (optional, for the fade)
const DOOR = "";        // a door's Name; blank: the selected door, else the nearest secret door to the selected token
const REACH = 2;        // how near the token must be, in grid squares
const CHECK = true;     // roll for the selected token first
const FORMULA = "1d20 + @abilities.wis.mod";
const DC = 15;
const FLAVOR = "[TEXT NEEDED 2]";
const FADE_MS = 1500;   // how long the door's picture takes to fade in; 0 for none

const api = game.modules.get("slow-doors")?.api;
if (!api?.resolveDoor) return ui.notifications.warn("Slow Doors 2.1.0 or later is needed for this macro.");
if (!game.user.isGM) return ui.notifications.warn("[TEXT NEEDED 3]");

const { SECRET, DOOR: NORMAL } = CONST.WALL_DOOR_TYPES;
// A destroyed door is a secret door too, and stays one.
const isSecret = doc => doc.door === SECRET && doc.getFlag("slow-doors", "destroyed") !== true;
const searcher = canvas.tokens.controlled[0];
const distance = doc => {
  const [ax, ay, bx, by] = doc.c, { x, y } = searcher.center;
  const dx = bx - ax, dy = by - ay;
  const k = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - (ax + k * dx), y - (ay + k * dy));
};
const nearest = () => canvas.walls.placeables.map(w => w.document).filter(isSecret)
  .map(doc => ({ doc, d: distance(doc) })).filter(({ d }) => d <= REACH * canvas.grid.size)
  .sort((a, b) => a.d - b.d)[0]?.doc;

const doorDoc = api.resolveDoor({ ...scope, name: DOOR }) ?? (searcher ? nearest() : null);
if (!doorDoc || !isSecret(doorDoc)) return ui.notifications.warn("[TEXT NEEDED 4]");

if (CHECK && searcher?.actor) {
  const roll = await new Roll(FORMULA, searcher.actor.getRollData()).evaluate();
  await roll.toMessage({ speaker: ChatMessage.getSpeaker({ token: searcher.document }), flavor: `${FLAVOR} (DC ${DC})` });
  if (roll.total < DC) return;
}

// Players don't see a secret door's picture. A copy of it fades in for everyone, then the door itself takes over.
const picture = doorDoc.animation?.texture;
if (picture && FADE_MS > 0 && globalThis.Sequence) {
  const [ax, ay, bx, by] = doorDoc.c;
  const a = { x: ax, y: ay }, b = { x: bx, y: by }, middle = { x: (ax + bx) / 2, y: (ay + by) / 2 };
  const leaves = doorDoc.animation.double ? [[a, middle], [b, middle]] : [[a, b]];
  const seq = new Sequence();
  for (const [from, to] of leaves) {
    seq.effect().file(picture).atLocation(from).stretchTo(to).belowTokens().fadeIn(FADE_MS).duration(FADE_MS + 300);
  }
  seq.play();
  await new Promise(done => setTimeout(done, FADE_MS));
}
if (isSecret(doorDoc)) await doorDoc.update({ door: NORMAL });
