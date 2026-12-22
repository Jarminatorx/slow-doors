import { setEveryDoor } from "./flags.js";

export const MODULE_ID = "slow-doors";

export function debugEnabled() {
  try { return game.settings.get(MODULE_ID, "debug") === true; } catch { return false; }
}

// Plain strings only, so the console output pastes cleanly.
export function log(message) {
  if (debugEnabled()) console.log(`${MODULE_ID} | ${message}`);
}

export function isGloballyDisabled() {
  return game.settings.settings.has(`${MODULE_ID}.globalDisable`)
    ? game.settings.get(MODULE_ID, "globalDisable") === true
    : false;
}

export function appliesWallChanges() {
  return game.settings.get(MODULE_ID, "liveWallConfig") === true;
}

export const compactsWallWindow = () => !!game.settings.get(MODULE_ID, "compactWallConfig");

/** The world's answer for a door whose own Slow Doors tick is unset. */
export const runsEveryDoor = () => game.settings.get(MODULE_ID, "allDoors") !== false;

// edgeMs, manyEdgeMs: how often a moving door's edges move; a door with MANY_EDGES or more takes the second. 0 is every
//   frame. The ms sit just under a whole number of 60 Hz frames.
// lightMs, soundMs: how often the lights and sounds a moving door reaches are rebuilt. Infinity is only when it stops.
//   Lights never wait for the end: Penumbra redraws its shadows as edges move, and Foundry's lighting must agree.
// doorLight, irisStrips: light through moving doors, for Penumbra.
// detail: the piece size factor of a many-piece door. 2 halves the pieces.
const QUALITY_LEVELS = {
  low:    { edgeMs: 45, manyEdgeMs: 75, lightMs: 160,      soundMs: Infinity, doorLight: false, irisStrips: 0,  detail: 2 },
  medium: { edgeMs: 30, manyEdgeMs: 30, lightMs: 0,        soundMs: 0,        doorLight: true,  irisStrips: 12, detail: 1 },
  high:   { edgeMs: 0,  manyEdgeMs: 0,  lightMs: 0,        soundMs: 0,        doorLight: true,  irisStrips: 24, detail: 1 }
};
const DEFAULT_QUALITY = "medium";
const QUALITY_ALIASES = { highest: "high" }; // a saved setting may hold the retired fourth level

// Read on every frame: a change shows on the next frame of a moving door.
export function quality() {
  let level = DEFAULT_QUALITY;
  try { level = game.settings.get(MODULE_ID, "quality") || DEFAULT_QUALITY; } catch { /* not registered yet */ }
  level = QUALITY_ALIASES[level] ?? level;
  return QUALITY_LEVELS[level] ?? QUALITY_LEVELS[DEFAULT_QUALITY];
}

export function pieceDetail() {
  try { return Math.max(Number(quality().detail) || 1, 1); } catch { return 1; }
}

// Registered in the order Game Settings lists them. `worldChanged()` runs after a world setting changes.
export function registerSettings(worldChanged) {
  game.settings.register(MODULE_ID, "globalDisable", {
    name: "SLOWDOORS.Settings.GlobalDisable.Name",
    hint: "SLOWDOORS.Settings.GlobalDisable.Hint",
    scope: "world",
    config: true,
    type: Boolean,
    default: false,
    onChange: () => worldChanged()
  });
  game.settings.register(MODULE_ID, "allDoors", {
    name: "SLOWDOORS.Settings.AllDoors.Name",
    hint: "SLOWDOORS.Settings.AllDoors.Hint",
    scope: "world",
    config: true,
    type: Boolean,
    default: true,
    onChange: value => {
      setEveryDoor(value !== false);
      worldChanged();
    }
  });
  setEveryDoor(runsEveryDoor());
  game.settings.register(MODULE_ID, "quality", {
    name: "SLOWDOORS.Settings.Quality.Name",
    hint: "SLOWDOORS.Settings.Quality.Hint",
    scope: "client",
    config: true,
    type: String,
    choices: {
      low: "SLOWDOORS.Settings.Quality.Low",
      medium: "SLOWDOORS.Settings.Quality.Medium",
      high: "SLOWDOORS.Settings.Quality.High"
    },
    default: DEFAULT_QUALITY
  });
  game.settings.register(MODULE_ID, "debug", {
    name: "SLOWDOORS.Settings.Debug.Name",
    hint: "SLOWDOORS.Settings.Debug.Hint",
    scope: "client",
    config: true,
    type: Boolean,
    default: false
  });
  game.settings.register(MODULE_ID, "liveWallConfig", {
    name: "SLOWDOORS.Settings.LiveWallConfig.Name",
    hint: "SLOWDOORS.Settings.LiveWallConfig.Hint",
    scope: "client",
    config: true,
    type: Boolean,
    default: true
  });
  game.settings.register(MODULE_ID, "compactWallConfig", {
    name: "SLOWDOORS.Settings.CompactWallConfig.Name",
    hint: "SLOWDOORS.Settings.CompactWallConfig.Hint",
    scope: "client",
    config: true,
    type: Boolean,
    default: true
  });
}
