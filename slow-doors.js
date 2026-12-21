import { DOOR_EVENTS } from "./scripts/core/flag-schema.js";
import { copiedDoorSettings, copyDoorSettings, pasteDoorSettings, selectedDoors } from "./scripts/host/copied-door.js";
import { doorEvent, doorTiming, runListedMacro } from "./scripts/host/door-events.js";
import { autoDoorName, doorDisplayName, findDoorByName, isAutoDoorName, typeTexture } from "./scripts/host/door-names.js";
import { applyDestroyedLook, drawRestImages, peekImages } from "./scripts/host/door-pictures.js";
import { doorPieces, placeShape } from "./scripts/host/door-pieces.js";
import { rattleDoor } from "./scripts/host/door-pushes.js";
import { doorBarLayout, doorLightBlockers, doorLightsWanted, doorPanelShape, doorShapeBase, doorTouchSegments, passThroughShape, settingsNow } from "./scripts/host/door-shapes.js";
import { animationOf, doorAnimation, isOpen, isProximityDoor } from "./scripts/host/door-state.js";
import { doors } from "./scripts/host/doors.js";
import { doorEdgeCollections, realEdgeId, realEdgeOf, senseOf, syntheticEdgeIds } from "./scripts/host/edges.js";
import { changesFlags, doorFlags, mayWriteFlags, solidChanges, writeFlags } from "./scripts/host/flags.js";
import { doorHeightUnits, getWallBounds, heightsChanged, managesWall } from "./scripts/host/heights.js";
import { touchesMural } from "./scripts/host/murals.js";
import { refreshOptions } from "./scripts/host/perception.js";
import { placeRestPanel, reapplyEdges, refreshRestPanel, resetAllAnimations, restoreDoorPanels } from "./scripts/host/rest-panels.js";
import { MODULE_ID, isGloballyDisabled, log, registerSettings } from "./scripts/host/settings.js";
import { doorUnseen } from "./scripts/host/unseen.js";
import { animationTypes } from "./scripts/features/animation-types.js";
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
import { revealIdentifyEdges, sight } from "./scripts/features/sight.js";
import { animateDoorEdges, transition } from "./scripts/features/transition.js";
import { typeDefaults } from "./scripts/features/type-defaults.js";
import { wallsTab } from "./scripts/features/walls-tab.js";
import { installWallConfigUI } from "./scripts/ui/wall-window/index.js";

// Terms used throughout (shared with heightmap-elevation and penumbra-sun):
//   Wall    = WallDocument (persisted)
//   Edge    = an entry in a Level's CanvasEdges (client-local); canvas.edges
//             is only the viewed Level's collection
//   Segment = plain line geometry — here a [x1, y1, x2, y2] array
//   Sense   = the move/sight/light/sound values on a Wall or Edge
//
// Nothing in this module writes documents except the Wall Config controls
// (explicit GM action). All live state is client-local and derived from the
// replicated Wall `ds` value plus this client's own clock.

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

// Ticker callbacks outlive the scene: every motion ends before the canvas it draws into goes away.
// A scene starts with no record. This canvasReady listener comes before every other of this file.
for (const hook of ["canvasTearDown", "canvasReady"]) Hooks.on(hook, () => doors.disposeAll());

// ---------------------------------------------------------------------------
// Public API — game.modules.get("slow-doors").api
// ---------------------------------------------------------------------------

