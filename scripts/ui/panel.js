import { createKit } from "../../node_modules/panel-kit/components/index.js";

export const kit = createKit({
  prefix: "sd",
  // Kept from the first wall panel, so remembered open and closed sections carry over.
  storeKey: "slow-doors.wallConfig.collapsed",
  i18n: {
    get menuHint() { return game.i18n.localize("SLOWDOORS.Menu.Hint"); },
    get menuError() { return game.i18n.localize("SLOWDOORS.Menu.Error"); }
  }
});
