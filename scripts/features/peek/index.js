import * as perceptive from "./perceptive.js";
import { changedFlags, slowDoorOn } from "../../host/flags.js";
import { isGloballyDisabled } from "../../host/settings.js";
import { updatePeek } from "./look.js";

function followPeek(doc, change) {
  if (isGloballyDisabled() || change.ds !== undefined) return;
  if (perceptive.touches(change)) updatePeek(doc);
}

export const guardsDoors = () => !isGloballyDisabled() && perceptive.isActive();

function slowDoorAfter(doc, change) {
  const door = change.door ?? doc.door;
  return !!door && (changedFlags(change).enabled ?? slowDoorOn(doc, door));
}

function keepDoorStill(doc, change) {
  if (!guardsDoors() || !slowDoorAfter(doc, change) || !perceptive.movesDoor(doc, change)) return;
  perceptive.stopDoorMoving(change);
  if (game.user.isGM) ui.notifications.info(game.i18n.localize("SLOWDOORS.Perceptive.DoorMovingOff"));
}

export const peeking = {
  id: "peek",
  hooks: { preUpdateWall: keepDoorStill, updateWall: followPeek }
};
