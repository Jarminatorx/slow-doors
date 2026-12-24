// Slow Doors macro: Locked look.
// [TEXT NEEDED 5]
// @name Locked look
// @folder Locked doors
// @img icons/svg/door-closed.svg
// @events manual
const DOOR = "";    // a door's Name; blank: the selected doors
const IMAGE = "";   // the picture to show while it's locked; blank: the door only locks

const api = game.modules.get("slow-doors")?.api;
if (!api?.resolveDoor) return ui.notifications.warn("Slow Doors 2.1.0 or later is needed for this macro.");
if (!game.user.isGM) return ui.notifications.warn("[TEXT NEEDED 3]");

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
