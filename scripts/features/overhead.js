import { doors } from "../host/doors.js";
import { fadeDoorImages } from "../host/images.js";
import { anyRoof, showRoofs } from "../host/roofs.js";
import { onFirstScene } from "../host/ticker.js";

// The tokens whose view decides what shows overhead: those controlled, or for a player those owned.
const viewingTokens = () => (canvas.tokens?.controlled?.length ? canvas.tokens.controlled
  : game.user.isGM ? [] : (canvas.tokens?.placeables ?? []).filter(t => t.isOwner));

// The tokens are read once a frame, and only when a roof or an overhead piece asks for them.
export function fadeOverheadDoors() {
  if (!canvas.ready) return;
  let tokens = null;
  const viewers = () => tokens ??= viewingTokens();
  if (anyRoof(doors)) showRoofs(doors, viewers());
  fadeDoorImages(doors, viewers);
}

export const overhead = {
  id: "overhead",
  hooks: { canvasReady: onFirstScene(fadeOverheadDoors) }
};
