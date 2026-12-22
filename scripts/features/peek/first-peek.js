import * as perceptive from "./perceptive.js";
import { updatePeek } from "./look.js";

// A scene drawn while someone already peeks shows it at once.
function showPeeks() {
  if (!perceptive.isActive()) return;
  for (const wall of canvas.walls?.doors ?? []) updatePeek(wall.document, { instant: true });
}

export const firstPeek = {
  id: "first-peek",
  hooks: { canvasReady: showPeeks }
};
