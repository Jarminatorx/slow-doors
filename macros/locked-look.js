// Slow Doors macro: Locked look.
// Run it from the hotbar as the GM, with a door selected. It locks the door
// and changes its image to IMAGE (a chained or barred door, say). Run it
// again to unlock the door and put its own image back. Import the macro
// first and set IMAGE in your copy. If the door is unlocked or opened some
// other way, it keeps the locked image until you run this again.
// @name Locked look
// @folder Locked doors
// @img icons/svg/door-closed.svg
// @events manual
const DOOR = "";    // a door's Name; blank: the selected doors
const IMAGE = "";   // the picture to show while it's locked; blank: the door only locks

const api = game.modules.get("slow-doors")?.api;
if (!api?.resolveDoor) return ui.notifications.warn("Slow Doors 2.1.0 or later is needed for this macro.");
if (!game.user.isGM) return ui.notifications.warn("Only the GM can run this macro.");

const given = api.resolveDoor({ ...scope, name: DOOR });
const picked = canvas.walls.controlled.map(w => w.document);
const docs = (picked.includes(given) ? picked : [given]).filter(doc => doc?.door);
if (!docs.length) return ui.notifications.warn("Select a door first, or set DOOR to its Name.");

const S = CONST.WALL_DOOR_STATES;
for (const doc of docs) {
  const kept = doc.getFlag("world", "slowDoorsLockedLook");   // the door's own picture, while the locked one shows
  if (kept || doc.ds === S.LOCKED) {
    // Opened or unlocked some other way since: only the picture goes back.
    await doc.update({
      ...(doc.ds === S.LOCKED ? { ds: S.CLOSED } : {}),
      ...(kept ? { "animation.texture": kept.texture, "flags.world.slowDoorsLockedLook": null } : {})
    });
  } else {
    await doc.update({
      ds: S.LOCKED,
      ...(IMAGE ? { "animation.texture": IMAGE, "flags.world.slowDoorsLockedLook": { texture: doc.animation?.texture ?? null } } : {})
    });
  }
}
