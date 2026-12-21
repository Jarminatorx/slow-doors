import { doorEvent, doorTiming, runListedMacro } from "./scripts/host/door-events.js";
import { autoDoorName, findDoorByName, isAutoDoorName, typeTexture } from "./scripts/host/door-names.js";
import { applyDestroyedLook, drawRestImages, peekImages } from "./scripts/host/door-pictures.js";
import { doorPieces, placeShape } from "./scripts/host/door-pieces.js";
import { doorLightBlockers, doorPanelShape, doorShapeBase, doorTouchSegments, passThroughShape, settingsNow } from "./scripts/host/door-shapes.js";
import { registerHooks, startFeatures } from "./scripts/host/hook-table.js";
import { placeRestPanel, refreshRestPanel, restoreDoorPanels } from "./scripts/host/rest-panels.js";
import { MODULE_ID } from "./scripts/host/settings.js";
import { doorUnseen } from "./scripts/host/unseen.js";
import { animationTypes } from "./scripts/features/animation-types.js";
import { api, apiFeature } from "./scripts/features/api.js";
import { ceilingStop, ceilings, heldCeilings, movesUnconstrained, onPreMoveToken, ringFootprint } from "./scripts/features/ceilings.js";
import { doorClicks } from "./scripts/features/door-clicks.js";
import { doorIcon } from "./scripts/features/door-icon.js";
import { doorImages, forgetDoor, keepDoorImagesCurrent, syncRestImages } from "./scripts/features/door-images.js";
import { glass, onMuralGlassChanged } from "./scripts/features/glass.js";
import { fadeOverheadDoors, overhead } from "./scripts/features/overhead.js";
import { firstDoorContact, movementPath, passThrough } from "./scripts/features/pass-through.js";
import { firstPeek } from "./scripts/features/peek/first-peek.js";
import { peeking } from "./scripts/features/peek/index.js";
import { checkProximityDoors, proximity } from "./scripts/features/proximity.js";
import { records } from "./scripts/features/records.js";
import { restPanels } from "./scripts/features/rest-panels.js";
import { revealIdentifyEdges, sight } from "./scripts/features/sight.js";
import { animateDoorEdges, transition } from "./scripts/features/transition.js";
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

// Internals for the unit tests (test/unit); Foundry never reads this.
export const _test = {
  animateDoorEdges, api,
  applyDestroyedLook, autoDoorName, ceilingStop,
  checkProximityDoors,
  doorEvent, doorLightBlockers,
  doorPanelShape, doorPieces, doorShapeBase, doorTiming, doorTouchSegments, doorUnseen,
  drawRestImages, fadeOverheadDoors, findDoorByName, firstDoorContact, forgetDoor,
  heldCeilings,
  isAutoDoorName, keepDoorImagesCurrent,
  movementPath,
  movesUnconstrained, onMuralGlassChanged, onPreMoveToken,
  passThroughShape, peekImages, placeRestPanel, placeShape,
  refreshRestPanel, restoreDoorPanels,
  revealIdentifyEdges, ringFootprint,
  runListedMacro, settingsNow,
  syncRestImages, typeTexture
};