const api = {
  activeAnimations: doors.motions,
  // Wall Murals 0.13.1 handshake: Slow Doors draws no view through its doors
  // (no tint, no Frost) on any door, so Murals may draw it.
  leavesGlassViewToMurals: true,
  // Wall Profile handshake: true for every wall whose see-under /
  // look-down Slow Doors applies itself, in any state (its doors); Wall
  // Profile then skips its own see-under there.
  managesWall: wallId => managesWall(wallId),
  doorPieces: (...a) => doorPieces(...a),
  // Doors by name: api.findDoor("Slide door 01") -> its WallDocument (this scene unless given), or null.
  findDoor: (name, scene) => findDoorByName(name, scene ?? canvas.scene),
  findWall: (name, scene) => findDoorByName(name, scene ?? canvas.scene), // any named wall; findDoor finds them too
  // Door settings: copyDoorSettings(door) -> what was copied; pasteDoorSettings(doors?) -> how many changed (default: the selected doors).
  copyDoorSettings: door => copyDoorSettings(door),
  pasteDoorSettings: (doors, settings) => pasteDoorSettings(doors ?? null, settings ?? copiedDoorSettings()),
  copiedDoorSettings,
  doorName: doorId => { const doc = canvas.walls.get(doorId)?.document; return doc ? doorFlags(doc).name : null; },
  refreshOptions,
  setRefreshOption(name, value) {
    if (!(name in refreshOptions)) return `Unknown option "${name}". Known: ${Object.keys(refreshOptions).join(", ")}`;
    refreshOptions[name] = !!value;
    return `${name} = ${refreshOptions[name]}`;
  },
  syntheticEdges: () => syntheticEdgeIds(),
  getWallBounds: wall => getWallBounds(wall),
  // Foundry's own visibility test for a point — bypasses the rendered vision
  // mask, so it shows whether the underlying data is correct even when the
  // screen hasn't caught up.
  canSeeThrough(x, y) {
    return canvas.visibility.testVisibility({ x, y }, { tolerance: 0 });
  },
  forceVisibilityRefresh() {
    canvas.visibility?.refreshVisibility?.();
    canvas.visibility?.restrictVisibility?.();
    return "Called canvas.visibility.refreshVisibility() and restrictVisibility()";
  },
  wallState(doorId) {
    const wall = canvas.walls.get(doorId);
    const doc = wall?.document;
    if (!doc) return `No wall found with id ${doorId}`;
    const edge = realEdgeOf(doc);
    return {
      ds: doc.ds,
      wallSense: senseOf(doc),
      wallBounds: getWallBounds(doc),
      realEdgeId: realEdgeId(doc),
      levels: doorEdgeCollections(doc).map(c => c.level?.id ?? "(viewed)"),
      realEdgeSense: edge ? senseOf(edge) : null,
      realEdgeSegment: edge ? [edge.a.x, edge.a.y, edge.b.x, edge.b.y] : null,
      ...doorFlags(doc),
      barLayout: doorBarLayout(doc),
      syntheticEdgeIds: syntheticEdgeIds().filter(k => k.includes(doorId))
    };
  },
  reapplyEdges: () => reapplyEdges(),
  // How open a door is on this client right now: 0 closed .. 1 open, live
  // while it moves (for macros that follow a door, like a turning gear).
  doorOpenness(doorId) {
    const anim = doors.motions.get(doorId);
    if (anim && Number.isFinite(anim.openness)) return anim.openness;
    const doc = canvas.walls.get(doorId)?.document;
    return doc && isOpen(doc) ? 1 : 0;
  },
  isDoorMoving: doorId => doors.motions.has(doorId),
  // When things happen in a door's animation (ms from its start): see doorTiming.
  doorTiming(doorId, opening = true) {
    const doc = canvas.walls.get(doorId)?.document;
    return doc ? doorTiming(doc, opening) : `No wall found with id ${doorId}`;
  },
  // The light blockers a door would have at `openness` (0..1), for checking.
  doorLightBlockers(doorId, openness = 0.5) {
    const doc = canvas.walls.get(doorId)?.document;
    if (!doc) return `No wall found with id ${doorId}`;
    return { wanted: doorLightsWanted(doc, doorAnimation(doc).animType, doorBarLayout(doc)), doorHeight: doorHeightUnits(doc),
      blockers: doorLightBlockers(doc, [...doc.c], animationOf(doc), openness) };
  },
  get doorEvents() { return DOOR_EVENTS; },
  // Run a door's macro for an event by hand (testing): api.runDoorMacro(doorId, "opened")
  runDoorMacro(doorId, event) {
    const doc = canvas.walls.get(doorId)?.document;
    if (!doc) return `No wall found with id ${doorId}`;
    doorEvent(doc, event, { runHere: true, userId: game.user.id });
    return `Fired ${event} on ${doorId}`;
  },
  resetAllAnimations: () => resetAllAnimations(),
  // Shake a door in its frame: the closing echo's rattle, for
  // everyone on the scene, without opening it (a locked door tried, a
  // door hit by something). times: bounces (1-6, default 2); strength:
  // how far it moves (0.05-1, default 0.25).
  // api.rattle(doorId, { times, strength })
  rattle(doorId, options = {}) {
    const doc = canvas.walls?.get?.(doorId)?.document;
    if (!doc?.door) return `No door found with id ${doorId}`;
    const opts = { times: options.times, strength: options.strength };
    if (!rattleDoor(doc, opts)) return `Door ${doorId} is moving, open, or not one Slow Doors runs`;
    game.socket?.emit?.(SOCKET, { action: "rattle", sceneId: canvas.scene?.id, doorId, options: opts });
    return `Rattled ${doorId}`;
  },
  // Make a door's bars solid (tokens can't pass between them) or not, from a
  // macro: api.setSolid(doorId, { bars: false }). { ring: true / false }
  // switches a Sci-fi door's Closed Ring: the landed ring no token
  // can slip through, gaps included. { fragments } is ignored.
  // The GM's change applies at once; a player's goes to the connected GM.
  async setSolid(doorId, { bars, fragments, ring } = {}, sceneId = canvas.scene?.id) {
    const changes = solidChanges({ bars, ring });
    if (!changes) return typeof fragments === "boolean"
      ? "Solid fragments was removed in Slow Doors 1.47.35: for a cage, pass { ring: true/false } (Closed Ring)"
      : "Nothing to change: pass { bars: true/false } and/or { ring: true/false }";
    const doc = game.scenes.get(sceneId)?.walls.get(doorId);
    if (!doc) return `No wall found with id ${doorId}`;
    if (mayWriteFlags(doc, changes)) {
      await writeFlags(doc, changes);
      return `Door ${doorId}: ${JSON.stringify({ bars, ring })}`;
    }
    if (!game.users.activeGM) {
      ui.notifications?.warn(game.i18n.localize("SLOWDOORS.NeedsGM"));
      return "No GM connected to make the change";
    }
    game.socket.emit(SOCKET, { action: "setSolid", sceneId, doorId, bars, ring });
    return `Asked the GM to change door ${doorId}`;
  },
  // Open, close or lock a door from a macro: api.setDoorState(doorId, "open" | "closed" | "locked").
  // Like setSolid: a change the user may make (the GM's; a player opening or
  // closing an unlocked door) applies at once, anything else goes to the
  // connected GM. Any player could call it from the console, as with setSolid.
  async setDoorState(doorId, state, sceneId = canvas.scene?.id) {
    const ds = doorStateValue(state);
    if (ds === null) return `Unknown state "${state}": use "open", "closed" or "locked"`;
    const doc = game.scenes.get(sceneId)?.walls.get(doorId);
    if (!doc?.door) return `No door found with id ${doorId}`;
    if (doc.ds === ds) return `Door ${doorId} is already ${state}`;
    if (doc.canUserModify?.(game.user, "update", { _id: doc.id, ds })) {
      await doc.update({ ds });
      return `Door ${doorId}: ${state}`;
    }
    if (!game.users.activeGM) {
      ui.notifications?.warn(game.i18n.localize("SLOWDOORS.NeedsGM"));
      return "No GM connected to make the change";
    }
    game.socket.emit(SOCKET, { action: "setDoorState", sceneId, doorId, state });
    return `Asked the GM to make door ${doorId} ${state}`;
  }
};

