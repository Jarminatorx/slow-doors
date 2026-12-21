import * as perceptive from "./perceptive.js";
import { isGloballyDisabled } from "../../host/settings.js";
import { updatePeek } from "./look.js";

function followPeek(doc, change) {
  if (isGloballyDisabled() || change.ds !== undefined) return;
  if (perceptive.touches(change)) updatePeek(doc);
}

export const peeking = {
  id: "peek",
  hooks: { updateWall: followPeek }
};
