import { copiedDoorSettings, copyDoorSettings, pasteDoorSettings, selectedDoors } from "./scripts/host/copied-door.js";
import { doorEvent, doorTiming, runListedMacro } from "./scripts/host/door-events.js";
import { autoDoorName, doorDisplayName, findDoorByName, isAutoDoorName, typeTexture } from "./scripts/host/door-names.js";
import { applyDestroyedLook, drawRestImages, peekImages } from "./scripts/host/door-pictures.js";
import { doorPieces, placeShape } from "./scripts/host/door-pieces.js";
import { doorLightBlockers, doorPanelShape, doorShapeBase, doorTouchSegments, passThroughShape, settingsNow } from "./scripts/host/door-shapes.js";
import { isProximityDoor } from "./scripts/host/door-state.js";
import { placeRestPanel, refreshRestPanel, restoreDoorPanels } from "./scripts/host/rest-panels.js";
import { MODULE_ID, log } from "./scripts/host/settings.js";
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
import { installWallConfigUI } from "./scripts/ui/wall-window/index.js";

for (const hook of ["canvasTearDown", "canvasReady", "updateWall"]) Hooks.on(hook, records.hooks[hook]);

Hooks.once("ready", apiFeature.hooks.ready); // { from, flags, animation, doorSound }

Hooks.on("updateWall", typeDefaults.hooks.updateWall);

Hooks.once("setup", sight.hooks.setup);

for (const [hook, react] of Object.entries(glass.hooks)) Hooks.on(hook, react);

Hooks.on("canvasReady", firstPeek.hooks.canvasReady);

Hooks.on("refreshWall", doorImages.hooks.refreshWall); // about 3 times a second

Hooks.on("canvasReady", doorImages.hooks.canvasReady);

Hooks.on("deleteWall", doorImages.hooks.deleteWall);          // the look of a 0x404040 tint

for (const hook of ["updateWall", "createWall", "deleteWall", "controlToken", "updateToken"]) Hooks.on(hook, doorIcon.hooks[hook]);

Hooks.on("refreshToken", doorIcon.hooks.refreshToken);

Hooks.on("canvasReady", doorIcon.hooks.canvasReady);

// ---------------------------------------------------------------------------
// Panel shape
// ---------------------------------------------------------------------------

// How far each funnel side may lean out: { [side]: { a, b } }, radians from
// straight ahead (side ±1 as in revealFlat; a, b the door's two ends). A
// sight-blocking wall that meets the door's end and runs off to that side caps
// it just short of the wall; no such wall, no cap (the wall carries on
// straight, or turns away). `walls`: every sight-blocking wall's segment, for
// cutting a side where it runs into one. Cached per door; any wall change
// (a door opening or closing included) clears it.
const REVEAL_WALL_MARGIN = 0.03;     // radians the funnel side stays inside the wall

for (const hook of ["createWall", "updateWall", "deleteWall"]) Hooks.on(hook, sight.hooks[hook]);   // stop this share of a grid square under a ceiling (0.1 ft on a 5 ft grid)

Hooks.on("preMoveToken", ceilings.hooks.preMoveToken);

// ---------------------------------------------------------------------------
// Init: settings, API, libWrapper patch
// ---------------------------------------------------------------------------

// Which version is running, at the top of the console (always, not only with Debug).
Hooks.once("init", () => {
  const mod = game.modules.get(MODULE_ID);
  console.log(`%c${mod?.title ?? "Slow Doors"} ${mod?.version ?? ""}`, "font-weight: bold; color: #c9a227;");
});

Hooks.once("init", () => {
  restPanels.registerSettings();

  apiFeature.init();

  // Door Animation Types this module adds (Door Configuration). The door
  // image borrows a core type's movement; the edges are this module's.
  animationTypes.init();
  // Input lockout while a door is mid-transition (client-local, no socket).
  // MIXED because a locked-out click deliberately never reaches core.
  doorClicks.init();

  doorIcon.init();

  // The Walls tab lists a named door by its name. MIXED: it answers for those without asking further.
  wallsTab.init();

  // MIXED: it answers "not included" without asking the next wrapper, and libWrapper unregisters a WRAPPER that does.
  sight.init();

  log("init complete");
});

installWallConfigUI({ isProximityDoor, autoDoorName, copyDoorSettings, pasteDoorSettings, copiedDoorSettings, selectedDoors, typeTexture, doorDisplayName });

Hooks.on("initializeEdges", restPanels.hooks.initializeEdges);

Hooks.on("canvasReady", overhead.hooks.canvasReady);

Hooks.on("canvasReady", restPanels.hooks.canvasReady);

Hooks.on("canvasReady", proximity.hooks.canvasReady);         // give up waiting for the token to arrive

Hooks.on("moveToken", passThrough.hooks.moveToken);

Hooks.on("canvasReady", transition.hooks.canvasReady);

Hooks.on("createWall", transition.hooks.createWall);

Hooks.on("deleteWall", transition.hooks.deleteWall);

Hooks.on("updateWall", peeking.hooks.updateWall);

Hooks.on("updateWall", restPanels.hooks.updateWall);

Hooks.on("updateWall", transition.hooks.updateWall);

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