// The ds value for api.setDoorState's state name, or null.
function doorStateValue(state) {
  const S = CONST.WALL_DOOR_STATES;
  return { open: S.OPEN, closed: S.CLOSED, locked: S.LOCKED }[state] ?? null;
}

const SOCKET = `module.${MODULE_ID}`;

// The active GM applies players' setSolid requests (only those two flags)
// and setDoorState requests (only ds, only on doors).
Hooks.once("ready", () => {
  game.socket?.on?.(SOCKET, async msg => {
    if (msg?.action === "rattle") {   // everyone shows a rattle (api.rattle)
      if (msg.sceneId !== canvas.scene?.id) return;
      const doc = canvas.walls?.get?.(msg.doorId)?.document;
      if (doc) rattleDoor(doc, msg.options ?? {});
      return;
    }
    if (!game.user?.isActiveGM) return;
    const doc = game.scenes.get(msg?.sceneId)?.walls.get(msg?.doorId);
    if (!doc) return;
    if (msg.action === "setSolid") {
      const changes = solidChanges(msg);
      if (!changes) return;
      try { await writeFlags(doc, changes); } catch (err) { console.error(`${MODULE_ID} | setSolid for a player failed:`, err); }
    } else if (msg.action === "setDoorState") {
      const ds = doorStateValue(msg.state);
      if (ds === null || !doc.door || doc.ds === ds) return;
      try { await doc.update({ ds }); } catch (err) { console.error(`${MODULE_ID} | setDoorState for a player failed:`, err); }
    }
  });
}); // { from, flags, animation, doorSound }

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
  registerSettings(() => {
    resetAllAnimations();
    restoreDoorPanels(); // nothing while disabled; door pictures follow within a moment (keepDoorImagesCurrent)
  });

  game.modules.get(MODULE_ID).api = api;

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

