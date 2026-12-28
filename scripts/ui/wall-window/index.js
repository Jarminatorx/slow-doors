import { changedFlags } from "../../host/flags.js";
import { MODULE_ID, compactsWallWindow } from "../../host/settings.js";
import { contribute, offerHost } from "../../../node_modules/panel-kit/host/index.js";
import { kit } from "../panel.js";
import { compactSettingsRows } from "../settings-rows.js";
import { dressFoundryNumbers } from "./foundry-numbers.js";
import { heightSection } from "./height-section.js";
import { pruneStalePin, topElements } from "./layout.js";
import { nameBlock } from "./name-block.js";
import { namesInWallTab, refreshWallTabs, showNameInTitle } from "./names.js";
import { perceptiveLock } from "./perceptive-lock.js";
import { doorSection } from "./section.js";

const WALL_WINDOW_WIDTH = 560; // about the width of Foundry's light window

const elementOf = (html, app) => (html instanceof HTMLElement ? html : html?.[0] ?? app?.element);

// Outlives a close: Foundry reopens a wall's window with the same application and the width the user left it.
const widened = new WeakSet();

function widenOnce(app) {
  if (widened.has(app)) return;
  widened.add(app);
  if (Number(app.position?.width) >= WALL_WINDOW_WIDTH) return;
  app.setPosition({ width: WALL_WINDOW_WIDTH });
}

function compactWindow(app, root) {
  const content = root.querySelector(".window-content") ?? root;
  kit.compact.hintsToTooltips(content);
  kit.compact.pinFooter(root);
  widenOnce(app);
  kit.compact.pinTop(root, topElements(root));
}

function dressWindow(app, root) {
  pruneStalePin(root);
  kit.compact.removeDuplicateSections(root);
  const compact = compactsWallWindow();
  root.classList.toggle("sd-compact", compact);
  if (compact) compactWindow(app, root); else kit.compact.pinTop(root, []);
  kit.refit(app);
  kit.keepScroll(app, root);
}

function followWindows(doc, change) {
  const { name, enabled } = changedFlags(change);
  if (name === undefined && enabled === undefined) return;
  refreshWallTabs();
  for (const app of foundry.applications.instances.values()) if (app.document === doc && app.element) showNameInTitle(app, app.element);
}

/** Runs as the module loads, before any copy of the kit is asked for the host. */
export function offerWallWindow() {
  offerHost({
    module: MODULE_ID,
    words: {
      get rejected() { return game.i18n.localize("SLOWDOORS.WallConfig.Rejected"); },
      get restore() { return game.i18n.localize("SLOWDOORS.WallConfig.RestoreFailed"); }
    }
  });
}

export const wallWindow = {
  id: "wall-window",
  init() {
    kit.installStyles();
    for (const section of [nameBlock, heightSection, doorSection, perceptiveLock]) contribute(section);
  },
  hooks: {
    renderSettingsConfig: compactSettingsRows,
    renderWallTab: (app, html) => namesInWallTab(elementOf(html, app)),
    renderWallConfig(app, html) {
      const root = elementOf(html, app);
      if (!root) return;
      showNameInTitle(app, root);
      dressFoundryNumbers(app, root);
      // After every module's render hook, so the compact layout reaches their rows, and before the browser paints.
      queueMicrotask(() => dressWindow(app, root));
    },
    updateWall: followWindows
  }
};
