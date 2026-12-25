import { registerHooks, startFeatures } from "./host/hook-table.js";
import { MODULE_ID } from "./host/settings.js";
import { animationTypes } from "./features/animation-types.js";
import { apiFeature } from "./features/api.js";
import { ceilings } from "./features/ceilings.js";
import { doorClicks } from "./features/door-clicks.js";
import { doorIcon } from "./features/door-icon.js";
import { doorImages } from "./features/door-images.js";
import { glass } from "./features/glass.js";
import { overhead } from "./features/overhead.js";
import { passThrough } from "./features/pass-through.js";
import { firstPeek } from "./features/peek/first-peek.js";
import { peeking } from "./features/peek/index.js";
import { proximity } from "./features/proximity.js";
import { records } from "./features/records.js";
import { restPanels } from "./features/rest-panels.js";
import { sight } from "./features/sight.js";
import { transition } from "./features/transition.js";
import { typeDefaults } from "./features/type-defaults.js";
import { wallsTab } from "./features/walls-tab.js";
import { offerWallWindow, wallWindow } from "./ui/wall-window/index.js";

// Every hook reaches the features in this order; test/unit/hook-order.test.js records what follows from it.
const FEATURES = [
  records, apiFeature, animationTypes, doorClicks, typeDefaults, firstPeek, doorImages, doorIcon, wallsTab, ceilings, sight,
  glass, wallWindow, overhead, peeking, restPanels, proximity, passThrough, transition
];

offerWallWindow();

Hooks.once("init", () => {
  const { title, version } = game.modules.get(MODULE_ID);
  console.log(`%c${title ?? "Slow Doors"} ${version ?? ""}`, "font-weight: bold; color: #c9a227;");
  startFeatures(FEATURES);
});

registerHooks(FEATURES);
