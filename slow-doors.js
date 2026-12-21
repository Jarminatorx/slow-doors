import { registerHooks, startFeatures } from "./scripts/host/hook-table.js";
import { MODULE_ID } from "./scripts/host/settings.js";
import { animationTypes } from "./scripts/features/animation-types.js";
import { apiFeature } from "./scripts/features/api.js";
import { ceilings } from "./scripts/features/ceilings.js";
import { doorClicks } from "./scripts/features/door-clicks.js";
import { doorIcon } from "./scripts/features/door-icon.js";
import { doorImages } from "./scripts/features/door-images.js";
import { glass } from "./scripts/features/glass.js";
import { overhead } from "./scripts/features/overhead.js";
import { passThrough } from "./scripts/features/pass-through.js";
import { firstPeek } from "./scripts/features/peek/first-peek.js";
import { peeking } from "./scripts/features/peek/index.js";
import { proximity } from "./scripts/features/proximity.js";
import { records } from "./scripts/features/records.js";
import { restPanels } from "./scripts/features/rest-panels.js";
import { sight } from "./scripts/features/sight.js";
import { transition } from "./scripts/features/transition.js";
import { typeDefaults } from "./scripts/features/type-defaults.js";
import { wallsTab } from "./scripts/features/walls-tab.js";
import { wallWindow } from "./scripts/ui/wall-window/index.js";

// Every hook reaches the features in this order; test/unit/hook-order.test.js records what follows from it.
const FEATURES = [
  records, apiFeature, animationTypes, doorClicks, typeDefaults, firstPeek, doorImages, doorIcon, wallsTab, ceilings, sight,
  glass, wallWindow, overhead, peeking, restPanels, proximity, passThrough, transition
];

Hooks.once("init", () => {
  const { title, version } = game.modules.get(MODULE_ID);
  console.log(`%c${title ?? "Slow Doors"} ${version ?? ""}`, "font-weight: bold; color: #c9a227;");
  startFeatures(FEATURES);
});

registerHooks(FEATURES);
