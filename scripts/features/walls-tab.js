import { wrap } from "../host/wrap.js";
import { doorDisplayName } from "../doors/door-names.js";

function entryLabel(wrapped, entry, ...args) {
  return doorDisplayName(entry) ?? wrapped(entry, ...args);
}

export const wallsTab = {
  id: "walls-tab",
  init() {
    // MIXED: it answers for a named door without asking further.
    wrap("foundry.applications.sidebar.tabs.WallTab.prototype._getEntryLabel", entryLabel, "MIXED");
  }
};