// V14 rebuilds every Level's edges from Wall documents when edges are
// initialized for a Scene, which drops our synthetic edges and recreates real edges with their
// Wall senses (undoing a mid-close suppression). Same problem penumbra-sun had
// with its light source; same fix — re-add in the matching initialize hook.
//
// No perception refresh here: a rebuild is itself part of a perception
// (re)initialization, and refreshPerception() could re-enter it if
// perception.initialize() is what triggered the rebuild.
//
// The hook docs don't say whether it fires before or after core re-adds the
// wall edges, so check one frame later and re-apply if anything is missing.
Hooks.on("initializeEdges", () => {
  if (!canvas.ready) return; // the initial scene draw is handled by canvasReady
  const placed = reapplyEdges();
  if (!placed.length) return;
  log(`initializeEdges: re-applied ${placed.length} synthetic edge(s)`);
  canvas.app.ticker.addOnce(() => {
    const present = new Set(syntheticEdgeIds());
    const missing = placed.filter(id => !present.has(id));
    if (!missing.length) return;
    log(`initializeEdges: ${missing.length} synthetic edge(s) missing one frame later, re-applying (hook fired before the rebuild finished)`);
    reapplyEdges();
    // Perception already ran without these edges; queue a recompute so
    // sources see them again.
    canvas.perception.update({ initializeVision: true, initializeLighting: true, initializeSounds: true });
  }, undefined, PIXI.UPDATE_PRIORITY.HIGH);
});

Hooks.on("canvasReady", overhead.hooks.canvasReady);

Hooks.on("canvasReady", () => {
  resetAllAnimations();
  restoreDoorPanels();
});

Hooks.on("canvasReady", proximity.hooks.canvasReady);         // give up waiting for the token to arrive

Hooks.on("moveToken", passThrough.hooks.moveToken);

// Wall fields that change a resting panel's shape or sense.
const PANEL_FIELDS = ["c", "door", "dir", "threshold", "animation", "move", "sight", "light", "sound"];

Hooks.on("canvasReady", transition.hooks.canvasReady);

Hooks.on("createWall", transition.hooks.createWall);

Hooks.on("deleteWall", transition.hooks.deleteWall);

Hooks.on("updateWall", peeking.hooks.updateWall);

Hooks.on("updateWall", (doc, change) => {
  if (isGloballyDisabled() || change.ds !== undefined) return;
  doorFlags(doc); // Kept as it was: every update reads the flags before the panel comes down. The hook traces hold this order.
  const touchesPanel = changesFlags(change) || heightsChanged(change)
    || PANEL_FIELDS.some(k => k in change)
    // The door's mural may now draw the door's sight, or cast its light, or stop.
    || (!!doc.door && touchesMural(change));
  if (!touchesPanel) return;
  if (!doc.door && !doors.get(doc.id)?.pieces) return; // plain wall, nothing of ours on it
  if (doors.motions.has(doc.id)) return; // the running transition keeps its settings until it ends
  log(`updateWall: door=${doc.id} settings changed, rebuilding resting panel`);
  refreshRestPanel(doc);
  applyDestroyedLook(doc.object);
});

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
