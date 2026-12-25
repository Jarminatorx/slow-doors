import { guardsDoors } from "../../features/peek/index.js";
import { MOVEMENT_FIELD } from "../../features/peek/perceptive.js";
import { MODULE_ID } from "../../host/settings.js";
import { showsDoor, showsSlowDoorsOn } from "./door-facts.js";
import { DOOR, FIELDS } from "./schema.js";

// Perceptive draws this field, for players too, so the lock is a section with nothing to show.
export const perceptiveLock = {
  ref: { module: MODULE_ID, id: "perceptive-lock" },
  window: "wall",
  place: "end",
  when: guardsDoors,
  mount(_target, host) {
    const { session } = host, movement = host.field(MOVEMENT_FIELD);
    let release = null;
    const follow = () => {
      release?.();
      release = showsDoor(session) && showsSlowDoorsOn(session) ? movement.lock("slow-doors", game.i18n.localize("SLOWDOORS.Perceptive.DoorMovingHint")) : null;
    };
    follow();
    return { destroy: session.subscribe(follow, [DOOR, FIELDS.enabled]) };
  }
};
