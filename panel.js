/**
 * Slow Doors' panel kit instance (the panel-kit npm package, shared with
 * Penumbra). Prefix "sd": every class, stored key and style sheet is
 * Slow Doors' own, whatever kit version another module carries.
 *
 * The store key is the wall panel's old one, so remembered open / closed
 * sections carry over.
 */
import { createKit } from "./node_modules/panel-kit/kit.js";

export const kit = createKit({
  prefix: "sd",
  storeKey: "slow-doors.wallConfig.collapsed",
  // The Slow Doors section's right-click menu (copy / paste, 1.44.3).
  i18n: {
    get menuHint() { return game.i18n.localize("SLOWDOORS.Menu.Hint"); },
    get menuError() { return game.i18n.localize("SLOWDOORS.Menu.Error"); }
  }
});
