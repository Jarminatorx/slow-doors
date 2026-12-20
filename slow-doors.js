const MODULE_ID = "slow-doors";

import * as libWrapperCompat from "./compat/lib-wrapper.js";
import * as penumbraCompat from "./compat/penumbra.js";
import * as perceptiveCompat from "./compat/perceptive.js";
import * as wallMuralsCompat from "./compat/wall-murals.js";
import * as wallProfile from "./compat/wall-profile.js";
import { installWallConfigUI } from "./wall-config.js";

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

const SYNTHETIC_EDGE_PREFIX = `${MODULE_ID}-`;

// ---------------------------------------------------------------------------
// Logging
// ---------------------------------------------------------------------------

function debugEnabled() {
  try { return game.settings.get(MODULE_ID, "debug") === true; } catch { return false; }
}

// Silent unless the client "debug" setting is on. Plain strings only, so the
// console output copy-pastes cleanly.
function log(message) {
  if (debugEnabled()) console.log(`${MODULE_ID} | ${message}`);
}

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

// Per-door running transition (client-local only — nothing here is persisted).
// doorId -> { targetState, openness (0 closed .. 1 open, live), cancel(reason),
//             reapply() -> edge ids placed }
const activeAnimations = new Map();

// doorId -> ids of the synthetic edges currently placed for that door.
const placedEdges = new Map();

// Set in init: false when libWrapper is missing and the click lockout is off.
let lockoutAvailable = false;
// Set in init: false when libWrapper is missing; ascend/descend doors then
// stay solid to sight until fully open instead of revealing.
let revealAvailable = false;

// Property on a reveal Edge holding { ax, ay, bx, by, side }: the door line and
// which side of it (sign of the cross product) this piece of boundary is on.
const REVEAL_TAG = "slowDoorsReveal";
const REVEAL_FAR_REACH = 1e5; // px a far line is stretched each way in a viewer's own sweep (the wedge trims it)
const revealTagById = new Map(); // edge id -> reveal tag (Foundry's sweep works on copies of edges)
// Property on a light-only door Edge with heights (see doorLightBlockers):
// never part of Foundry's sweeps; Penumbra's Soft Shadows reads its heights.
const LIGHT_TAG = "slowDoorsLight";
// Property on a fragment Edge with its own height band { bottom, top }
// (Height Scatter / Piece Scale, 1.44): sight and light pass under or over it.
const PIECE_BOUNDS = "slowDoorsPieceBounds";
const pieceBoundsById = new Map(); // edge id -> band, for copies of the edge

// Step-2 test switches for refreshPerception() and the per-frame path.
// All true = the pre-refactor behaviour. Turn them off one at a time (with
// Waves disabled) and keep only what's needed, e.g.
//   game.modules.get("slow-doors").api.setRefreshOption("tokenVisionInit", false)
// These reset on reload; once the minimum is known, the losing branches get
// deleted and this object goes away.
const refreshOptions = {
  perceptionInitialize: true,   // canvas.perception.initialize() — probably duplicates the initialize* flags
  visibilityCalls: true,        // canvas.visibility.refreshVisibility() + restrictVisibility() on start/end frames
  tokenVisionInit: true,        // per-token initializeVisionSource()
  tokenVisibilityFlags: true,   // per-token refreshVisibility render flag + applyRenderFlags()
  onEdgeChange: true,           // private WallDocument#_onEdgeChange on the real door
  // canvas.visibility.restrictVisibility() on every animation frame. Off since
  // 1.47.16: the door's tick runs before Foundry's render pass in the same
  // frame, and that pass hides tokens with the fresh polygons; this extra call
  // ran on last frame's (Jarminator's traces: token hiding 2-3 times a frame).
  tickRestrictVisibility: false
};

// ---------------------------------------------------------------------------
// Public API — game.modules.get("slow-doors").api
// ---------------------------------------------------------------------------

const api = {
  activeAnimations,
  // Wall Murals 0.13.1 handshake: Slow Doors draws no view through its doors
  // (no tint, no Frost), so Murals may draw it. Since 1.47.29 on every door:
  // Slow Doors has no glass look at all.
  leavesGlassViewToMurals: true,
  // Wall Profile handshake (1.47.9): true for every wall whose see-under /
  // look-down Slow Doors applies itself, in any state (its doors); Wall
  // Profile then skips its own see-under there. A Set lookup.
  managesWall: wallId => managesWall(wallId),
  doorPieces: (...a) => doorPieces(...a),
  // Doors by name: api.findDoor("Slide door 01") -> its WallDocument (this scene unless given), or null.
  findDoor: (name, scene) => findDoorByName(name, scene ?? canvas.scene),
  findWall: (name, scene) => findDoorByName(name, scene ?? canvas.scene), // any named wall (1.44); findDoor finds them too
  // Door settings (1.44.3): copyDoorSettings(door) -> what was copied; pasteDoorSettings(doors?) -> how many changed (default: the selected doors).
  copyDoorSettings: door => copyDoorSettings(door),
  pasteDoorSettings: (doors, settings) => pasteDoorSettings(doors ?? null, settings ?? copiedDoor),
  copiedDoorSettings: () => copiedDoor,
  doorName: doorId => { const doc = canvas.walls.get(doorId)?.document; return doc ? doorFlags(doc).name : null; },
  refreshOptions,
  setRefreshOption(name, value) {
    if (!(name in refreshOptions)) return `Unknown option "${name}". Known: ${Object.keys(refreshOptions).join(", ")}`;
    refreshOptions[name] = !!value;
    return `${name} = ${refreshOptions[name]}`;
  },
  syntheticEdges: () => syntheticEdgeIds(),
  getWallBounds: wall => wallProfile.getWallBounds(wall),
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
      wallBounds: wallProfile.getWallBounds(doc),
      wallProfile: wallProfile.isActive(),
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
    const anim = activeAnimations.get(doorId);
    if (anim && Number.isFinite(anim.openness)) return anim.openness;
    const doc = canvas.walls.get(doorId)?.document;
    return doc && isOpen(doc) ? 1 : 0;
  },
  isDoorMoving: doorId => activeAnimations.has(doorId),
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
      blockers: doorLightBlockers(doc, [...doc.c], doorAnimation(doc).animType, openness) };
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
  // Shake a door in its frame (1.47.0): the closing echo's rattle, for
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
  // switches a Sci-fi door's Closed Ring (1.47.34): the landed ring no token
  // can slip through, gaps included. { fragments } is gone (1.47.35: Solid
  // fragments removed; a small piece rarely lies on a token's path).
  // The GM's change applies at once; a player's goes to the connected GM.
  async setSolid(doorId, { bars, fragments, ring } = {}, sceneId = canvas.scene?.id) {
    const changes = solidChanges({ bars, ring });
    if (!changes) return typeof fragments === "boolean"
      ? "Solid fragments was removed in Slow Doors 1.47.35: for a cage, pass { ring: true/false } (Closed Ring)"
      : "Nothing to change: pass { bars: true/false } and/or { ring: true/false }";
    const doc = game.scenes.get(sceneId)?.walls.get(doorId);
    if (!doc) return `No wall found with id ${doorId}`;
    // Ask with the change itself (1.47.31): V14 lets players update a door's
    // ds, so a bare "update" check said yes and the flag write was refused
    // ("User … lacks permission to update Wall") for Trusted players and below.
    if (mayWrite(doc, changes)) {
      await doc.update(changes);
      return `Door ${doorId}: ${JSON.stringify({ bars, ring })}`;
    }
    if (!game.users.activeGM) {
      ui.notifications?.warn(game.i18n.localize("SLOWDOORS.NeedsGM"));
      return "No GM connected to make the change";
    }
    game.socket.emit(SOCKET, { action: "setSolid", sceneId, doorId, bars, ring });
    return `Asked the GM to change door ${doorId}`;
  },
  // Open, close or lock a door from a macro (1.47.17): api.setDoorState(doorId, "open" | "closed" | "locked").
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

// Whether this user may write these changes to the wall themselves: asked
// with the change (expanded), so a player's flag write goes to the GM.
function mayWrite(doc, changes) {
  try {
    const data = foundry.utils.expandObject({ ...changes, _id: doc.id });
    return doc.canUserModify?.(game.user, "update", data) === true;
  } catch { return game.user?.isGM === true; }
}

// Flag changes for api.setSolid (booleans only), or null for none.
function solidChanges({ bars, ring }) {
  const changes = {};
  if (typeof ring === "boolean") changes[`flags.${MODULE_ID}.fragmentRing`] = ring;   // Closed Ring (1.47.34)
  if (typeof bars === "boolean") changes[`flags.${MODULE_ID}.barsSolid`] = bars;
  return Object.keys(changes).length ? changes : null;
}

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
      try { await doc.update(changes); } catch (err) { console.error(`${MODULE_ID} | setSolid for a player failed:`, err); }
    } else if (msg.action === "setDoorState") {
      const ds = doorStateValue(msg.state);
      if (ds === null || !doc.door || doc.ds === ds) return;
      try { await doc.update({ ds }); } catch (err) { console.error(`${MODULE_ID} | setDoorState for a player failed:`, err); }
    }
  });
});

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

function isGloballyDisabled() {
  return game.settings.settings.has(`${MODULE_ID}.globalDisable`)
    ? game.settings.get(MODULE_ID, "globalDisable") === true
    : false;
}

function isSyntheticEdgeId(key) {
  return typeof key === "string" && key.startsWith(SYNTHETIC_EDGE_PREFIX);
}

// Door events a macro can be attached to (see "Door events and macros").
const DOOR_EVENTS = ["opening", "opened", "closing", "closed", "passThrough", "proximity", "blast", "locked"];
const MAX_BARS = 20;
// Door image: "core" = Foundry's own door animation; "slice" = the door
// texture cut into one piece per slat; "tile" = the whole texture on each slat.
const GRAPHIC_MODES = ["core", "slice", "tile"];
// Door animation types this module adds to CONFIG.Wall.animationTypes.
const CURTAINS = "curtains";
const IRIS = "iris";
const LOUVRES = "louvres";
const GARAGE = "garage";
const BLAST = "blast";
const SCIFI = "scifi";
const REVOLVING = "revolving";
const AIRLOCK = "airlock";
const MIN_AIRLOCK_ARC = 10, MAX_AIRLOCK_ARC = 300, DEFAULT_AIRLOCK_ARC = 90; // degrees of bulge (past 180: a bulb wider than the doorway)
const MIN_WINGS = 3, MAX_WINGS = 6, DEFAULT_WINGS = 4;
const DEFAULT_REVEAL_DISTANCE = 60; // scene units (feet on most scenes)
const DEFAULT_BLAST_RADIUS = 10;     // scene units
const DEFAULT_PROXIMITY_DISTANCE = 10; // scene units
const MAX_PROXIMITY_DISTANCE = 60;
const MAX_BLAST_RADIUS = 60;
const MAX_REVEAL_DISTANCE = 200;
const MAX_DOOR_HEIGHT = 40;          // scene units (the old single Door Height, read for doors set up before 1.44)
// 1.44: Piece Scale (Iris, Sci-fi): what each piece has grown or shrunk to,
// fully open, x its closed size. Unset = the type's own (Iris: blades grow
// to overlap in a ring; Sci-fi: no change).
const MIN_PIECE_SCALE = 0.1;
const MAX_PIECE_SCALE = 4;
// 1.44: Height Scatter (Sci-fi, Blast): fragments lift off the floor by up to
// this share of the door's height (some stay on the floor).
const MAX_FRAGMENT_LIFT = 2;
const MIN_FRAGMENT_DENSITY = 0.25;   // x the fragments (1.47.31; below 100% since 1.47.33)
const MAX_FRAGMENT_DENSITY = 4;
// 1.44.7: Door Top / Door Bottom at their slider's far end: "as tall / as low
// as the wall", saved as this many scene units (read as ±Infinity).
const DOOR_FULL = 99999;
const MAX_ECHO = 6;                  // swings back after a pass-through or a close, at most

// Flag layout left as-is (loose keys); all reads go through here so a later
// move to flags[MODULE_ID].door = { enabled, lockout, bars, barRatio, barRandomness,
// barSeed, revealDistance, graphic, blastRadius, destroyed, doorTypeBefore, spray,
// proximity, proximityDistance, macros: { <event>: uuid or name }, doorHeight, passThrough, echo,
// closingEcho, fragmentRandomness, fragmentSeed, doorBottom, doorTop, pieceScale, fragmentLift,
// ceiling }
// (barRandomness / barSeed drive the bars; fragmentRandomness / fragmentSeed
// drive blast debris and bashes and sci-fi pieces. Old names (closeEcho, bar
// values for fragments, airlockCeiling, roofFade) are no longer read since
// 1.47.42.)
// touches one place.
// A 0..MAX_ECHO count flag, or null when unset.
function echoFlag(doc, key) {
  const raw = doc.getFlag(MODULE_ID, key);
  if (raw === null || raw === undefined || !Number.isFinite(Number(raw))) return null;
  return Math.min(Math.max(Math.round(Number(raw)), 0), MAX_ECHO);
}

// Any finite number flag, or null when unset.
function finiteFlag(doc, key) {
  const raw = doc.getFlag(MODULE_ID, key);
  if (raw === null || raw === undefined || raw === "" || !Number.isFinite(Number(raw))) return null;
  return Number(raw);
}

// Door Top / Bottom: DOOR_FULL or beyond means as tall (or low) as the wall.
function fullFlag(v) {
  if (v === null || v === undefined) return null;
  return v >= DOOR_FULL ? Infinity : v <= -DOOR_FULL ? -Infinity : v;
}

// A 0..1 flag, or null when unset.
function unitFlag(doc, key) {
  const raw = doc.getFlag(MODULE_ID, key);
  if (raw === null || raw === undefined || !Number.isFinite(Number(raw))) return null;
  return Math.min(Math.max(Number(raw), 0), 1);
}

// 1.47.16: a door's flags are read many times a frame (shapes, icons,
// sweeps, proximity, pictures). Kept per door for the current frame (the
// ticker's lastTime) and dropped when the wall changes. With no ticker (tests,
// before the canvas) nothing is kept.
const flagCache = new WeakMap();
Hooks.on("updateWall", doc => { if (doc && typeof doc === "object") flagCache.delete(doc); });
function doorFlags(doc) {
  const frame = globalThis.canvas?.app?.ticker?.lastTime;
  if (!Number.isFinite(frame) || !doc || typeof doc !== "object") return readDoorFlags(doc);
  const kept = flagCache.get(doc);
  if (kept && kept.frame === frame) return kept.flags;
  const flags = readDoorFlags(doc);
  flagCache.set(doc, { frame, flags });
  return flags;
}

function readDoorFlags(doc) {
  const bars = Math.round(Number(doc.getFlag(MODULE_ID, "bars")) || 0);
  const barRandomness = Number(doc.getFlag(MODULE_ID, "barRandomness")) || 0;
  const barRatio = Number(doc.getFlag(MODULE_ID, "barRatio")) || 0.5;
  const barSeed = Math.max(0, Math.round(Number(doc.getFlag(MODULE_ID, "barSeed")) || 0));
  const revealRaw = doc.getFlag(MODULE_ID, "revealDistance");
  const revealDistance = revealRaw === undefined || revealRaw === null ? DEFAULT_REVEAL_DISTANCE : Number(revealRaw) || 0;
  return {
    enabled: slowDoorOn(doc),
    lockout: doc.getFlag(MODULE_ID, "lockout") ?? true,
    bars: Math.min(Math.max(bars, 0), MAX_BARS),
    barRatio: Math.min(Math.max(barRatio, 0.05), 0.95),
    barSeed,
    revealDistance: Math.min(Math.max(revealDistance, 0), MAX_REVEAL_DISTANCE),
    graphic: GRAPHIC_MODES.includes(doc.getFlag(MODULE_ID, "graphic")) ? doc.getFlag(MODULE_ID, "graphic") : null,
    blastRadius: Math.min(Math.max(Number(doc.getFlag(MODULE_ID, "blastRadius") ?? DEFAULT_BLAST_RADIUS) || 0, 0), MAX_BLAST_RADIUS),
    destroyed: doc.getFlag(MODULE_ID, "destroyed") === true,
    spray: ["inward", "omni", "spiral"].includes(doc.getFlag(MODULE_ID, "spray")) ? doc.getFlag(MODULE_ID, "spray") : null,
    proximity: typeof doc.getFlag(MODULE_ID, "proximity") === "boolean" ? doc.getFlag(MODULE_ID, "proximity") : null,
    proximityDistance: Math.min(Math.max(Number(doc.getFlag(MODULE_ID, "proximityDistance") ?? DEFAULT_PROXIMITY_DISTANCE) || 0, 0), MAX_PROXIMITY_DISTANCE),
    macros: doc.getFlag(MODULE_ID, "macros") ?? {},
    macroList: doorMacroList(doc),
    passThrough: typeof doc.getFlag(MODULE_ID, "passThrough") === "boolean" ? doc.getFlag(MODULE_ID, "passThrough") : null,
    echo: echoFlag(doc, "echo"),
    // 1.47.42 (Jarminator): old names no longer read (closeEcho, bar
    // randomness / seed for fragments, airlockCeiling, roofFade).
    closingEcho: echoFlag(doc, "closingEcho") ?? 0,
    fragmentRandomness: unitFlag(doc, "fragmentRandomness") ?? 0,
    fragmentSeed: Number.isFinite(Number(doc.getFlag(MODULE_ID, "fragmentSeed"))) && doc.getFlag(MODULE_ID, "fragmentSeed") !== null
      ? Math.max(0, Math.round(Number(doc.getFlag(MODULE_ID, "fragmentSeed")))) : 0,
    doorHeight: Number(doc.getFlag(MODULE_ID, "doorHeight")) > 0 ? Math.min(Number(doc.getFlag(MODULE_ID, "doorHeight")), MAX_DOOR_HEIGHT) : null,
    // 1.44: the doorway's own bottom and top (absolute elevations, null = Auto),
    // kept within the wall's bounds when read (doorBand).
    doorBottom: fullFlag(finiteFlag(doc, "doorBottom")),
    doorTop: fullFlag(finiteFlag(doc, "doorTop")),
    pieceScale: finiteFlag(doc, "pieceScale") === null ? null
      : Math.min(Math.max(finiteFlag(doc, "pieceScale"), MIN_PIECE_SCALE), MAX_PIECE_SCALE),
    fragmentLift: Math.min(Math.max(finiteFlag(doc, "fragmentLift") ?? 0, 0), MAX_FRAGMENT_LIFT),
    // 1.47.31: Density multiplies the number of fragments (Blast, Sci-fi); Closed
    // Ring makes a landed Sci-fi ring stop sight, light and sound like a wall.
    fragmentDensity: Math.min(Math.max(finiteFlag(doc, "fragmentDensity") ?? 1, MIN_FRAGMENT_DENSITY), MAX_FRAGMENT_DENSITY),
    fragmentRing: doc.getFlag(MODULE_ID, "fragmentRing") === true,
    // 1.47.40: ceilings that stop tokens rising through them (heldCeilings).
    ringRoof: doc.getFlag(MODULE_ID, "ringRoof") === true,
    ceilingHolds: doc.getFlag(MODULE_ID, "ceilingHolds") === true,
    // Ceiling (1.44.3, Airlock and Revolving).
    ceiling: doc.getFlag(MODULE_ID, "ceiling") === true,
    doorTypeBefore: doc.getFlag(MODULE_ID, "doorTypeBefore") ?? null,
    // Solid: tokens can't pass between the bars (default) / the fragments (off
    // by default; on, a sci-fi ring is a cage). Macros switch them: api.setSolid.
    barsSolid: doc.getFlag(MODULE_ID, "barsSolid") !== false,
    useElevation: doc.getFlag(MODULE_ID, "useElevation") !== false,
    roofImage: (v => (typeof v === "string" && v.trim() ? v.trim() : null))(doc.getFlag(MODULE_ID, "roofImage")),
    roofOverhead: doc.getFlag(MODULE_ID, "roofOverhead") === true,
    // Overhead Opacity (1.47.3): how much of anything this door draws
    // overhead (an Overhead roof, fragments above you, an open Iris's
    // blades, a raised Garage door) stays while one of your tokens is under
    // it, 0-1.
    overheadOpacity: unitFlag(doc, "overheadOpacity") ?? OVERHEAD_FADED_ALPHA,
    wings: Math.min(Math.max(Math.round(Number(doc.getFlag(MODULE_ID, "wings")) || DEFAULT_WINGS), MIN_WINGS), MAX_WINGS),
    barRandomness: Math.min(Math.max(barRandomness, 0), 1),
    airlockArc: Math.min(Math.max(Number(doc.getFlag(MODULE_ID, "airlockArc")) || DEFAULT_AIRLOCK_ARC, MIN_AIRLOCK_ARC), MAX_AIRLOCK_ARC),
    airlockFlip: doc.getFlag(MODULE_ID, "airlockFlip") === true,
    name: typeof doc.getFlag(MODULE_ID, "name") === "string" && doc.getFlag(MODULE_ID, "name").trim() ? doc.getFlag(MODULE_ID, "name").trim() : null
  };
}

// ---------------------------------------------------------------------------
// Door names
// ---------------------------------------------------------------------------

// Every Slow Doors door gets a name: its type plus a number ("Slide door 01",
// "Garage Door 02"), numbered per scene and type. Given when Slow Doors is
// ticked, when the GM opens an unnamed door's wall window, and again when its
// type changes (only while the name is still one of these automatic ones).
// The GM can type any name instead. Macros and the API find doors by name.
function doorNamePrefix(type) {
  const key = type || "swing";
  const label = globalThis.CONFIG?.Wall?.animationTypes?.[key]?.label;
  let text = label ? game.i18n.localize(label) : key;
  if (text === label || !text) text = key.charAt(0).toUpperCase() + key.slice(1);
  return /door$/i.test(text) ? text : `${text} door`;
}

const escapeRegExp = text => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function autoDoorName(doorDoc, type = doorDoc?.animation?.type || "swing") {
  const prefix = doorNamePrefix(type);
  const pattern = new RegExp(`^${escapeRegExp(prefix)} (\\d+)$`, "i");
  let highest = 0;
  for (const wall of doorDoc?.parent?.walls ?? []) {
    if (wall?.id === doorDoc.id) continue;
    const match = pattern.exec(doorFlags(wall).name ?? "");
    if (match) highest = Math.max(highest, Number(match[1]));
  }
  return `${prefix} ${String(highest + 1).padStart(2, "0")}`;
}

// Whether `name` is an automatic one (any type's), so a type change may replace it.
function isAutoDoorName(name) {
  if (!name) return true;
  const types = new Set(["swing", ...Object.keys(globalThis.CONFIG?.Wall?.animationTypes ?? {})]);
  return [...types].some(t => new RegExp(`^${escapeRegExp(doorNamePrefix(t))} \\d+$`, "i").test(name));
}

// The name a wall is shown by (window title, Walls tab): its Name, or null
// (Foundry's own label). Any wall can be named since 1.44; a door Slow Doors
// no longer runs keeps a typed name but not an automatic one.
function doorDisplayName(doc) {
  if (!doc || typeof doc.getFlag !== "function") return null;
  try {
    const f = doorFlags(doc);
    if (!f.name) return null;
    if (doc.door && !f.enabled && isAutoDoorName(f.name)) return null;
    return f.name;
  } catch { return null; }
}

// ---------------------------------------------------------------------------
// Copy and paste a door's settings (1.44.3)
// ---------------------------------------------------------------------------

// Right-click the Slow Doors section's title in the wall window (or the API):
// copy one door's settings, paste them onto this door or onto every selected
// door. Copied: every Slow Doors setting (type options, bars, glass, Door Top
// / Bottom, Piece Scale, Ceiling, macros...) and the door's own animation
// (type, image, duration, strength, direction, double, flip) and door sound.
// Not copied: the door's name, Destroyed, and the wall's own height. A
// pasted door keeps a typed name; an automatic one (or none) gets the new
// type's next number. This client only; nothing saved until pasted.
const NOT_COPIED = ["name", "destroyed", "doorTypeBefore", "wallBounds", "macros"];
let copiedDoor = null; // { from, flags, animation, doorSound }

const docOf = docOrId => (typeof docOrId === "string" ? canvas.walls?.get?.(docOrId)?.document ?? canvas.scene?.walls?.get?.(docOrId) : docOrId?.document ?? docOrId);
const cloneData = v => (globalThis.foundry?.utils?.deepClone ? foundry.utils.deepClone(v) : JSON.parse(JSON.stringify(v ?? null)));

function copyDoorSettings(docOrId) {
  const doc = docOf(docOrId);
  if (!doc?.door) return null;
  const flags = cloneData(doc.flags?.[MODULE_ID] ?? {}) ?? {};
  for (const k of NOT_COPIED) delete flags[k];
  const raw = doc.animation?.toObject?.() ?? doc.animation ?? {};
  copiedDoor = { from: doorDisplayName(doc) ?? doc.id, flags, animation: cloneData(raw) ?? {}, doorSound: doc.doorSound ?? null };
  return copiedDoor;
}

// The doors selected on the canvas (Walls layer).
function selectedDoors() {
  return (canvas.walls?.controlled ?? []).map(w => w.document).filter(d => d?.door);
}

// Paste onto doors (default: the selected ones). Returns how many changed.
async function pasteDoorSettings(targets = null, settings = copiedDoor) {
  if (!settings || !game.user?.isGM) return 0;
  const docs = (targets ?? selectedDoors()).map(docOf).filter(d => d?.door);
  if (!docs.length) return 0;
  const type = settings.animation?.type || "swing";
  // Automatic names, numbered on from what each scene already has.
  const prefix = doorNamePrefix(type);
  const pattern = new RegExp(`^${escapeRegExp(prefix)} (\\d+)$`, "i");
  const next = new Map();
  const nameFor = doc => {
    const scene = doc.parent;
    if (!next.has(scene)) {
      let highest = 0;
      for (const w of scene?.walls ?? []) {
        if (docs.includes(w)) continue;
        const m = pattern.exec(doorFlags(w).name ?? "");
        if (m) highest = Math.max(highest, Number(m[1]));
      }
      next.set(scene, highest);
    }
    const n = next.get(scene) + 1;
    next.set(scene, n);
    return `${prefix} ${String(n).padStart(2, "0")}`;
  };
  const byScene = new Map();
  for (const doc of docs) {
    const update = { _id: doc.id, animation: cloneData(settings.animation) };
    if (settings.doorSound !== undefined) update.doorSound = settings.doorSound;
    for (const [k, v] of Object.entries(settings.flags)) update[`flags.${MODULE_ID}.${k}`] = cloneData(v);
    for (const k of Object.keys(doc.flags?.[MODULE_ID] ?? {})) {
      if (!(k in settings.flags) && !NOT_COPIED.includes(k)) update[`flags.${MODULE_ID}.-=${k}`] = null;
    }
    const name = doorFlags(doc).name;
    if (settings.flags.enabled === true && (!name || isAutoDoorName(name))) update[`flags.${MODULE_ID}.name`] = nameFor(doc);
    const list = byScene.get(doc.parent) ?? [];
    list.push(update);
    byScene.set(doc.parent, list);
  }
  for (const [scene, updates] of byScene) await scene.updateEmbeddedDocuments("Wall", updates, { slowDoorsPaste: true });
  return docs.length;
}

function findDoorByName(name, scene = canvas.scene) {
  const wanted = String(name ?? "").trim().toLowerCase();
  if (!wanted) return null;
  for (const wall of scene?.walls ?? []) if (doorFlags(wall).name?.toLowerCase() === wanted) return wall;
  return null;
}

// Each type's own door image (assets/), used when Slow Doors is ticked on a
// door without one and whenever the type changes while the door still shows
// one of this module's images. A picture of the user's own is never replaced.
const TYPE_TEXTURES = {
  swing: "door.webp", swivel: "samples/swing-painted-panel.webp", slide: "samples/slide-shoji.webp",
  ascend: "samples/ascend-portcullis.webp", descend: "samples/descend-stone-slab.webp",
  curtains: "samples/curtains-velvet.webp", louvres: "samples/louvres-wood.webp", iris: "samples/iris-steel.webp",
  garage: "samples/garage-steel.webp", blast: "samples/blast-hazard.webp", scifi: "samples/scifi-cyan.webp",
  revolving: "samples/revolving-glass.webp", airlock: "samples/airlock-hull.webp"
};

function typeTexture(type) {
  return `modules/${MODULE_ID}/assets/${TYPE_TEXTURES[type] ?? TYPE_TEXTURES.swing}`;
}

// No image yet, or one of this module's (the plank door or a sample).
function isModuleTexture(src) {
  return !src || String(src).startsWith(`modules/${MODULE_ID}/assets/`);
}

// A door's type changed: an automatic name and a module image follow it
// (written by whoever changed it, in one update).
Hooks.on("updateWall", (doc, change, options, userId) => {
  if (change.animation?.type === undefined || userId !== game.user?.id) return;
  if (options?.slowDoorsPaste) return; // pasted settings bring their own names (pasteDoorSettings)
  const { enabled, name } = doorFlags(doc);
  if (!enabled) return;
  const type = doc.animation?.type;
  const update = {};
  if (isAutoDoorName(name)) {
    const next = autoDoorName(doc, type);
    if (next !== name) update[`flags.${MODULE_ID}.name`] = next;
  }
  if (type && isModuleTexture(doc.animation?.texture)) {
    const texture = typeTexture(type);
    if (texture !== doc.animation?.texture) update["animation.texture"] = texture;
  }
  if (Object.keys(update).length) doc.update(update, { render: false });
});

// A door's macros: [{ macro, events }] in order, each macro (a uuid or a
// name) run on every event it lists. Stored as flags.slow-doors.macroList
// since 1.32; before that one macro per event (flags.slow-doors.macros =
// { <event>: ref }), read here as entries (one per macro, its events merged)
// until the door's macros are next changed in the wall window.
function doorMacroList(doc) {
  const raw = doc.getFlag(MODULE_ID, "macroList");
  if (Array.isArray(raw)) {
    return raw.filter(e => e && typeof e === "object").map(e => ({
      macro: typeof e.macro === "string" ? e.macro : "",
      events: Array.isArray(e.events) ? DOOR_EVENTS.filter(ev => e.events.includes(ev)) : []
    }));
  }
  const old = doc.getFlag(MODULE_ID, "macros") ?? {};
  const list = [];
  for (const ev of DOOR_EVENTS) {
    const ref = old?.[ev];
    if (!ref || typeof ref !== "string") continue;
    const same = list.find(e => e.macro === ref);
    if (same) same.events.push(ev); else list.push({ macro: ref, events: [ev] });
  }
  return list;
}

function isOpen(doorDoc) {
  return doorDoc.ds === CONST.WALL_DOOR_STATES.OPEN;
}

function doorAnimation(doc) {
  const config = doc.animation || {};
  return {
    duration: config.duration !== undefined ? Number(config.duration) : 1500,
    strength: config.strength !== undefined ? parseFloat(config.strength) : 1.0,
    direction: config.direction !== undefined ? Number(config.direction) : 1,
    animType: config.type || "swing",
    isDoubleDoor: config.double === true
  };
}

function senseOf(obj) {
  const sense = { move: obj.move, sight: obj.sight, light: obj.light, sound: obj.sound };
  // A glass door: seen and lit through, movement and sound as its wall says.
  if (isGlassDoor(obj)) sense.sight = sense.light = CONST.EDGE_SENSE_TYPES.NONE;
  return sense;
}

// ---------------------------------------------------------------------------
// See-through doors (Glass until 1.47.29)
// ---------------------------------------------------------------------------

// A see-through door (flag `glass`, the wall window's *See-through* tick)
// stops movement (and sound, as its wall says) but not sight or light. Since
// 1.47.29 Slow Doors draws no glass look of its own (no tint, Frost or light
// filter): every glass look is Wall Murals' (a door mural with Glass), which
// draws the view through the door itself.

// Whether Slow Doors runs a door (1.47.2): its own tick when set (on or off),
// else the world setting "Every door" (on by default), so plain Foundry doors
// only remain where someone unticked Slow Doors.
let allDoorsDefault = true;
function slowDoorOn(doc) {
  const own = doc?.getFlag?.(MODULE_ID, "enabled");
  if (own === true || own === false) return own;
  return allDoorsDefault && !!doc?.door;
}

// The walls Slow Doors owns the look-down / see-under of, in every state
// (closed, moving, open): its doors (1.47.9, agreed with Wall Profile, which
// skips its own see-under on them: api.managesWall). 1.47.10:
// asked of the wall itself each time (a map lookup and a flag), not a cached
// list that could miss walls drawn after it was built.
function managesDoc(doc) {
  return !!(doc?.door && slowDoorOn(doc));
}
function managesWall(wallId) {
  if (!wallId) return false;
  return managesDoc(canvas?.walls?.get?.(wallId)?.document);
}

function isGlassDoor(doc) {
  try {
    if (!doc?.door || typeof doc.getFlag !== "function") return false;
    // See-through only by Wall Murals (1.47.32: Slow Doors' own See-through
    // tick is gone; its old `glass` flag is ignored): a door whose mural lets
    // light through (api.tintsLight) lets sight and light through, as Murals
    // draws it; which parts, Murals says (glassParts). Without Murals a door's
    // pieces and bars block as the wall says.
    // A door whose mural draws its sight from the picture is never glass in
    // Slow Doors' flat view (1.47.27): it blocks as a solid door (or by its
    // classic bars) whenever Murals isn't drawing its sight for a token, and
    // while Murals is, its pieces leave that token's sweep (dropMuralSightPieces).
    // Nothing is ever more seen than without Murals.
    return slowDoorOn(doc) && muralGlassBox(doc)
      && doc.getFlag(MODULE_ID, "destroyed") !== true && !muralDrawsSight(doc);
  } catch { return false; }
}
function muralsActive() {
  try { return wallMuralsCompat.isActive() === true; } catch { return false; }
}
function muralTouched(change) {
  try { return wallMuralsCompat.touchesMural(change) === true; } catch { return false; }
}
// Which parts of a see-through barred door are see-through (1.47.32, from
// Murals: api.glassParts(wall) -> "bars" | "gaps"): "gaps" = solid bars with
// see-through gaps; anything else = the bars see-through too (as before).
function muralGlassParts(doc) {
  try { return wallMuralsCompat.glassParts(doc); } catch { return "bars"; }
}
function muralDrawsSight(doc) {
  try { return wallMuralsCompat.drawsDoorSight(doc) === true; } catch { return false; }
}

// The mural lets light through somewhere (Murals 0.19: tintsLight), so the
// door is see-through (1.47.24; the only way since 1.47.32). A mural that
// draws the door's sight (drawsDoorSight) makes it solid in the flat view
// instead (1.47.27).
function muralGlassBox(doc) {
  try { return wallMuralsCompat.tintsLight(doc); } catch { return false; }
}

// slowDoors.edgesChanged (shared conventions rev. 1, section 4): a door's
// edges changed. At most once per door per tick: every frame while it moves,
// once when it stops.
const edgesChangedQueue = new Set();
function edgesChanged(doorDoc) {
  if (!doorDoc) return;
  if (!edgesChangedQueue.size) queueMicrotask(() => {
    const docs = [...edgesChangedQueue];
    edgesChangedQueue.clear();
    for (const d of docs) { try { Hooks.callAll("slowDoors.edgesChanged", d); } catch (err) { console.error(`${MODULE_ID} | a slowDoors.edgesChanged hook failed:`, err); } }
  });
  edgesChangedQueue.add(doorDoc);
}

// Wall Murals' Glass box (tintsLight) makes a door see-through, so a change
// to it may change what the door blocks. Murals fire this (1.46.1) with the
// wall (document, placeable or id), or nothing for every wall; a door is
// placed again only when its see-through answer changed (doorId -> last).
const seeThroughSeen = new Map();
function seeThroughChanged(doc) {
  const now = isGlassDoor(doc);
  const was = seeThroughSeen.get(doc.id);
  seeThroughSeen.set(doc.id, now);
  return was !== undefined && was !== now;
}
function onMuralGlassChanged(wall) {
  const named = typeof wall === "string" ? canvas.walls?.get?.(wall)?.document
    : wall?.document ?? (wall?.documentName === "Wall" || wall?.c ? wall : null);
  const docs = named ? [named] : (canvas.walls?.placeables ?? []).map(w => w.document);
  for (const doc of docs) {
    if (!doc?.door || !seeThroughChanged(doc)) continue;
    if (!activeAnimations.has(doc.id) && !isGloballyDisabled()) refreshRestPanel(doc);
  }
}
Hooks.on("penumbraWallMurals.glassChanged", onMuralGlassChanged);

// Murals' eye shadow started or stopped drawing a door: sweep again, so its
// pieces come back (or go) the same frame (1.47.20; every piece since 1.47.27).
Hooks.on("penumbraWallMurals.doorSightChanged", () => refreshPerception());
Hooks.on("canvasTearDown", () => { seeThroughSeen.clear(); for (const id of [...roofs.keys()]) removeRoof(id); });

function openSense() {
  const NONE = CONST.EDGE_SENSE_TYPES.NONE;
  return { move: NONE, sight: NONE, light: NONE, sound: NONE };
}

// The real Edge held open while Slow Doors' own pieces do the blocking: it
// isn't the glass then, so it carries no light filter (1.47.0: a barred glass
// door's whole doorway, gaps and all, was filtered through its real Edge).
function heldOpenSense() {
  return Object.defineProperty(openSense(), "heldOpen", { value: true });
}

// A barred leaf splits its sense: one full-length Edge blocks movement (nobody
// squeezes between bars), and each bar blocks sight/light/sound.
function moveOnlySense(sense) {
  return { ...openSense(), move: sense.move };
}

function barSense(sense) {
  return { ...sense, move: CONST.EDGE_SENSE_TYPES.NONE };
}

// Curtain fabric stops sight and light; tokens push through and sound carries.
function curtainSense(sense) {
  return { ...openSense(), sight: sense.sight, light: sense.light };
}

// A door's light blocker (with its own heights) stops light only.
function lightOnlySense(sense) {
  return { ...openSense(), light: sense.light };
}

// A leaf whose light is left to the light blockers.
function noLightSense(sense) {
  return { ...sense, light: CONST.EDGE_SENSE_TYPES.NONE };
}

// A reveal boundary only limits sight; light and sound pass as through an open door.
function sightOnlySense(sense) {
  return { ...openSense(), sight: sense.sight };
}

// V14 keeps one CanvasEdges collection per Level; canvas.edges is only the
// currently viewed one. Every collection on the scene, viewed one included.
function allEdgeCollections() {
  const collections = new Set();
  for (const level of canvas.scene?.levels ?? []) {
    if (level?.edges) collections.add(level.edges);
  }
  if (canvas.edges) collections.add(canvas.edges);
  return [...collections];
}

// The key a door's real Edge is stored under. Taken from the Edge itself —
// don't assume it equals the Wall's document id (1.0.2 did, and closing
// doors stopped suppressing the real Edge).
// Whether this door is on the scene and level this client is looking at.
function doorInView(doorDoc) {
  if (!canvas.ready || doorDoc?.parent !== canvas.scene) return false;
  return !!canvas.edges?.has?.(realEdgeId(doorDoc));
}

function realEdgeId(doorDoc) {
  return doorDoc.object?.edge?.id ?? doorDoc.id;
}

// The collections that hold this door's real Edge. Synthetic edges go into
// exactly these, so they inherit the door's level assignment rather than the
// level the user happens to be viewing.
function doorEdgeCollections(doorDoc) {
  const id = realEdgeId(doorDoc);
  const found = allEdgeCollections().filter(c => c.has(id));
  if (found.length) return found;
  return canvas.edges ? [canvas.edges] : [];
}

function syntheticEdgeIds() {
  const ids = new Set();
  for (const c of allEdgeCollections()) {
    for (const key of c.keys()) if (isSyntheticEdgeId(key)) ids.add(key);
  }
  return [...ids];
}

function deleteEdgeEverywhere(id) {
  let unlinked = false;
  for (const c of allEdgeCollections()) {
    const edge = c.get(id);
    if (!edge) continue;
    // Drop its crossings from the walls it crossed, or they'd keep pointing
    // at an edge that's gone (one Edge instance is shared across levels).
    if (!unlinked) { unlinked = true; try { edge.removeIntersections?.(); } catch { /* best-effort */ } }
    c.delete(id);
  }
}

// Foundry's sight sweep only splits walls where it knows they cross, and it
// learns that when walls are drawn (CanvasEdges refresh), never for edges
// added later. A door leaf swinging across a neighbouring wall (a door in a
// concave corner) then gave a different, wrong polygon on some frames: the
// shadow flickered out past that wall. Record the crossings for each edge
// we place, against the walls near it.
// 1.47.15: never through canvas.edges.getEdges(): in V14 it first redoes the
// crossings of every edge in the scene, and it was asked once per piece, every
// frame (Jarminator's traces: 10–23 ms a frame, most of a moving door's cost).
// `near` (from nearEdges) holds the edges around the whole door, gathered
// once per placement; pieces placed in the same pass are added as they go.
function linkEdgeCrossings(edge, collections, near = null) {
  if (typeof edge?.recordIntersections !== "function") return;
  const minX = Math.min(edge.a.x, edge.b.x) - 1, maxX = Math.max(edge.a.x, edge.b.x) + 1;
  const minY = Math.min(edge.a.y, edge.b.y) - 1, maxY = Math.max(edge.a.y, edge.b.y) + 1;
  const seen = new Set([edge]);
  for (const c of collections) {
    const list = near ? near.get(c) : null;
    for (const other of list ?? c.values()) {
      if (seen.has(other) || !other?.a || !other?.b) continue;
      seen.add(other);
      if (Math.max(other.a.x, other.b.x) < minX || Math.min(other.a.x, other.b.x) > maxX
        || Math.max(other.a.y, other.b.y) < minY || Math.min(other.a.y, other.b.y) > maxY) continue;
      try { edge.recordIntersections(other); } catch { /* best-effort */ }
    }
    if (list) list.push(edge);
  }
}

// The box around every segment of a door's shape (pieces, folds, lights,
// reveal, lintels), or null.
function shapeBox(shape) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const take = seg => {
    if (!seg || seg.length < 4) return;
    minX = Math.min(minX, seg[0], seg[2]); maxX = Math.max(maxX, seg[0], seg[2]);
    minY = Math.min(minY, seg[1], seg[3]); maxY = Math.max(maxY, seg[1], seg[3]);
  };
  for (const l of shape?.leaves ?? []) take(l.segment);
  for (const seg of shape?.particles ?? []) take(seg);
  for (const seg of shape?.slats ?? []) take(seg);
  for (const f of shape?.curtain ?? []) take(f.segment);
  for (const l of shape?.lights ?? []) take(l.segment);
  for (const r of shape?.reveal ?? []) take(r.segment);
  for (const l of shape?.lintels ?? []) take(l.segment);
  return Number.isFinite(minX) ? { minX: minX - 1, minY: minY - 1, maxX: maxX + 1, maxY: maxY + 1 } : null;
}

// Per collection, the edges inside `box` (one pass over the collection).
function nearEdges(collections, box) {
  const near = new Map();
  for (const c of collections) {
    const list = [];
    if (box) for (const e of c.values()) {
      if (!e?.a || !e?.b) continue;
      if (Math.max(e.a.x, e.b.x) < box.minX || Math.min(e.a.x, e.b.x) > box.maxX
        || Math.max(e.a.y, e.b.y) < box.minY || Math.min(e.a.y, e.b.y) > box.maxY) continue;
      list.push(e);
    }
    near.set(c, list);
  }
  return near;
}

// Prefer the collections' entry over the placeable's own reference: the
// collections are what perception queries, and they can diverge after a rebuild.
function realEdgeOf(doorDoc) {
  const id = realEdgeId(doorDoc);
  for (const c of allEdgeCollections()) {
    const edge = c.get(id);
    if (edge) return edge;
  }
  return doorDoc.object?.edge ?? null;
}

// Set the sense on every copy of the real Edge perception might read: the
// entry in each level collection and the Wall's own reference. If no
// collection holds it, put the Wall's Edge into the viewed collection (the
// pre-1.0.2 behaviour).
function setRealEdgeSense(doorDoc, sense) {
  const id = realEdgeId(doorDoc);
  const own = doorDoc.object?.edge ?? null;
  if (own) Object.assign(own, sense);
  let found = false;
  for (const c of allEdgeCollections()) {
    const edge = c.get(id);
    if (!edge) continue;
    found = true;
    if (edge !== own) Object.assign(edge, sense);
    c.set(id, edge);
  }
  if (!found && own && canvas.edges) canvas.edges.set(id, own);
  if (!found && !own) log(`setRealEdgeSense: no real edge found for door=${doorDoc.id}`);
  edgesChanged(doorDoc);
}

// V14 Edges carry no height of their own. Height-aware code (Wall Profile's
// _testEdgeInclusion, our getWallBounds) resolves an Edge's bounds from
// edge.object, the Wall that produced it — so pointing a leaf at its door's
// Wall gives it the door's bounds.
// `own` (a door piece, 1.44.13): no Wall behind it. Its heights are its own
// (PIECE_BOUNDS, the doorway's band), not its wall's, which Wall Profile
// would otherwise give it through edge.object.
function makeLeafEdge(EdgeClass, doorDoc, id, segment, sense, own = false) {
  return new EdgeClass(
    new PIXI.Point(segment[0], segment[1]),
    new PIXI.Point(segment[2], segment[3]),
    {
      id, type: "wall", object: own ? null : doorDoc.object ?? null,
      direction: doorDoc.dir, threshold: leafThreshold(doorDoc), ...sense
    }
  );
}

// A door piece's Proximity / Reverse Proximity distances (1.47.37): the same
// as the wall's own Edge carries, which is what core's applyThreshold reads.
// The WallDocument stores them in scene units (feet), the wall's Edge in
// pixels. Pieces had the document's feet, so a 14 ft Proximity door's pieces
// counted 14 pixels: Proximity always blocked (black from the click until
// shut) and Reverse never did (the doorway vanished). Without a real Edge
// (tests), the document's values turned into pixels the same way.
function leafThreshold(doorDoc) {
  const real = typeof realEdgeOf === "function" ? realEdgeOf(doorDoc) : null;
  if (real?.threshold) return real.threshold;
  const t = doorDoc.threshold;
  if (!t) return t;
  const px = canvas?.dimensions?.distancePixels ?? 1;
  const out = { ...(typeof t.toObject === "function" ? t.toObject() : t) };
  for (const k of ["light", "sight", "sound"]) if (Number.isFinite(out[k])) out[k] *= px;
  return out;
}

function segmentLength([ax, ay, bx, by]) {
  return Math.hypot(bx - ax, by - ay);
}

function deleteDoorEdgesOnly(doorId) {
  if (placedEdges.get(doorId)?.length) edgesChanged(canvas.walls?.get?.(doorId)?.document ?? null);
  for (const id of placedEdges.get(doorId) ?? []) { deleteEdgeEverywhere(id); pieceDoorById.delete(id); }
  placedEdges.delete(doorId);
  pieceGeometry.delete(doorId);
  muralPieces.delete(doorId);
  doorPieceInfo.delete(doorId);
}

// Edge id -> wall id for every door piece Slow Doors places (leaves, bars,
// panes, fragments; not lintels, reveal funnels or light-only copies), looked
// up by id since a sweep may hold a copy of the edge. While Wall Murals draws a
// door's sight for a token, that door's pieces leave the token's sight sweep
// (1.47.27; before, only bars from a picture did).
const pieceDoorById = new Map();

// doorId -> { openness, animType, coords, leaves }: the door's state when its
// pieces were last placed. Read by api.doorPieces (Wall Murals).
const doorPieceInfo = new Map();

// api.doorPieces: where a door's pieces are right now, for Wall Murals.
// { state, open, live, doorway: { bottom, top }, pieces: [{ segment, u: [u0, u1] | null, bottom?, top? }] }
// for any door wall; null for a wall that isn't a door. doorway: the hole in
// the wall (Door Bottom / Door Top, absolute scene units), moving or at rest
// (1.46: Murals put the image on it and make the wall around it solid).
// u: the slice of the door's width a piece carries (0 = end a); null = no
// clean image mapping (don't cast). bottom/top: absolute elevations (scene
// units, as edge.heightBounds) for a leaf that rises or sinks.
// An open door's leaves are where they stand open (1.44.1: a swung glass door
// still casts; before, open meant no pieces). A slid-away leaf is inside the
// wall: its u range is empty (skip it).
// live true: what Slow Doors has laid down for the door right now (moving,
// or resting with a panel). live false: the door at rest, from its own
// animation settings by the same layout Slow Doors' edges follow
// (calculateLeafCoords): doors Slow Doors doesn't run, and resting doors it
// holds no panel for. Core switches a door's state the moment it's clicked,
// so a core door reports where it's going. A destroyed door: open, no pieces.
// (1.47.28: no more barsImage; picture bars are Wall Murals' own.)
// 1.47.42 (Jarminator and the Murals chat, 12-07): Slow Doors' own types too,
// each drawn piece with its slice of the door picture (the `window` it is
// drawn with), a fragment with its own height band. Garage reports one rising
// panel, as Ascend does. Not yet: Iris (blades overhead) and Revolving (each
// wing shows half the picture): a design talk with the Murals chat first.
const MURAL_MAPPED_TYPES = ["swing", "swivel", "slide", "ascend", "descend", "garage", "louvres", "curtains", "airlock", "scifi", "blast"];
const MURAL_OWN_TYPES = ["louvres", "curtains", "airlock", "scifi", "blast"];
// doorId -> [{ segment, u, bottom?, top? }] | null: what placeDoorPanel last
// drew for one of MURAL_OWN_TYPES (null: no clean mapping, e.g. the Foundry
// door image, or Sci-fi pieces grown to float overhead).
const muralPieces = new Map();
function muralPiecesOf(doorDoc, shape) {
  const type = doorAnimation(doorDoc).animType;
  if (!MURAL_OWN_TYPES.includes(type)) return null;
  const drawn = shape?.images?.pieces;
  if (!Array.isArray(drawn) || drawn.some(p => p.mirror !== undefined || !Array.isArray(p.window))) return null;
  if (type === "scifi" && Number(doorFlags(doorDoc).pieceScale) > 1) return null;
  const r = v => Math.round(v * 100) / 100;
  return drawn.filter(p => !p.hidden && Array.isArray(p.segment) && segmentLength(p.segment) >= 0.5)
    .map(p => ({ segment: [...p.segment], u: [...p.window],
      ...(p.muralBand && Number.isFinite(p.muralBand.bottom) && Number.isFinite(p.muralBand.top) ? { bottom: r(p.muralBand.bottom), top: r(p.muralBand.top) } : {}) }));
}
function doorPieces(docOrId) {
  return doorPiecesOf(docOrId);
}
function doorPiecesOf(docOrId) {
  const doc = typeof docOrId === "string" ? canvas.walls?.get?.(docOrId)?.document : docOrId;
  if (!doc?.door) return null;
  const info = doorPieceInfo.get(doc.id);
  const r = v => Math.round(v * 100) / 100;
  const rest = !info;
  const animation = doorAnimation(doc);
  const animType = info?.animType ?? animation.animType;
  const open = rest ? (isOpen(doc) ? 1 : 0) : info.openness;
  const coords = info?.coords ?? [...doc.c];
  const state = open >= 1 ? "open" : open <= 0 ? "closed" : "moving";
  const live = !rest;
  // The doorway in its wall (Door Bottom / Door Top, absolute; top Infinity =
  // as tall as a wall with no top), from the one height model (doorFrame).
  const frame = doorFrame(doc, coords, animType);
  const doorway = { bottom: r(frame.doorBottom), top: r(frame.doorTop) };
  if (rest && doorFlags(doc).enabled && isDestroyedDoor(doc)) return { state: "open", open: 1, live, doorway, pieces: [] };
  if (animType === "ascend" || animType === "descend" || animType === "garage") {
    // Garage (1.47.42): rolls up into the room like Ascend rises; what stands
    // in the doorway is the panel's lower part, as Ascend's.
    const { floor } = doorElevations(doc);
    const H = doorHeightUnits(doc);
    const shift = (animType === "descend" ? -1 : 1) * open * H;
    return { state, open, live, doorway, pieces: [{ segment: [...coords], u: [0, 1], bottom: r(floor + shift), top: r(floor + H + shift) }] };
  }
  if (["swing", "swivel", "slide"].includes(animType)) {
    const leaves = rest ? doorLeaves(coords, open, 1, animation) : info.leaves;
    const pieces = leaves.filter(l => !l.moveOnly && l.segment)
      .map(l => ({ segment: [...l.segment], u: Array.isArray(l.window) ? [...l.window] : [0, 1] }));
    return { state, open, live, doorway, pieces };
  }
  // Slow Doors' own types that map (1.47.42): what it drew, each with its
  // slice. Closed and resting with no panel: the whole picture in the doorway;
  // open and resting with none: nothing.
  if (MURAL_OWN_TYPES.includes(animType)) {
    const drawn = muralPieces.get(doc.id);
    if (drawn) return { state, open, live, doorway, pieces: drawn.map(p => ({ ...p, segment: [...p.segment], u: [...p.u] })) };
    if (rest && !muralPieces.has(doc.id)) return { state, open, live, doorway, pieces: state === "closed" ? [{ segment: [...coords], u: [0, 1] }] : [] };
  }
  // The rest (Iris, Revolving, and pieces that don't map): what it laid down,
  // u null. Closed and resting with no panel: the doorway itself.
  const laid = (pieceGeometry.get(doc.id) ?? []).filter(g => !g.moveOnly);
  const pieces = laid.length || !rest || state !== "closed" ? laid.map(g => ({ segment: [...g.segment], u: null }))
    : [{ segment: [...coords], u: null }];
  return { state, open, live, doorway, pieces };
}

// doorId -> [{ segment, moveOnly }]: every piece placeDoorPanel last laid
// down for the door (leaves, bars, slats, folds, fragments), whatever it
// blocks (a see-through curtain blocks nothing and is still there). Read by
// api.doorPieces.
const pieceGeometry = new Map();

// Edges and images both (Foundry's door image comes back).
function deleteDoorEdges(doorId) {
  deleteDoorEdgesOnly(doorId);
  removeDoorImages(doorId);
  removeRoof(doorId);
}

// ---------------------------------------------------------------------------
// Roofs (1.44.7): a roofed Airlock's pod, drawn overhead for viewers above it
// ---------------------------------------------------------------------------

// A token standing higher than a roofed Airlock (Ceiling, its roof at Door
// Top) sees past the shell (it looks over it) but not into the pod: a roof is
// drawn over the pod for this computer while one of its viewing tokens has
// its eye above the roof. Hidden otherwise (from below you're under it).
const ROOF_FILL = 0x3b3f46, ROOF_EDGE = 0x1f2125;
const roofs = new Map(); // doorId -> { g, top, key }

function syncRoof(doorDoc, roof) {
  if (!roof || typeof PIXI?.Graphics !== "function") return removeRoof(doorDoc.id);
  let entry = roofs.get(doorDoc.id);
  if (!entry || entry.g.destroyed) {
    const g = new PIXI.Graphics();
    const mesh = doorMeshesOf(doorDoc)[0];
    (mesh?.parent ?? canvas.primary)?.addChild(g);
    // Just under tokens at the same elevation; its elevation is set while
    // shown (showRoofs), so the viewing tokens always draw above it (1.44.9).
    const layers = foundry.canvas?.groups?.PrimaryCanvasGroup?.SORT_LAYERS;
    g.sortLayer = (layers?.TOKENS ?? 700) - 1;
    g.elevation = roof.top;
    if (g.parent) g.parent.sortDirty = true;
    g.visible = false;
    entry = { g, roof, key: "", doorId: doorDoc.id };
    roofs.set(doorDoc.id, entry);
  }
  entry.roof = roof;
  entry.overhead = doorFlags(doorDoc).roofOverhead;
  entry.fadeTo = doorFlags(doorDoc).overheadOpacity;
  const image = doorFlags(doorDoc).roofImage;
  const key = roof.polygon.map(p => p.map(v => Math.round(v)).join(",")).join(";") + `|${image ?? ""}`;
  if (key !== entry.key) {
    entry.key = key;
    entry.g.clear();
    entry.g.lineStyle?.(2, ROOF_EDGE, 1);
    entry.g.beginFill(ROOF_FILL, 1);
    entry.g.drawPolygon(roof.polygon.flat());
    entry.g.endFill();
    syncRoofImage(entry, roof, image);
  }
}

// Roof Image (1.47.0): a picture laid over the roof, cut to its outline,
// running along the door (its width along the doorway) and covering the
// roof. Plain grey roof underneath until it loads, and if it can't.
function syncRoofImage(entry, roof, src) {
  const old = entry.image;
  if (old && old.src === src) return placeRoofImage(entry, roof);
  if (old) { try { old.sprite.destroy({ texture: false }); old.mask.destroy(); } catch { /* gone */ } entry.image = null; }
  if (!src || typeof PIXI?.Sprite !== "function") return;
  const load = foundry.canvas?.loadTexture ?? globalThis.loadTexture;
  if (typeof load !== "function") return;
  const want = src;
  Promise.resolve(load(src)).then(texture => {
    const doc = canvas.walls?.get?.(entry.doorId)?.document;
    if (!texture || entry.g.destroyed || (doc && doorFlags(doc).roofImage !== want)) return;
    const sprite = new PIXI.Sprite(texture), mask = new PIXI.Graphics();
    sprite.anchor?.set(0.5);
    sprite.mask = mask;
    entry.g.addChild(mask, sprite);
    entry.image = { src: want, sprite, mask };
    placeRoofImage(entry, entry.roof);
  }).catch(err => console.warn(`${MODULE_ID} | roof image ${src} didn't load:`, err));
}

function placeRoofImage(entry, roof) {
  const img = entry.image;
  if (!img || !roof?.polygon?.length) return;
  const a = roof.angle ?? 0, ca = Math.cos(-a), sa = Math.sin(-a);
  const pts = roof.polygon.map(([x, y]) => [x * ca - y * sa, x * sa + y * ca]);
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
  const cb = Math.cos(a), sb = Math.sin(a);
  img.sprite.position.set(cx * cb - cy * sb, cx * sb + cy * cb);
  img.sprite.rotation = a;
  img.sprite.width = Math.max(maxX - minX, 1);
  img.sprite.height = Math.max(maxY - minY, 1);
  img.mask.clear();
  img.mask.beginFill(0xffffff, 1);
  img.mask.drawPolygon(roof.polygon.flat());
  img.mask.endFill();
}

function removeRoof(doorId) {
  const entry = roofs.get(doorId);
  if (!entry) return;
  roofs.delete(doorId);
  if (!entry.g.destroyed) { entry.g.parent?.removeChild(entry.g); entry.g.destroy?.({ children: true, texture: false }); }
}

// Every frame (with the overhead fade): each roof shows while a viewing
// token's eye (Wall Profile's) is above it. No height-aware sight (no Wall
// Profile, or Advanced Vision off): never.
// A roof shows for the viewing tokens whose eye sees its top (rule 4): above
// it on its side of the wall, or above the whole wall. Your own token always
// draws above it (its eye clears it, even when its feet don't): the roof sits
// just under the lowest such token. Tokens lower down, inside, stay under it.
function pointInRoof(polygon, x, y) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i], [xj, yj] = polygon[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function showRoofs(tokens) {
  const heights = wallProfile.heightsApply();
  for (const [id, entry] of roofs) {
    if (entry.g.destroyed) { roofs.delete(id); continue; }
    const roof = entry.roof;
    const sees = t => {
      const eye = wallProfile.eyeOf(t) ?? -Infinity;
      if (!(eye > roof.top)) return false;
      if (eye > roof.wallTop) return true;
      const c = t.center ?? t.document;
      return !Number.isFinite(c?.x) || !Number.isFinite(c?.y) || onRoofSide(roof, c);
    };
    const above = heights ? tokens.filter(sees) : [];
    // Overhead (1.47.1): like an overhead tile, drawn for everyone at Door
    // Top (above tokens lower than it), and faded while one of your tokens
    // is under it.
    if (!above.length && entry.overhead) {
      if (!entry.g.visible) entry.g.visible = true;
      const under = tokens.some(t => {
        const c = t.center, eye = wallProfile.eyeOf(t) ?? (Number(t.document?.elevation) || 0);
        return c && eye <= roof.top && pointInRoof(roof.polygon, c.x, c.y);
      });
      const alpha = under ? entry.fadeTo : 1;
      if (entry.g.alpha !== alpha) entry.g.alpha = alpha;
      if (entry.g.elevation !== roof.top) { entry.g.elevation = roof.top; if (entry.g.parent) entry.g.parent.sortDirty = true; }
      continue;
    }
    if (entry.g.alpha !== 1) entry.g.alpha = 1;
    const shown = above.length > 0;
    if (entry.g.visible !== shown) entry.g.visible = shown;
    if (!shown) continue;
    const lowest = Math.min(...above.map(t => Number(t.document?.elevation) || 0));
    const elevation = Math.min(roof.top, lowest - 0.01);
    if (entry.g.elevation !== elevation) {
      entry.g.elevation = elevation;
      if (entry.g.parent) entry.g.parent.sortDirty = true;
    }
  }
}

// Place a door's panel — the synthetic edges standing in for the physical door
// — replacing whatever that door had before. Always fresh Edges rather than
// mutated ones: the quadtree needs a genuine remove/re-add to follow a moving
// edge. Each Edge instance is shared across the door's level collections, as
// core does for the Wall's own Edge.
//   shape.leaves: [{ segment, window, moveOnly? }] (doorLeaves / doorPanelShape)
//   shape.bars:   [[start, end], ...] doorway fractions from barLayout(); [] = solid
//   shape.reveal: [{ segment, tag }] sight-only reveal boundary (optional)
//   shape.lights: [{ segment, bottom, top }] light-only blockers with heights
//                 (doorLightBlockers; Penumbra draws their finite shadows)
//   leaf.noLight: the leaf leaves light to shape.lights
//   shape.passable: nothing in it blocks movement (Walk through)
//   shape.slats:   [segment] louvre slats, sight/light only (like fabric)
//   shape.particles: [segment] blast/sci-fi fragments, block like bars (not movement)
//   shape.images:  what to draw instead of Foundry's door image (optional):
//                  { pieces: [{ segment, window, ... }], thickness, overhead, fade } (drawDoorPieces)
//   shape.curtain: [{ segment, window }] curtain folds, sight/light only;
//                  window = doorway fractions the fold covers when flat, so
//                  bars become gaps in the fabric (optional)
// Returns the edge ids placed.
function placeDoorPanel(EdgeClass, doorDoc, shape, sense) {
  // A door tokens walk through never blocks movement, moving or not (except
  // leaves marked keepMove: a revolving door's drum).
  const fullSense = sense;
  const { barsSolid } = doorFlags(doorDoc);
  if (shape.passable) sense = { ...sense, move: CONST.EDGE_SENSE_TYPES.NONE };
  deleteDoorEdgesOnly(doorDoc.id); // the images are reused, not remade
  const collections = doorEdgeCollections(doorDoc);
  const ids = [];
  let near = null; // the edges around this door, gathered on the first piece
  const link = edge => linkEdgeCrossings(edge, collections, near ??= nearEdges(collections, shapeBox(shape)));
  // shape.doorLight { bottom, top }: the door only stops light up to its own
  // height (Door Height, with Penumbra). Every piece that stops light leaves
  // light to a light-only copy carrying those heights.
  const heightLight = shape.doorLight ?? null;
  const laid = [];   // every piece's geometry, blocking or not (doorPieces)
  // piece: { bottom, top } a fragment's own height band (Height Scatter, Piece Scale).
  const frame = shape.frame ?? null;
  // solid: a piece that isn't see-through on a see-through door (Gaps: the bars).
  const add = (id, segment, edgeSense, tag = null, extra = null, piece = null, solid = false) => {
    if (segmentLength(segment) < 1) return; // zero-length edges crash some vision modules
    const NONE = CONST.EDGE_SENSE_TYPES.NONE;
    if (!tag && !extra && !solid && !id.endsWith("-lit")) {
      const onlyMove = (edgeSense.move ?? NONE) !== NONE && [edgeSense.sight, edgeSense.light, edgeSense.sound].every(v => (v ?? NONE) === NONE);
      laid.push({ segment: [...segment], moveOnly: onlyMove && id.endsWith("-move") });
    }
    if (heightLight && !tag && !extra && (edgeSense.light ?? NONE) !== NONE) {
      const band = piece ?? heightLight;
      add(`${id}-lit`, segment, lightOnlySense(edgeSense), null, { [LIGHT_TAG]: true, heightBounds: { bottom: band.bottom, top: band.top } }, null, solid);
      edgeSense = noLightSense(edgeSense);
    }
    if ([edgeSense.move, edgeSense.sight, edgeSense.light, edgeSense.sound].every(v => (v ?? NONE) === NONE)) return; // blocks nothing
    // A piece (rule 2): the doorway's band, or a fragment's own; no Wall behind it.
    const isPiece = !!frame && !tag && !extra;
    const edge = makeLeafEdge(EdgeClass, doorDoc, id, segment, edgeSense, isPiece);
    if (tag) { edge[REVEAL_TAG] = tag; revealTagById.set(id, tag); }
    const band = isPiece ? (piece ?? { bottom: frame.pieceBottom, top: frame.doorTop }) : null;
    if (band && (Number.isFinite(band.top) || Number.isFinite(band.bottom))) {
      edge[PIECE_BOUNDS] = { bottom: band.bottom, top: band.top, frame, ...(band.risen ? { risen: true } : {}) };
      pieceBoundsById.set(id, edge[PIECE_BOUNDS]);
    }
    else pieceBoundsById.delete(id);
    if (extra) Object.assign(edge, extra);
    for (const c of collections) c.set(id, edge);
    link(edge);
    ids.push(id);
    if (!tag && !extra) pieceDoorById.set(id, doorDoc.id);   // a door piece, for Murals' sight (1.47.27)
  };
  const bars = shape.bars ?? [];
  // A see-through barred door (Bars and Glass, 1.47.0; Murals' since 1.47.32):
  // the bars see-through too (default) or the gaps see-through with solid bars.
  const gapsAreGlass = bars.length > 0 && isGlassDoor(doorDoc) && muralGlassParts(doorDoc) === "gaps";
  const wallSense = { move: sense.move, sight: doorDoc.sight, light: doorDoc.light, sound: sense.sound };
  shape.leaves.forEach((leaf, i) => {
    const leafId = `${SYNTHETIC_EDGE_PREFIX}${doorDoc.id}-leaf${"ABCDEFGH"[i] ?? i}`;
    const own = leaf.keepMove ? fullSense : sense;
    if (leaf.moveOnly) return add(`${leafId}-move`, leaf.segment, moveOnlySense(own));
    const leafSense = leaf.noLight ? noLightSense(own) : own;
    if (!bars.length) return add(leafId, leaf.segment, leafSense);
    if (barsSolid) add(`${leafId}-move`, leaf.segment, moveOnlySense(sense)); // not Solid: tokens slip between the bars
    if (gapsAreGlass) {
      // Gaps (1.47.0): the bars solid, as the wall says; see-through between them.
      const solidSense = leaf.noLight ? noLightSense(wallSense) : wallSense;
      barSegments(leaf, bars).forEach((segment, j) => add(`${leafId}-bar${j}`, segment, barSense(solidSense), null, null, null, true));
      barSegments(leaf, barGaps(bars)).forEach((segment, j) => add(`${leafId}-pane${j}`, segment, openSense()));
      return;
    }
    barSegments(leaf, bars).forEach((segment, j) => add(`${leafId}-bar${j}`, segment, barSense(leafSense), null, null, shape.barBand ?? null));
  });
  const fabricSense = curtainSense(sense);
  // Fragments block as bars do (1.47.35: no Solid fragments; for a cage, Closed Ring).
  const bitSense = barSense(sense);
  const shut = shape.particles?.length ? fragmentWalls(doorDoc) : null;
  // Closed Ring (1.47.31): movement only since 1.47.33 (the pieces and the gaps between them).
  (shape.ringGaps ?? []).forEach((segment0, j) => {
    const segment = shut ? ringPartInRoom(shut, segment0) : segment0;   // cut at a wall, not dropped (1.47.34)
    if (!segment) return;
    add(`${SYNTHETIC_EDGE_PREFIX}${doorDoc.id}-ring${j}`, segment, { ...moveOnlySense(sense), move: doorDoc.move ?? CONST.EDGE_SENSE_TYPES.NORMAL }, null, null, shape.ringGapBounds?.[j] ?? null);   // the wall's own Movement, even on a walk-through door
  });
  (shape.particles ?? []).forEach((segment, j) => {
    // A piece out past a wall (seen from the doorway's middle) is in another
    // room: it blocks nothing there (1.47.2: Blast fragments and a Sci-fi
    // ring at a Blast Radius bigger than the room cut sight in rooms next door).
    if (shut && beyondWall(shut, segment)) return;
    if (shape.overheadPieces) return;   // grown Sci-fi pieces float overhead and block nothing
    add(`${SYNTHETIC_EDGE_PREFIX}${doorDoc.id}-bit${j}`, segment, bitSense, null, null, shape.particleBounds?.[j] ?? null);
  });
  (shape.slats ?? []).forEach((segment, j) =>
    add(`${SYNTHETIC_EDGE_PREFIX}${doorDoc.id}-slat${j}`, segment, fabricSense));
  (shape.curtain ?? []).forEach((fold, j) => {
    const foldId = `${SYNTHETIC_EDGE_PREFIX}${doorDoc.id}-fold${j}`;
    if (!bars.length) return add(foldId, fold.segment, fabricSense);
    barSegments(fold, bars).forEach((segment, k) => add(`${foldId}-${k}`, segment, fabricSense));
  });
  (shape.lights ?? []).forEach(({ segment, bottom, top }, j) =>
    add(`${SYNTHETIC_EDGE_PREFIX}${doorDoc.id}-light${j}`, segment, lightOnlySense(sense), null,
      { [LIGHT_TAG]: true, heightBounds: { bottom, top } }));
  (shape.reveal ?? []).forEach(({ segment, tag }, j) =>
    add(`${SYNTHETIC_EDGE_PREFIX}${doorDoc.id}-reveal${j}`, segment, sightOnlySense(sense), tag));
  // Lintels: sight only, for eyes within their band (revealEdgeInclusion).
  (shape.lintels ?? []).forEach(({ segment, bottom, top }, j) => {
    if (segmentLength(segment) < 1 || (sense.sight ?? CONST.EDGE_SENSE_TYPES.NONE) === CONST.EDGE_SENSE_TYPES.NONE) return;
    const id = `${SYNTHETIC_EDGE_PREFIX}${doorDoc.id}-lintel${j}`;
    const edge = makeLeafEdge(EdgeClass, doorDoc, id, segment, sightOnlySense(sense));
    edge[PIECE_BOUNDS] = { bottom, top, lintel: true, frame };
    pieceBoundsById.set(id, edge[PIECE_BOUNDS]);
    for (const c of collections) c.set(id, edge);
    link(edge);
    ids.push(id);
  });
  placedEdges.set(doorDoc.id, ids);
  syncRoof(doorDoc, shape.roof ?? null);
  pieceGeometry.set(doorDoc.id, laid);
  muralPieces.set(doorDoc.id, muralPiecesOf(doorDoc, shape));
  if (shape.pieceInfo) doorPieceInfo.set(doorDoc.id, { ...shape.pieceInfo, leaves: shape.leaves.map(l => ({ ...l })) });
  else doorPieceInfo.delete(doorDoc.id);
  edgesChanged(doorDoc);
  drawShapeImages(doorDoc, shape.images);
  return ids;
}

// ---------------------------------------------------------------------------
// Door images
// ---------------------------------------------------------------------------

// For this module's door types (Door image Slice or Tile) the door texture is
// drawn on the same pieces the edges use, so the picture always matches the
// blocking. The pieces stay up while the door rests, open or closed, so a
// door never switches between Foundry's image and ours (no jump when it
// starts moving; no ghost of Foundry's open image when it stops). Foundry's
// own door image is hidden meanwhile. Client-local PIXI objects only.
// doorId -> { container, sprites, textures, meshes, mode, count, base, overhead, fade, ... }
const doorImages = new Map();

// A destroyed door keeps no image at all (and is a secret door, so players
// don't get its icon either).
function isDestroyedDoor(doorDoc) {
  return !!doorDoc && doorFlags(doorDoc).enabled && doorFlags(doorDoc).destroyed;
}

function applyDestroyedLook(wall) {
  const doc = wall?.document;
  if (!doc?.door || doorImages.has(doc.id)) return; // our pieces manage the meshes meanwhile
  const hide = isDestroyedDoor(doc);
  for (const m of doorMeshesOf(doc)) if (m.renderable === hide) m.renderable = !hide;
}

const IMAGE_DOOR_TYPES = [LOUVRES, CURTAINS, IRIS, GARAGE, BLAST, SCIFI, REVOLVING, AIRLOCK];
// Foundry's own animation types. Slow Doors draws these too (Door image
// Auto): Swing, Swivel and Slide on the same leaves that do the blocking;
// Ascend and Descend copy Foundry's own (hidden) door image every frame, so
// they look exactly as Foundry animates them. Animation types added by other
// modules are left to Foundry.
const CORE_DOOR_TYPES = ["swing", "swivel", "slide", "ascend", "descend"];
const DRAWN_DOOR_TYPES = [...IMAGE_DOOR_TYPES, ...CORE_DOOR_TYPES];

// doorId -> image mode used for now whatever the setting (a Foundry-type
// door being pushed: Foundry can't animate it, so this module draws it).
const forcedGraphic = new Map();

function doorGraphicMode(doorDoc) {
  const forced = forcedGraphic.get(doorDoc.id);
  if (forced) return forced;
  const chosen = doorFlags(doorDoc).graphic;
  if (chosen) return chosen;
  return DRAWN_DOOR_TYPES.includes(doorAnimation(doorDoc).animType) ? "slice" : "core";
}

// Whether this door shows our pieces instead of Foundry's image.
function wantsDoorImages(doorDoc) {
  if (!doorDoc?.door || isGloballyDisabled() || !doorFlags(doorDoc).enabled || isDestroyedDoor(doorDoc)) return false;
  return DRAWN_DOOR_TYPES.includes(doorAnimation(doorDoc).animType) && doorGraphicMode(doorDoc) !== "core";
}

function doorMeshesOf(doorDoc) {
  const meshes = doorDoc.object?.doorMeshes;
  if (!meshes) return [];
  return [...(meshes.values?.() ?? meshes)].filter(m => m && !m.destroyed);
}

function removeDoorImages(doorId) {
  const img = doorImages.get(doorId);
  if (!img) return;
  doorImages.delete(doorId);
  const destroyed = isDestroyedDoor(canvas.walls?.get?.(doorId)?.document);
  for (const m of img.meshes) if (!m.destroyed) m.renderable = !destroyed;
  try {
    for (const sp of img.loose ?? []) { try { sp.parent?.removeChild(sp); sp.destroy({ texture: false }); } catch { /* gone */ } }
    img.container.parent?.removeChild(img.container);
    img.container.destroy({ children: true, texture: false });
    for (const t of img.textures) t.destroy(false); // slice textures only, never the shared base
  } catch { /* canvas already torn down */ }
}

// Sort like the door mesh so pieces layer the same (under tokens, etc.);
// `overhead` lifts them above tokens instead (a garage door on its tracks,
// iris blades drawn back into the ceiling).
function sortLike(container, mesh, overhead) {
  if (!("sortLayerBefore" in container)) container.sortLayerBefore = container.sortLayer; // "not overhead", if the mesh has no sortLayer
  container.sortLayer = container.sortLayerBefore;
  for (const key of ["elevation", "sort", "sortLayer", "zIndex"]) if (mesh[key] !== undefined) container[key] = mesh[key];
  if (overhead) {
    const layers = foundry.canvas?.groups?.PrimaryCanvasGroup?.SORT_LAYERS;
    container.sortLayer = (layers?.WEATHER ?? 1000) - 1;
  }
  if (container.parent) container.parent.sortDirty = true;
}

function createDoorImages(doorDoc, mesh, meshes, mode, count) {
  const texture = mesh.texture;
  const base = texture.baseTexture, frame = texture.frame;
  const container = new PIXI.Container();
  const textures = [], sprites = [];
  for (let i = 0; i < count; i++) {
    let t = texture;
    if (mode === "slice") {
      // One texture per piece; its frame is moved every frame to the piece's
      // stretch of the door (mutated in place so orig and uvs stay in step).
      t = new PIXI.Texture(base, new PIXI.Rectangle(frame.x, frame.y, frame.width, frame.height));
      textures.push(t);
    }
    const sprite = new PIXI.Sprite(t);
    sprite.anchor.set(0.5);
    container.addChild(sprite);
    sprites.push(sprite);
  }
  (mesh.parent ?? canvas.primary).addChild(container);
  sortLike(container, mesh, false);
  // The size Foundry draws the door image at (texture x each mesh's scale;
  // a double door is two meshes, one per half).
  const closedLength = meshes.reduce((sum, m) => sum + Math.abs(frame.width * (m.scale?.x ?? 1)), 0);
  const closedThickness = Math.abs(frame.height * (mesh.scale?.y ?? 1));
  // Foundry draws a double door as the texture on each half, the right half
  // mirrored; and Flip Door Texture as a mirrored thickness. Follow both.
  const halves = meshes.length >= 2;
  const flipY = (mesh.scale?.y ?? 1) < 0 ? -1 : 1;
  const img = { container, sprites, textures, meshes, mode, count, base, closedLength, closedThickness, halves, flipY, overhead: false, fade: null };
  doorImages.set(doorDoc.id, img);
  return img;
}

// Reuse this door's pieces if they still fit, otherwise make new ones.
// Returns null (and shows Foundry's image) when there is nothing to draw with.
function doorImageSet(doorDoc, count) {
  const mode = doorGraphicMode(doorDoc);
  const meshes = doorMeshesOf(doorDoc);
  const mesh = meshes[0];
  if (mode === "core" || !mesh?.texture?.baseTexture?.valid || count < 1) {
    removeDoorImages(doorDoc.id);
    return null;
  }
  let img = doorImages.get(doorDoc.id);
  if (!img || img.container.destroyed || img.mode !== mode || img.count !== count
      || img.base !== mesh.texture.baseTexture || img.meshes[0] !== mesh) {
    removeDoorImages(doorDoc.id);
    img = createDoorImages(doorDoc, mesh, meshes, mode, count);
  }
  for (const m of meshes) if (m.renderable) m.renderable = false;
  return img;
}

// One piece per Foundry door mesh, copying it (Ascend, Descend): the mesh
// stays hidden but Foundry keeps animating it; ours shows what it would.
// `alpha` multiplies its own (pass-through fades).
function mirrorPieces(doorDoc, alpha = 1) {
  const n = Math.max(doorMeshesOf(doorDoc).length, 1);
  return Array.from({ length: n }, (_, i) => ({ mirror: i, alpha, segment: [...doorDoc.c], window: [0, 1] }));
}

// Draw a shape's images, or put Foundry's image back when it has none.
function drawShapeImages(doorDoc, images) {
  if (!images?.pieces?.length || isDestroyedDoor(doorDoc)) return removeDoorImages(doorDoc.id);
  drawDoorPieces(doorDoc, images.pieces, images);
}

// A louvre board turned edge-on is only as thick as the board: louvre pieces
// thin across their width as they turn, to this share of the door's thickness.
const LOUVRE_OPEN_THICKNESS = 0.15;

// Draw the door texture on pieces of the doorway: [{ segment, window }] where
// window is the stretch of the closed door (0 = c[0] end .. 1 = c[2] end) the
// piece shows, start to end. Slice: exactly that stretch of the texture
// (mirrored when the window runs backwards). Tile: the whole texture.
// Per piece, optional: hidden, alpha, thickness (x the door's), heightPx
// (absolute thickness), band ([from, to] share of the texture's thickness, Slice).
// Options: thickness (x the door's, all pieces), overhead, fade (area under
// which the pieces fade for your tokens: { x, y, r } or { x, y, ux, uy, halfLength, halfDepth }).
// Per piece (1.47.0): liftShare (raised by Height Scatter: drawn bigger, as
// seen from above, LIFT_SCALE_PER_DOOR_HEIGHT per doorway height) and, with byHeight,
// elevation: each sprite then sorts on its own among tokens and tiles.
// 1.47.3: per doorway height of lift (was 10% per grid square); 1.47.6: a
// third per doorway height, so at Height Scatter 200% the highest pieces
// (thrown twice the doorway's height) are drawn about 67% bigger.
const LIFT_SCALE_PER_DOOR_HEIGHT = 1 / 3;   // 1.47.6 (was 0.25): about two thirds bigger at the top of Height Scatter 200%
function drawDoorPieces(doorDoc, pieces, { thickness: thicknessScale = 1, overhead = false, fade = null, byHeight = false } = {}) {
  try {
    const img = doorImageSet(doorDoc, pieces.length);
    if (!img) return;
    const loose = img.loose ??= new Set();
    const host = img.container.parent;
    if (!byHeight && loose.size) { for (const sp of loose) if (!sp.destroyed) img.container.addChild(sp); loose.clear(); }
    if (img.overhead !== overhead) {
      img.overhead = overhead;
      sortLike(img.container, img.meshes[0], overhead);
    }
    img.fade = fade;
    img.coordsKey = doorDoc.c.join(); // where it was drawn: a wall moved without a redraw shows up
    if (!fade && img.container.alpha !== 1) img.container.alpha = 1;
    const [x1, y1, x2, y2] = doorDoc.c;
    const wallLength = Math.hypot(x2 - x1, y2 - y1) || 1;
    // Foundry may draw the door a little longer than the wall; keep its scale
    // so closed pieces line up exactly with its image.
    const lengthScale = img.closedLength / wallLength;
    const thickness = Math.max(img.closedThickness * thicknessScale, 0.01);
    const frame = img.base && img.meshes[0]?.texture.frame;
    pieces.forEach(({ segment: [ax, ay, bx, by], window: [w0, w1], hidden, alpha = 1, thickness: pieceThickness = 1, heightPx, band, mirror }, i) => {
      const sprite = img.sprites[i];
      if (hidden) { sprite.visible = false; return; }
      if (mirror !== undefined) {
        // Foundry's own mesh, as it is right now (position, scale, turn, fade).
        const m = img.meshes[mirror] ?? img.meshes[0];
        if (img.mode === "slice" && frame) {
          const t = sprite.texture;
          t.frame.x = frame.x; t.frame.y = frame.y; t.frame.width = frame.width; t.frame.height = frame.height;
          t.updateUvs();
        }
        sprite.visible = true;
        sprite.anchor.set(m.anchor?.x ?? 0.5, m.anchor?.y ?? 0.5);
        sprite.position.set(m.position?.x ?? m.x ?? 0, m.position?.y ?? m.y ?? 0);
        if (m.pivot && sprite.pivot) sprite.pivot.set?.(m.pivot.x, m.pivot.y);
        sprite.rotation = m.rotation ?? 0;
        sprite.scale.x = m.scale?.x ?? 1;
        sprite.scale.y = m.scale?.y ?? 1;
        sprite.alpha = (m.alpha ?? 1) * alpha;
        return;
      }
      let lo = Math.min(Math.max(Math.min(w0, w1), 0), 1), hi = Math.min(Math.max(Math.max(w0, w1), 0), 1);
      // Which stretch of the texture this piece shows, and whether mirrored.
      let mirrored = false;
      if (img.halves) {
        if ((lo + hi) / 2 <= 0.5) { lo = lo * 2; hi = Math.min(hi, 0.5) * 2; }
        else { [lo, hi] = [(1 - hi) * 2, (1 - Math.max(lo, 0.5)) * 2]; mirrored = true; }
      }
      if (img.mode === "slice") {
        if (hi - lo < 1e-4 || !frame) { sprite.visible = false; return; }
        const [b0, b1] = band ?? [0, 1];
        const t = sprite.texture;
        t.frame.x = frame.x + frame.width * lo;
        t.frame.y = frame.y + frame.height * b0;
        t.frame.width = frame.width * (hi - lo);
        t.frame.height = frame.height * Math.max(b1 - b0, 1e-3);
        t.updateUvs();
      }
      sprite.visible = true;
      sprite.position.set((ax + bx) / 2, (ay + by) / 2);
      sprite.rotation = Math.atan2(by - ay, bx - ax);
      const lifted = 1 + Math.max(pieces[i].liftShare ?? 0, 0) * LIFT_SCALE_PER_DOOR_HEIGHT;
      sprite.width = Math.max(Math.hypot(bx - ax, by - ay) * lengthScale * lifted, 0.01);
      sprite.height = Math.max((heightPx ?? thickness * pieceThickness) * lifted, 0.01);
      if (byHeight && host) {
        if (sprite.parent !== host) { host.addChild(sprite); loose.add(sprite); }
        sprite.elevation = Number.isFinite(pieces[i].elevation) ? pieces[i].elevation : (img.container.elevation ?? 0);
        sprite.sortLayer = img.container.sortLayer;
        sprite.sort = img.container.sort ?? 0;
        sprite.renderable = img.container.visible !== false;
        host.sortDirty = true;
      }
      // The piece's own opacity, times its overhead fade (fadeOverheadDoors
      // eases _sdFade). 1.47.5: was saved before this frame's opacity was
      // set (the fade compounded each redraw until the piece vanished) and
      // then overwritten without the fade (a one-frame flash).
      sprite._sdAlpha = alpha;
      sprite.alpha = alpha * (byHeight && host ? (sprite._sdFade ?? 1) : 1);
      if (!(byHeight && host)) sprite._sdFade = 1;
      sprite.scale.x = Math.abs(sprite.scale.x) * ((w1 < w0) !== mirrored ? -1 : 1);
      sprite.scale.y = Math.abs(sprite.scale.y) * img.flipY;
    });
  } catch (err) {
    console.error(`${MODULE_ID} | door images failed; showing Foundry's door image instead:`, err);
    removeDoorImages(doorDoc.id);
  }
}

// Doors drawn overhead (a raised garage door, an open iris) fade like
// Foundry's overhead tiles while one of your tokens is underneath (the
// tokens you control, or as a player the tokens you own).
const OVERHEAD_FADED_ALPHA = 0.25;   // Overhead Opacity's default (1.47.3)
function fadeOf(doorId) {
  const doc = canvas.walls?.get?.(doorId)?.document;
  try { return doc ? doorFlags(doc).overheadOpacity : OVERHEAD_FADED_ALPHA; } catch { return OVERHEAD_FADED_ALPHA; }
}

// Whether this client shows a door's image. Foundry hides its own door image
// on levels not being viewed, but also whenever its own visibility test of
// the door fails, and this module's moving panels sit right where it tests
// (the image flickered away). So: shown when Foundry shows its image, or
// when the door is on the viewed level, except a secret door that Foundry
// hides from a player.
function doorImageShown(doc, img) {
  const mesh = img.meshes[0];
  if (!mesh || mesh.destroyed) return true;
  if (mesh.visible !== false) return true;
  if (!doc) return false;
  if (Number(doc.door) === (CONST.WALL_DOOR_TYPES?.SECRET ?? 2) && !game.user?.isGM) return false;
  return !!canvas.edges?.has?.(realEdgeId(doc));
}

function underArea(area, point) {
  const dx = point.x - area.x, dy = point.y - area.y;
  if (area.r !== undefined) return Math.hypot(dx, dy) <= area.r;
  const along = dx * area.ux + dy * area.uy, across = -dx * area.uy + dy * area.ux;
  return Math.abs(along) <= area.halfLength && Math.abs(across) <= area.halfDepth;
}

// Whether each picture shows is checked every SHOWN_CHECK_FRAMES frames (a
// door changing level or visibility shows a few frames later at most); the
// overhead fade follows tokens every frame.
const SHOWN_CHECK_FRAMES = 6;
let shownCheckFrame = 0;

function fadeOverheadDoors() {
  if (!canvas.ready) return;
  let tokens = null;
  if (roofs.size) {
    tokens = canvas.tokens?.controlled?.length ? canvas.tokens.controlled
      : game.user.isGM ? [] : (canvas.tokens?.placeables ?? []).filter(t => t.isOwner);
    showRoofs(tokens);
  }
  const checkShown = ++shownCheckFrame % SHOWN_CHECK_FRAMES === 0;
  for (const [id, img] of doorImages) {
    if (checkShown || activeAnimations.has(id)) {
      const shown = doorImageShown(canvas.walls?.get?.(id)?.document, img);
      if (img.container.visible !== shown) img.container.visible = shown;
      for (const sp of img.loose ?? []) if (sp.renderable !== shown) sp.renderable = shown;
    }
    if (img.loose?.size && !img.container.destroyed) {
      // Pieces at their own height (1.47.3): each fades like an overhead tile
      // while one of your tokens, lower than it, is under it.
      tokens ??= canvas.tokens?.controlled?.length ? canvas.tokens.controlled
        : game.user.isGM ? [] : (canvas.tokens?.placeables ?? []).filter(t => t.isOwner);
      for (const sp of img.loose) {
        if (sp.destroyed || !sp.visible) continue;
        const e = Number(sp.elevation);
        const reach = Math.max(Math.abs(sp.width), Math.abs(sp.height)) / 2;
        const under = Number.isFinite(e) && tokens.some(t => {
          const c = t.center;
          if (!c || Math.hypot(c.x - sp.x, c.y - sp.y) > reach + (t.w ?? t.width ?? 0) / 4) return false;
          return (Number(t.document?.elevation) || 0) < e;   // the piece draws over this token
        });
        const target = under ? fadeOf(id) : 1;
        const f = sp._sdFade ?? 1;
        const next = Math.abs(f - target) > 0.01 ? f + (target - f) * 0.15 : target;
        if (next !== f) { sp._sdFade = next; sp.alpha = (sp._sdAlpha ?? 1) * next; }
      }
    }
    if (!img.fade || img.container.destroyed) continue;
    tokens ??= canvas.tokens?.controlled?.length ? canvas.tokens.controlled
      : game.user.isGM ? [] : (canvas.tokens?.placeables ?? []).filter(t => t.isOwner);
    const target = tokens.some(t => t.center && underArea(img.fade, t.center)) ? fadeOf(id) : 1;
    const alpha = img.container.alpha ?? 1;
    if (Math.abs(alpha - target) > 0.01) img.container.alpha = alpha + (target - alpha) * 0.15;
    else if (alpha !== target) img.container.alpha = target;
  }
}

// The images of a door at rest (open or closed, not moving), without
// touching its edges. Used for closed solid doors, which have no panel, and
// when Foundry redraws a door's image.
function drawRestImages(doorDoc) {
  if (!canvas.ready || !wantsDoorImages(doorDoc)) return removeDoorImages(doorDoc.id);
  const look = peekLooks.get(doorDoc.id);
  if (look?.amount > 0 && !isOpen(doorDoc)) {
    const images = peekImages(doorDoc, look);
    if (images) return drawShapeImages(doorDoc, images);
  }
  const shape = doorPanelShape(doorDoc, [...doorDoc.c], 1, isOpen(doorDoc) ? 1 : 0, doorAnimation(doorDoc), doorBarLayout(doorDoc));
  drawShapeImages(doorDoc, shape.images);
}

// ---------------------------------------------------------------------------
// Peeking (Perceptive)
// ---------------------------------------------------------------------------

// While someone peeks through a closed door with Perceptive (compat/
// perceptive.js), everyone sees it: a curtain pulled aside at the peek, the
// louvres there tilted open, easing in over PEEK_MS. Pictures only: the
// seeing is Perceptive's (the peeker sees through its gap, which matches
// ours in place and width; everyone else's view stays blocked).
const PEEK_TYPES = [CURTAINS, LOUVRES];
const PEEK_MS = 300;
const PEEK_CURTAIN_DEPTH = 0.15; // grid squares the fabric is pulled toward the peeker
const PEEK_LOUVRE_TURN = 0.6;    // share of a quarter turn the peeked slats open
const peekLooks = new Map();     // doorId -> { amount, target, at, size, side, ticking }

function peekImages(doorDoc, look) {
  const coords = [...doorDoc.c];
  const { animType, direction, isDoubleDoor, strength } = doorAnimation(doorDoc);
  const L = segmentLength(coords) || 1;
  const a = Math.min(Math.max(look.amount, 0), 1);
  const eased = a * a * (3 - 2 * a);
  if (animType === CURTAINS) {
    const reversed = Number(direction) === 2 || Number(direction) === -1;
    const size = canvas.dimensions?.size ?? 100;
    const { pieces } = curtainBulge(coords, look.at, look.side * PEEK_CURTAIN_DEPTH * size * eased, (look.size * L / 2) * eased,
      isDoubleDoor, reversed, true);
    return { pieces };
  }
  if (animType === LOUVRES) {
    const count = louvreSlatCount(doorDoc, coords);
    const slat = 1 / count, half = look.size / 2;
    // The slats over the peek open; the next one out, partly; the rest stay shut.
    const weight = f => {
      const d = Math.abs(f - look.at) - half;
      if (d <= slat / 2) return 1;
      const t = Math.min((d - slat / 2) / slat, 1);
      return 1 - t * t * (3 - 2 * t);
    };
    const part = f => eased * PEEK_LOUVRE_TURN * weight(f);
    const slats = louvreSlats(coords, part, count, look.side < 0, isDoubleDoor, strength, look.at);
    const pieces = slats.map((segment, i) => ({ segment, window: [i / count, (i + 1) / count],
      thickness: 1 - (1 - LOUVRE_OPEN_THICKNESS) * Math.min(part((i + 0.5) / count) / PEEK_LOUVRE_TURN, 1) }));
    return { pieces, thickness: 1 };
  }
  return null;
}

// Which side of the door the first peeking token is on (+1 / -1).
function peekSide(doorDoc, tokenIds) {
  const [x1, y1, x2, y2] = doorDoc.c;
  for (const id of tokenIds ?? []) {
    const t = canvas.tokens?.get?.(id) ?? doorDoc.parent?.tokens?.get?.(id)?.object;
    const c = t?.center;
    if (!c) continue;
    return Math.sign((x2 - x1) * (c.y - y1) - (y2 - y1) * (c.x - x1)) || 1;
  }
  return 1;
}

// Re-read a door's peek and ease its look toward it.
function updatePeek(doorDoc, { instant = false } = {}) {
  if (!canvas.ready || !doorDoc?.door) return;
  const p = perceptiveCompat.peek(doorDoc);
  const type = doorAnimation(doorDoc).animType;
  const wanted = !!p && !isOpen(doorDoc) && PEEK_TYPES.includes(type) && wantsDoorImages(doorDoc);
  let look = peekLooks.get(doorDoc.id);
  if (!wanted && !look) return;
  look ??= { amount: 0, target: 0, at: 0.5, size: 0.1, side: 1, ticking: false };
  if (p) Object.assign(look, { at: p.at, size: p.size, side: peekSide(doorDoc, p.tokenIds) });
  look.target = wanted ? 1 : 0;
  peekLooks.set(doorDoc.id, look);
  if (instant) {
    look.amount = look.target;
    if (!look.amount) peekLooks.delete(doorDoc.id);
    if (!activeAnimations.has(doorDoc.id)) drawRestImages(doorDoc);
    return;
  }
  if (look.ticking) return;
  look.ticking = true;
  const tick = () => {
    const live = peekLooks.get(doorDoc.id);
    const gone = !canvas.ready || !doorDoc.parent?.walls?.has?.(doorDoc.id) || live !== look;
    if (!gone) {
      const step = (canvas.app?.ticker?.deltaMS ?? 16.7) / PEEK_MS;
      look.amount = look.target > look.amount ? Math.min(look.amount + step, 1) : Math.max(look.amount - step, 0);
      if (!activeAnimations.has(doorDoc.id)) drawRestImages(doorDoc);
    }
    if (gone || look.amount === look.target) {
      canvas.app.ticker.remove(tick);
      look.ticking = false;
      if (!gone && look.amount === 0) {
        peekLooks.delete(doorDoc.id);
        if (!activeAnimations.has(doorDoc.id)) drawRestImages(doorDoc);
      }
    }
  };
  canvas.app.ticker.add(tick);
}

// A scene drawn while someone is already peeking shows it straight away.
Hooks.on("canvasReady", () => {
  peekLooks.clear();
  if (!perceptiveCompat.isActive()) return;
  for (const wall of canvas.walls?.doors ?? []) updatePeek(wall.document, { instant: true });
});

// Foundry redraws a door's image now and then (texture change, scene
// redraw, a texture that finished loading): keep ours on top of the new one.
function syncRestImages(wall) {
  const doc = wall?.document;
  // A drag preview (a copy of the wall following the mouse) keeps Foundry's
  // own image; ours stay with the real wall, like Foundry's do.
  if (isWallPreview(wall)) return;
  if (!doc?.door || !canvas.ready || activeAnimations.has(doc.id)) return;
  const img = doorImages.get(doc.id);
  if (img && !img.container.destroyed && img.meshes[0] === doorMeshesOf(doc)[0] && img.coordsKey === doc.c.join()) {
    for (const m of img.meshes) if (m.renderable) m.renderable = false;
    return;
  }
  if (img || wantsDoorImages(doc)) drawRestImages(doc);
}

Hooks.on("refreshWall", wall => {
  applyDestroyedLook(wall);
  syncRestImages(wall);
});

function isWallPreview(wall) {
  return !!(wall?.isPreview || wall?._original);
}

// A safety net, a few times a second: Foundry swaps a door's image (a
// texture that finished loading, a settings change, another module moving a
// wall's points without a redraw) at moments no hook reports. Any resting
// door whose pieces are missing, stale or out of place is redrawn, and
// pieces of walls that no longer exist are removed.
const IMAGE_CHECK_FRAMES = 20; // about 3 times a second
let imageCheckFrame = 0;

function keepDoorImagesCurrent() {
  if (!canvas.ready || ++imageCheckFrame % IMAGE_CHECK_FRAMES) return;
  try {
    // Deleted walls: the scene's own wall list is the source of truth.
    const sceneWalls = canvas.scene?.walls;
    if (sceneWalls?.has) {
      for (const id of new Set([...doorImages.keys(), ...activeAnimations.keys()])) if (!sceneWalls.has(id)) forgetDoor(id);
    }
    for (const wall of canvas.walls?.doors ?? []) {
      if (isWallPreview(wall) || wall.destroyed) continue;
      const doc = wall.document;
      if (activeAnimations.has(doc.id)) continue;
      const img = doorImages.get(doc.id);
      if (!wantsDoorImages(doc)) { if (img) removeDoorImages(doc.id); continue; }
      const meshes = doorMeshesOf(doc), mesh = meshes[0];
      if (!mesh?.texture?.baseTexture?.valid) continue;
      if (!img || img.container.destroyed || img.meshes[0] !== mesh || img.base !== mesh.texture.baseTexture
          || img.coordsKey !== doc.c.join() || meshes.some(m => m.renderable)) drawRestImages(doc);
    }
  } catch (err) {
    console.error(`${MODULE_ID} | door image check failed:`, err);
  }
}

Hooks.once("canvasReady", () => canvas.app.ticker.add(keepDoorImagesCurrent));

// A deleted door takes everything of ours with it, at once.
function forgetDoor(id) {
  forgetFrameTimes(id);
  activeAnimations.get(id)?.cancel("cancelled");
  activeAnimations.delete(id);
  forcedGraphic.delete(id);
  removeDoorImages(id);
  deleteDoorEdgesOnly(id);
  removeRoof(id);
}

Hooks.on("deleteWall", doc => {
  if (!canvas.ready || doc.parent !== canvas.scene) return;
  const had = placedEdges.get(doc.id)?.length;
  forgetDoor(doc.id);
  if (had) refreshPerception(doc);
});

// ---------------------------------------------------------------------------
// Door icon
// ---------------------------------------------------------------------------

// While a locked-out door is moving, its icon is greyed out: clicks are being
// ignored. Done with a darkening filter rather than the icon's tint: other
// modules own the tint (Perceptive's Vision Channels colour icons and reset
// every icon to white each time vision is rebuilt, which a moving door does
// every frame, so a tint flickered). Checked every frame (cheap, and survives
// the icon redrawing itself).
const BUSY_BRIGHTNESS = 0.25;          // the look of the old 0x404040 tint
let busyFilter;

function doorBusyFilter() {
  if (busyFilter !== undefined) return busyFilter;
  const Filter = globalThis.PIXI?.ColorMatrixFilter ?? globalThis.PIXI?.filters?.ColorMatrixFilter;
  busyFilter = null;
  if (Filter) {
    try { busyFilter = new Filter(); busyFilter.brightness(BUSY_BRIGHTNESS, false); } catch { busyFilter = null; }
  }
  return busyFilter;
}

function markDoorBusy(doorDoc, busy) {
  const icon = doorDoc.object?.doorControl?.icon;
  if (!icon) return;
  const want = !!(busy && lockoutAvailable && doorFlags(doorDoc).lockout);
  const filter = doorBusyFilter();
  if (!filter) { // no filters available: fall back to the tint
    const tint = want ? 0x404040 : 0xffffff;
    if (icon.tint !== tint) icon.tint = tint;
    return;
  }
  const list = icon.filters ?? [];
  const has = list.includes(filter);
  if (want && !has) icon.filters = [...list, filter];
  else if (!want && has) {
    const rest = list.filter(f => f !== filter);
    icon.filters = rest.length ? rest : null;
  }
}

// libWrapper WRAPPER on DoorControl#isVisible. Core shows a door icon to a
// player if one of two points just either side of the door's middle is
// visible. A swivelled leaf turns about that middle, so our panel can sit
// right on those points and hide the icon from anyone at a slight angle.
// When core says hidden and one of our panels is in the doorway, retest a few
// points just off the panel. Never for secret doors seen by players, and only
// for doors on the viewed level, so nothing hidden for other reasons shows.
//
// 1.47.2: also for every door Slow Doors runs, with or without a panel, and
// the retest leaves out the icon as the test's object. Core's test hands the
// icon to the visibility test, which then judges the point at the icon's
// (wall's) elevation; with wall heights that lost icons on shut doors in low
// walls as a token rose above them (Jarminator, 2026-11-07: icons gone at
// 15-40 ft, coming back only at 0 ft), while
// doors holding a panel kept theirs through this retest. Seen from above, the
// door is in plain view: the points are tested as plain places on the map,
// against your tokens' sight as it stands.
// The retest's answer is kept ICON_RECHECK_MS per door (1.47.3: run for every
// door on every visibility refresh, which is every frame while any door
// moves, it cost a lot of frame time with Slow Doors on every door).
const ICON_RECHECK_MS = 200;
const iconAnswers = new Map();
// Anything that can change what a token sees drops the kept answers.
for (const hook of ["canvasReady", "updateWall", "createWall", "deleteWall", "controlToken", "updateToken"]) Hooks.on(hook, () => iconAnswers.clear());
// 1.47.16: refreshToken fires on every visibility refresh, so clearing on it
// threw the kept answers away every frame while a door moved (the retest ran
// for every door, every frame). Now only when a token has actually moved.
const iconTokenAt = new Map();
Hooks.on("refreshToken", token => {
  if (!token?.id) return iconAnswers.clear();
  const at = `${Math.round(token.x ?? 0)},${Math.round(token.y ?? 0)},${token.document?.elevation ?? 0}`;
  if (iconTokenAt.get(token.id) === at) return;
  iconTokenAt.set(token.id, at);
  iconAnswers.clear();
});
Hooks.on("canvasReady", () => iconTokenAt.clear());
function doorControlVisible(wrapped, ...args) {
  const visible = wrapped(...args);
  if (visible) return visible;
  const doc = this.wall?.document;
  if (!doc || !canvas.visibility?.tokenVision) return visible;
  const now = performance.now();
  const kept = iconAnswers.get(doc.id);
  if (kept && now - kept.at < ICON_RECHECK_MS) return kept.v;
  const v = doorControlRetest.call(this, doc, visible);
  iconAnswers.set(doc.id, { at: now, v });
  return v;
}

function doorControlRetest(doc, visible) {
  // Only doors Slow Doors runs. Plain Foundry doors lose their icon (and
  // picture) the same way under wall heights (Jarminator, 2026-11-07); that's
  // left to Wall Profile, which handles the look of every wall and door.
  if (!placedEdges.get(doc.id)?.length && !doorFlags(doc).enabled) return visible;
  if (doc.door === CONST.WALL_DOOR_TYPES?.SECRET && !game.user.isGM) return visible;
  if (!canvas.edges?.has(realEdgeId(doc))) return visible;
  const [x1, y1, x2, y2] = doc.c;
  const L = Math.hypot(x2 - x1, y2 - y1);
  if (L <= 0) return visible;
  const ux = (x2 - x1) / L, uy = (y2 - y1) / L, nx = -uy, ny = ux;
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
  const offsets = [[8, 0], [-8, 0], [6, 6], [6, -6], [-6, 6], [-6, -6]]; // along, across the doorway
  const points = offsets.map(([a, b]) => ({ x: mx + ux * a + nx * b, y: my + uy * a + ny * b }));
  // An Airlock's shell stands out of the doorway: from the bulge side it hides
  // the doorway's middle. Also try just outside the shell's middle pieces.
  if (doorAnimation(doc).animType === AIRLOCK) {
    const shell = doorTouchSegments(doc);
    const mid = Math.floor(shell.length / 2);
    for (const seg of shell.slice(Math.max(mid - 1, 0), mid + 1)) {
      const [ax, ay, bx, by] = seg, sl = Math.hypot(bx - ax, by - ay) || 1;
      const sx = (ax + bx) / 2, sy = (ay + by) / 2, px = -(by - ay) / sl, py = (bx - ax) / sl;
      points.push({ x: sx + px * 8, y: sy + py * 8 }, { x: sx - px * 8, y: sy - py * 8 });
    }
  }
  // Core's own two points, just either side of the middle, too.
  const off = Math.min(3, L / 4);
  points.push({ x: mx + nx * off, y: my + ny * off }, { x: mx - nx * off, y: my - ny * off });
  // 1.47.39: in line of sight counts, lit or not (Jarminator: with no light
  // near, a token saw no door icons at any Darkness Level, even 0). Seeing
  // a door's place on the map needs sight, not light, as with walls.
  const los = losShapes();
  const seen = points.filter(p => canvas.visibility.testVisibility(p, { tolerance: 0 }) || los.some(s => s.contains(p.x, p.y)));
  if (!seen.length) return false;
  // 1.47.3: in 3D (Wall Profile's heights), the door must also be in sight at
  // its own height: a sight line from a viewer's eye down to Door Top (or to
  // eye level, for a door taller than the eye) mustn't pass through another
  // wall's height on the way (Jarminator: from above, icons showed over the
  // 10 ft walls in between). Without heights, the plain test stands.
  if (!wallProfile.heightsApply()) return true;
  return seen.some(p => doorSeenIn3D(doc, p));
}

// The line-of-sight shapes of this client's active vision sources (the
// sweep each token sees out to, however dark it is).
function losShapes() {
  const sources = [...(canvas.effects?.visionSources?.values?.() ?? canvas.effects?.visionSources ?? [])];
  return sources.filter(v => v?.active !== false && typeof v?.los?.contains === "function").map(v => v.los);
}

// Whether any of this client's vision sources sees `p` at the door's height
// past every other wall's height band on the way (the door's own wall aside).
function doorSeenIn3D(doc, p) {
  const sources = [...(canvas.effects?.visionSources?.values?.() ?? canvas.effects?.visionSources ?? [])].filter(v => v?.active !== false);
  if (!sources.length) return true;
  const doorTop = doorBand(doc).top;
  for (const src of sources) {
    const tok = src.object;
    const ox = Number(src.x ?? src.data?.x ?? tok?.center?.x), oy = Number(src.y ?? src.data?.y ?? tok?.center?.y);
    if (!Number.isFinite(ox) || !Number.isFinite(oy)) return true;
    const eye = wallProfile.eyeOf(tok) ?? Number(tok?.document?.elevation ?? src.elevation ?? 0);
    const target = Number.isFinite(doorTop) ? Math.min(doorTop, eye) : eye;
    if (!sightLineBlocked3D(doc, ox, oy, eye, p.x, p.y, target)) return true;
  }
  return false;
}

// Whether a sight line from (ox, oy) at height eye to (px, py) at height
// target passes through a sight-blocking wall's height band (not the door's
// own wall, not open doors).
function sightLineBlocked3D(doc, ox, oy, eye, px, py, target) {
  const rx = px - ox, ry = py - oy;
  const box = { x: Math.min(ox, px), y: Math.min(oy, py), width: Math.abs(rx) || 1, height: Math.abs(ry) || 1 };
  const rect = typeof PIXI?.Rectangle === "function" ? new PIXI.Rectangle(box.x, box.y, box.width, box.height) : box;
  let walls = null;
  try { walls = canvas.walls?.quadtree?.getObjects?.(rect); } catch { walls = null; }
  walls = walls ? [...walls] : (canvas.walls?.placeables ?? []);
  const NONE = CONST.EDGE_SENSE_TYPES?.NONE ?? 0;
  for (const wall of walls) {
    const w = wall?.document ?? wall;
    if (!w?.c || w.id === doc.id || (w.sight ?? NONE) === NONE) continue;
    if (w.door && w.ds === CONST.WALL_DOOR_STATES?.OPEN) continue;
    const [x1, y1, x2, y2] = w.c, sx = x2 - x1, sy = y2 - y1;
    const den = rx * sy - ry * sx;
    if (Math.abs(den) < 1e-9) continue;
    const t = ((x1 - ox) * sy - (y1 - oy) * sx) / den, u = ((x1 - ox) * ry - (y1 - oy) * rx) / den;
    if (t <= 0 || t >= 1 || u < 0 || u > 1) continue;
    const h = eye + (target - eye) * t;
    const b = wallProfile.getWallBounds(w);
    const bottom = Number.isFinite(b.bottom) ? b.bottom : -Infinity, top = Number.isFinite(b.top) ? b.top : Infinity;
    if (h >= bottom && h <= top) return true;
  }
  return false;
}

// ---------------------------------------------------------------------------
// Perception refresh
// ---------------------------------------------------------------------------

// Heavy, scene-wide recompute — transition start/end only. Every call beyond
// perception.update() is under test via refreshOptions (see above).
function refreshPerception(doorDoc = null) {
  if (refreshOptions.perceptionInitialize) canvas.perception.initialize();
  // Required: re-run every source's polygon against the changed edges.
  canvas.perception.update({
    initializeVision: true, refreshVision: true, refreshVisionSources: true,
    initializeLighting: true, refreshLighting: true, initializeLightSources: true, refreshLightSources: true,
    initializeSounds: true, refreshSounds: true,
    refreshOcclusion: true
  });
  // Apply the queued flags now rather than next frame, so the start/end state
  // shows immediately.
  canvas.perception.applyRenderFlags?.();
  if (refreshOptions.visibilityCalls) {
    // CanvasVisibility is separate from PerceptionManager: refreshVisibility()
    // updates vision/fog, restrictVisibility() shows/hides Tokens from the
    // (already-correct) visibility polygon.
    canvas.visibility?.refreshVisibility?.();
    canvas.visibility?.restrictVisibility?.();
  }
  if (refreshOptions.tokenVisionInit || refreshOptions.tokenVisibilityFlags) {
    for (const token of canvas.tokens.placeables) {
      if (refreshOptions.tokenVisionInit) token.initializeVisionSource?.();
      if (refreshOptions.tokenVisibilityFlags) {
        // Same render-flag path token movement uses (Token#_refreshVisibility).
        token.renderFlags?.set?.({ refreshVisibility: true });
        token.applyRenderFlags?.();
      }
    }
  }
  if (doorDoc && refreshOptions.onEdgeChange) {
    // Synthetic edges have no owning Wall, so they never trigger
    // WallDocument#_onEdgeChange (added in v14.365 for "visibility not
    // refreshed when a movement-blocking wall changes", #14491). Borrow the
    // real door's to reach that refresh path. Private API — best-effort.
    try { doorDoc._onEdgeChange?.(); } catch (err) { /* best-effort */ }
  }
}

// Cancel every running transition without its end-of-transition handoff and
// remove all synthetic edges. Safe at any time: the only state is in-memory
// canvas.edges entries and ticker callbacks.
function cancelAllAnimations(reason) {
  for (const anim of [...activeAnimations.values()]) anim.cancel(reason);
  activeAnimations.clear();
}

function resetAllAnimations() {
  cancelAllAnimations("cancelled");
  if (canvas.ready && canvas.edges) {
    for (const id of syntheticEdgeIds()) deleteEdgeEverywhere(id);
    for (const id of [...doorImages.keys()]) removeDoorImages(id);
    placedEdges.clear();
    // Closed barred doors had their real Edge held open; give it back.
    for (const wall of canvas.walls.placeables) {
      if (wall.isDoor && !isOpen(wall.document)) setRealEdgeSense(wall.document, closedSense(wall.document));
    }
    refreshPerception();
  }
}

// ---------------------------------------------------------------------------
// Leaf geometry
// ---------------------------------------------------------------------------

// Compute this instant's leaf segment(s) for a door mid-transition.
// `progress` runs 0 -> 1 over the transition's own duration; `targetState` is the
// door state (0 closed / 1 open) being animated toward. ascend/descend doors
// normally reveal instead (doorPanelShape); here they fall back to slide — a true vertical reveal has
// no clean analog as a single 2D wall edge.
function calculateLeafCoords(coords, progress, targetState, strength, animType, direction = 1, isDoubleDoor = false) {
  const [x1, y1, x2, y2] = coords;
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  const dx = x2 - x1, dy = y2 - y1;
  const effectiveType = (animType === "ascend" || animType === "descend") ? "slide" : animType;
  const t = targetState === 1 ? progress : 1 - progress;
  const isReversed = Number(direction) === 2 || Number(direction) === -1;

  // A slide door pins its anchor endpoint (touching whatever wall it's
  // connected to) and moves only the free endpoint, past the anchor into the
  // cavity. The free endpoint passes exactly through the anchor's position at
  // the transition's midpoint, which would momentarily collapse the segment to
  // zero length — never allow that: some vision modules crash outright on a
  // truly zero-length edge. `anchorEnd` says which endpoint must never move.
  function ensureNonDegenerate(seg, anchorEnd = "a") {
    const [sx1, sy1, sx2, sy2] = seg;
    const distSq = (sx2 - sx1) ** 2 + (sy2 - sy1) ** 2;
    if (distSq >= 1) return seg;
    const dirLenSq = dx * dx + dy * dy;
    const pushX = dirLenSq > 0 ? dx / Math.sqrt(dirLenSq) : 1;
    const pushY = dirLenSq > 0 ? dy / Math.sqrt(dirLenSq) : 0;
    if (anchorEnd === "b") return [sx2 - pushX, sy2 - pushY, sx2, sy2];
    return [sx1, sy1, sx1 + pushX, sy1 + pushY];
  }

  // windowA/windowB: which stretch of the closed doorway (0 = c[0..1] end,
  // 1 = c[2..3] end) each leaf segment shows, start to end. Bars are laid out
  // along the doorway, so this is what keeps them attached to the physical
  // door as it moves — including the part of a sliding door hidden in the wall.
  function finish(leafA, leafB, anchorA = "a", anchorB = "a", windowA = [0, 1], windowB = [0.5, 1]) {
    return {
      leafA: leafA ? ensureNonDegenerate(leafA, anchorA) : null,
      leafB: leafB ? ensureNonDegenerate(leafB, anchorB) : null,
      windowA,
      windowB
    };
  }

  if (!isDoubleDoor) {
    if (effectiveType === "swing") {
      const angle = (Math.PI / 2) * strength * t * (isReversed ? -1 : 1);
      const rx = x1 + dx * Math.cos(angle) - dy * Math.sin(angle);
      const ry = y1 + dx * Math.sin(angle) + dy * Math.cos(angle);
      return finish([x1, y1, rx, ry], null);
    }
    if (effectiveType === "swivel") {
      const angle = (Math.PI / 2) * strength * t * direction;
      const dx1 = x1 - mx, dy1 = y1 - my;
      const dx2 = x2 - mx, dy2 = y2 - my;
      return finish([
        mx + dx1 * Math.cos(angle) - dy1 * Math.sin(angle),
        my + dx1 * Math.sin(angle) + dy1 * Math.cos(angle),
        mx + dx2 * Math.cos(angle) - dy2 * Math.sin(angle),
        my + dx2 * Math.sin(angle) + dy2 * Math.cos(angle)
      ], null);
    }
    if (effectiveType === "slide") {
      // Pocket door: keep the anchor endpoint (the one touching whatever wall
      // this door is connected to) exactly fixed for the whole transition, and
      // only move the free endpoint — past the anchor, into the cavity. This
      // reaches the same final rest position as a pure rigid translation would,
      // but the anchor endpoint never separates from its neighboring wall
      // mid-transition, which a true translation does for the entire duration
      // and which produces a visible gap/triangle artifact in the vision
      // polygon against whatever wall it's connected to.
      //
      // The live animation is paced 1x — it reaches the anchor exactly when the
      // visible transition ends, matching the door graphic's own pace. Nothing
      // past the anchor is visually distinguishable (it's inside the wall
      // cavity), so going the rest of the way to the true rest position happens
      // as a single instantaneous step (extended=true) once the animation is
      // already finished, not as part of the paced motion.
      const reach = 1; // reach only the anchor — matches the door graphic's own pace exactly, one continuous phase, no snap
      const factor = t * strength * reach;
      const shown = Math.min(Math.max(factor, 0), 1); // doorway fraction slid out of view
      if (isReversed) {
        const freeX = x1 + factor * (x2 - x1);
        const freeY = y1 + factor * (y2 - y1);
        return finish([freeX, freeY, x2, y2], null, "b", "a", [0, 1 - shown]);
      }
      const freeX = x2 + factor * (x1 - x2);
      const freeY = y2 + factor * (y1 - y2);
      return finish([x1, y1, freeX, freeY], null, "a", "a", [shown, 1]);
    }
    return finish(coords, null);
  }

  // Double door
  if (effectiveType === "swing") {
    const baseAngle = (Math.PI / 2) * strength * t;
    const angleA = isReversed ? -baseAngle : baseAngle;
    const angleB = isReversed ? baseAngle : -baseAngle;
    const ax2 = x1 + (mx - x1) * Math.cos(angleA) - (my - y1) * Math.sin(angleA);
    const ay2 = y1 + (mx - x1) * Math.sin(angleA) + (my - y1) * Math.cos(angleA);
    const bx1 = x2 + (mx - x2) * Math.cos(angleB) - (my - y2) * Math.sin(angleB);
    const by1 = y2 + (mx - x2) * Math.sin(angleB) + (my - y2) * Math.cos(angleB);
    return finish([x1, y1, ax2, ay2], [bx1, by1, x2, y2], "a", "a", [0, 0.5], [0.5, 1]);
  }
  if (effectiveType === "swivel") {
    const angle = (Math.PI / 2) * strength * t * direction;
    const ax = (x1 + mx) / 2, ay = (y1 + my) / 2;
    const bx = (mx + x2) / 2, by = (my + y2) / 2;
    return finish(
      [
        ax + (x1 - ax) * Math.cos(angle) - (y1 - ay) * Math.sin(angle),
        ay + (x1 - ax) * Math.sin(angle) + (y1 - ay) * Math.cos(angle),
        ax + (mx - ax) * Math.cos(angle) - (my - ay) * Math.sin(angle),
        ay + (mx - ax) * Math.sin(angle) + (my - ay) * Math.cos(angle)
      ],
      [
        bx + (mx - bx) * Math.cos(-angle) - (my - by) * Math.sin(-angle),
        by + (mx - bx) * Math.sin(-angle) + (my - by) * Math.cos(-angle),
        bx + (x2 - bx) * Math.cos(-angle) - (y2 - by) * Math.sin(-angle),
        by + (x2 - bx) * Math.sin(-angle) + (y2 - by) * Math.cos(-angle)
      ],
      "a", "a", [0, 0.5], [0.5, 1]
    );
  }
  if (effectiveType === "slide") {
    // Each leaf pins its own outer endpoint (touching the wall on that side)
    // and only its inner endpoint moves — past that anchor, into the cavity —
    // for the same anti-gap-artifact reason as the single-leaf case above, and
    // the same 1x-live-pace / instant-final-extension split as above.
    const reach = 1; // reach only the anchor — matches the door graphic's own pace exactly, one continuous phase, no snap
    const factor = t * strength * reach;
    const shown = Math.min(Math.max(factor, 0), 1) * 0.5; // doorway fraction each leaf slid out of view
    const freeAx = mx + factor * (x1 - mx), freeAy = my + factor * (y1 - my);
    const freeBx = mx + factor * (x2 - mx), freeBy = my + factor * (y2 - my);
    return finish(
      [x1, y1, freeAx, freeAy],
      [freeBx, freeBy, x2, y2],
      "a", "b", [shown, 0.5], [0.5, 1 - shown]
    );
  }
  return finish(coords, coords, "a", "a", [0, 1], [0, 1]);
}

// calculateLeafCoords() as a list of leaves: [{ segment, window }].
function doorLeaves(coords, progress, targetState, { strength, direction, animType, isDoubleDoor }) {
  const { leafA, leafB, windowA, windowB } =
    calculateLeafCoords(coords, progress, targetState, strength, animType, direction, isDoubleDoor);
  const leaves = [{ segment: leafA, window: windowA }];
  if (isDoubleDoor && leafB) leaves.push({ segment: leafB, window: windowB });
  return leaves;
}

// ---------------------------------------------------------------------------
// Bars
// ---------------------------------------------------------------------------

// Deterministic 0..1 generator keyed by a string (FNV-1a hash -> mulberry32),
// so every client derives the same layout from the door's id with nothing
// written to the database.
function seededRandom(key) {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  let a = h >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Bars as [start, end] fractions of the doorway. `count` bars with a gap
// between each pair, bars at both ends so the door still meets its walls.
//
// Foundry's soft shadows blur every sight-blocking edge, which sets two hard
// limits: a bar Edge shorter than minBarPx() casts no visible shadow, and a
// gap narrower than 2*spread + 1px blurs shut. Between them, `ratio` (the Bar
// Width slider, 0.05..0.95) runs linearly from the thinnest visible bar to
// the widest bar that still leaves every gap open, so the whole slider always
// does something whatever the bar count or door size. (Trying to compensate
// for the blur instead squeezed most of the slider onto the floor.) A doorway
// too short for `count` gets as many bars as fit.
//
// Randomness: after the minimums, each group (bars, gaps) is shared out by
// log-uniform weights — 0 = all equal, 1 = each piece 1/12 to 12x even. The
// sequence depends only on door id, count and seed, so the sliders morph one
// layout smoothly; changing the seed deals a new one. Fewer than 2 bars =
// solid (no bars).
const RANDOMNESS_SPREAD = 2.5; // ln(12)
const MAX_SHADOW_SPREAD = 5;   // barLayout's spreadPx is capped here (callers pass 0 since 1.31)

// Shortest bar Edge that still casts a visible shadow. Tuned by eye: ~2px
// bars vanished, 6px was too thick to thin down to. One number to adjust.
const MIN_VISIBLE_BAR_PX = 3;
function minBarPx(spread) {
  return Math.max(MIN_VISIBLE_BAR_PX, spread);
}

function barLayout(doorId, count, ratio, randomness, seed, lengthPx, spreadPx) {
  if (count < 2 || lengthPx <= 0) return [];
  const spread = Math.min(Math.max(spreadPx, 0), MAX_SHADOW_SPREAD);
  const minGapPx = 2 * spread + 1;
  const minBar = minBarPx(spread);
  const fit = Math.floor((lengthPx + minGapPx) / (minBar + minGapPx));
  const bars = Math.min(count, fit);
  if (bars < 2) return [];
  const gaps = bars - 1;

  const maxBar = (lengthPx - gaps * minGapPx) / bars;       // widest that keeps every gap open
  const t = Math.min(Math.max((ratio - 0.05) / 0.9, 0), 1);  // slider position, 0..1
  const barTotalPx = bars * (minBar + t * Math.max(maxBar - minBar, 0));
  const gapTotalPx = lengthPx - barTotalPx;

  const random = seededRandom(seed ? `${doorId}:${count}:${seed}` : `${doorId}:${count}`);
  const weights = Array.from({ length: bars + gaps }, () => Math.exp(randomness * RANDOMNESS_SPREAD * (2 * random() - 1)));
  const share = (totalPx, n, minPx, ws) => {
    const spare = totalPx - n * minPx;
    const sum = ws.reduce((a, w) => a + w, 0);
    return ws.map(w => (minPx + spare * (w / sum)) / lengthPx);
  };
  const barLens = share(barTotalPx, bars, minBar, weights.filter((_, i) => i % 2 === 0));
  const gapLens = share(gapTotalPx, gaps, minGapPx, weights.filter((_, i) => i % 2 === 1));

  const layout = [];
  let pos = 0;
  barLens.forEach((len, i) => {
    layout.push([pos, pos + len]);
    pos += len + (gapLens[i] ?? 0);
  });
  layout[layout.length - 1][1] = 1; // absorb float drift so the last bar meets the wall
  return layout;
}

// A door's bar layout from its flags and its length. (Until 1.31 a world
// Soft Shadow Spread setting widened the narrowest gap; now the Bar Width
// slider reaches down to 1px gaps and the GM judges by eye, Loop helps.)
function doorBarLayout(doorDoc) {
  const { bars, barRatio, barRandomness, barSeed } = doorFlags(doorDoc);
  const type = doorAnimation(doorDoc).animType;
  if (bars < 2 || type === LOUVRES || type === BLAST || type === SCIFI || type === AIRLOCK) return []; // louvres use Bars as their slat count
  return barLayout(doorDoc.id, bars, barRatio, barRandomness, barSeed, segmentLength(doorDoc.c), 0);
}


// ---------------------------------------------------------------------------
// Panel shape
// ---------------------------------------------------------------------------

// Ascend/descend doors rise or sink out of view. A vertical move has no clean
// 2D edge equivalent (Wall Profile only answers "is this token's eye height
// inside the wall", so a rising gate would snap open per token), and thinning
// strips stalls at the minimum bar width. Instead these doors REVEAL: the
// sight-blocking moves off the doorway onto a boundary around it that grows
// into both rooms, so someone looking through sees the area beyond the door
// uncover in an expanding arc — guards at the door first, the throne last.
//
// The boundary is every point within `radius` of the door segment: on each
// side, a line parallel to the door joined to the door line by quarter circles
// at both ends. It meets the door line beyond the door's ends, so any sight
// line through the doorway must cross it, whatever the surrounding walls do.
// It only counts for viewers on the OTHER side of the door (see
// revealEdgeInclusion), so it never hides anyone's own room.
//
// Movement stays blocked on the doorway until the door is fully open. Barred
// doors skip the reveal (their far side is already partly visible, so a
// shrinking view would be a step backwards): the bars stay until fully open.
const REVEAL_ARC_STEPS = 8; // segments per quarter circle
const MIN_REVEAL_PX = 8;    // below this arc segments drop under 1px (skipped), leaving holes; stay solid

function isRevealDoor(animType) {
  return animType === "ascend" || animType === "descend";
}

function revealRadiusPx(doorDoc) {
  const d = canvas.dimensions;
  const perUnit = d?.distancePixels ?? (d ? d.size / d.distance : 0);
  return doorFlags(doorDoc).revealDistance * perUnit;
}

// Flat reveal (Ascend, Descend, Garage): a straight blocker parallel to the
// door, `depth` out on each side, that moves away from the doorway as the
// door opens. Its sides run from the door's own ends out to the far line,
// widening a little as they go (a funnel), so every sight line through the
// doorway has to cross it, and nothing of it reaches past the door along the
// wall (where it would show through windows and gaps). [{ segment, tag }]
const REVEAL_FUNNEL = 0.5; // the far line is this much wider, each side, per px of depth
// Over the last part of the movement the funnel opens out (its sides swing
// toward the wall line, the far line runs away), so when the door finishes
// and the boundary goes, nothing pops into view at its edges.
const REVEAL_END_FROM = 0.8;
const REVEAL_END_ANGLE = Math.PI / 2 - 0.02;   // the sides' angle from straight ahead, fully opened out

// 0 until REVEAL_END_FROM, then easing up to 1 as the door finishes.
function revealEndBlend(openness) {
  const t = Math.min(Math.max((openness - REVEAL_END_FROM) / (1 - REVEAL_END_FROM), 0), 1);
  return t * t * (3 - 2 * t);
}

// The funnel's slope (sideways per forward) and depth stretch for `end` (0..1).
// The placed edges keep this narrow funnel (1.44.4 opened it out from the
// start and it showed in gaps along the wall whenever a sweep wasn't clipped
// per viewer). A viewer's own sweep drops the sides instead and stretches the
// far line across their view (revealIdentifyEdges, 1.44.5).
function revealOpening(end) {
  const a0 = Math.atan(REVEAL_FUNNEL);
  // Near the end the far line is pushed off past any view (it runs almost
  // the door's whole width out to the sides by then, so where the view
  // through the opening met it, it showed as a line across the map).
  return { slope: Math.tan(a0 + (REVEAL_END_ANGLE - a0) * end), stretch: 1 + 10 * end + 400 * end ** 8 };
}

// How far each funnel side may lean out: { [side]: { a, b } }, radians from
// straight ahead (side ±1 as in revealFlat; a, b the door's two ends). A
// sight-blocking wall that meets the door's end and runs off to that side caps
// it just short of the wall; no such wall, no cap (the wall carries on
// straight, or turns away). `walls`: every sight-blocking wall's segment, for
// cutting a side where it runs into one. Cached per door; any wall change
// (a door opening or closing included) clears it.
const REVEAL_WALL_SNAP_PX = 3;       // a wall this close to the door's end meets it
const REVEAL_WALL_MARGIN = 0.03;     // radians the funnel side stays inside the wall
const REVEAL_MAX_LEAN_IN = 1.2;      // radians a side may lean back over the doorway, at most
const revealLimitCache = new Map();

function revealLimits(doorDoc, coords) {
  const key = `${doorDoc.id}:${coords.join(",")}`;
  if (revealLimitCache.has(key)) return revealLimitCache.get(key);
  const [x1, y1, x2, y2] = coords;
  const L = Math.hypot(x2 - x1, y2 - y1);
  const limits = { 1: { a: null, b: null }, [-1]: { a: null, b: null }, walls: [] };
  if (L > 0) {
    const ux = (x2 - x1) / L, uy = (y2 - y1) / L;
    const ends = { a: { x: x1, y: y1, ox: -ux, oy: -uy }, b: { x: x2, y: y2, ox: ux, oy: uy } };
    const OPEN = globalThis.CONST?.WALL_DOOR_STATES?.OPEN ?? 1;
    for (const wall of globalThis.canvas?.walls?.placeables ?? []) {
      const doc = wall?.document;
      if (!doc || doc.id === doorDoc.id || !(Number(doc.sight) > 0)) continue;
      if (doc.door && doc.ds === OPEN) continue;
      const [wx1, wy1, wx2, wy2] = doc.c ?? [];
      if (![wx1, wy1, wx2, wy2].every(Number.isFinite)) continue;
      limits.walls.push([wx1, wy1, wx2, wy2]);
      for (const [name, e] of Object.entries(ends)) {
        let px, py;
        if (Math.hypot(wx1 - e.x, wy1 - e.y) <= REVEAL_WALL_SNAP_PX) { px = wx2; py = wy2; }
        else if (Math.hypot(wx2 - e.x, wy2 - e.y) <= REVEAL_WALL_SNAP_PX) { px = wx1; py = wy1; }
        else continue;
        const len = Math.hypot(px - e.x, py - e.y);
        if (len <= REVEAL_WALL_SNAP_PX) continue;
        const wx = (px - e.x) / len, wy = (py - e.y) / len;
        for (const side of [1, -1]) {
          const ahead = wx * (-uy * side) + wy * (ux * side);
          if (ahead <= 0) continue; // runs off to the other side: no cap here
          const lean = Math.atan2(wx * e.ox + wy * e.oy, ahead) - REVEAL_WALL_MARGIN;
          limits[side][name] = Math.min(limits[side][name] ?? Infinity, lean);
        }
      }
    }
  }
  revealLimitCache.set(key, limits);
  return limits;
}

for (const hook of ["createWall", "updateWall", "deleteWall", "canvasReady"]) Hooks.on(hook, () => revealLimitCache.clear());

// The funnel's side at each end leans out at most this far: `limits` (from
// revealLimits) caps it per side and end so it never passes a wall that meets
// the door there. Without that, where the wall bends at the door's end (a
// door on a convex corner), the opened-out side ran along the door's own line
// into the viewer's room: a long blocker beside the wall that then popped off.
// Where the segment from `from` (a door end) to `to` first crosses one of
// `walls` ([x1, y1, x2, y2], the door's own end excluded), or null.
// The parts of a segment not behind a wall as seen from `from`: [[ax, ay,
// bx, by]]. Exact: per wall, the stretch of the segment in that wall's
// shadow (found between the points where the segment meets the lines to the
// wall's ends and the wall's own line) is cut out. Walls whose box misses the
// triangle from `from` to the segment are skipped.
function visibleParts(from, seg, walls) {
  const [ox, oy] = from, [ax, ay, bx, by] = seg;
  const minX = Math.min(ox, ax, bx), maxX = Math.max(ox, ax, bx), minY = Math.min(oy, ay, by), maxY = Math.max(oy, ay, by);
  const at = t => [ax + (bx - ax) * t, ay + (by - ay) * t];
  // Where the segment meets the line through p and q (t on the segment), or null.
  const meet = (px, py, qx, qy) => {
    const rx = bx - ax, ry = by - ay, sx = qx - px, sy = qy - py;
    const den = rx * sy - ry * sx;
    if (Math.abs(den) < 1e-12) return null;
    const t = ((px - ax) * sy - (py - ay) * sx) / den;
    return t > 0 && t < 1 ? t : null;
  };
  let blocked = [];
  for (const w of walls) {
    const [x1, y1, x2, y2] = w;
    if (Math.max(x1, x2) < minX || Math.min(x1, x2) > maxX || Math.max(y1, y2) < minY || Math.min(y1, y2) > maxY) continue;
    const cuts = [0, 1, meet(ox, oy, x1, y1), meet(ox, oy, x2, y2), meet(x1, y1, x2, y2)].filter(t => t !== null).sort((p, q) => p - q);
    for (let k = 1; k < cuts.length; k++) {
      const t0 = cuts[k - 1], t1 = cuts[k];
      if (t1 - t0 < 1e-9) continue;
      const [mx, my] = at((t0 + t1) / 2);
      if (clipAtWall([ox, oy], [mx, my], [w])) blocked.push([t0, t1]);
    }
  }
  if (!blocked.length) return [seg];
  blocked.sort((p, q) => p[0] - q[0]);
  const out = [];
  let t = 0;
  for (const [t0, t1] of blocked) {
    if (t0 > t + 1e-9) { const [px, py] = at(t), [qx, qy] = at(t0); out.push([px, py, qx, qy]); }
    t = Math.max(t, t1);
  }
  if (t < 1 - 1e-9) { const [px, py] = at(t); out.push([px, py, bx, by]); }
  return out;
}

function clipAtWall(from, to, walls) {
  const [px, py] = from, rx = to[0] - px, ry = to[1] - py;
  let best = 1;
  for (const [x1, y1, x2, y2] of walls) {
    const sx = x2 - x1, sy = y2 - y1;
    const den = rx * sy - ry * sx;
    if (Math.abs(den) < 1e-9) continue;
    const t = ((x1 - px) * sy - (y1 - py) * sx) / den;
    const u = ((x1 - px) * ry - (y1 - py) * rx) / den;
    if (u < 0 || u > 1 || t <= 0 || t >= best) continue;
    if (Math.hypot(rx * t, ry * t) <= REVEAL_WALL_SNAP_PX) continue; // the wall it starts on
    best = t;
  }
  return best < 1 ? [px + rx * best, py + ry * best] : null;
}

// Sight-blocking walls (not the door, not open doors) near a door, within
// its Blast Radius plus a square, and the doorway's middle: for keeping its
// fragments in their own room. Cached per door and radius; any wall change
// clears it, as revealLimits does.
const fragmentWallCache = new Map();
for (const hook of ["createWall", "updateWall", "deleteWall", "canvasReady"]) Hooks.on(hook, () => fragmentWallCache.clear());
function fragmentWalls(doorDoc) {
  const [x1, y1, x2, y2] = doorDoc.c ?? [];
  if (![x1, y1, x2, y2].every(Number.isFinite)) return null;
  const reach = blastRadiusPx(doorDoc) + Math.hypot(x2 - x1, y2 - y1) / 2 + (canvas.dimensions?.size ?? 100);
  const key = `${doorDoc.id}:${doorDoc.c.join(",")}:${Math.round(reach)}`;
  if (fragmentWallCache.has(key)) return fragmentWallCache.get(key);
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
  const walls = revealLimits(doorDoc, doorDoc.c).walls.filter(([ax, ay, bx, by]) =>
    distanceToSegment({ x: mx, y: my }, [ax, ay, bx, by]) <= reach);
  const out = walls.length ? { mx, my, walls } : null;
  fragmentWallCache.set(key, out);
  return out;
}

function beyondWall({ mx, my, walls }, [ax, ay, bx, by]) {
  return !!clipAtWall([mx, my], [(ax + bx) / 2, (ay + by) / 2], walls);
}

// The part of a Closed Ring edge in the door's own room (1.47.34): a ring
// edge crossing a nearby wall is cut where it meets the wall, so the ring
// runs up to the wall and the wall closes the rest. Before, the whole edge
// was dropped when its middle lay past the wall (as fragments are), and the
// ring had a hole there (Jarminator's zigzag walls, 2026-11-29). An end past
// a wall = a wall between it and the doorway's middle. Both ends past: none.
function ringPartInRoom({ mx, my, walls }, seg) {
  const [ax, ay, bx, by] = seg;
  const past = (x, y) => !!clipAtWall([mx, my], [x, y], walls);
  const aPast = past(ax, ay), bPast = past(bx, by);
  if (!aPast && !bPast) return seg;
  if (aPast && bPast) return null;
  if (!aPast) { const hit = clipAtWall([ax, ay], [bx, by], walls); return hit ? [ax, ay, hit[0], hit[1]] : seg; }
  const hit = clipAtWall([bx, by], [ax, ay], walls);
  return hit ? [hit[0], hit[1], bx, by] : seg;
}

function revealSlope(angle, limit) {
  return Math.tan(Math.max(Math.min(angle, limit ?? Infinity), -REVEAL_MAX_LEAN_IN));
}

function revealFlat(coords, depth, end = 0, limits = null) {
  const [x1, y1, x2, y2] = coords;
  const L = Math.hypot(x2 - x1, y2 - y1);
  if (L <= 0 || depth < MIN_REVEAL_PX || end >= 1) return [];
  const { slope, stretch } = revealOpening(end);
  const angle = Math.atan(slope);
  const d = depth * stretch;
  const ux = (x2 - x1) / L, uy = (y2 - y1) / L;
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
  const out = [];
  for (const side of [1, -1]) {
    const nx = -uy * side, ny = ux * side;
    const tag = { ax: x1, ay: y1, bx: x2, by: y2, side };
    // role: "side" (a funnel side) or "far" (the far line), for a viewer's own sweep.
    const sideTag = { ...tag, role: "side" }, farTag = { ...tag, role: "far" };
    const a = [x1, y1], b = [x2, y2];
    const halfA = L / 2 + d * revealSlope(angle, limits?.[side]?.a);
    const halfB = L / 2 + d * revealSlope(angle, limits?.[side]?.b);
    const a2 = [mx - ux * halfA + nx * d, my - uy * halfA + ny * d];
    const b2 = [mx + ux * halfB + nx * d, my + uy * halfB + ny * d];
    // A side that runs into a wall stops there: past it, it would show in
    // whatever room lies beyond that wall (where it ends, the funnel's own
    // far line is behind walls too).
    const walls = limits?.walls;
    if (walls?.length) {
      const endA = clipAtWall(a, a2, walls) ?? a2, endB = clipAtWall(b, b2, walls) ?? b2;
      // The far line stops at walls too, out from its middle.
      const fm = [mx + nx * d, my + ny * d];
      const farA = clipAtWall(fm, a2, walls) ?? a2, farB = clipAtWall(fm, b2, walls) ?? b2;
      out.push({ segment: [...a, ...endA], tag: sideTag }, { segment: [...farA, ...farB], tag: farTag }, { segment: [...endB, ...b], tag: sideTag });
      continue;
    }
    out.push({ segment: [...a, ...a2], tag: sideTag }, { segment: [...a2, ...b2], tag: farTag }, { segment: [...b2, ...b], tag: sideTag });
  }
  return out;
}

// Iris: the circle of view, kept inside the same funnel. While the circle is
// narrower than the doorway its ends land on the sliding halves; once wider,
// the funnel's sides run from the door's ends out to where they meet it, so
// the view never spreads along the wall (through side windows, into other
// rooms). Opens out at the end like revealFlat.
function revealIris(coords, radius, end = 0, limits = null) {
  const [x1, y1, x2, y2] = coords;
  const L = Math.hypot(x2 - x1, y2 - y1);
  if (L <= 0 || radius < MIN_REVEAL_PX || end >= 1) return [];
  const opening = revealOpening(end);
  const stretch = opening.stretch;
  // One lean for both ends and sides (the circle is symmetric): the tightest wall.
  const tightest = limits ? Math.min(...[1, -1].flatMap(s => [limits[s]?.a ?? Infinity, limits[s]?.b ?? Infinity])) : Infinity;
  const slope = Math.max(revealSlope(Math.atan(opening.slope), tightest), 0);
  const r = radius * stretch;
  const ux = (x2 - x1) / L, uy = (y2 - y1) / L;
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
  const h = L / 2;
  // Where a funnel side (from a door end, leaning out by `slope`) meets the circle.
  let a1 = Math.PI;
  if (r > h) {
    const c = slope / Math.hypot(1, slope);              // -u·d for the side's unit direction d
    const t = -h * c + Math.sqrt(h * h * c * c - h * h + r * r);
    const along = -h - c * t, out = t / Math.hypot(1, slope);
    a1 = Math.atan2(out, along);
  }
  const steps = REVEAL_ARC_STEPS * 2;
  const segs = [];
  for (const side of [1, -1]) {
    const nx = -uy * side, ny = ux * side;
    const tag = { ax: x1, ay: y1, bx: x2, by: y2, side };
    const at = a => [mx + ux * r * Math.cos(a) + nx * r * Math.sin(a), my + uy * r * Math.cos(a) + ny * r * Math.sin(a)];
    const points = [];
    if (r > h) points.push([x1, y1]);
    for (let k = 0; k <= steps; k++) points.push(at(a1 - (2 * a1 - Math.PI) * (k / steps)));
    if (r > h) points.push([x2, y2]);
    // Merge near-duplicate points (the funnel side is a sliver just as the circle clears the doorway).
    const kept = [points[0]];
    for (let i = 1; i < points.length; i++) {
      const p = points[i], q = kept[kept.length - 1];
      if (Math.hypot(p[0] - q[0], p[1] - q[1]) >= 1) kept.push(p);
      else if (i === points.length - 1) kept[kept.length - 1] = p;
    }
    // Stop at walls (1.47.2; 1.47.3 cuts instead of moving points): the
    // circle as seen from the doorway's middle, a side as seen from its door
    // end. Whatever part of a segment lies behind a wall is dropped (the wall
    // is the boundary there); moving its ends onto the wall instead dragged
    // the segment across open floor beside the wall's end, which popped as
    // the circle grew (Jarminator, 2026-11-08).
    // The two funnel sides carry role "side": a viewer's own sweep drops them
    // (the wedge through the doorway bounds it), as for the flat reveal.
    // Only walls near this side's reveal (1.47.3: all of the scene's walls
    // were tried per segment, every frame: slow on big maps).
    const xs = kept.map(p => p[0]).concat(mx), ys = kept.map(p => p[1]).concat(my);
    const bx0 = Math.min(...xs), bx1 = Math.max(...xs), by0 = Math.min(...ys), by1 = Math.max(...ys);
    const walls = (limits?.walls ?? []).filter(([x1, y1, x2, y2]) =>
      Math.max(x1, x2) >= bx0 && Math.min(x1, x2) <= bx1 && Math.max(y1, y2) >= by0 && Math.min(y1, y2) <= by1);
    const sideTag = { ...tag, role: "side" };
    const last = kept.length - 1;
    for (let i = 1; i <= last; i++) {
      const [ax, ay] = kept[i - 1], [bx, by] = kept[i];
      if (Math.hypot(bx - ax, by - ay) < 1) continue;
      const isSide = r > h && (i === 1 || i === last);
      const from = isSide ? (i === 1 ? kept[0] : kept[last]) : [mx, my];
      for (const part of visibleParts(from, [ax, ay, bx, by], walls)) {
        if (Math.hypot(part[2] - part[0], part[3] - part[1]) >= 1) segs.push({ segment: part, tag: isSide ? sideTag : tag });
      }
    }
  }
  return segs;
}

// Clip a segment to the half-plane left (sign +1) or right (-1) of the line
// o->p. Returns null when nothing is left.
function clipHalfPlane(seg, ox, oy, px, py, sign) {
  const side = (x, y) => sign * ((px - ox) * (y - oy) - (py - oy) * (x - ox));
  let [ax, ay, bx, by] = seg;
  const sa = side(ax, ay), sb = side(bx, by);
  if (sa < 0 && sb < 0) return null;
  if (sa >= 0 && sb >= 0) return seg;
  const t = sa / (sa - sb), cx = ax + (bx - ax) * t, cy = ay + (by - ay) * t;
  return sa < 0 ? [cx, cy, bx, by] : [ax, ay, cx, cy];
}

// libWrapper WRAPPER on ClockwiseSweepPolygon#_identifyEdges: a reveal
// funnel only matters for what is seen through its own doorway. Clipped to
// the viewer's wedge through that doorway, it no longer cuts views through
// other openings (lines showing across the map while a door rises or sinks).
// Wall Murals draws a door's sight (1.47.20 for picture bars, 1.47.27 for
// every piece): a sight sweep leaves out all of a door's pieces, and its shut
// wall's own edge, while Murals says its eye shadow draws that door for this
// sweep's viewer (api.coversDoorSight(wallId, viewer), asked live once per
// door per sweep, never kept). The eye shadow only darkens, so nothing is
// seen that the door would hide from that eye. Without Murals, or with its
// answer false, the door blocks in the flat view (as solid, since such a door
// is never glass there: isGlassDoor).
function dropMuralSightPieces(sweep, edges) {
  if ((sweep.config?.type ?? "sight") !== "sight") return;
  const covers = wallMuralsCompat.doorSightCover();
  if (!covers) return;
  const viewer = sweep.config?.source?.object ?? sweep.origin?.object ?? null;
  const asked = new Map();
  const ask = wallId => {
    if (!asked.has(wallId)) {
      const doc = canvas.walls?.get?.(wallId)?.document;
      // Only types whose pieces Murals can draw (doorPieces maps their u): on
      // Slow Doors' own types (Iris, Curtains…) it casts nothing, so their
      // pieces always stay, whatever it answers.
      asked.set(wallId, !!doc && wallMuralsCompat.hasMural(doc)
        && MURAL_MAPPED_TYPES.includes(doorAnimation(doc).animType) && covers(wallId, viewer));
    }
    return asked.get(wallId);
  };
  for (const e of [...edges]) {
    let wallId = pieceDoorById.get(e?.id);
    if (!wallId && !String(e?.id ?? "").startsWith(SYNTHETIC_EDGE_PREFIX)) {
      const doc = edgeWallDoc(e);   // the shut door's own wall
      if (doc?.door && managesDoc(doc)) wallId = doc.id;
    }
    if (wallId && ask(wallId)) edges.delete(e);
  }
}

function revealIdentifyEdges(wrapped, ...args) {
  const result = wrapped(...args);
  const o = this.origin, edges = this.edges;
  if (!o || !(edges instanceof Set)) return result;
  if (muralsActive()) dropMuralSightPieces(this, edges);   // Murals draws the door's sight (1.47.27)
  const managed = wallProfile.heightsApply();   // shut door walls are seen under (1.47.9)
  if (!revealTagById.size && !pieceBoundsById.size && !managed) return result;
  let span;   // this sweep's Wall Profile span, looked up once if needed
  let changed = false;   // edges moved or clipped: their crossings are redone below
  let eyeOnce, groundOnce;
  for (const e of [...edges]) {
    // The wall above an open doorway, for an eye above the doorway's top (it's
    // only here when it blocks this eye, Wall Profile's rule): looking down
    // through the opening, the floor beyond shows out to where that line of
    // sight meets it. The lintel moves there: its line pushed away from the
    // viewer by (eye - floor) / (eye - doorway top), the door's own reveal
    // trick (1.44.10). Before, the whole doorway went dark.
    const pb = e?.[PIECE_BOUNDS] ?? (pieceBoundsById.size ? pieceBoundsById.get(e?.id) : undefined);
    // Under a raised wall (1.47.1): when the wall's bottom is above the
    // ground and the eye is within the wall, everything standing in the
    // doorway's line (lintels, a shut or sliding leaf) is seen under like the
    // wall itself, by Wall Profile's eye and its rule for walls:
    // pushed by (eye - ground) / (eye - Wall Bottom). Before, those pieces
    // blocked right at the door's line, flashing a wall where the rest of it
    // is seen under, as a door started to open or finished closing.
    // 1.47.8: one see-under rule for every piece and lintel, on the ground
    // Wall Profile uses (groundElevation): an eye within a piece's
    // band, above the ground, sees under it to where its line of sight under
    // the piece's bottom meets the ground: the edge is pushed away by
    // (eye - ground) / (eye - bottom). The bottom is what's open beneath it:
    //  - the wall above the doorway: its own bottom (Door Top): looking down
    //    through the opening. Before, its floor was Door Bottom, so the
    //    doorway's floor showed far less than Wall Profile's strips around it (a dark
    //    wedge between Door Bottom's and the ground's lines of sight);
    //  - pieces standing in the door's line: the wall's bottom (the wall
    //    below the doorway fills in under them), as 1.47.1;
    //  - the wall below a raised doorway: its own bottom (the wall's);
    //  - pieces out of the line (a swung leaf, fragments): their own bottom.
    //    Before, they blocked right where they stood, with no seeing under.
    // A Slow Doors door's own wall, shut (1.47.9, agreed with Wall Profile):
    // seen under by its Wall Bottom like its pieces, so the closed door
    // matches the end of its swing (Wall Profile leaves see-under on these
    // walls to us: api.managesWall). While the
    // door moves or stands open its real edge doesn't block sight, so it
    // isn't here; its pieces and lintels are.
    // 1.47.10: found by its Wall (any of the wall's own edges, not ours),
    // not by matching the edge's id to the Wall's, which missed it in
    // Foundry (Wall Profile's trace: never pushed at rest).
    const wdoc = !pb && managed ? edgeWallDoc(e) : null;
    if (wdoc?.door && e.a && e.b && !String(e.id ?? "").startsWith("slow-doors-") && managesDoc(wdoc)) {
      if (passesThreshold(e, this)) continue;
      // Only the wall's own bottom and top (1.47.16: not doorBand, which reads
      // every door flag, for every shut door in every sweep).
      const wb = wallProfile.getWallBounds(wdoc);
      const band = { wallBottom: Number(wb.bottom), wallTop: Number(wb.top) };
      if (eyeOnce === undefined) {
        span ??= wallProfile.sourceSpan(this);
        eyeOnce = sweepEye(span); groundOnce = groundElevation(this);
      }
      const eye = eyeOnce, ground = groundOnce, bottom = band.wallBottom;
      const k = Number.isFinite(eye) && Number.isFinite(bottom) && bottom > ground && eye > bottom
        && !(Number.isFinite(band.wallTop) && eye > band.wallTop) ? (eye - ground) / (eye - bottom) : null;
      const moved = k ? pushEdge(edges, e, o, k) : null;
      debugShutPush(wdoc, e, { eye, ground, bottom, top: band.wallTop, k, pushed: !!moved });
      if (moved) {
        changed = true;
        // Pushed right out of the sweep's box: nothing of it to see.
        const b = this.config?.boundingBox ?? this.bounds;
        if (b && Number.isFinite(b.width) && !segmentMeetsRect(moved, b)) edges.delete(moved);
      }
      continue;
    }
    if (pb && e?.a && e?.b) {
      if (passesThreshold(e, this)) continue;
      const f = pb.frame;
      const inLine = !pb.lintel && onDoorLine(f, e);
      // In the door's line: the wall's bottom (it stands in the doorway), or
      // its own once it has risen off the floor (a rising door's bars, 1.47.23).
      const bottom = pb.lintel || !inLine ? pb.bottom : (pb.risen ? Math.max(Number(f?.wallBottom ?? -Infinity), pb.bottom) : f?.wallBottom);
      if (eyeOnce === undefined) {   // once per sweep: every piece edge asks
        span ??= wallProfile.heightsApply() ? wallProfile.sourceSpan(this) : null;
        eyeOnce = sweepEye(span); groundOnce = groundElevation(this);
      }
      const eye = eyeOnce, ground = groundOnce;
      // A roof on your side of the wall is in front of the doorway: nothing
      // to look down through (rule 4), so what's in the doorway blocks there.
      const k = Number.isFinite(eye) && Number.isFinite(bottom) && bottom > ground && eye > bottom
        && !(Number.isFinite(f?.wallTop) && eye > f.wallTop) && !onRoofSide(f?.roof, o)
        ? (eye - ground) / (eye - bottom) : null;
      if (k && pushEdge(edges, e, o, k, inLine ? f : null)) changed = true;
      continue;
    }
    const tag = e?.[REVEAL_TAG] ?? revealTagById.get(e?.id);
    if (!tag || !e.a || !e.b) continue;
    // Wedge from the viewer through the doorway's two ends.
    const sB = Math.sign((tag.ax - o.x) * (tag.by - o.y) - (tag.ay - o.y) * (tag.bx - o.x)); // B left of o->A?
    if (!sB) { edges.delete(e); changed = true; continue; }
    // A flat reveal's funnel sides aren't needed in a viewer's own sweep (the
    // wedge bounds it) and could cut across a slanted view: dropped. Its far
    // line runs right across the wedge instead (1.44.5).
    if (tag.role === "side") { edges.delete(e); changed = true; continue; }
    let seg = [e.a.x, e.a.y, e.b.x, e.b.y];
    if (tag.role === "far") {
      const len = Math.hypot(seg[2] - seg[0], seg[3] - seg[1]) || 1;
      const ex = (seg[2] - seg[0]) / len * REVEAL_FAR_REACH, ey = (seg[3] - seg[1]) / len * REVEAL_FAR_REACH;
      seg = [seg[0] - ex, seg[1] - ey, seg[2] + ex, seg[3] + ey];
    }
    seg = clipHalfPlane(seg, o.x, o.y, tag.ax, tag.ay, sB);
    if (seg) seg = clipHalfPlane(seg, o.x, o.y, tag.bx, tag.by, -sB);
    if (!seg || Math.hypot(seg[2] - seg[0], seg[3] - seg[1]) < 1) { edges.delete(e); changed = true; continue; }
    if (seg[0] === e.a.x && seg[1] === e.a.y && seg[2] === e.b.x && seg[3] === e.b.y) continue;
    try {
      const clipped = new e.constructor(new PIXI.Point(seg[0], seg[1]), new PIXI.Point(seg[2], seg[3]), {
        id: e.id, type: e.type, object: e.object, direction: e.direction, threshold: e.threshold,
        light: e.light, sight: e.sight, sound: e.sound, move: e.move
      });
      edges.delete(e); edges.add(clipped);
      changed = true;
    } catch { /* keep the unclipped copy */ }
  }
  // Moved, clipped or dropped edges: redo this sweep's crossings, or the
  // polygon is built from crossings of edges that aren't where it thinks.
  if (changed) {
    try {
      const EdgeClass = [...edges][0]?.constructor;
      EdgeClass?.identifyEdgeIntersections?.(edges, this.level?.id);
    } catch (err) { log(`crossings not redone: ${err?.message ?? err}`); }
  }
  return result;
}

// The eye a sweep looks from, for seeing under and looking down (1.47.2,
// 1.47.3): the top of the sweep's span (a token's eye, as Wall Profile
// uses). Before, the bottom (the token's elevation) was used: a door's pieces
// were seen under a little further than the wall around them, so the view
// popped as the door started to open or finished closing.
function sweepEye(span) {
  if (!span) return null;
  return Number.isFinite(span.t) ? span.t : Number.isFinite(span.b) ? span.b : null;
}

// The ground for a sweep (1.47.18, Wall Profile's rule, shared by both
// modules): the base of the level the sweep belongs to (a token on another
// level than the one viewed is swept on its own), else the viewed level's,
// else 0. Base, else bottom. With Wall Profile running, its own answer
// (api.floorAt({ poly }), 1.47.30), so the edges meet its strips.
function groundElevation(poly) {
  const floor = wallProfile.floorAt(poly);
  if (floor !== null) return floor;
  for (const lvl of [poly?.level, canvas?.level]) {
    const el = lvl?.elevation;
    const b = Number(el?.base ?? el?.bottom);
    if (el && Number.isFinite(b)) return b;
  }
  return 0;
}

// Does this edge let this sweep's viewer through by its threshold (a
// Proximity / Reverse Proximity sense, core's edge.applyThreshold)? Then
// it isn't there for them: no seeing under or looking down to work out
// (1.47.18, as Wall Profile does). Edges with no threshold for the sense: false.
function passesThreshold(e, poly) {
  const type = poly?.config?.type ?? "sight";
  if (!e?.threshold?.[type] || typeof e.applyThreshold !== "function") return false;
  if (!(Number(e[type]) >= (CONST.EDGE_SENSE_TYPES?.PROXIMITY ?? 30))) return false;
  try { return !!e.applyThreshold(type, poly.origin, poly.config?.externalRadius ?? 0); } catch { return false; }
}

// An edge standing in the doorway's line (its middle within DOOR_LINE_TOL).
function onDoorLine(frame, e) {
  if (!frame || !e?.a || !e?.b) return false;
  const len = Math.hypot(frame.bx - frame.ax, frame.by - frame.ay) || 1;
  const mx = (e.a.x + e.b.x) / 2, my = (e.a.y + e.b.y) / 2;
  return Math.abs(((frame.bx - frame.ax) * (my - frame.ay) - (frame.by - frame.ay) * (mx - frame.ax)) / len) < DOOR_LINE_TOL;
}

// The WallDocument an Edge belongs to. In V14 a wall's Edge carries the
// WallDocument itself as `object` (seen in Foundry, 1.47.11), not the Wall
// placeable; older code paths and tests may still hand the placeable.
function edgeWallDoc(e) {
  const o = e?.object;
  if (!o) return null;
  if (o.documentName === "Wall") return o;
  return o.document?.documentName === "Wall" || o.document?.door !== undefined ? o.document : null;
}

// Debug (client setting "debug"): what the shut-wall push did, at most twice
// a second per door, for comparing with Wall Profile's trace.
const shutPushLogged = new Map();
function debugShutPush(doc, e, info) {
  if (!debugEnabled() || !Number.isFinite(info.bottom)) return;   // walls standing on the ground: nothing to tell
  const now = Date.now();
  if (now - (shutPushLogged.get(doc.id) ?? 0) < 500) return;
  shutPushLogged.set(doc.id, now);
  const f = v => (Number.isFinite(v) ? Number(v).toFixed(3) : String(v));
  log(`shut wall ${doc.id} (edge ${e.id}): eye=${f(info.eye)} ground=${f(info.ground)} bottom=${f(info.bottom)} top=${f(info.top)} k=${f(info.k)} pushed=${info.pushed}`);
}

// Whether a segment touches a rectangle (either end inside, or it crosses an
// edge of it).
function segmentMeetsRect(e, r) {
  const inside = p => p.x >= r.x && p.x <= r.x + r.width && p.y >= r.y && p.y <= r.y + r.height;
  if (inside(e.a) || inside(e.b)) return true;
  const cross = (p, q, c, d) => {
    const o = (a, b, c2) => Math.sign((b.x - a.x) * (c2.y - a.y) - (b.y - a.y) * (c2.x - a.x));
    return o(p, q, c) !== o(p, q, d) && o(c, d, p) !== o(c, d, q);
  };
  const c = [{ x: r.x, y: r.y }, { x: r.x + r.width, y: r.y }, { x: r.x + r.width, y: r.y + r.height }, { x: r.x, y: r.y + r.height }];
  return c.some((p, i) => cross(e.a, e.b, p, c[(i + 1) % 4]));
}

// Replace an edge in a sweep's set by its line pushed away from the viewer
// by k; true when it moved.
function pushEdge(edges, e, o, k, line = null) {
  if (!(k > 1)) return false;
  const push = p => [o.x + (p.x - o.x) * k, o.y + (p.y - o.y) * k];
  // A piece counted as standing in the door's line (within DOOR_LINE_TOL)
  // is pushed from its spot on that line (1.47.12): a leaf just starting to
  // swing is a pixel or two off it, and pushed from there its free end
  // landed short of the wall's see-under line for a frame (a small wedge
  // on the far side of the hinge, just after the click and at the end of a
  // close).
  const onLine = p => {
    if (!line) return p;
    const dx = line.bx - line.ax, dy = line.by - line.ay, len2 = dx * dx + dy * dy || 1;
    const t = ((p.x - line.ax) * dx + (p.y - line.ay) * dy) / len2;
    return { x: line.ax + dx * t, y: line.ay + dy * t };
  };
  try {
    const [ax, ay] = push(onLine(e.a)), [bx, by] = push(onLine(e.b));
    const moved = new e.constructor(new PIXI.Point(ax, ay), new PIXI.Point(bx, by), {
      id: e.id, type: e.type, object: e.object, direction: e.direction, threshold: e.threshold,
      light: e.light, sight: e.sight, sound: e.sound, move: e.move
    });
    edges.delete(e); edges.add(moved);
    return moved;   // truthy: it moved
  } catch { return false; }
}

// libWrapper WRAPPER on ClockwiseSweepPolygon#_testEdgeInclusion: a reveal
// Edge is ignored by a source on its own side of the door line (or on the
// line), so each viewer is only limited by the boundary in the far room.
function revealEdgeInclusion(wrapped, edge, ...args) {
  if (edge?.[LIGHT_TAG]) return false; // light blockers with heights: Penumbra's, never Foundry's sweep
  const tag = edge?.[REVEAL_TAG];
  if (tag) {
    const o = this.origin;
    if (!o) return false;
    const cross = (tag.bx - tag.ax) * (o.y - tag.ay) - (tag.by - tag.ay) * (o.x - tag.ax);
    if (Math.sign(cross) !== -tag.side) return false;
  }
  const included = wrapped(edge, ...args);
  // A fragment with its own height band (1.44): seen and lit under or over,
  // like Wall Profile does for walls (the viewer's eye must be within it).
  const band = edge?.[PIECE_BOUNDS] ?? (pieceBoundsById.size ? pieceBoundsById.get(edge?.id) : undefined);
  if (!included || !band) return included;
  // Heights only where Wall Profile does height-aware sight, by its own rule.
  // Otherwise Foundry's: a piece blocks at every height; a lintel doesn't
  // (the doorway is open). See "Door heights" for the rules.
  if (!wallProfile.heightsApply()) return !band.lintel;
  // Movement (1.47.39): a token is stopped by a piece while its feet are
  // within the piece's band, bottom included, top not (Jarminator: a 10 ft
  // Closed Ring let a token at 5 ft walk out, since the token's whole span had
  // to fit inside it; at 10 ft it rightly hovers over).
  if (this.config?.type === "move") {
    const feet = moveFeet(this);
    if (feet === null) return !band.lintel;
    return feet >= band.bottom && feet < band.top;
  }
  const span = wallProfile.sourceSpan(this);
  if (!span) return !band.lintel;
  const seen = band.lintel ? span : spanThroughDoorway(span, band.frame, this.origin, edge);
  return wallProfile.blocksSpan(seen, band.bottom, band.top);
}

// A movement sweep's token feet: V14 moves from an elevated origin (each
// waypoint's elevation), else the token's own elevation, else Wall Profile's
// span bottom. null when none is known.
function moveFeet(poly) {
  const fromOrigin = Number(poly?.origin?.elevation);
  if (Number.isFinite(fromOrigin)) return fromOrigin;
  const object = poly?.config?.source?.object ?? poly?.origin?.object ?? poly?.object;
  const own = Number(object?.document?.elevation ?? object?.elevation);
  if (Number.isFinite(own)) return own;
  const span = wallProfile.sourceSpan(poly);
  return span && Number.isFinite(span.b) ? span.b : null;
}

// The panel for a door at `progress` (0..1) toward `targetState` (1 open, 0
// closed): the shape placeDoorPanel takes. `closedBars` is the door's own
// resting bar layout ([] = solid).
function doorPanelShape(doorDoc, coords, progress, targetState, leafConfig, closedBars) {
  const shape = doorShapeBase(doorDoc, coords, progress, targetState, leafConfig, closedBars);
  const openness = targetState === 1 ? progress : 1 - progress;
  shape.pieceInfo = { openness: Math.min(Math.max(openness, 0), 1), animType: leafConfig.animType, coords: [...coords] };
  return framedShape(doorDoc, coords, shape, openness, leafConfig, closedBars);
}

// The height band of a barred door's bars while it rises or sinks (1.47.23):
// Ascend and Garage lift them off the doorway's bottom, Descend lowers their
// top, by `openness` of the doorway's height. null (bars at the doorway's
// full height, as before) when the doorway has no finite height. `risen`:
// they're off the doorway's floor, so the sweep sees under them by their own
// bottom, not the wall's (README, Heights).
function movingBarBand(doorDoc, animType, openness) {
  const band = doorBand(doorDoc);
  const bottom = Number(band.bottom), top = Number(band.top);
  if (!Number.isFinite(bottom) || !Number.isFinite(top) || !(top > bottom)) return null;
  const lift = (top - bottom) * Math.min(Math.max(openness, 0), 1);
  if (animType === "descend") return { bottom, top: top - lift };
  return { bottom: bottom + lift, top, risen: true };
}

// Heights for any shape a door places, however it moves (clicked, walked
// through, settling): its frame, roof, lintels and light heights (1.47.0:
// walk-through shapes had none, so a Revolving door's roof vanished while a
// token pushed it round).
function framedShape(doorDoc, coords, shape, openness, leafConfig, closedBars) {
  // Every edge the door places reads its heights from one frame (1.44.13):
  // the wall, the doorway cut into it, the band its pieces stand in, and the
  // roof over its footprint (Ceiling, Airlock and Revolving).
  shape.frame = doorFrame(doorDoc, coords, leafConfig.animType);
  if (shape.frame.roof) { shape.ceiling = true; shape.roof = shape.frame.roof; }
  // The wall above and below the doorway, wherever the door's own Edge isn't
  // standing in for it (open, moving, or a door that keeps a panel shut).
  shape.lintels = doorLintels(doorDoc, coords);
  // Closed, the door's own Edge (or its solid leaf) stops light as it is.
  // Shut too (the last frame of closing, or a door that keeps a panel shut):
  // the pieces carry no Wall, so without these heights a lighting module
  // would see them as endlessly tall (1.47.0: the flash of a whole wall's
  // shadow as a door closed in a Penumbra light).
  if (shape.ceiling || !doorLightsWanted(doorDoc, leafConfig.animType, closedBars)) return shape;
  if (DOOR_LIGHT_TYPES.includes(leafConfig.animType)) {
    shape.leaves = shape.leaves.map(leaf => (leaf.moveOnly ? leaf : { ...leaf, noLight: true }));
    shape.lights = doorLightBlockers(doorDoc, coords, leafConfig.animType, openness);
    return shape;
  }
  // Every other type: its moving pieces stop light only up to Door Height,
  // and the wall above the doorway keeps stopping it.
  const band = doorBand(doorDoc);
  const floor = band.bottom, wallTop = band.wallTop, doorTop = band.top;
  if (!(doorTop > floor)) return shape;
  shape.doorLight = { bottom: floor, top: doorTop };   // top Infinity: as tall as its wall
  if (!(wallTop <= doorTop)) shape.lights = [...(shape.lights ?? []), { segment: [...coords], bottom: doorTop, top: wallTop }];
  const below = wallBelowDoor(doorDoc);
  if (below) shape.lights = [...(shape.lights ?? []), { segment: [...coords], ...below }];
  return shape;
}

function doorShapeBase(doorDoc, coords, progress, targetState, leafConfig, closedBars) {
  // Each click turns it one wing on, whichever state it goes to (both look the same).
  if (leafConfig.animType === REVOLVING) return revolvingShape(coords, doorFlags(doorDoc).wings, progress * openSide(leafConfig.direction));
  if (leafConfig.animType === AIRLOCK) {
    const { airlockArc, airlockFlip } = doorFlags(doorDoc);
    return airlockShape(coords, targetState === 1 ? progress : 1 - progress, airlockArc, airlockFlip, leafConfig.isDoubleDoor, openSide(leafConfig.direction));
  }
  if (leafConfig.animType === IRIS) {
    const openness = targetState === 1 ? progress : 1 - progress;
    const doorway = { segment: [...coords], window: [0, 1] };
    const images = irisBlades(coords, openness, irisBladeCount(coords), openSide(leafConfig.direction), doorFlags(doorDoc).pieceScale);
    if (openness >= 1) return { leaves: [], bars: [], images };
    if (openness <= 0) return { leaves: [doorway], bars: closedBars, images };
    const { leaves, radius } = irisAperture(coords, openness, revealRadiusPx(doorDoc));
    // Until the circle is big enough to draw, an opening would have nothing
    // limiting the view through it (a flash of full sight): stay solid.
    if (revealAvailable && radius < MIN_REVEAL_PX) return { leaves: [doorway], bars: closedBars, images };
    const shape = { leaves: [{ ...doorway, moveOnly: true }, ...leaves], bars: closedBars, images };
    if (revealAvailable) shape.reveal = revealIris(coords, radius, revealEndBlend(openness), revealLimits(doorDoc, coords));
    return shape;
  }
  if (leafConfig.animType === CURTAINS) {
    const openness = targetState === 1 ? progress : 1 - progress;
    const reversed = Number(leafConfig.direction) === 2 || Number(leafConfig.direction) === -1;
    const folds = curtainFolds(coords, openness, leafConfig.isDoubleDoor, reversed, false, leafConfig.strength);
    // The image is always cut into its pleats, flat or not, so Tile shows the
    // same pieces at rest as while moving.
    const pieces = curtainFolds(coords, openness, leafConfig.isDoubleDoor, reversed, true, leafConfig.strength);
    const shape = { leaves: [], bars: closedBars, curtain: folds, images: { pieces } };
    // Fully closed, a closed door still stops tokens as its wall says (the
    // real Edge may be held open for a barred curtain).
    if (openness <= 0 && closedBars.length) shape.leaves = [{ segment: [...coords], window: [0, 1], moveOnly: true }];
    return shape;
  }
  if (leafConfig.animType === BLAST) return blastShape(doorDoc, coords, targetState === 1 ? progress : 1 - progress, leafConfig, closedBars);
  if (leafConfig.animType === SCIFI) return scifiShape(doorDoc, coords, targetState === 1 ? progress : 1 - progress, leafConfig, closedBars);
  if (leafConfig.animType === LOUVRES) {
    const openness = targetState === 1 ? progress : 1 - progress;
    const reversed = Number(leafConfig.direction) === 2 || Number(leafConfig.direction) === -1;
    const count = louvreSlatCount(doorDoc, coords);
    const slats = louvreSlats(coords, openness, count, reversed, leafConfig.isDoubleDoor, leafConfig.strength);
    const pieces = slats.map((segment, i) => ({ segment, window: [i / count, (i + 1) / count] }));
    const thickness = 1 - (1 - LOUVRE_OPEN_THICKNESS) * Math.min(Math.max(openness, 0), 1);
    return { leaves: [], bars: [], slats, images: { pieces, thickness } };
  }
  if (leafConfig.animType === GARAGE) {
    const openness = targetState === 1 ? progress : 1 - progress;
    const doorway = { segment: [...coords], window: [0, 1] };
    const images = garagePanels(coords, openness, openSide(leafConfig.direction));
    if (openness >= 1) return { leaves: [], bars: [], images }; // stays up on its tracks
    const radius = revealRadiusPx(doorDoc) * Math.pow(openness, GARAGE_REVEAL_POWER);
    if (openness <= 0) return { leaves: [doorway], bars: closedBars, images };
    if (closedBars.length) return { leaves: [doorway], bars: closedBars, barBand: movingBarBand(doorDoc, GARAGE, openness), images };   // 1.47.23
    if (!revealAvailable || radius < MIN_REVEAL_PX) {
      return { leaves: [doorway], bars: closedBars, images };
    }
    // Tokens can duck under once the door is high enough.
    const leaves = openness < GARAGE_PASSABLE_AT ? [{ ...doorway, moveOnly: true }] : [];
    return { leaves, bars: [], reveal: revealFlat(coords, radius, revealEndBlend(openness), revealLimits(doorDoc, coords)), images };
  }
  if (!isRevealDoor(leafConfig.animType)) {
    const leaves = doorLeaves(coords, progress, targetState, leafConfig);
    return { leaves, bars: closedBars, images: { pieces: leaves.map(l => ({ segment: l.segment, window: l.window })) } };
  }
  const openness = targetState === 1 ? progress : 1 - progress;
  const doorway = { segment: [...coords], window: [0, 1] };
  const images = { pieces: mirrorPieces(doorDoc) };
  if (openness >= 1) return { leaves: [], bars: [], images };
  const radius = revealRadiusPx(doorDoc) * openness;
  // Barred: the bars rise (sink) with the door, in the doorway's line, each
  // with its own height band (1.47.23; before, they stood full height until
  // the door was fully open, then popped).
  if (openness > 0 && closedBars.length) return { leaves: [doorway], bars: closedBars, barBand: movingBarBand(doorDoc, leafConfig.animType, openness), images };
  if (openness <= 0 || closedBars.length || !revealAvailable || radius < MIN_REVEAL_PX) {
    return { leaves: [doorway], bars: closedBars, images };
  }
  return { leaves: [{ ...doorway, moveOnly: true }], bars: [], reveal: revealFlat(coords, radius, revealEndBlend(openness), revealLimits(doorDoc, coords)), images };
}

// ---------------------------------------------------------------------------
// Light through moving doors (with Penumbra)
// ---------------------------------------------------------------------------

// A door that rises, sinks or opens like an iris lets light through only
// where the gap is, and the wall above the doorway still blocks it. (Every
// other door type, since 1.32: its moving pieces stop light only up to Door
// Height, and the wall above the doorway keeps stopping it: doorPanelShape.) Each
// frame the door gets light-only Edges carrying their own heights
// (edge.heightBounds, absolute elevations): Penumbra's Soft Shadows casts
// their finite shadows, so the shadow edge sweeps across the floor as the
// door moves. They never enter Foundry's sweeps (revealEdgeInclusion), so
// without Penumbra, or for lights it doesn't soften, nothing changes.
//   Ascend, Garage: blocks from the door's rising bottom edge up.
//   Descend:        blocks from the floor to the sinking top, and above the doorway.
//   Iris:           vertical strips, blocking below and above the circle.
// Door Height is the doorway's height (the wall above it blocks up to the
// wall's own top). Auto: 1.6 grid squares (8 ft on a 5 ft grid), no taller
// than the wall.
const DOOR_LIGHT_TYPES = ["ascend", "descend", GARAGE, IRIS];

// Door motion quality (client setting, read fresh every frame). Three levels
// since 1.33 (four were too close to tell apart):
//   edgeMs / manyEdgeMs: how often a moving door's edges move (doors with
//     MANY_EDGES or more use the second); pictures always move every frame.
//     0 = every frame. The ms sit just under a whole number of 60 Hz frames.
//   lightMs / soundMs: how often the lights / sounds a moving door reaches are
//     rebuilt while it moves (Infinity = only when it stops). Lights never wait
//     for the end (1.34): with Penumbra redrawing its own shadows as edges move,
//     Foundry's lighting frozen mid-swing disagreed with it.
//   doorLight, irisStrips: light through moving doors (Penumbra).
//   detail: piece size factor for many-piece doors (2 = half as many curtain
//     pleats, iris blades, Blast / Sci-fi pieces, automatic louvre slats,
//     revolving drum and Airlock pieces): fewer edges, cheaper sight.
// Medium is how 1.30-1.32 behaved by default.
const QUALITY_LEVELS = {
  low:    { edgeMs: 45, manyEdgeMs: 75, lightMs: 160,      soundMs: Infinity, doorLight: false, irisStrips: 0,  detail: 2 },
  medium: { edgeMs: 30, manyEdgeMs: 30, lightMs: 0,        soundMs: 0,        doorLight: true,  irisStrips: 12, detail: 1 },
  high:   { edgeMs: 0,  manyEdgeMs: 0,  lightMs: 0,        soundMs: 0,        doorLight: true,  irisStrips: 24, detail: 1 }
};
const DEFAULT_QUALITY = "medium";
const QUALITY_ALIASES = { highest: "high" }; // 1.31-1.32 had four levels

function quality() {
  let level = DEFAULT_QUALITY;
  try { level = game.settings.get(MODULE_ID, "quality") || DEFAULT_QUALITY; } catch { /* not registered yet */ }
  level = QUALITY_ALIASES[level] ?? level;
  return QUALITY_LEVELS[level] ?? QUALITY_LEVELS[DEFAULT_QUALITY];
}

// The piece size factor for this client (1 when quality can't be read, as in
// tests that take single functions).
function pieceDetail() {
  try { return Math.max(Number(quality().detail) || 1, 1); } catch { return 1; }
}

const DOOR_HEIGHT_SQUARES = 1.6;
const IRIS_LIGHT_STRIPS = 12;

function doorLightsWanted(doorDoc, animType, closedBars = []) {
  if (closedBars.length || !revealAvailable) return false;
  if (!penumbraCompat.readsHeightBounds()) return false;
  if (!quality().doorLight) return false;
  return true;
}

// The doorway's band within its wall (absolute elevations), 1.44:
//   wallBottom, wallTop: the wall's bounds (±Infinity = no limit)
//   bottom, top:         the doorway (Door Bottom / Door Top), kept within the wall
//   autoBottom, autoTop: what Auto gives (the wall's floor, 1.6 squares above it)
// Door Bottom Auto = the wall's bottom (0 when it has none). Door Top Auto =
// the old Door Height when one was set (bottom + it), else 1.6 grid squares
// (8 ft on a 5 ft grid) above the bottom, no taller than the wall.
// `over` ({ doorBottom, doorTop, wallBottom, wallTop }) stands in for saved
// values (the wall window's sliders, before they're saved).
function doorBand(doorDoc, over = null) {
  const bounds = wallProfile.getWallBounds(doorDoc);
  const pick = (key, fallback) => (over && key in over ? over[key] : fallback);
  const wallBottom = Number(pick("wallBottom", bounds.bottom)), wallTop = Number(pick("wallTop", bounds.top));
  const f = doorFlags(doorDoc);
  const lo = Number.isFinite(wallBottom) ? wallBottom : -Infinity;
  const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
  const autoBottom = Number.isFinite(wallBottom) ? wallBottom : 0;
  const given = v => v !== null && v !== undefined && v !== "" && !Number.isNaN(Number(v));
  const wantBottom = fullFlag(given(pick("doorBottom", f.doorBottom)) ? Number(pick("doorBottom", f.doorBottom)) : null);
  let bottom = clamp(wantBottom !== null ? wantBottom : autoBottom, lo, wallTop);
  if (!Number.isFinite(bottom)) bottom = autoBottom;   // -∞ on a wall with no bottom: the floor
  const grid = Number(canvas.scene?.grid?.distance ?? canvas.dimensions?.distance) || 5;
  const autoH = f.doorHeight ?? DOOR_HEIGHT_SQUARES * grid;
  const autoTop = Math.round(clamp(bottom + autoH, bottom, wallTop) * 10) / 10;
  const wantTop = fullFlag(given(pick("doorTop", f.doorTop)) ? Number(pick("doorTop", f.doorTop)) : null);
  const top = clamp(wantTop !== null ? wantTop : autoTop, bottom, wallTop);   // ∞: the wall's top (∞ on a wall with none)
  return { wallBottom, wallTop, bottom, top, autoBottom, autoTop };
}

// The door's floor (Door Bottom), the wall's top and bottom (elevation units).
function doorElevations(doorDoc) {
  const { bottom, wallTop, wallBottom } = doorBand(doorDoc);
  return { floor: bottom, wallTop, wallBottom };
}

// The doorway's height (Door Top - Door Bottom), for things that move by
// it (a rising door, fragments). A door as tall as a wall with no top moves
// by the Auto height (1.6 grid squares, or an old Door Height).
function doorHeightUnits(doorDoc) {
  const { bottom, top } = doorBand(doorDoc);
  if (Number.isFinite(top - bottom)) return Math.max(top - bottom, 0);
  const grid = Number(canvas.scene?.grid?.distance ?? canvas.dimensions?.distance) || 5;
  return doorFlags(doorDoc).doorHeight ?? DOOR_HEIGHT_SQUARES * grid;
}

// ---------------------------------------------------------------------------
// Door heights: one model for every door type (1.44.13)
// ---------------------------------------------------------------------------
//
// A door is a hole in its wall. The wall runs from Wall Bottom to Wall Top,
// the doorway from Door Bottom to Door Top. With Wall Profile's heights on
// (compat/wall-profile.js), every edge a door places follows Wall Profile's own
// rule (an eye within an edge's band is blocked by it), with these bands:
//   1. Lintels: the wall above and below the doorway, on the door's line,
//      whenever the door's own Edge isn't doing the blocking.
//   2. Pieces (leaves, shells, folds, slats, bars, fragments, wings): the
//      doorway's band (Door Bottom when the wall goes lower, Door Top), or a
//      fragment's own (Height Scatter). Not the wall's: they carry no Wall,
//      so Wall Profile doesn't give them its full height.
//   3. Through the opening: a piece beyond the door's line, seen by an eye
//      that is within the wall but above (below) the doorway, is reached only
//      under (over) the lintel, so at most at Door Top (at least at Door
//      Bottom). An eye above the whole wall sees over it all.
//   4. Roof (Ceiling: Airlock pod, Revolving drum): over the footprint at
//      Door Top. Drawn for eyes that see its top: above it on its side of the
//      wall, or above the whole wall. It hides the doorway from above on its
//      side (no looking down through it there).
//   5. Looking down / seeing under (1.47.8, one rule): an eye within a
//      piece's band above the ground sees under it to where its line of
//      sight meets the ground (groundElevation, Wall Profile's): the wall above the
//      doorway by Door Top, pieces in the door's line by Wall Bottom, the
//      wall below a raised doorway by Wall Bottom, other pieces by their own
//      bottom (revealIdentifyEdges).
// Without Wall Profile's heights none of this applies: Foundry's own walls.
const CEILING_TYPES = [AIRLOCK, REVOLVING];

function doorFrame(doorDoc, coords, animType) {
  const band = doorBand(doorDoc);
  const [ax, ay, bx, by] = coords;
  const frame = {
    ax, ay, bx, by,
    wallBottom: band.wallBottom, wallTop: band.wallTop, doorBottom: band.bottom, doorTop: band.top,
    // Pieces reach down with the wall unless a raised Door Bottom leaves wall under them.
    pieceBottom: wallBelowDoor(doorDoc) ? band.bottom : -Infinity,
    roof: null
  };
  if (doorFlags(doorDoc).ceiling && CEILING_TYPES.includes(animType) && Number.isFinite(band.top)) {
    frame.roof = doorRoof(doorDoc, coords, animType, band);
  }
  return frame;
}

// The roof over a door's footprint: { polygon, top, wallTop, outward | both }.
// outward: the doorway's middle and the normal toward the footprint (an
// Airlock's pod is on one side); both: it straddles the wall (a Revolving drum).
function doorRoof(doorDoc, coords, animType, band) {
  const [x1, y1, x2, y2] = coords, L = Math.hypot(x2 - x1, y2 - y1) || 1;
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
  const angle = Math.atan2(y2 - y1, x2 - x1);
  if (animType === REVOLVING) {
    const n = 32, R = L / 2;
    return { polygon: Array.from({ length: n }, (_, i) => [mx + R * Math.cos((2 * Math.PI * i) / n), my + R * Math.sin((2 * Math.PI * i) / n)]),
      top: band.top, wallTop: band.wallTop, both: true, angle };
  }
  const { airlockArc, airlockFlip } = doorFlags(doorDoc);
  const side = airlockFlip ? -1 : 1;
  return { polygon: airlockRoof(coords, airlockArc, airlockFlip), top: band.top, wallTop: band.wallTop, angle,
    outward: { x: mx, y: my, nx: -(y2 - y1) / L * side, ny: (x2 - x1) / L * side } };
}

// Whether a point is on a roof's side of the wall (both sides for a drum).
function onRoofSide(roof, p) {
  if (!roof || !p) return false;
  if (roof.both) return true;
  const w = roof.outward;
  return (p.x - w.x) * w.nx + (p.y - w.y) * w.ny > 0;
}

// ---------------------------------------------------------------------------
// Ceilings that hold tokens (1.47.40)
// ---------------------------------------------------------------------------
// Foundry only checks sideways moves against edges; a change of elevation is
// never checked, so no edge can be a ceiling (Jarminator, 2026-12-04: a token
// rose out of a Closed Ring). Instead, before a token moves (preMoveToken, on
// the mover's client), a path that crosses a held ceiling inside its
// footprint is cancelled and the token moved again as far as the ceiling,
// with a warning: from below its head stops at it (1.47.41: feet at the
// ceiling less its height; CEILING_GAP under it when the height isn't known;
// either way its feet stay inside, so the ring's sides still hold it), from
// above it lands on it.
// Held ceilings: a Sci-fi door's landed Closed Ring with Ring Roof (flag
// `ringRoof`; the ring's top), and an Airlock / Revolving door's Ceiling with
// Ceiling Holds Tokens (flag `ceilingHolds`; Door Top, over the roof's
// footprint, in every door state, as the roof is drawn). Everyone is held,
// the GM too, unless the move is unconstrained (the GM's ghost tool).
// Checked only when a token moves: no per-frame cost.
const CEILING_GAP_SHARE = 0.02;   // stop this share of a grid square under a ceiling (0.1 ft on a 5 ft grid)

// Whether a point lies inside a polygon given as [[x, y], ...].
function pointInPolygon(poly, x, y) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

// A landed ring's footprint from its placed ring edges: their ends in order of
// angle round the doorway's middle (the order closedRing joins them in), and
// its top (the highest band). null: no ring standing, or no finite top.
function ringFootprint(doc, ringEdges) {
  if (!ringEdges?.length) return null;
  const [x1, y1, x2, y2] = doc.c;
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
  const pts = [];
  let top = -Infinity;
  for (const e of ringEdges) {
    if (e?.a && e?.b) pts.push([e.a.x, e.a.y], [e.b.x, e.b.y]);
    const t = Number(e?.[PIECE_BOUNDS]?.top);
    if (Number.isFinite(t)) top = Math.max(top, t);
  }
  if (pts.length < 6 || !Number.isFinite(top)) return null;
  pts.sort((p, q) => Math.atan2(p[1] - my, p[0] - mx) - Math.atan2(q[1] - my, q[0] - mx));
  return { polygon: pts, top };
}

// The held ceilings on this client's scene: [{ doorId, polygon, top }].
function heldCeilings(scene = canvas?.scene) {
  const out = [];
  for (const doc of scene?.walls ?? []) {
    if (!doc?.door || !slowDoorOn(doc)) continue;
    const f = doorFlags(doc);
    const type = doorAnimation(doc).animType;
    if (type === SCIFI && f.fragmentRing && f.ringRoof) {
      const ids = placedEdges.get(doc.id) ?? [];
      const ring = ids.filter(id => /-ring\d+$/.test(id)).map(id => canvas.edges?.get?.(id)).filter(Boolean);
      const fp = ringFootprint(doc, ring);
      if (fp) out.push({ doorId: doc.id, ...fp });
    } else if (CEILING_TYPES.includes(type) && f.ceiling && f.ceilingHolds) {
      const band = doorBand(doc);
      if (!Number.isFinite(band.top)) continue;
      const roof = doorRoof(doc, doc.c, type, band);
      if (roof?.polygon?.length >= 3) out.push({ doorId: doc.id, polygon: roof.polygon, top: band.top });
    }
  }
  return out;
}

// Where a path first meets a held ceiling: { index, waypoint } = keep the
// path's waypoints before `index` and end at `waypoint` (the token's top-left
// where it stops); null: no crossing. path: [origin, ...waypoints], each
// { x, y, elevation, ... }. Rising from under a ceiling, the token's head
// stops at it (1.47.41, Jarminator: a 5 ft token under an 8 ft roof rises
// 3 ft, and the roof isn't shown from inside): feet at top − height, or
// top − gap when its height isn't known; a token whose head is already at or
// past it doesn't rise. Coming down from above, it lands on the ceiling.
function ceilingStop(tokenDoc, path, ceilings, gap, height = null) {
  if (!ceilings?.length || !(path?.length >= 2)) return null;
  const tall = Number.isFinite(height) && height > 0 ? height : null;
  for (let i = 1; i < path.length; i++) {
    const p = path[i - 1], q = path[i];
    const e0 = Number(p.elevation ?? 0), e1 = Number(q.elevation ?? e0);
    if (!Number.isFinite(e0) || !Number.isFinite(e1) || e0 === e1) continue;
    let best = null;
    for (const c of ceilings) {
      let stopAt;
      if (e1 > e0 && e0 < c.top) {                       // rising from under it
        const limit = tall !== null ? c.top - tall : c.top - gap;
        if (e1 <= limit + 1e-6) continue;                 // stays under it
        stopAt = Math.max(e0, limit);
      } else if (e1 < e0 && e0 >= c.top && e1 < c.top) {  // coming down through it
        stopAt = c.top;
      } else continue;
      const t = Math.min(Math.max((stopAt - e0) / (e1 - e0), 0), 1);
      const x = Number(p.x) + (Number(q.x) - Number(p.x)) * t, y = Number(p.y) + (Number(q.y) - Number(p.y)) * t;
      const centre = tokenCenterAt(tokenDoc, { ...q, x, y });   // the walk-through's helper
      if (!centre || !pointInPolygon(c.polygon, centre.x, centre.y)) continue;
      if (!best || t < best.t) best = { t, waypoint: { ...q, x, y, elevation: stopAt }, doorId: c.doorId };
    }
    if (best) return { index: i, waypoint: best.waypoint, doorId: best.doorId };
  }
  return null;
}

// The GM's unconstrained movement (the ghost tool in the token controls).
function movesUnconstrained(movement) {
  if (movement?.constrainOptions?.ignoreWalls === true) return true;
  if (!game.user?.isGM) return false;
  const controls = ui?.controls?.controls;
  const tokens = controls?.tokens ?? (Array.isArray(controls) ? controls.find(c => c.name === "tokens" || c.name === "token") : null);
  const tools = tokens?.tools;
  const tool = tools?.unconstrainedMovement ?? (Array.isArray(tools) ? tools.find(t => t.name === "unconstrainedMovement") : null);
  return tool?.active === true;
}

// The path a pending movement takes, as waypoints (top-left corners): [origin, ...waypoints].
function ceilingPath(tokenDoc, movement) {
  const origin = movement?.origin ?? { x: tokenDoc.x, y: tokenDoc.y, elevation: tokenDoc.elevation, width: tokenDoc.width, height: tokenDoc.height };
  const wps = [...(movement?.passed?.waypoints ?? []), ...(movement?.pending?.waypoints ?? [])];
  if (!wps.length && movement?.destination) wps.push(movement.destination);
  return [origin, ...wps];
}

const WAYPOINT_KEYS = ["x", "y", "elevation", "width", "height", "shape", "action", "snapped", "explicit", "checkpoint"];
function onPreMoveToken(tokenDoc, movement) {
  if (movesUnconstrained(movement)) return;
  if (tokenDoc?.parent && canvas?.scene && tokenDoc.parent !== canvas.scene) return;
  const ceilings = heldCeilings();
  if (!ceilings.length) return;
  const path = ceilingPath(tokenDoc, movement);
  const size = Number(canvas?.grid?.distance ?? tokenDoc?.parent?.grid?.distance) || 5;
  const stop = ceilingStop(tokenDoc, path, ceilings, size * CEILING_GAP_SHARE, wallProfile.tokenHeight(tokenDoc));
  if (!stop) return;
  ui.notifications?.warn(game.i18n.format("SLOWDOORS.CeilingStop", { name: tokenDoc.name ?? "" }));
  const keep = wp => Object.fromEntries(WAYPOINT_KEYS.filter(k => wp[k] !== undefined).map(k => [k, wp[k]]));
  const waypoints = [...path.slice(1, stop.index), stop.waypoint].map(keep);
  const o = path[0], last = waypoints[waypoints.length - 1];
  const moves = last.x !== o.x || last.y !== o.y || last.elevation !== o.elevation;
  if (moves) setTimeout(() => {
    const go = typeof tokenDoc.move === "function"
      ? tokenDoc.move(waypoints, { method: movement?.method ?? "api" })
      : tokenDoc.update({ x: last.x, y: last.y, elevation: last.elevation });
    Promise.resolve(go).catch(err => console.warn(`${MODULE_ID} | moving to the ceiling failed:`, err));
  }, 0);
  return false;
}
Hooks.on("preMoveToken", (tokenDoc, movement) => {
  try { return onPreMoveToken(tokenDoc, movement); }
  catch (err) { console.warn(`${MODULE_ID} | ceiling check failed:`, err); }
});

// Rule 3: the span a piece is seen with through the doorway.
// A piece whose middle is within DOOR_LINE_TOL px of the door's line stands
// in the doorway itself (a closed or sliding leaf, louvre slats turning on
// their middles, an iris's aperture): it's reached through the doorway, like
// a piece beyond (1.47.0). Before, rounding put such pieces on either side
// frame by frame: Slide and Iris flickered and louvre slats vanished for an
// eye above Door Top.
const DOOR_LINE_TOL = 2;
function spanThroughDoorway(span, frame, origin, edge) {
  if (!frame || !origin || !edge?.a || !edge?.b) return span;
  const len = Math.hypot(frame.bx - frame.ax, frame.by - frame.ay) || 1;
  const dist = (x, y) => ((frame.bx - frame.ax) * (y - frame.ay) - (frame.by - frame.ay) * (x - frame.ax)) / len;
  const dv = dist(origin.x, origin.y);
  if (Math.abs(dv) < DOOR_LINE_TOL) return span;
  const dp = dist((edge.a.x + edge.b.x) / 2, (edge.a.y + edge.b.y) / 2);
  if (Math.abs(dp) >= DOOR_LINE_TOL && Math.sign(dp) === Math.sign(dv)) return span; // on your side: as it stands
  // By Wall Profile's rule a token sees over an edge when its top (the eye)
  // is above it and under when its bottom (its elevation) is
  // below it (1.47.2: these used the other ends, the same only for a point
  // span, so a token whose feet were below Door Top but whose eye was above
  // it saw over a piece beyond the doorway).
  const eps = 1e-6;
  if (span.t > frame.doorTop && span.t <= frame.wallTop) return { b: frame.doorTop - eps, t: frame.doorTop - eps };
  if (span.b < frame.doorBottom && span.b >= frame.wallBottom) return { b: frame.doorBottom + eps, t: frame.doorBottom + eps };
  return span;
}

// Rule 1, the lintels: [{ segment, bottom, top }]. Above: from Door Top to
// the wall's top (a wall with no top: to Infinity). Below: under a raised
// Door Bottom. (Looking down through the doorway reaches the ground, not the
// doorway's bottom, since 1.47.8: rule 5.)
function doorLintels(doorDoc, coords) {
  const band = doorBand(doorDoc);
  const out = [];
  if (band.wallTop - band.top > 1e-3) out.push({ segment: [...coords], bottom: band.top, top: band.wallTop });
  const below = wallBelowDoor(doorDoc);
  if (below) out.push({ segment: [...coords], ...below });
  return out;
}

// The wall under a raised doorway (Door Bottom above the wall's bottom):
// { bottom, top } for a light blocker below the door, or null.
function wallBelowDoor(doorDoc) {
  const { floor, wallBottom } = doorElevations(doorDoc);
  const base = Number.isFinite(wallBottom) ? wallBottom : 0;
  return floor > base + 1e-3 ? { bottom: Number.isFinite(wallBottom) ? wallBottom : -Infinity, top: floor } : null;
}

// [{ segment, bottom, top }] for a door at `openness` (0..1).
function doorLightBlockers(doorDoc, coords, animType, openness) {
  const o = Math.min(Math.max(openness, 0), 1);
  const { floor, wallTop } = doorElevations(doorDoc);
  const H = doorHeightUnits(doorDoc);
  if (!(H > 0)) return [];
  const out = [];
  const push = (segment, bottom, top) => { if (top - bottom > 1e-3) out.push({ segment: [...segment], bottom, top }); };
  const below = wallBelowDoor(doorDoc);
  if (below) push(coords, below.bottom, below.top);
  if (animType === "descend") {
    push(coords, floor, floor + (1 - o) * H);
    push(coords, floor + H, wallTop);
    return out;
  }
  if (animType !== IRIS) {
    push(coords, floor + o * H, wallTop);
    return out;
  }
  // Iris: a circle in the doorway's plane, centred halfway up, reaching the
  // doorway's corners when fully open. Strips the hole doesn't reach block
  // full height; neighbours that block alike are merged.
  const [x1, y1, x2, y2] = coords;
  const d = canvas.dimensions;
  const perUnit = d?.distancePixels ?? (d ? d.size / d.distance : 1);
  const width = Math.hypot(x2 - x1, y2 - y1) / (perUnit || 1);
  const rho = o * Math.hypot(width / 2, H / 2), mid = floor + H / 2;
  const n = quality().irisStrips || IRIS_LIGHT_STRIPS;
  const at = f => [x1 + (x2 - x1) * f, y1 + (y2 - y1) * f];
  let run = null;
  const flush = () => { if (run) for (const [b, t] of run.parts) push([...at(run.from), ...at(run.to)], b, t); };
  for (let i = 0; i < n; i++) {
    const x = ((i + 0.5) / n - 0.5) * width;
    const h = rho > Math.abs(x) ? Math.sqrt(rho * rho - x * x) : 0;
    const parts = h <= 0 ? [[floor, wallTop]]
      : [[floor, mid - h], [Math.min(mid + h, floor + H), wallTop]].filter(([b, t]) => t - b > 1e-3);
    const key = parts.map(p => p.map(v => (Number.isFinite(v) ? v.toFixed(3) : v)).join(":")).join("|");
    if (run && run.key === key) { run.to = (i + 1) / n; continue; }
    flush();
    run = { key, parts, from: i / n, to: (i + 1) / n };
  }
  flush();
  return out;
}

// ---------------------------------------------------------------------------
// Louvres
// ---------------------------------------------------------------------------

// The doorway is cut into slats that each turn on their own centre, like a
// swivel door cut into strips: flush when closed, edge-on (90°) when open.
// Like curtains they stop sight and light but not movement, and they part
// briefly when a token walks through (curtain brush-through). On a double
// door the two halves turn in opposite directions; Open Direction reverses
// the turn. Bars sets the slat count; otherwise about one per 20px of door.
const LOUVRE_SLAT_PX = 20;

// How far a slat `d` px from where a token pushes through turns (0..1):
// fully within the token's half width, easing down to LOUVRE_PART_FAR at
// half the doorway away.
const LOUVRE_PART_FAR = 0.2;
const LOUVRE_SLIDE = 1.2; // the gap slats slide open, x the token's half width
function louvrePart(d, gapPx, L) {
  const span = Math.max(L * 0.5, 1);
  const t = Math.min(Math.max((d - gapPx) / span, 0), 1);
  const smooth = t * t * (3 - 2 * t);
  return 1 - (1 - LOUVRE_PART_FAR) * smooth;
}

function louvreSlatCount(doorDoc, coords) {
  const { bars } = doorFlags(doorDoc);
  if (bars >= 2) return bars;
  return Math.min(Math.max(Math.round(segmentLength(coords) / (LOUVRE_SLAT_PX * (typeof pieceDetail === "function" ? pieceDetail() : 1))), 4), MAX_BARS);
}

// `strength` (Foundry's Animation Strength) scales how far the slats turn,
// up to a quarter turn at 1. `splitAt` (0..1 along the doorway) parts them
// there like a double door: a token pushing through splits them where it hits.
// `openness` may be a function of the slat's centre (0..1 along the doorway),
// so slats can turn by different amounts (parting around a token).
// `moveTo` (optional) maps a slat's centre (0..1) to where it sits now
// (slats sliding apart around a token).
function louvreSlats(coords, openness, count, reversed, isDoubleDoor, strength = 1, splitAt = null, moveTo = null) {
  const [x1, y1, x2, y2] = coords;
  const L = Math.hypot(x2 - x1, y2 - y1);
  if (L <= 0 || count < 1) return [];
  const ux = (x2 - x1) / L, uy = (y2 - y1) / L;
  const width = L / count, half = width / 2;
  const reach = Math.min(Math.max(Number(strength) || 1, 0.1), 4); // above 1 they spin past a quarter turn
  const turnAt = f => (Math.PI / 2) * reach * Math.min(Math.max(typeof openness === "function" ? openness(f) : openness, 0), 1) * (reversed ? -1 : 1);
  const split = splitAt ?? (isDoubleDoor ? 0.5 : null);
  const slats = [];
  for (let i = 0; i < count; i++) {
    const f = (i + 0.5) / count;
    const base = turnAt(f);
    const turn = split !== null && f > split ? -base : base;
    const dx = ux * Math.cos(turn) - uy * Math.sin(turn);
    const dy = ux * Math.sin(turn) + uy * Math.cos(turn);
    const at = moveTo ? moveTo(f) : f;
    const cx = x1 + ux * L * at, cy = y1 + uy * L * at;
    slats.push([cx - dx * half, cy - dy * half, cx + dx * half, cy + dy * half]);
  }
  return slats;
}

// ---------------------------------------------------------------------------
// Blast and sci-fi doors
// ---------------------------------------------------------------------------

// The door breaks into fragments (about one per 12px) that fly out from the
// doorway to within Blast Radius. Each fragment's direction, distance, spin
// and timing come from a generator seeded by the door, so every client sees
// the same spray. Fragments block sight, light and sound (not movement), and
// with Door image = Slice each carries its own piece of the door texture.
//   Blast: a run of bashes — chunks knocked out for a moment, harder each
//          time — then in the last half second the door explodes; fragments
//          fly out fast, shrink and fade. Under a second: just the explosion.
//          Always chaotic; nothing is left. Closing snaps back.
//   Sci-fi: the fragments glide out and settle in a perfect ring at the
//          radius (Randomness scatters them), like small machines moving
//          aside; passable from halfway.
// Spray: inward (Open Direction side), all directions, or spiral (1.47.0:
// the pieces swirl out round the doorway's middle and land along a spiral,
// turning the way Open Direction says); Random Seed and Randomness apply to all.
const SPIRAL_TURNS = 1.25;      // turns the landed spiral makes, inside to out
const SPIRAL_INNER = 0.25;      // its inner end, as a share of Blast Radius
const FRAGMENT_PX = 12;
const BLAST_EXPLOSION_MS = 500;
const BLAST_SIMPLE_UNDER_MS = 1000;
const BLAST_BASH_EVERY_MS = 400;
const BLAST_BASH_MS = 90;
const SCIFI_PASSABLE_AT = 0.5;

// Fragments for a doorway: one per FRAGMENT_PX (fewer at a lower Door Motion
// Quality), 6 to 40, times the door's Density (1.47.31: up to 4x, so 160;
// down to a quarter since 1.47.33, never fewer than 2).
function fragmentCount(coords, density = 1) {
  const d = Math.min(Math.max(Number(density) || 1, MIN_FRAGMENT_DENSITY), MAX_FRAGMENT_DENSITY);
  const base = Math.min(Math.max(Math.round(segmentLength(coords) / (FRAGMENT_PX * (typeof pieceDetail === "function" ? pieceDetail() : 1))), 6), 40);
  return Math.max(2, Math.round(base * d));
}

function blastRadiusPx(doorDoc) {
  const d = canvas.dimensions;
  const perUnit = d?.distancePixels ?? (d ? d.size / d.distance : 0);
  return doorFlags(doorDoc).blastRadius * perUnit;
}

// Which way fragments go: "inward" = all to the Open Direction side, "omni" =
// both sides. Auto: Blast inward, Sci-fi all directions.
function doorSpray(doorDoc, kind) {
  return doorFlags(doorDoc).spray ?? (kind === BLAST ? "inward" : "omni");
}

// Per-fragment random numbers, from the door id, the Random Seed and the
// fragment count, so every client gets the same spray.
function fragmentSeeds(doorId, count, kind, seed) {
  const random = seededRandom(`${doorId}:${kind}:${count}:${seed}`);
  return Array.from({ length: count }, () => ({
    side: random() < 0.5 ? 1 : -1,
    spread: random() * 2 - 1,        // off straight out, -1..1
    distance: 0.35 + 0.65 * random(),
    spin: random() * 2 - 1,
    delay: random(),
    fade: 0.45 + 0.55 * random()
  }));
}

// Where each fragment lands (relative to the doorway) and how it lies there.
//   ordered: evenly round a circle of radius R about the door's middle (a
//     half circle when inward), each piece lying along the circle; fragments
//     keep their left-to-right order so paths don't cross.
//   random: scattered out from its place in the door.
// `chaos` (0..1) blends from ordered to random.
function fragmentTargets(coords, seeds, radiusPx, side, omni, chaos, maxSpread, spiral = false) {
  const [x1, y1, x2, y2] = coords;
  const L = Math.hypot(x2 - x1, y2 - y1);
  const ux = (x2 - x1) / L, uy = (y2 - y1) / L, nx = -uy, ny = ux;
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
  const n = seeds.length, frag = L / n;
  const doorAngle = Math.atan2(uy, ux);
  // Ordered slots: omni alternates sides, each side a half circle from the
  // door's first end round to its second.
  // With an odd count the two sides get ceil and floor of n / 2 slots each
  // (1.47.3: both were spaced for ceil, leaving a gap at one side's end).
  const perSideOf = i => (omni ? (i % 2 ? Math.floor(n / 2) : Math.ceil(n / 2)) : n) || 1;
  return seeds.map((f, i) => {
    const home = [x1 + ux * frag * (i + 0.5), y1 + uy * frag * (i + 0.5)];
    const ringSide = omni ? (i % 2 ? -side : side) : side;
    const k = omni ? Math.floor(i / 2) : i;
    const theta = Math.PI * (1 - (k + 0.5) / perSideOf(i));  // pi at the first end .. 0 at the second
    const ordered = [mx + radiusPx * (ux * Math.cos(theta) + nx * ringSide * Math.sin(theta)),
                     my + radiusPx * (uy * Math.cos(theta) + ny * ringSide * Math.sin(theta))];
    const orderedAngle = Math.atan2(ny * ringSide * Math.cos(theta) - uy * Math.sin(theta),
                                    nx * ringSide * Math.cos(theta) - ux * Math.sin(theta)); // tangent
    const randomSide = omni ? f.side : side;
    const spread = f.spread * maxSpread;
    const ox = nx * randomSide, oy = ny * randomSide;
    const dx = ox * Math.cos(spread) - oy * Math.sin(spread), dy = ox * Math.sin(spread) + oy * Math.cos(spread);
    const random = [home[0] + dx * radiusPx * f.distance, home[1] + dy * radiusPx * f.distance];
    if (spiral) {
      // Along a spiral from near the middle out to the radius, in door order.
      const share = n > 1 ? i / (n - 1) : 0.5;
      const r = radiusPx * (SPIRAL_INNER + (1 - SPIRAL_INNER) * share);
      const phi = doorAngle + side * 2 * Math.PI * SPIRAL_TURNS * share;
      const lay = [mx + r * Math.cos(phi), my + r * Math.sin(phi)];
      return {
        home, frag, doorAngle, spiral: { side, cx: mx, cy: my },
        to: [lay[0] + (random[0] - lay[0]) * chaos, lay[1] + (random[1] - lay[1]) * chaos],
        endAngle: phi + side * Math.PI / 2 + f.spin * Math.PI * chaos
      };
    }
    return {
      home, frag, doorAngle,
      to: [ordered[0] + (random[0] - ordered[0]) * chaos, ordered[1] + (random[1] - ordered[1]) * chaos],
      endAngle: orderedAngle + f.spin * Math.PI * chaos
    };
  });
}

// Fragments at flight progress `e` (0 in the door .. 1 landed): pieces for
// placeDoorPanel images, each { segment, window, alpha, thickness, hidden }.
// `grow` (Piece Scale, Sci-fi): each piece ends at this many times its size,
// growing or shrinking as it flies (Blast pieces always shrink away).
function fragmentPieces(seeds, targets, e, blast, maxDelay, slam = false, grow = 1) {
  const n = seeds.length;
  return seeds.map((f, i) => {
    const { home, frag, doorAngle, to, endAngle } = targets[i];
    const delay = f.delay * maxDelay;
    const t = Math.min(Math.max((e - delay) / (1 - delay), 0), 1);
    const flown = blast ? 1 - Math.pow(1 - t, 3) : slam ? 1 - (1 - t) * (1 - t) : (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
    let cx = home[0] + (to[0] - home[0]) * flown, cy = home[1] + (to[1] - home[1]) * flown;
    const sp = targets[i].spiral;
    if (sp) {
      // Swirling out: round the middle the spiral's way, out to its place.
      const rh = Math.hypot(home[0] - sp.cx, home[1] - sp.cy), ah = Math.atan2(home[1] - sp.cy, home[0] - sp.cx);
      const rt = Math.hypot(to[0] - sp.cx, to[1] - sp.cy), at = Math.atan2(to[1] - sp.cy, to[0] - sp.cx);
      let d = at - ah;
      while (sp.side > 0 && d <= 0) d += 2 * Math.PI;
      while (sp.side < 0 && d >= 0) d -= 2 * Math.PI;
      const rr = rh + (rt - rh) * flown, aa = ah + d * flown;
      cx = sp.cx + rr * Math.cos(aa); cy = sp.cy + rr * Math.sin(aa);
    }
    // Turn the short way from the door's angle to the landing angle.
    let turn = endAngle - doorAngle;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    const a = doorAngle + turn * flown;
    const size = blast ? 1 - t : 1 + (grow - 1) * flown;
    const half = (frag * size) / 2;
    const alpha = blast ? Math.min(Math.max(1 - t / f.fade, 0), 1) : 1;
    return {
      segment: [cx - Math.cos(a) * half, cy - Math.sin(a) * half, cx + Math.cos(a) * half, cy + Math.sin(a) * half],
      window: [i / n, (i + 1) / n], alpha, thickness: size, flown,
      hidden: frag * size < 1 || alpha <= 0.02
    };
  });
}

// Height Scatter and Piece Scale (1.44): each fragment's own height band
// (absolute elevations), or null when they all stand the doorway's height as
// before. A piece is as tall as the doorway times its size (Piece Scale
// shrinks or grows it upward too), and lifts as it flies by up to
// Height Scatter x the doorway's height; about a third stay on the floor.
// Seeded apart from the spray, so turning it on moves nothing sideways.
// Pieces stay under the wall's top. Sight and light then pass under or over
// them (fragmentBandsShape, revealEdgeInclusion).
const FRAGMENT_FLOOR_SHARE = 0.3;
function fragmentBands(doorDoc, kind, pieces) {
  const { pieceScale, fragmentLift, fragmentSeed } = doorFlags(doorDoc);
  const scaled = kind === SCIFI && pieceScale !== null && pieceScale !== 1;
  if (!(fragmentLift > 0) && !scaled) return null;
  const { floor, wallTop } = doorElevations(doorDoc);
  const H = doorHeightUnits(doorDoc);
  if (!(H > 0)) return null;
  const random = seededRandom(`${doorDoc.id}:${kind}:${pieces.length}:${fragmentSeed}:lift`);
  return pieces.map(p => {
    const u = random();
    const h = H * Math.max(p.thickness ?? 1, 0);
    const lift = Math.max(0, (u - FRAGMENT_FLOOR_SHARE) / (1 - FRAGMENT_FLOOR_SHARE)) * fragmentLift * H * (p.flown ?? 0);
    let bottom = floor + lift, top = bottom + h;
    if (Number.isFinite(wallTop) && top > wallTop) { bottom = Math.max(floor, wallTop - h); top = Math.min(wallTop, bottom + h); }
    return { bottom, top, thrown: lift };   // thrown: the lift before the wall's top held it down (its picture's size)
  });
}

// The pieces' blocking segments, and their height bands (null = full height).
// Each piece's image also learns its lift (drawn bigger the higher it is, as
// seen from above) and its elevation (By height).
function fragmentBandsShape(doorDoc, kind, pieces) {
  const bands = fragmentBands(doorDoc, kind, pieces);
  if (bands) {
    const { floor } = doorElevations(doorDoc);
    const H = doorHeightUnits(doorDoc) || 1;
    pieces.forEach((p, i) => {
      p.liftUnits = Math.max(bands[i].bottom - floor, 0);
      // Picture size by how hard Height Scatter threw it (1.47.6), even where
      // the wall's top holds it lower: looks only; blocking and elevation
      // keep its real band. A low room's pieces still read as flung up.
      p.liftShare = Math.max(bands[i].thrown ?? p.liftUnits, p.liftUnits) / H;
      // Drawn at its top (1.47.3): seen from above a piece covers whatever
      // is lower than its top under it, as an overhead tile at its elevation
      // does (tall Piece Scale pieces standing on the floor now cover tokens
      // and fade when one stands among them).
      p.elevation = bands[i].top;
      p.muralBand = { bottom: bands[i].bottom, top: bands[i].top };   // 1.47.42: doorPieces reports it
    });
  }
  const particles = [], particleBounds = [];
  pieces.forEach((p, i) => { if (!p.hidden) { particles.push(p.segment); particleBounds.push(bands ? bands[i] : null); } });
  return bands ? { particles, particleBounds } : { particles };
}

// Blast is always chaotic; Randomness makes it wilder. Sci-fi goes from a
// perfect ring (0) to a scattered swarm (1).
function fragmentLayout(doorDoc, coords, kind, direction) {
  const { fragmentRandomness: barRandomness, fragmentSeed: barSeed, fragmentDensity } = doorFlags(doorDoc);
  const side = Number(direction) === 2 || Number(direction) === -1 ? -1 : 1;
  const spray = doorSpray(doorDoc, kind);
  const omni = spray === "omni";
  const seeds = fragmentSeeds(doorDoc.id, fragmentCount(coords, fragmentDensity), kind, barSeed);
  const chaos = kind === BLAST ? 0.6 + 0.4 * barRandomness : barRandomness;
  const maxSpread = kind === BLAST ? 1.0 + 0.4 * barRandomness : 1.3;
  const targets = fragmentTargets(coords, seeds, blastRadiusPx(doorDoc), side, omni, chaos, maxSpread, spray === "spiral");
  return { seeds, targets, maxDelay: kind === BLAST ? 0.15 : 0.3 * barRandomness };
}

// The openness (share of the duration) at which a blast door explodes.
function blastExplodesAt(duration) {
  const ms = Number(duration) > 0 ? Number(duration) : 1500;
  const explosionMs = ms < BLAST_SIMPLE_UNDER_MS ? ms : Math.min(BLAST_EXPLOSION_MS, ms);
  return 1 - explosionMs / ms;
}

// The bashes before a blast door bursts: [{ at (openness), strength (0..1) }],
// evenly spaced, harder each time. None when it just explodes (under 1 s).
function blastKnocks(duration) {
  const ms = Number(duration) > 0 ? Number(duration) : 1500;
  const pre = blastExplodesAt(ms);
  if (!(pre > 0)) return [];
  const n = Math.max(1, Math.floor((pre * ms) / BLAST_BASH_EVERY_MS));
  return Array.from({ length: n }, (_, k) => ({ at: (pre * (k + 1)) / (n + 1), strength: 0.15 + 0.45 * ((k + 1) / n) }));
}

function blastShape(doorDoc, coords, openness, leafConfig, closedBars) {
  const doorway = { segment: [...coords], window: [0, 1] };
  const { seeds, targets, maxDelay } = fragmentLayout(doorDoc, coords, BLAST, leafConfig.direction);
  // Blown open: nothing left to draw (but Foundry's image stays hidden too).
  if (openness >= 1) return { leaves: [], bars: [], images: { pieces: fragmentPieces(seeds, targets, 1, true, maxDelay) } };
  if (openness <= 0) return { leaves: [doorway], bars: closedBars, images: { pieces: fragmentPieces(seeds, targets, 0, true, maxDelay) } };
  const duration = Number(leafConfig.duration) > 0 ? Number(leafConfig.duration) : 1500;
  const pre = blastExplodesAt(duration); // openness at which it explodes
  if (openness < pre) {
    // Bashes: evenly spaced knocks, each briefly punching out more chunks.
    const halfWidth = BLAST_BASH_MS / duration / 2;
    const seed = doorFlags(doorDoc).fragmentSeed;
    let knocked = null;
    for (const [k, { at, strength }] of blastKnocks(duration).entries()) {
      if (Math.abs(openness - at) > halfWidth) continue;
      const random = seededRandom(`${doorDoc.id}:bash:${k}:${seed}`);
      knocked = new Set(seeds.map((_, i) => i).filter(() => random() < strength));
    }
    const pieces = fragmentPieces(seeds, targets, 0, true, maxDelay).map((p, i) => ({ ...p, hidden: knocked?.has(i) ?? false }));
    return { leaves: [{ ...doorway, moveOnly: true }], bars: [], ...fragmentBandsShape(doorDoc, BLAST, pieces), images: { pieces } };
  }
  const pieces = fragmentPieces(seeds, targets, (openness - pre) / (1 - pre), true, maxDelay);
  return { leaves: [], bars: [], ...fragmentBandsShape(doorDoc, BLAST, pieces), images: { pieces, byHeight: true } };
}

function scifiShape(doorDoc, coords, openness, leafConfig, closedBars) {
  const doorway = { segment: [...coords], window: [0, 1] };
  const { seeds, targets, maxDelay } = fragmentLayout(doorDoc, coords, SCIFI, leafConfig.direction);
  // Slamming shut (Closing Echo): every piece arrives together, at speed.
  const grow = doorFlags(doorDoc).pieceScale ?? 1;
  const pieces = fragmentPieces(seeds, targets, Math.max(openness, 0), false, leafConfig.slam ? 0 : maxDelay, !!leafConfig.slam, grow);
  if (openness <= 0) return { leaves: [doorway], bars: closedBars, images: { pieces } };
  const leaves = openness < SCIFI_PASSABLE_AT ? [{ ...doorway, moveOnly: true }] : [];
  // Each piece at its own height (1.47.3: always; "By size", where Piece
  // Scale above 100% floated every piece overhead at once, is gone): drawn
  // among tokens by its elevation, fading while one of your lower tokens is
  // under it, and blocking within its own height band.
  const bands = fragmentBandsShape(doorDoc, SCIFI, pieces);
  const ring = doorFlags(doorDoc).fragmentRing && !(grow > 1) ? closedRing(pieces, coords, bands) : null;
  return { leaves, bars: [], ...bands, ...(ring ? ring : {}), images: { pieces, byHeight: true } };
}

// Closed Ring (1.47.31; movement only since 1.47.33, Jarminator: "an
// impassable one, not a visible closure"): a landed Sci-fi ring tokens can't
// slip through. Movement-only edges along each landed piece and across each
// gap to its neighbour round the doorway's middle; sight, light and sound
// still pass between the pieces as before. A gap is joined only between two
// pieces that have both landed, so the ring closes as they arrive and opens
// as they leave. Each join stands from the lower piece's bottom to the
// higher one's top. Not when the pieces float overhead (Piece Scale over 100%).
// -> { ringGaps: [segment], ringGapBounds: [band | null] } or null.
function closedRing(pieces, coords, bands) {
  const [x1, y1, x2, y2] = coords;
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
  const boundsOf = new Map();
  if (bands.particleBounds) {
    let j = 0;
    pieces.forEach((p, i) => { if (!p.hidden) boundsOf.set(i, bands.particleBounds[j++]); });
  }
  const shown = pieces.map((p, i) => ({ p, i })).filter(({ p }) => !p.hidden);
  if (shown.length < 3) return null;
  const angle = ({ p }) => { const [ax, ay, bx, by] = p.segment; return Math.atan2((ay + by) / 2 - my, (ax + bx) / 2 - mx); };
  shown.sort((a, b) => angle(a) - angle(b));
  const ringGaps = [], ringGapBounds = [];
  shown.forEach((a, k) => {
    const b = shown[(k + 1) % shown.length];
    if (a.p.flown >= 1) { ringGaps.push([...a.p.segment]); ringGapBounds.push(boundsOf.get(a.i) ?? null); }   // the piece itself
    if (!(a.p.flown >= 1 && b.p.flown >= 1)) return;
    const [a1x, a1y, a2x, a2y] = a.p.segment, [b1x, b1y, b2x, b2y] = b.p.segment;
    let best = null;
    for (const [px, py] of [[a1x, a1y], [a2x, a2y]]) for (const [qx, qy] of [[b1x, b1y], [b2x, b2y]]) {
      const d = Math.hypot(qx - px, qy - py);
      if (!best || d < best.d) best = { d, seg: [px, py, qx, qy] };
    }
    if (best.d < 1) return;   // touching already
    ringGaps.push(best.seg);
    const ba = boundsOf.get(a.i), bb = boundsOf.get(b.i);
    ringGapBounds.push(ba && bb ? { bottom: Math.min(ba.bottom, bb.bottom), top: Math.max(ba.top, bb.top), frame: ba.frame ?? bb.frame } : null);
  });
  return ringGaps.length ? { ringGaps, ringGapBounds } : null;
}

// ---------------------------------------------------------------------------
// Revolving door
// ---------------------------------------------------------------------------

// The wall is the drum's diameter. Wings (3 to 6) meet at its middle, and
// two curved drum walls bulge out from the wall's ends on both sides, each a
// little wider than the gap between wings, so a wing always seals it: you
// never see straight through. Opening and closing each turn it one wing on
// (Open Direction picks the way); walking through pushes it round one wing,
// the way the token pushes. It doesn't carry tokens. `turn` is in wings
// (signed). The drum always blocks movement; the wings don't when it can be
// walked through.
const REVOLVING_SEAL = 0.06;   // radians the drum reaches past a resting wing
const REVOLVING_DRUM_STEPS = 6; // segments per drum wall
const REVOLVING_DRUM_THICKNESS = 0.6; // x the door's thickness

function revolvingShape(coords, wings, turn = 0) {
  const [x1, y1, x2, y2] = coords;
  const L = Math.hypot(x2 - x1, y2 - y1) || 1;
  const ux = (x2 - x1) / L, uy = (y2 - y1) / L, nx = -uy, ny = ux;
  const cx = (x1 + x2) / 2, cy = (y1 + y2) / 2, R = L / 2;
  const n = Math.min(Math.max(Math.round(wings) || DEFAULT_WINGS, MIN_WINGS), MAX_WINGS);
  const step = (2 * Math.PI) / n;
  const at = a => [cx + R * (Math.cos(a) * ux + Math.sin(a) * nx), cy + R * (Math.cos(a) * uy + Math.sin(a) * ny)];
  const leaves = [], pieces = [];
  for (let k = 0; k < n; k++) {
    const segment = [cx, cy, ...at(step / 2 + k * step + turn * step)];
    leaves.push({ segment, window: [0.5, 1] });
    pieces.push({ segment, window: [0.5, 1] });
  }
  const half = step / 2 + REVOLVING_SEAL;
  for (const mid of [0, Math.PI]) {             // around the c[2] end, then the c[0] end
    const steps = Math.max(2, Math.round(REVOLVING_DRUM_STEPS / (typeof pieceDetail === "function" ? pieceDetail() : 1)));
    for (let j = 0; j < steps; j++) {
      const a0 = mid - half + (2 * half * j) / steps, a1 = mid - half + (2 * half * (j + 1)) / steps;
      const segment = [...at(a0), ...at(a1)];
      const window = [j / steps, (j + 1) / steps];
      leaves.push({ segment, window, keepMove: true });
      pieces.push({ segment, window, thickness: REVOLVING_DRUM_THICKNESS });
    }
  }
  return { leaves, bars: [], images: { pieces } };
}

// ---------------------------------------------------------------------------
// Airlock
// ---------------------------------------------------------------------------

// A curved shell across the doorway: seen from above, an arc from one end of
// the wall to the other, bulging `arcDeg` degrees (10 = nearly flat, 180 = a
// half circle) to one side (`flip` = the other). It opens by turning along its
// own circle into a pocket in the wall: a single shell toward one end (Open
// Direction picks which), a double one splitting in the middle, each half
// toward its own end. Whatever has passed the door's end is inside the wall:
// neither drawn nor blocking. Closed, it blocks along its curve (not the
// straight wall), so nothing stands inside the bulge. Pieces: short straight
// chords of the arc, the same ones for blocking and the picture.
const AIRLOCK_PIECE_DEG = 10;   // about one piece per this much arc
const AIRLOCK_MIN_PIECES = 4;

function airlockArcGeometry(coords, arcDeg, flip) {
  const [x1, y1, x2, y2] = coords;
  const L = Math.hypot(x2 - x1, y2 - y1) || 1;
  const ux = (x2 - x1) / L, uy = (y2 - y1) / L;
  const side = flip ? -1 : 1, nx = -uy * side, ny = ux * side;  // the bulge side
  const theta = Math.min(Math.max(Number(arcDeg) || DEFAULT_AIRLOCK_ARC, MIN_AIRLOCK_ARC), MAX_AIRLOCK_ARC) * Math.PI / 180;
  const R = (L / 2) / Math.sin(theta / 2);
  const back = R * Math.cos(theta / 2);                           // the circle's centre, behind the wall line
  const cx = (x1 + x2) / 2 - nx * back, cy = (y1 + y2) / 2 - ny * back;
  const a0 = Math.atan2(y1 - cy, x1 - cx);
  // Which way round the circle the shell runs from the c[0] end: through the bulge.
  const apex = [(x1 + x2) / 2 + nx * (R - back), (y1 + y2) / 2 + ny * (R - back)];
  const mid = a0 + theta / 2;
  const sigma = Math.hypot(cx + R * Math.cos(mid) - apex[0], cy + R * Math.sin(mid) - apex[1]) < L * 1e-3 + 0.5 ? 1 : -1;
  const point = u => [cx + R * Math.cos(a0 + sigma * u * theta), cy + R * Math.sin(a0 + sigma * u * theta)];
  return { theta, R, cx, cy, point };
}

// The pod a roofed Airlock covers: its shell's arc, closed by the doorway.
function airlockRoof(coords, arcDeg, flip) {
  const { point } = airlockArcGeometry(coords, arcDeg, flip);
  const n = 24;
  return Array.from({ length: n + 1 }, (_, i) => point(i / n));
}

function airlockPieceCount(arcDeg, isDoubleDoor) {
  const n = Math.max(AIRLOCK_MIN_PIECES, Math.round((Number(arcDeg) || DEFAULT_AIRLOCK_ARC) / (AIRLOCK_PIECE_DEG * (typeof pieceDetail === "function" ? pieceDetail() : 1))));
  return isDoubleDoor ? n + (n % 2) : n;
}

// `openness` 0..1. `dir` +1: a single shell turns toward the c[2] end, -1 toward c[0].
function airlockShape(coords, openness, arcDeg, flip, isDoubleDoor, dir = 1) {
  const o = Math.min(Math.max(openness, 0), 1);
  const { point } = airlockArcGeometry(coords, arcDeg, flip);
  const n = airlockPieceCount(arcDeg, isDoubleDoor);
  // Stretches of the shell (t: 0 = its c[0] end .. 1 = its c[2] end) still in
  // the doorway, each with where on the doorway's arc (u) its t lands.
  const parts = isDoubleDoor
    ? [{ from: o / 2, to: 0.5, shift: -o / 2, count: n / 2, full: 0.5 }, { from: 0.5, to: 1 - o / 2, shift: o / 2, count: n / 2, full: 0.5 }]
    : dir >= 0 ? [{ from: 0, to: 1 - o, shift: o, count: n, full: 1 }] : [{ from: o, to: 1, shift: -o, count: n, full: 1 }];
  const leaves = [], pieces = [];
  for (const { from, to, shift, count, full } of parts) {
    // What's left in the doorway keeps pieces of about the same arc (a
    // sliver is one piece, not many too short to block); the rest are
    // hidden, so the picture keeps its piece count.
    const used = to - from > 1e-4 ? Math.min(Math.max(Math.ceil(count * (to - from) / full - 1e-9), 1), count) : 0;
    for (let k = 0; k < count; k++) {
      if (k >= used) { pieces.push({ segment: [...coords], window: [0, 1], hidden: true }); continue; }
      const ta = from + (to - from) * (k / used), tb = from + (to - from) * ((k + 1) / used);
      const segment = [...point(ta + shift), ...point(tb + shift)];
      leaves.push({ segment, window: [ta, tb] });
      pieces.push({ segment, window: [ta, tb] });
    }
  }
  return { leaves, bars: [], images: { pieces } };
}

// ---------------------------------------------------------------------------
// Garage door
// ---------------------------------------------------------------------------

// A door rolling up from the floor. Through the widening gap you first see
// only the floor just past the door; the view reaches further ever faster as
// the gap nears eye height — so the reveal (same boundary as ascend, out to
// Reveal Distance) starts slow and accelerates. Tokens can duck under before
// it is fully open.
const GARAGE_REVEAL_POWER = 2;   // how late the view races out
const GARAGE_PASSABLE_AT = 0.7;  // openness at which tokens fit underneath

// The door image rolls up like a sectional garage door: GARAGE_PANELS
// panels ride up the doorway and along ceiling tracks into the garage (Open
// Direction picks the inside), top panel first. From above, a panel still
// going up is edge-on (only the door's top edge shows, in the doorway); once
// on the tracks it lies flat and shows its full depth. Fully open the panels
// lie end to end, reaching GARAGE_REACH_FT in, drawn above tokens (fading
// while your token is underneath). Slice: each panel shows its own band of
// the texture; Tile: the whole texture on each.
const GARAGE_REACH_FT = 11; // how far the raised door reaches into the garage
const GARAGE_PANELS = 4;
const GARAGE_STRIP_FADE = 0.25; // the doorway strip fades over the last 25% of opening

// Which side of the doorway Open Direction points to (+1 / -1).
function openSide(direction) {
  return Number(direction) === 2 || Number(direction) === -1 ? -1 : 1;
}

function garagePanels(coords, openness, side) {
  const [x1, y1, x2, y2] = coords;
  const L = Math.hypot(x2 - x1, y2 - y1) || 1;
  const ux = (x2 - x1) / L, uy = (y2 - y1) / L, nx = -uy * side, ny = ux * side;
  const d = canvas.dimensions;
  const H = GARAGE_REACH_FT * (d?.distancePixels ?? (d ? d.size / d.distance : 20)); // the door's height, laid flat
  const o = Math.min(Math.max(openness, 0), 1);
  const n = GARAGE_PANELS, h = H / n, travel = o * H;
  // The door's top edge, while any of it is still standing in the doorway.
  // It fades over the last stretch (the bottom panel leaving the doorway)
  // rather than vanishing the moment the door is up.
  const strip = Math.min(Math.max((1 - o) / GARAGE_STRIP_FADE, 0), 1);
  const pieces = [{ segment: [...coords], window: [0, 1], hidden: strip <= 0, alpha: strip }];
  let deepest = 0;
  for (let k = 0; k < n; k++) {                   // k = 0: the top panel
    const lo = H - (k + 1) * h + travel;          // along the track: up H, then inward
    const near = Math.max(lo - H, 0), far = Math.max(lo + h - H, 0);
    const mid = (near + far) / 2;
    deepest = Math.max(deepest, far);
    pieces.push({
      segment: [x1 + nx * mid, y1 + ny * mid, x2 + nx * mid, y2 + ny * mid],
      window: [0, 1], heightPx: far - near, band: [k / n, (k + 1) / n], hidden: far - near < 0.5
    });
  }
  const fade = deepest > 0
    ? { x: (x1 + x2) / 2 + nx * deepest / 2, y: (y1 + y2) / 2 + ny * deepest / 2, ux, uy, halfLength: L / 2, halfDepth: deepest / 2 }
    : null;
  return { pieces, overhead: o > 0, fade };
}

// ---------------------------------------------------------------------------
// Curtains
// ---------------------------------------------------------------------------

// A curtain gathers toward its anchor end and folds as it goes. Its length
// never changes, so the less room it has the deeper the zigzag, and the folds
// throw real shadows. Fully open it stays bunched. Where it gathers:
//   single: the c[0] end (the c[2] end when the door's direction is reversed)
//   double: both ends — or, reversed, both halves draw into the middle and
//           finish as one thin bunch in the centre of the doorway.
const CURTAIN_GATHER = 0.8;   // fully open, a curtain bunches into 20% of its width
// Animation Strength scales the gather: the bunch is 20% of the width at 1,
// half that at 2, 40% at 0.5 (never tighter than 5%).
function curtainGather(strength = 1) {
  const st = Math.max(Number(strength) || 1, 0.05);
  return Math.min(Math.max(1 - (1 - CURTAIN_GATHER) / st, 0), 0.95);
}
const CURTAIN_PLEAT_PX = 40;  // roughly one fold per this much curtain

// Fold depth so a zigzag of n segments across `span` has total length `len`.
// First and last segments rise `a` (from the wall line to a fold), the rest 2a.
function foldDepth(len, span, n) {
  const dx = span / n;
  const total = a => 2 * Math.hypot(dx, a) + (n - 2) * Math.hypot(dx, 2 * a);
  if (total(0) >= len) return 0;
  let lo = 0, hi = len;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (total(mid) < len) lo = mid; else hi = mid;
  }
  return lo;
}

// The curtain's folds at `openness` (0 closed .. 1 open): [{ segment, window }]
// where window is the stretch of doorway (0 = c[0] end, 1 = c[2] end) that
// piece of fabric covers when the curtain is flat, start to end.
function curtainFolds(coords, openness, isDoubleDoor, reversed, alwaysPleated = false, strength = 1) {
  const [x1, y1, x2, y2] = coords;
  const L = Math.hypot(x2 - x1, y2 - y1);
  if (L <= 0) return [];
  const ux = (x2 - x1) / L, uy = (y2 - y1) / L;
  const nx = -uy, ny = ux;
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
  // [anchor x, anchor y, direction x, direction y, length, anchor's doorway fraction, fraction step sign]
  const panels = isDoubleDoor
    ? reversed
      ? [[mx, my, -ux, -uy, L / 2, 0.5, -1], [mx, my, ux, uy, L / 2, 0.5, 1]]
      : [[x1, y1, ux, uy, L / 2, 0, 1], [x2, y2, -ux, -uy, L / 2, 1, -1]]
    : reversed ? [[x2, y2, -ux, -uy, L, 1, -1]] : [[x1, y1, ux, uy, L, 0, 1]];
  const open = Math.min(Math.max(openness, 0), 1);
  const folds = [];
  for (const [ax, ay, dx, dy, len, f0, sign] of panels) {
    const span = len * (1 - curtainGather(strength) * open);
    const n = 2 * Math.max(2, Math.round(len / (CURTAIN_PLEAT_PX * (typeof pieceDetail === "function" ? pieceDetail() : 1))));
    const depth = foldDepth(len, span, n);
    const fracAt = fabric => f0 + sign * fabric / L; // doorway fraction of a point `fabric` px along
    if (depth < 0.5 && !alwaysPleated) {             // flat: one straight edge
      folds.push({ segment: [ax, ay, ax + dx * span, ay + dy * span], window: [fracAt(0), fracAt(len)] });
      continue;
    }
    let prev = [ax, ay], used = 0;
    for (let i = 1; i <= n; i++) {
      const along = span * i / n;
      const off = i === n || depth < 0.5 ? 0 : (i % 2 ? depth : -depth);
      const pt = [ax + dx * along + nx * off, ay + dy * along + ny * off];
      const piece = Math.hypot(pt[0] - prev[0], pt[1] - prev[1]);
      folds.push({ segment: [...prev, ...pt], window: [fracAt(used), fracAt(used + piece)] });
      used += piece;
      prev = pt;
    }
  }
  return folds;
}

// ---------------------------------------------------------------------------
// Iris
// ---------------------------------------------------------------------------

// A circular aperture centred on the middle of the doorway. Where the circle
// meets the doorway the door splits and slides apart from the centre — a slow
// double slide over the whole duration — and beyond the door only what lies
// inside the circle can be seen, so the view grows with the opening instead
// of racing ahead of it. The circle starts at the opening's width and only
// late in the animation accelerates out toward Reveal Distance. Movement is
// blocked until the door is fully open.
//
// Sealing: on each side the boundary is a half circle from (middle - r) to
// (middle + r) along the doorway line. While r is inside the doorway its ends
// land on the sliding halves; once past the door's ends they land on the wall
// line. Either way every sight line through the opening has to cross it.
const IRIS_CIRCLE_POWER = 3; // how late the circle accelerates past the opening

// The door image, seen from above, opens like a camera iris: it is cut into
// blades that peel away from the middle outward as the opening reaches them,
// each swirling round the doorway's middle (Open Direction picks the way)
// while turning and growing, until they overlap in a ring around the opening,
// drawn overhead (fading while your token is underneath).
const IRIS_BLADE_PX = 25;       // roughly one blade per this much door
const IRIS_RING = 1.15;         // the ring's radius, x half the door's width
const IRIS_BLADE_OVERLAP = 1.7; // blades grow to overlap this much round the ring
const IRIS_BLADE_TILT = Math.PI / 9; // open blades lean in from the ring's tangent
const IRIS_BLADE_THICKEN = 2;

function irisBladeCount(coords) {
  const n = 2 * Math.round(segmentLength(coords) / (IRIS_BLADE_PX * (typeof pieceDetail === "function" ? pieceDetail() : 1)) / 2);
  return Math.min(Math.max(n, 4), 16);
}

// `scale` (Piece Scale, 1.44): each blade, fully open, at this many times its
// closed size, length and thickness alike, growing as it moves; null = the
// type's own (blades stretch to overlap round the ring and thicken).
function irisBlades(coords, openness, count, swirl, scale = null) {
  const [x1, y1, x2, y2] = coords;
  const L = Math.hypot(x2 - x1, y2 - y1) || 1;
  const ux = (x2 - x1) / L, uy = (y2 - y1) / L;
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
  const doorAngle = Math.atan2(uy, ux);
  const o = Math.min(Math.max(openness, 0), 1);
  const half = count / 2, w = L / count, R = (L / 2) * IRIS_RING;
  const openLength = ((2 * Math.PI * R) / count) * IRIS_BLADE_OVERLAP;
  const pieces = [];
  for (let i = 0; i < count; i++) {
    const s = (i + 0.5) * w - L / 2;             // from the middle, along the door
    const j = Math.min(Math.floor(Math.abs(s) / w), half - 1); // 0 = a middle blade
    const r0 = Math.abs(s), a0 = s >= 0 ? 0 : Math.PI;
    const a1 = a0 + swirl * Math.PI * ((j + 0.5) / half); // together they fill the ring
    const startsAt = j / half;                   // when the opening reaches its inner edge
    const u = Math.min(Math.max((o - startsAt) / (1 - startsAt), 0), 1);
    const e = 1 - Math.pow(1 - u, 3);
    const r = r0 + (R - r0) * e, a = a0 + (a1 - a0) * e;
    const cx = mx + r * Math.cos(doorAngle + a), cy = my + r * Math.sin(doorAngle + a);
    const facing = doorAngle + (a - a0) + swirl * (Math.PI / 2 - IRIS_BLADE_TILT) * e;
    const grown = scale === null ? null : 1 + (scale - 1) * e;
    const len = grown === null ? (w + (openLength - w) * e) / 2 : (w * grown) / 2;
    pieces.push({
      segment: [cx - Math.cos(facing) * len, cy - Math.sin(facing) * len, cx + Math.cos(facing) * len, cy + Math.sin(facing) * len],
      window: [i / count, (i + 1) / count],
      thickness: grown === null ? 1 + (IRIS_BLADE_THICKEN - 1) * e : grown
    });
  }
  const reach = scale === null ? openLength : w * Math.max(scale, 1);
  return { pieces, overhead: o > 0, fade: o > 0 ? { x: mx, y: my, r: R + reach / 2 } : null };
}

// The two sliding halves and the circle's radius at `openness`.
function irisAperture(coords, openness, revealPx) {
  const [x1, y1, x2, y2] = coords;
  const L = Math.hypot(x2 - x1, y2 - y1);
  const ux = (x2 - x1) / L, uy = (y2 - y1) / L;
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
  const half = (L / 2) * openness;                       // half-width of the opening
  const radius = half + Math.max(revealPx, 0) * Math.pow(openness, IRIS_CIRCLE_POWER);
  const f = 0.5 - half / L;                              // doorway fraction where each half ends
  return {
    radius,
    leaves: [
      { segment: [x1, y1, mx - ux * half, my - uy * half], window: [0, f] },
      { segment: [mx + ux * half, my + uy * half, x2, y2], window: [1 - f, 1] }
    ]
  };
}

// The bar segments visible on one leaf right now.
// The gaps between bars: [[from, to]] over 0..1 (bars sorted, may overlap).
function barGaps(bars) {
  const sorted = [...bars].map(([a, b]) => [Math.min(a, b), Math.max(a, b)]).sort((p, q) => p[0] - q[0]);
  const out = [];
  let at = 0;
  for (const [a, b] of sorted) { if (a > at + 1e-6) out.push([at, a]); at = Math.max(at, b); }
  if (at < 1 - 1e-6) out.push([at, 1]);
  return out;
}

function barSegments({ segment, window: [w0, w1] }, bars) {
  if (w1 < w0) { // fabric running toward c[0]: flip so the window ascends
    const [ax, ay, bx, by] = segment;
    return barSegments({ segment: [bx, by, ax, ay], window: [w1, w0] }, bars);
  }
  const span = w1 - w0;
  if (span <= 1e-6) return [];
  const [ax, ay, bx, by] = segment;
  const at = s => [ax + (bx - ax) * s, ay + (by - ay) * s];
  const out = [];
  for (const [b0, b1] of bars) {
    const lo = Math.max(b0, w0), hi = Math.min(b1, w1);
    if (hi <= lo) continue;
    out.push([...at((lo - w0) / span), ...at((hi - w0) / span)]);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Init: settings, API, libWrapper patch
// ---------------------------------------------------------------------------

// Which version is running, at the top of the console (always, not only with Debug).
Hooks.once("init", () => {
  const mod = game.modules.get(MODULE_ID);
  console.log(`%c${mod?.title ?? "Slow Doors"} ${mod?.version ?? ""}`, "font-weight: bold; color: #c9a227;");
});

Hooks.once("init", () => {
  game.settings.register(MODULE_ID, "globalDisable", {
    name: "SLOWDOORS.Settings.GlobalDisable.Name",
    hint: "SLOWDOORS.Settings.GlobalDisable.Hint",
    scope: "world",
    config: true,
    type: Boolean,
    default: false,
    onChange: () => {
      resetAllAnimations();
      restoreDoorPanels(); // no-op while disabled; brings panels back on re-enable
    }
  });
  game.settings.register(MODULE_ID, "allDoors", {
    name: "SLOWDOORS.Settings.AllDoors.Name",
    hint: "SLOWDOORS.Settings.AllDoors.Hint",
    scope: "world",
    config: true,
    type: Boolean,
    default: true,
    onChange: value => {
      allDoorsDefault = value !== false;
      resetAllAnimations();
      restoreDoorPanels();   // door pictures follow within a moment (keepDoorImagesCurrent)
    }
  });
  allDoorsDefault = game.settings.get(MODULE_ID, "allDoors") !== false;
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
    // Read fresh every frame: a change shows on the next frame of a moving door.
  });
  game.settings.register(MODULE_ID, "debug", {
    name: "SLOWDOORS.Settings.Debug.Name",
    hint: "SLOWDOORS.Settings.Debug.Hint",
    scope: "client",
    config: true,
    type: Boolean,
    default: false
  });

  game.modules.get(MODULE_ID).api = api;

  // Door Animation Types this module adds (Door Configuration). The door
  // image borrows a core type's movement; the edges are this module's.
  const types = CONFIG.Wall?.animationTypes;
  const addType = (key, imageFrom, label) => {
    if (!types?.[imageFrom]) {
      console.warn(`${MODULE_ID} | CONFIG.Wall.animationTypes.${imageFrom} not found; the ${key} animation type is unavailable.`);
      return;
    }
    if (!types[key]) types[key] = { ...types[imageFrom], label };
  };
  addType(CURTAINS, "slide", "SLOWDOORS.AnimationTypes.Curtains");
  addType(IRIS, "ascend", "SLOWDOORS.AnimationTypes.Iris");       // lifts and fades like a portal
  addType(LOUVRES, "swivel", "SLOWDOORS.AnimationTypes.Louvres");
  addType(GARAGE, "ascend", "SLOWDOORS.AnimationTypes.Garage");
  addType(BLAST, "ascend", "SLOWDOORS.AnimationTypes.Blast");
  // A blasted door doesn't reassemble on screen: closing snaps the image
  // straight back. Apply the closing targets at once and animate nothing.
  if (types?.[BLAST]?.animate && types.ascend?.animate) {
    const ascendAnimate = types.ascend.animate;
    types[BLAST].animate = function (open, ...rest) {
      const attributes = ascendAnimate.call(this, open, ...rest);
      if (open || !Array.isArray(attributes)) return attributes;
      for (const a of attributes) {
        try { if (a?.parent && a.attribute) a.parent[a.attribute] = a.to; } catch { /* leave it to Foundry */ }
      }
      return [];
    };
  }
  addType(SCIFI, "ascend", "SLOWDOORS.AnimationTypes.Scifi");
  addType(REVOLVING, "swivel", "SLOWDOORS.AnimationTypes.Revolving");
  addType(AIRLOCK, "slide", "SLOWDOORS.AnimationTypes.Airlock");

  // Input lockout while a door is mid-transition (client-local, no socket).
  // MIXED because a locked-out click deliberately never reaches core.
  // libWrapper is a soft dependency: without it only the lockout is lost.
  lockoutAvailable = libWrapperCompat.register(MODULE_ID, "foundry.canvas.containers.DoorControl.prototype._onMouseDown", function (wrapped, event) {
    if (isGloballyDisabled()) return wrapped(event);
    const id = this.wall?.id || this.document?.id;
    // A click on a locked door (1.47.0): the Locked event, for the clicker's macros.
    const clicked = this.wall?.document || this.document;
    if (clicked?.ds === CONST.WALL_DOOR_STATES.LOCKED && doorFlags(clicked).enabled) {
      doorEvent(clicked, "locked", { runHere: true, userId: game.user?.id ?? null });
    }
    if (id && activeAnimations.has(id)) {
      const wallDoc = this.wall?.document || this.document;
      if (wallDoc && doorFlags(wallDoc).lockout) {
        log(`click on door=${id} blocked by lockout (mid-transition)`);
        event.preventDefault();
        event.stopPropagation();
        return false;
      }
    }
    return wrapped(event);
  }, "MIXED");

  libWrapperCompat.register(MODULE_ID, "foundry.canvas.containers.DoorControl.prototype.isVisible",
    doorControlVisible, "WRAPPER");

  // The placeables tab (V14 Walls tab) lists a named Slow Doors door by its
  // name instead of its id. MIXED: answers without asking further for those.
  try {
    libWrapperCompat.register(MODULE_ID, "foundry.applications.sidebar.tabs.WallTab.prototype._getEntryLabel",
      function (wrapped, entry, ...args) { return doorDisplayName(entry) ?? wrapped(entry, ...args); }, "MIXED");
  } catch (err) { log(`no Walls tab label to wrap: ${err?.message ?? err}`); }

  // MIXED, not WRAPPER: it deliberately answers "not included" without
  // asking the next wrapper (our light-only edges, reveal edges on the
  // viewer's own side). libWrapper requires a WRAPPER to always call through,
  // and unregisters one that doesn't (1.32.1).
  revealAvailable = libWrapperCompat.register(MODULE_ID,
    "foundry.canvas.geometry.ClockwiseSweepPolygon.prototype._testEdgeInclusion",
    revealEdgeInclusion, "MIXED", { perf_mode: "FAST" });
  if (revealAvailable) {
    try {
      libWrapperCompat.register(MODULE_ID, "foundry.canvas.geometry.ClockwiseSweepPolygon.prototype._identifyEdges",
        revealIdentifyEdges, "WRAPPER", { perf_mode: "FAST" });
    } catch (err) { log(`no _identifyEdges to wrap: ${err?.message ?? err}`); }
  }

  log(`init complete, click lockout ${lockoutAvailable ? "on" : "off"}, reveal ${revealAvailable ? "on" : "off"}`);
});

// The one warning for a missing soft dependency: console for everyone, a
// notification for the GM (who can install it).
Hooks.once("ready", () => {
  if (lockoutAvailable) return;
  const message = game.i18n.localize("SLOWDOORS.Warnings.NoLibWrapper");
  console.warn(`${MODULE_ID} | ${message}`);
  if (game.user.isGM) ui.notifications.warn(message);
});

// ---------------------------------------------------------------------------
// Wall Config dialog (wall-config.js)
// ---------------------------------------------------------------------------

installWallConfigUI({ MODULE_ID, doorFlags, isGloballyDisabled, MAX_BARS, MAX_REVEAL_DISTANCE, MAX_BLAST_RADIUS,
  MIN_AIRLOCK_ARC, MAX_AIRLOCK_ARC,
  MAX_PROXIMITY_DISTANCE, DOOR_EVENTS, isProximityDoor, MAX_DOOR_HEIGHT, doorBand, DOOR_FULL, autoDoorName, copyDoorSettings, pasteDoorSettings, copiedDoorSettings: () => copiedDoor, selectedDoors, MIN_PIECE_SCALE, MAX_PIECE_SCALE, MAX_FRAGMENT_LIFT, MIN_FRAGMENT_DENSITY, MAX_FRAGMENT_DENSITY, typeTexture, doorDisplayName,
  doorLightAvailable: () => penumbraCompat.readsHeightBounds() && revealAvailable, MAX_ECHO,
  isPassThroughDefault: doc => PASS_THROUGH_DEFAULT_TYPES.includes(doorAnimation(doc).animType), MIN_WINGS, MAX_WINGS, DEFAULT_WINGS });

// ---------------------------------------------------------------------------
// Resting panels and edge rebuilds
// ---------------------------------------------------------------------------

// A door at rest (not mid-transition) keeps a panel when:
//   - it is open: the swung/slid-away door still blocks along its own length;
//   - it is closed and barred: bars fill the doorway and the real Edge is held
//     fully open, so sight/light/sound pass through the gaps while the panel's
//     move-only Edge still stops tokens.
// A closed solid door has no panel; its real Edge does the blocking.
// Panels live only in the edge collections (never persisted), so any edge
// rebuild drops them. Returns the edge ids placed.
// A closed door keeps a panel (and holds its real Edge open) when it has to
// let something through: bars.
// The door's animation settings as the shape functions take them, read now.
function liveLeafConfig(doorDoc, duration) {
  const a = doorAnimation(doorDoc);
  return { strength: a.strength, direction: a.direction, animType: a.animType, isDoubleDoor: a.isDoubleDoor, duration };
}

function keepsClosedPanel(doorDoc, bars) {
  const type = doorAnimation(doorDoc).animType;
  // A revolving door or a curved airlock is never just its wall.
  return bars.length > 0 || type === REVOLVING || type === AIRLOCK;
}

function placeRestPanel(doorDoc) {
  if (!doorDoc.door) return [];
  if (!doorFlags(doorDoc).enabled) return [];
  const open = isOpen(doorDoc);
  // A destroyed door blocks nothing and has no panel, open or shut.
  if (isDestroyedDoor(doorDoc)) {
    if (!open) setRealEdgeSense(doorDoc, heldOpenSense());
    removeDoorImages(doorDoc.id);
    return [];
  }
  const bars = doorBarLayout(doorDoc);
  const revolving = doorAnimation(doorDoc).animType === REVOLVING;
  const passable = (!open || revolving) && isPassThroughDoor(doorDoc);
  if (!open && !keepsClosedPanel(doorDoc, bars)) {
    // Walk through: no movement block. Glass: no sight or light block.
    if (passable || isGlassDoor(doorDoc)) setRealEdgeSense(doorDoc, closedSense(doorDoc));
    drawRestImages(doorDoc); // no panel, but our pieces stay drawn
    return [];
  }
  const EdgeClass = realEdgeOf(doorDoc)?.constructor;
  if (!EdgeClass) return [];
  if (!open) setRealEdgeSense(doorDoc, heldOpenSense());
  const shape = doorPanelShape(doorDoc, [...doorDoc.c], 1, open ? 1 : 0, doorAnimation(doorDoc), bars);
  if (passable) shape.passable = true;
  return placeDoorPanel(EdgeClass, doorDoc, shape, senseOf(doorDoc)); // open reveal door: no panel
}

// Remove a door's panel and give its real Edge back the Wall's sense if closed
// (an open door's real Edge is core's, never touched).
function clearRestPanel(doorDoc) {
  deleteDoorEdges(doorDoc.id);
  if (doorDoc.door && !isOpen(doorDoc)) setRealEdgeSense(doorDoc, closedSense(doorDoc));
}

// Rebuild one resting door after its settings or geometry changed.
function refreshRestPanel(doorDoc) {
  if (!canvas.ready || !canvas.edges) return;
  clearRestPanel(doorDoc);
  if (!isGloballyDisabled()) placeRestPanel(doorDoc);
  refreshPerception(doorDoc);
}

function restoreDoorPanels({ refresh = true } = {}) {
  const placed = [];
  if (!canvas.ready || !canvas.edges || isGloballyDisabled()) return placed;
  for (const wall of canvas.walls.placeables) {
    if (!wall.isDoor) continue;
    if (activeAnimations.has(wall.id)) continue; // its own transition owns its edges
    placed.push(...placeRestPanel(wall.document));
  }
  if (refresh) refreshPerception();
  return placed;
}

// Re-apply everything this module keeps in the edge collections: resting
// panels, each running transition's current leaves, and the held-open real
// Edge for doors mid-close or closed-and-barred. Idempotent. Returns the
// synthetic edge ids placed.
function reapplyEdges() {
  if (!canvas.ready || !canvas.edges || isGloballyDisabled()) return [];
  const placed = restoreDoorPanels({ refresh: false });
  for (const anim of activeAnimations.values()) placed.push(...anim.reapply());
  return placed;
}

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

// One frame of a moving door: queue flags; Foundry applies them once on its
// own next render. Everything every frame — except with a Penumbra older
// than 0.11, which rebuilt every light's soft shadows each time an edge moved
// and stalled the whole canvas: then lights follow at most every
// LIGHT_FRAME_MS (shared by all moving doors). Penumbra 0.11+ says it handles
// moving edges itself (api.handlesMovingEdges), checked live each frame. The
// door's last frame always refreshes everything.
const LIGHT_FRAME_MS = 80;
let lastLightFrame = 0, lastSoundFrame = -Infinity;

// Lights and sounds are rebuilt only when one reaches what the door moves
// (this frame or the last: an edge leaving a light's reach must clear its
// shadow too). In a big scene most lights and sounds are nowhere near the
// door, and Foundry rebuilds every one of them when asked. Occlusion
// (overhead tiles fading for tokens) doesn't depend on doors, so it isn't
// asked for while one moves. The door's last frame refreshes everything.
const lastReach = new Map(); // doorId -> { light, sound } boxes from the previous frame

function movingDoorRefresh(doorDoc = null) {
  const now = performance.now();
  let wantLights = true, wantSounds = true;
  if (doorDoc) {
    const box = { light: placedBox(doorDoc, "light"), sound: placedBox(doorDoc, "sound") };
    const prev = lastReach.get(doorDoc.id);
    lastReach.set(doorDoc.id, box);
    wantLights = sourcesReach(lightSourcesNow(), unionBox(box.light, prev?.light));
    wantSounds = sourcesReach(soundSourcesNow(), unionBox(box.sound, prev?.sound));
  }
  const q = quality();
  const cap = Math.max(q.lightMs, penumbraCompat.wantsLightThrottle() ? LIGHT_FRAME_MS : 0);
  const lights = wantLights && (cap <= 0 || now - lastLightFrame >= cap);
  const soundCap = Number(q.soundMs) || 0;
  if (wantSounds && soundCap > 0) {
    if (now - lastSoundFrame >= soundCap) lastSoundFrame = now; else wantSounds = false;
  }
  if (lights) lastLightFrame = now;
  canvas.perception.update({
    initializeVision: true, refreshVision: true, refreshVisionSources: true,
    ...(lights ? { initializeLighting: true, refreshLighting: true, initializeLightSources: true, refreshLightSources: true } : {}),
    ...(wantSounds ? { initializeSounds: true, refreshSounds: true } : {})
  });
}

// The box around a door's own segment and the edges it has placed that
// block `sense` ("light" / "sound"), or null if none do.
function placedBox(doorDoc, sense) {
  const NONE = CONST.EDGE_SENSE_TYPES.NONE;
  let box = null;
  const grow = (x, y) => {
    if (!box) box = { minX: x, minY: y, maxX: x, maxY: y };
    else { box.minX = Math.min(box.minX, x); box.minY = Math.min(box.minY, y); box.maxX = Math.max(box.maxX, x); box.maxY = Math.max(box.maxY, y); }
  };
  const [x1, y1, x2, y2] = doorDoc.c;
  grow(x1, y1); grow(x2, y2);                       // its own edge changes sense at the start and end
  const collection = doorEdgeCollections(doorDoc)[0];
  for (const id of placedEdges.get(doorDoc.id) ?? []) {
    const e = collection?.get?.(id);
    if (!e?.a || (e[sense] ?? NONE) === NONE) continue;
    grow(e.a.x, e.a.y); grow(e.b.x, e.b.y);
  }
  return box;
}

function unionBox(a, b) {
  if (!a) return b ?? null;
  if (!b) return a;
  return { minX: Math.min(a.minX, b.minX), minY: Math.min(a.minY, b.minY), maxX: Math.max(a.maxX, b.maxX), maxY: Math.max(a.maxY, b.maxY) };
}

// Light (and darkness) sources and sound sources on the canvas now, or null
// when this Foundry doesn't expose them (then: always refresh).
function lightSourcesNow() {
  const fx = canvas.effects;
  if (!fx?.lightSources) return null;
  return [...(fx.lightSources.values?.() ?? fx.lightSources), ...(fx.darknessSources?.values?.() ?? fx.darknessSources ?? [])];
}
function soundSourcesNow() {
  const sounds = canvas.sounds?.placeables;
  if (!Array.isArray(sounds)) return null;
  return sounds.map(s => s.source).filter(Boolean);
}

// Whether any source's radius reaches the box. Unknown sources or radii count
// as reaching (better a refresh too many than a stale shadow).
function sourcesReach(sources, box) {
  if (!sources) return true;
  if (!box) return false;
  for (const src of sources) {
    if (src?.active === false) continue;
    const d = src?.data ?? src;
    const x = Number(d?.x), y = Number(d?.y), r = Number(d?.radius ?? src?.radius);
    if (!Number.isFinite(x) || !Number.isFinite(y) || !(r >= 0)) return true;
    const dx = Math.max(box.minX - x, 0, x - box.maxX), dy = Math.max(box.minY - y, 0, y - box.maxY);
    if (dx * dx + dy * dy <= r * r) return true;
  }
  return false;
}

// A moving door's edges move at most as often as the quality level says
// (doors with many edges, Sci-fi, Blast, Curtains, Louvres..., less often);
// their pictures still move every frame. Each move makes Foundry recompute
// sight (and nearby lights) with all those edges; at ~30 a second nobody
// sees the difference.
const MANY_EDGES = 12;
const lastEdgeFrame = new Map(); // doorId -> time its edges last moved

// Whether a moving door can be skipped this frame on this computer: token
// vision is on, this client has vision sources, none of them can see any of
// the area the door sweeps, and no light reaches that area (a light shining
// through the door could carry its shadow into view). Reveal doors (Ascend,
// Descend, Garage, Iris) are never skipped: their reveal reaches far beyond
// the doorway. A GM with no token selected sees everything: never skipped.
const SKIP_REVEAL_TYPES = ["ascend", "descend", GARAGE, IRIS];

function doorUnseen(doorDoc) {
  try {
    if (!canvas.visibility?.tokenVision) return false;
    if (SKIP_REVEAL_TYPES.includes(doorAnimation(doorDoc).animType)) return false;
    const sources = [...(canvas.effects?.visionSources?.values?.() ?? canvas.effects?.visionSources ?? [])].filter(v => v?.active !== false);
    if (!sources.length) return false;
    // The swept area: the door's box grown by its length (a swinging leaf, a revolving drum, an airlock pod).
    const [x1, y1, x2, y2] = doorDoc.c;
    const r = Math.hypot(x2 - x1, y2 - y1);
    const box = { minX: Math.min(x1, x2) - r, minY: Math.min(y1, y2) - r, maxX: Math.max(x1, x2) + r, maxY: Math.max(y1, y2) + r };
    if (sourcesReach(lightSourcesNow(), box)) return false;
    for (const src of sources) {
      const poly = src.los ?? src.shape;
      if (!poly?.points) return false;                       // can't tell: animate
      const b = poly.bounds;
      if (b && (b.x > box.maxX || b.y > box.maxY || b.x + b.width < box.minX || b.y + b.height < box.minY)) continue;
      const pts = poly.points;
      for (let i = 0; i < pts.length; i += 2) {
        if (pts[i] >= box.minX && pts[i] <= box.maxX && pts[i + 1] >= box.minY && pts[i + 1] <= box.maxY) return false;
      }
      const probes = [[(box.minX + box.maxX) / 2, (box.minY + box.maxY) / 2], [box.minX, box.minY], [box.maxX, box.minY], [box.minX, box.maxY], [box.maxX, box.maxY]];
      if (typeof poly.contains === "function" && probes.some(([x, y]) => poly.contains(x, y))) return false;
    }
    return true;
  } catch { return false; }
}

function edgesDue(doorId, now = performance.now()) {
  const q = quality();
  const ms = (placedEdges.get(doorId)?.length ?? 0) >= MANY_EDGES ? q.manyEdgeMs : q.edgeMs;
  if (!(ms > 0)) return true;
  if (now - (lastEdgeFrame.get(doorId) ?? -Infinity) < ms) return false;
  lastEdgeFrame.set(doorId, now);
  return true;
}

function forgetFrameTimes(doorId) {
  lastReach.delete(doorId);
  lastEdgeFrame.delete(doorId);
}

// Ticker callbacks outlive the scene; stop transitions before the canvas they
// draw into goes away. No handoff — that canvas state is being discarded.
Hooks.on("canvasTearDown", () => {
  cancelAllAnimations("cancelled");
  for (const id of [...doorImages.keys()]) removeDoorImages(id); // the canvas is going away with them
});

// One cheap check per frame for all overhead doors (a few objects at most).
Hooks.once("canvasReady", () => canvas.app.ticker.add(fadeOverheadDoors));

Hooks.on("canvasReady", () => {
  resetAllAnimations();
  restoreDoorPanels();
});

// ---------------------------------------------------------------------------
// Door transition
// ---------------------------------------------------------------------------

// Animate a door transition in either direction using a synthetic panel —
// fully owned by this module, never derived from the real Wall — that traces
// the moving leaf (or leaves) and keeps blocking throughout. A barred door's
// panel is barred the whole way (see placeDoorPanel).
//
// Opening: the real Edge goes non-blocking the instant `ds` flips, so the
// synthetic panel keeps the doorway blocked until the leaf has actually
// finished moving. It is deliberately NOT deleted once opening completes — a
// real door panel still physically exists (swung into the room, or resting at
// the wall it's connected to for a slide door) and still blocks sight/light
// along its own length. It stays until a close transition animates it back.
//
// Closing: the real Edge re-blocks instantly at the door's real (static)
// position — positionally correct but too early relative to the visual close.
// Its sense is held open for the duration (never its position) while the
// synthetic panel animates back to closed. Once it arrives a solid door hands
// blocking back to the real Edge and removes the panel; a barred door keeps
// both as they are (the closed barred rest state).
//
// No documents are created; the only external effect is local canvas state,
// so this needs no GM gating and no socket relay — every client runs its own
// copy in response to the same replicated `ds` change.
async function animateDoorEdges(doorDoc, targetState, duration, strength, animType, direction, { userId = null, loop = false } = {}) {
  const runHere = userId === game.user?.id;
  const finishedEvent = () => doorEvent(doorDoc, targetState === 1 ? "opened" : "closed", { runHere, userId });
  log(`animateDoorEdges: door=${doorDoc.id} targetState=${targetState} duration=${duration} strength=${strength} animType=${animType} direction=${direction}`);

  // A newer transition on the same door replaces the running one. The old one
  // skips its handoff: a closing handoff would re-block the real Edge
  // underneath the new transition. Like the door image, the new one reverses
  // from wherever the old one had got to (0 closed .. 1 open) instead of
  // jumping to the far end, and takes the full duration to get there.
  const interrupted = activeAnimations.get(doorDoc.id);
  const toOpenness = targetState === 1 ? 1 : 0;

  // Blast doors don't reassemble: closing is instant. The real Edge already
  // blocks (the door is closed), so just clear what the blast left behind.
  if (animType === BLAST && targetState === 0) {
    interrupted?.cancel("superseded");
    try { setRealEdgeSense(doorDoc, closedSense(doorDoc)); } catch { /* best-effort */ }
    deleteDoorEdgesOnly(doorDoc.id);
    drawRestImages(doorDoc);
    if (!activeAnimations.has(doorDoc.id)) markDoorBusy(doorDoc, false);
    if (canvas.ready) refreshPerception(doorDoc);
    log(`animateDoorEdges: blast door=${doorDoc.id} snapped closed`);
    finishedEvent();
    return;
  }
  // Nobody sees a door move on another scene or a level not being viewed:
  // it goes straight to its end state (no per-frame work), and its Opened /
  // Closed macro still fires when the animation would have finished.
  if (!doorInView(doorDoc)) {
    const ms = Number(duration) > 0 ? Number(duration) : 1500;
    if (doorDoc.parent === canvas.scene) {
      interrupted?.cancel("superseded");
      refreshRestPanel(doorDoc);
      markDoorBusy(doorDoc, false);
    }
    log(`animateDoorEdges: door=${doorDoc.id} not in view, jumped to its end state`);
    setTimeout(finishedEvent, ms);
    return;
  }
  const fromOpenness = Number.isFinite(interrupted?.openness) ? interrupted.openness : 1 - toOpenness;
  interrupted?.cancel("superseded");

  const originalCoords = [...doorDoc.c];
  const bars = doorBarLayout(doorDoc); // for the log; each frame reads its own
  // Closing with a Closing Echo on a door we draw: it speeds up into the
  // frame (not while the wall window's Loop runs it: no echoes there).
  const slams = targetState === 0 && !loop && slamsShut(doorDoc);

  // Resolve the Edge class from a live instance rather than a namespace path.
  const EdgeClass = realEdgeOf(doorDoc)?.constructor;
  if (!EdgeClass) {
    console.warn(`${MODULE_ID} | animateDoorEdges: no real edge found for door=${doorDoc.id}, aborting transition`);
    return;
  }

  if (debugEnabled()) {
    const { bottom, top } = wallProfile.getWallBounds(doorDoc);
    const levels = doorEdgeCollections(doorDoc).map(c => c.level?.id ?? "(viewed)").join(",");
    log(`animateDoorEdges: door=${doorDoc.id} bounds=${bottom}..${top} wallProfile=${wallProfile.isActive()} levels=${levels} bars=${bars.length}`);
  }

  let lastOpenness = fromOpenness;

  // Place the panel at `openness` (0 closed .. 1 open). The shape functions
  // take progress toward targetState, so convert. Returns the edge ids placed.
  // Every setting is read fresh each frame (type, strength, direction,
  // double door, bars, senses...), so changes show at once, mid-movement
  // included. Only the timing stays as it started.
  function placeLeaves(openness) {
    lastOpenness = openness;
    const progress = targetState === 1 ? openness : 1 - openness;
    const live = { ...liveLeafConfig(doorDoc, duration), slam: slams };
    const shape = doorPanelShape(doorDoc, originalCoords, progress, targetState, live, doorBarLayout(doorDoc));
    if (live.animType === REVOLVING && isPassThroughDoor(doorDoc)) shape.passable = true; // turning, it still lets tokens through
    return placeDoorPanel(EdgeClass, doorDoc, shape, senseOf(doorDoc));
  }

  // The blast event fires once, as the explosion starts.
  const explodesAt = animType === BLAST && targetState === 1 ? blastExplodesAt(duration) : null;
  let exploded = explodesAt === null || fromOpenness >= explodesAt;

  // Between edge moves, a many-edge door only redraws its picture.
  function drawLeaves(openness) {
    lastOpenness = openness;
    const progress = targetState === 1 ? openness : 1 - openness;
    const live = { ...liveLeafConfig(doorDoc, duration), slam: slams };
    drawShapeImages(doorDoc, doorPanelShape(doorDoc, originalCoords, progress, targetState, live, doorBarLayout(doorDoc)).images);
  }

  let skipped = false;
  function applyFrame(openness, heavy = false, last = false) {
    // Nobody here can see it, and no light carries it into view: nothing to
    // draw or rebuild. The first and last frames always run; coming into view
    // mid-move, it jumps to where it should be.
    if (!heavy && !last && doorUnseen(doorDoc)) {
      lastOpenness = openness;
      skipped = true;
      if (!exploded && openness >= explodesAt) { exploded = true; doorEvent(doorDoc, "blast", { runHere, userId }); }
      return;
    }
    const edges = heavy || last || skipped || edgesDue(doorDoc.id);
    skipped = false;
    if (edges) placeLeaves(openness);
    else drawLeaves(openness);
    if (!exploded && openness >= explodesAt) {
      exploded = true;
      doorEvent(doorDoc, "blast", { runHere, userId });
    }
    if (!edges) return;
    if (heavy) {
      // Start/end only. Running this every frame queues more work than the
      // renderer keeps up with and the display lags a whole transition behind.
      refreshPerception(doorDoc);
      return;
    }
    movingDoorRefresh(doorDoc);
    // Applies already-computed polygons to token show/hide — not a recompute.
    if (refreshOptions.tickRestrictVisibility) canvas.visibility?.restrictVisibility?.();
  }

  // Only closing needs the real Edge suppressed — opening goes non-blocking on
  // its own the instant `ds` flips. Caught here so a failure doesn't abort the
  // whole transition before the try/finally below.
  if (targetState === 0) {
    try { setRealEdgeSense(doorDoc, heldOpenSense()); }
    catch (err) { console.error(`${MODULE_ID} | failed to suppress the real edge for closing:`, err); }
  }

  const safeDuration = Number.isFinite(duration) && duration > 0 ? duration : 1500;
  const easeInOut = p => (p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2);
  // Blast and sci-fi doors time their own phases (bashes, explosion, drift),
  // so their openness is plain elapsed time.
  const ease = animType === BLAST || animType === SCIFI ? (p => p) : slams ? (p => p * p) : easeInOut;

  let anim = null;
  let outcome = "ended";
  try {
    applyFrame(fromOpenness, true);

    // Driven by canvas.app.ticker and this client's clock. No await, no
    // document I/O inside — nothing that can strand the finally below. Every
    // exit path goes through finish(), which always resolves.
    outcome = await new Promise((resolve) => {
      const start = performance.now();
      let done = false;
      const finish = (reason) => {
        if (done) return;
        done = true;
        canvas.app.ticker.remove(tick);
        resolve(reason);
      };
      const tick = () => {
        if (!canvas.ready || !doorDoc.parent?.walls.has(doorDoc.id)) return finish("ended");
        markDoorBusy(doorDoc, true);
        const linear = Math.min((performance.now() - start) / safeDuration, 1);
        try {
          applyFrame(fromOpenness + (toOpenness - fromOpenness) * ease(linear), false, linear >= 1);
        } catch (err) {
          console.error(`${MODULE_ID} | applyFrame failed mid-transition, ending early:`, err);
          return finish("ended");
        }
        if (linear >= 1) finish("complete");
      };
      anim = {
        targetState,
        get openness() { return lastOpenness; },
        cancel: finish,
        reapply() {
          if (targetState === 0) setRealEdgeSense(doorDoc, heldOpenSense());
          return placeLeaves(lastOpenness);
        }
      };
      activeAnimations.set(doorDoc.id, anim);
      // HIGH so this frame's edges are in place before normal-priority ticker
      // work, which includes Foundry's render-flag pass.
      canvas.app.ticker.add(tick, undefined, PIXI.UPDATE_PRIORITY.HIGH);
    });
  } finally {
    // A superseding transition may already own this slot.
    if (activeAnimations.get(doorDoc.id) === anim) activeAnimations.delete(doorDoc.id);
    if (!activeAnimations.has(doorDoc.id)) markDoorBusy(doorDoc, false);
    log(`animateDoorEdges: finishing door=${doorDoc.id} targetState=${targetState} outcome=${outcome}`);

    if (outcome === "superseded" || outcome === "cancelled") {
      // Whoever cancelled owns the cleanup (the new transition, or a reset
      // that removes every synthetic edge).
    } else {
      if (targetState === 0 && !keepsClosedPanel(doorDoc, doorBarLayout(doorDoc))) {
        // Solid door finished closing: the panel is back at the closed
        // position. Hand blocking back to the real Edge FIRST, then remove the
        // panel, so the doorway is never momentarily unblocked.
        try { setRealEdgeSense(doorDoc, closedSense(doorDoc)); }
        catch (err) { console.error(`${MODULE_ID} | failed to restore the real edge after closing:`, err); }
        deleteDoorEdgesOnly(doorDoc.id);
        drawRestImages(doorDoc); // our closed pieces stay, if this door uses them
      }
      // Opening finished, or a barred door finished closing: the panel stays
      // where it ended — that is the door's resting panel (none for a
      // reveal door, whose last frame placed nothing).
      if (canvas.ready) refreshPerception(doorDoc);
      if (outcome === "complete") {
        finishedEvent();
        if (targetState === 0 && !loop && !activeAnimations.has(doorDoc.id) && wantsCloseEcho(doorDoc)) closeEcho(doorDoc);
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Door events and macros
// ---------------------------------------------------------------------------

// Each door can run a macro on: opening, opened (animation finished),
// closing, closed, passThrough (a token walked through a closed curtain or
// louvre), proximity (a proximity door opened or closed itself) and blast
// (the moment a blast door explodes). Opening and closing macros also get
// `timing` (doorTiming): when things happen in the animation, so a macro can
// line up with it (sounds on each bash, a light as a garage door clears...). A macro runs ONCE, on the computer of
// whoever caused the event (the clicking user; the GM for proximity; the
// moving user for pass-through) — effects like Sequencer broadcast from
// there. It gets { door, wall, event, token, user } as variables.
// Every client also fires Hooks.callAll("slowDoors.<event>", door, context).

// When things happen in a door's animation, in ms from its start (a door
// starting fully closed or open): { duration, bashes: [{ at, strength }],
// blast }. bashes / blast: Blast doors opening (strength 0..1, harder each
// time); blast = when it explodes. Macros on Opening / Closing get this as
// `timing`; api.doorTiming(doorId, opening) gives it too.
function doorTiming(doorDoc, opening = true) {
  const { duration, animType } = doorAnimation(doorDoc);
  const ms = Number(duration) > 0 ? Number(duration) : 1500;
  const blastOpening = opening && animType === BLAST;
  return {
    duration: animType === BLAST && !opening ? 0 : ms,
    bashes: blastOpening ? blastKnocks(ms).map(k => ({ at: Math.round(k.at * ms), strength: Math.round(k.strength * 100) / 100 })) : [],
    blast: blastOpening ? Math.round(blastExplodesAt(ms) * ms) : null
  };
}

async function resolveDoorMacro(ref) {
  if (!ref || typeof ref !== "string") return null;
  if (ref.includes(".")) {
    try {
      const doc = await fromUuid(ref);
      if (doc?.documentName === "Macro") return doc;
    } catch { /* not a uuid: try it as a name */ }
  }
  return game.macros?.getName?.(ref) ?? null;
}

// Run a macro listed on a door (1.47.17). Core's execute() runs a Script
// macro only for a user with at least Limited ownership of it and the "Use
// Script Macros" permission, so a world macro the GM made (default
// ownership None) did nothing when a player clicked the door. Only a GM can
// edit a door's macro list, so a Script macro listed there is run here the
// way core runs one (the same variables, `this` = the macro), with the
// player's own permissions for whatever it does. Anything else, and anything
// the user may run anyway, goes through core.
const AsyncFunction = (async () => {}).constructor;
function runListedMacro(macro, context) {
  const allowed = typeof macro.canUserExecute === "function" ? macro.canUserExecute(game.user) : macro.canExecute !== false;
  if (allowed || macro.type !== "script" || typeof macro.command !== "string") return macro.execute(context);
  const { actor: givenActor = null, token: givenToken = null } = context;
  const speaker = globalThis.ChatMessage?.implementation?.getSpeaker?.({ actor: givenActor ?? undefined, token: givenToken ?? undefined }) ?? {};
  // As core: the token given (a door event's TokenDocument for pass-through), else the speaker's.
  const token = givenToken ?? (canvas.ready ? canvas.tokens?.get?.(speaker.token) : null) ?? null;
  const actor = givenActor ?? token?.actor ?? game.actors?.get?.(speaker.actor) ?? null;
  const character = game.user?.character ?? null;
  const fixed = ["speaker", "actor", "token", "character", "scope"];
  const names = Object.keys(context).filter(n => !fixed.includes(n) && /^[A-Za-z_$][\w$]*$/.test(n));
  log(`running "${macro.name}" for this player as listed on the door (not theirs to run from the hotbar)`);
  const fn = new AsyncFunction(...fixed, ...names, `{${macro.command}\n}`);
  return fn.call(macro, speaker, actor, token, character, context, ...names.map(n => context[n]));
}

function doorEvent(doorDoc, event, { runHere = false, token = null, userId = null, detail = null } = {}) {
  const context = { door: doorDoc, wall: doorDoc.object ?? null, event, token, user: game.users?.get?.(userId) ?? null, ...(detail ?? {}) };
  try { Hooks.callAll(`slowDoors.${event}`, doorDoc, context); }
  catch (err) { console.error(`${MODULE_ID} | a slowDoors.${event} hook failed:`, err); }
  if (!runHere) return;
  // Every macro listening for this event, started in list order (none waits
  // for the one before to finish: a macro timing sounds to the door would
  // hold the rest up).
  const refs = doorFlags(doorDoc).macroList.filter(e => e.macro && e.events.includes(event)).map(e => e.macro);
  if (!refs.length) return;
  (async () => {
    for (const ref of refs) {
      try {
        const macro = await resolveDoorMacro(ref);
        if (!macro) { console.warn(`${MODULE_ID} | door ${doorDoc.id}: no macro found for "${ref}" (${event})`); continue; }
        log(`running macro "${macro.name}" for ${event} on door=${doorDoc.id}`);
        Promise.resolve(runListedMacro(macro, context))
          .catch(err => console.error(`${MODULE_ID} | the ${event} macro "${macro.name}" on door ${doorDoc.id} failed:`, err));
      } catch (err) { console.error(`${MODULE_ID} | the ${event} macro "${ref}" on door ${doorDoc.id} failed:`, err); }
    }
  })();
}

// ---------------------------------------------------------------------------
// Proximity doors
// ---------------------------------------------------------------------------

// A proximity door opens when any token comes within Proximity Distance of
// it, and closes when the last one leaves — a real open/close, saved, so
// everyone sees it. Only the active GM's client decides and writes (one
// writer; needs a GM connected). It reacts to changes only (someone arrives,
// the last one leaves), so opening or closing it by hand isn't fought.
// Locked doors stay shut. Checked a few times a second against the tokens
// as drawn, so it opens as a token visibly arrives and closes once it has
// visibly left. Default: on for Sci-fi doors.
const PROXIMITY_CHECK_MS = 200;
const proximityNear = new Map(); // doorId -> were tokens near at the last check
let proximityElapsed = 0;

function isProximityDoor(doorDoc) {
  if (!doorDoc?.door) return false;
  const f = doorFlags(doorDoc);
  if (!f.enabled || f.destroyed) return false;
  return f.proximity ?? doorAnimation(doorDoc).animType === SCIFI;
}

function distanceToSegment(p, [x1, y1, x2, y2]) {
  const dx = x2 - x1, dy = y2 - y1, len2 = dx * dx + dy * dy;
  const t = len2 ? Math.min(Math.max(((p.x - x1) * dx + (p.y - y1) * dy) / len2, 0), 1) : 0;
  return Math.hypot(p.x - (x1 + t * dx), p.y - (y1 + t * dy));
}

// --- 3D reach (1.47.0): Proximity and Walk-Through at the doorway's height ---
// With Use Elevation on and Wall Profile's heights in play (heightsApply), a
// token only reaches a door through its doorway's band (Door Bottom to Door
// Top): a token flying over a Revolving door doesn't spin it, and Proximity
// measures in 3D, from the token's span (its elevation up to Wall Profile's
// eye) to the band.

// A token's vertical span { b, t }: elevation to its eye (Wall Profile's),
// at `elevation` when given (where a move takes it).
function tokenSpan(tokenDoc, elevation = null) {
  const e0 = Number(tokenDoc?.elevation) || 0;
  const e = Number.isFinite(Number(elevation)) && elevation !== null ? Number(elevation) : e0;
  const eye = wallProfile.eyeOf(tokenDoc);
  const h = eye !== null ? Math.max(eye - e0, 0) : 0;
  return { b: e, t: e + h };
}

// How far (scene units) a token's span is above or below the doorway's band
// (0 = within it), or 0 when heights don't count for this door.
function doorwayGap(doc, span) {
  if (!span || !doorFlags(doc).useElevation || !wallProfile.heightsApply()) return 0;
  const { bottom, top } = doorBand(doc);
  return Math.max(bottom - span.t, span.b - top, 0);
}

function isProximityWriter() {
  if (!game.user?.isGM) return false;
  const active = game.users?.activeGM;
  return !active || active === game.user;
}

function checkProximityDoors() {
  // 1.47.13: PIXI hands a listener a frame ratio, not the ticker: read the
  // ticker's own deltaMS (before, every frame counted as a whole check period).
  proximityElapsed += canvas.app?.ticker?.deltaMS ?? PROXIMITY_CHECK_MS;
  if (proximityElapsed < PROXIMITY_CHECK_MS) return;
  proximityElapsed = 0;
  if (!canvas.ready || isGloballyDisabled() || !isProximityWriter()) return;
  const d = canvas.dimensions;
  const perUnit = d?.distancePixels ?? (d ? d.size / d.distance : 0);
  // Any token, except ones the GM has hidden (invisible or stealthy tokens still count).
  const tokens = (canvas.tokens?.placeables ?? []).filter(t => !t.document?.hidden && t.center)
    .map(t => ({ c: t.center, span: tokenSpan(t.document) }));
  const { OPEN, CLOSED, LOCKED } = CONST.WALL_DOOR_STATES;
  const updates = [];
  for (const wall of canvas.walls.placeables) {
    const doc = wall.document;
    if (!isProximityDoor(doc)) { proximityNear.delete(doc.id); continue; }
    const reachUnits = doorFlags(doc).proximityDistance;
    const touch = doorTouchSegments(doc);
    const near = tokens.some(({ c, span }) => {
      const up = doorwayGap(doc, span);
      if (up > reachUnits) return false;
      const flat = Math.sqrt(reachUnits * reachUnits - up * up) * perUnit;
      return touch.some(seg => distanceToSegment(c, seg) <= flat);
    });
    const before = proximityNear.get(doc.id);
    proximityNear.set(doc.id, near);
    if (before === undefined || before === near || doc.ds === LOCKED) continue; // only act on a change
    const ds = near ? OPEN : CLOSED;
    if (doc.ds !== ds) updates.push({ _id: doc.id, ds });
  }
  if (updates.length) {
    log(`proximity: ${updates.map(u => `${u._id}->${u.ds}`).join(", ")}`);
    canvas.scene.updateEmbeddedDocuments("Wall", updates, { slowDoorsProximity: true, render: false })
      .catch(err => console.error(`${MODULE_ID} | proximity door update failed:`, err));
  }
}

Hooks.once("canvasReady", () => canvas.app.ticker.add(checkProximityDoors));
Hooks.on("canvasReady", () => proximityNear.clear());

// ---------------------------------------------------------------------------
// Pass-through
// ---------------------------------------------------------------------------

// A door with Walk through on lets tokens through while it stays closed: its
// Edge stops blocking movement (on every client, nothing saved), and when a
// token crosses it every client plays the door being pushed aside in the
// direction the token walks, then settling back. Echo (0-4) adds swings back
// past closed, each smaller and quicker: saloon doors flapping, curtains
// fluttering, louvres rocking. `ds` never changes. Each client starts it when
// its own rendered token reaches the doorway.
//   Swing / Swivel: the leaves swing away from the token (double: saloon doors).
//   Curtains: the fabric bulges around the token; double curtains part around it.
//   Louvres: the slats tilt away from the token.
//   Everything else: opens partway and closes, Echo as smaller bounces.
// Blast doors never pass through; nor do locked or secret doors.
const PASS_WAIT_MS = 6000;         // give up waiting for the token to arrive
const PASS_FABRIC_MS = 500;        // curtains, louvres: a quick push
const PASS_MIN_MS = 300, PASS_MAX_MS = 900;   // others: half the door's duration, within these
const ECHO_DECAY = 0.45;           // each echo swings this much of the last
const ECHO_QUICKEN = 0.8;          // and takes this much of its time
const ECHO_FIRST_BOOST = 1.4;      // the first bounce back is this much bigger; the rest shrink from it
const CURTAIN_BULGE_SQUARES = 0.6; // how far the fabric is pushed, in grid squares
const SIGNED_PASS_TYPES = ["swing", "swivel", CURTAINS, LOUVRES]; // pushed one way, echo the other
const PASS_AMPLITUDE = { swing: 0.9, swivel: 0.6, [CURTAINS]: 1, [LOUVRES]: 1 };
const PASS_DEFAULT_AMPLITUDE = 0.75;
const PASS_THROUGH_DEFAULT_TYPES = [CURTAINS, LOUVRES, SCIFI, REVOLVING]; // Walk through on unless unticked

function isPassThroughDoor(doorDoc) {
  if (!doorDoc?.door) return false;
  const f = doorFlags(doorDoc);
  const type = doorAnimation(doorDoc).animType;
  const { CLOSED, OPEN } = CONST.WALL_DOOR_STATES;
  // A revolving door looks the same open or shut: either way it turns (not locked).
  const state = doorDoc.ds === CLOSED || (type === REVOLVING && doorDoc.ds === OPEN);
  if (!f.enabled || f.destroyed || !state) return false;
  if (Number(doorDoc.door) === (CONST.WALL_DOOR_TYPES?.SECRET ?? 2)) return false; // walking through would give it away
  if (type === BLAST) return false;
  if (type === SCIFI && f.fragmentRing) return false; // a Closed Ring is a cage, shut too, until a macro lets go (1.47.35; was Solid fragments)
  return f.passThrough ?? PASS_THROUGH_DEFAULT_TYPES.includes(type);
}

function passEcho(doorDoc) {
  return doorFlags(doorDoc).echo ?? (doorAnimation(doorDoc).animType === CURTAINS ? 1 : 0);
}

// What a closed door's real Edge should have: its Wall's sense, without
// movement when it can be walked through.
function closedSense(doorDoc) {
  if (isDestroyedDoor(doorDoc)) return openSense(); // nothing left to block, until the GM unticks Destroyed
  const sense = senseOf(doorDoc);
  return isPassThroughDoor(doorDoc) ? { ...sense, move: CONST.EDGE_SENSE_TYPES.NONE } : sense;
}

// The push over time: { s (signed openness; negative = swung back past
// closed), done }. Hump 0 is the push, then `echo` smaller, quicker humps,
// alternating sides when signed.
function passSwing(elapsed, firstMs, echo, amplitude, signed, fromHump = 0) {
  let t = elapsed, ms = firstMs * Math.pow(ECHO_QUICKEN, fromHump), a = amplitude * Math.pow(ECHO_DECAY, fromHump);
  for (let k = fromHump; k <= echo; k++) {
    if (t < ms) {
      const v = a * (k >= 1 ? ECHO_FIRST_BOOST : 1) * Math.sin(Math.PI * t / ms);
      return { s: signed && k % 2 ? -v : v, done: false };
    }
    t -= ms; ms *= ECHO_QUICKEN; a *= ECHO_DECAY;
  }
  return { s: 0, done: true };
}

// A revolving door pushed through turns one wing over its own duration,
// easing in and out (no echo).
function revolveTurn(elapsed, duration) {
  const ms = Math.min(Math.max(Number(duration) > 0 ? Number(duration) : 1500, 400), 4000);
  const p = Math.min(Math.max(elapsed / ms, 0), 1);
  return { s: p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2, done: p >= 1 };
}

function passFirstMs(animType, duration) {
  if (animType === CURTAINS || animType === LOUVRES) return PASS_FABRIC_MS;
  const d = Number(duration) > 0 ? Number(duration) : 1500;
  return Math.min(Math.max(d / 2, PASS_MIN_MS), PASS_MAX_MS);
}

// Curtains pushed by a body at doorway fraction `at` (0..1): the fabric runs
// from each end to the push point, `depth` px out (signed: + is the side
// where cross(door, p) > 0); double curtains part `gap` px around it. The
// image keeps its resting pleats, each moved onto the pushed shape.
function curtainBulge(coords, at, depth, gap, isDoubleDoor, reversed, alwaysPart = false) {
  const [x1, y1, x2, y2] = coords;
  const L = Math.hypot(x2 - x1, y2 - y1) || 1;
  const ux = (x2 - x1) / L, uy = (y2 - y1) / L, nx = -uy, ny = ux;
  const f = Math.min(Math.max(at, 0.15), 0.85);
  const g = isDoubleDoor || alwaysPart ? Math.min(gap, f * L * 0.8, (1 - f) * L * 0.8) : 0; // a peek parts even a single curtain
  const px = x1 + ux * L * f + nx * depth, py = y1 + uy * L * f + ny * depth;
  const left = [px - ux * g, py - uy * g], right = [px + ux * g, py + uy * g];
  const map = w => (w <= f
    ? [x1 + (left[0] - x1) * (w / f), y1 + (left[1] - y1) * (w / f)]
    : [right[0] + (x2 - right[0]) * ((w - f) / (1 - f)), right[1] + (y2 - right[1]) * ((w - f) / (1 - f))]);
  const fabric = [
    { segment: [x1, y1, ...left], window: [0, f] },
    { segment: [...right, x2, y2], window: [f, 1] }
  ];
  // A pleat straddling the parting stays on the side holding most of it, so
  // the gap stays open.
  const pieces = curtainFolds(coords, 0, isDoubleDoor, reversed, true).map(p => {
    const lo = Math.min(...p.window), hi = Math.max(...p.window);
    if (!(g > 0) || lo >= f || hi <= f) return { ...p, segment: [...map(p.window[0]), ...map(p.window[1])] };
    const ends = f - lo >= hi - f ? [map(lo), left] : [right, map(hi)];
    const forward = p.window[1] >= p.window[0];
    return { ...p, segment: forward ? [...ends[0], ...ends[1]] : [...ends[1], ...ends[0]] };
  });
  return { fabric, pieces };
}

// The door at push `s` (signed openness) toward side `side` (+1/-1):
// the shape placeDoorPanel takes. `at` = where the token crosses (0..1),
// `gapPx` = how wide the token parts double curtains.
function passThroughShape(doorDoc, coords, s, side, leafConfig, bars, at, gapPx) {
  const shape = passThroughBase(doorDoc, coords, s, side, leafConfig, bars, at, gapPx);
  return shape.frame ? shape : framedShape(doorDoc, coords, shape, Math.min(Math.abs(s), 1), leafConfig, bars);
}

function passThroughBase(doorDoc, coords, s, side, leafConfig, bars, at, gapPx) {
  const type = leafConfig.animType;
  const toward = side * (s < 0 ? -1 : 1);             // the side things move to right now
  const o = Math.min(Math.abs(s), 1);
  if (type === REVOLVING) {
    // Pushed round one wing, the way the token pushes: a push on the c[2]
    // half toward the + side turns it one way, on the c[0] half the other.
    const turn = Math.sign((at - 0.5) * side) || openSide(leafConfig.direction);
    return revolvingShape(coords, doorFlags(doorDoc).wings, o * turn);
  }
  if (type === CURTAINS) {
    const d = canvas.dimensions;
    const reversed = Number(leafConfig.direction) === 2 || Number(leafConfig.direction) === -1;
    const { fabric, pieces } = curtainBulge(coords, at, s * side * CURTAIN_BULGE_SQUARES * (d?.size ?? 100), gapPx * o,
      leafConfig.isDoubleDoor, reversed);
    return { leaves: [], bars, curtain: fabric, images: { pieces } };
  }
  if (type === LOUVRES) {
    const count = louvreSlatCount(doorDoc, coords);
    // They part where the token hits, each side turning its own way: the
    // slats against the token turn furthest, those further off less.
    const L = segmentLength(coords) || 1;
    const hit = Math.min(Math.max(at, 0), 1);
    const part = f => o * louvrePart(Math.abs(f - hit) * L, gapPx, L);
    // And they slide apart: each side squeezes toward its end of the doorway,
    // opening a gap the token's width at the push point.
    const gap = Math.min(o * gapPx * LOUVRE_SLIDE / L, hit * 0.6, (1 - hit) * 0.6);
    const moveTo = f => (f <= hit
      ? (hit > 0 ? f * (hit - gap) / hit : f)
      : (hit < 1 ? 1 - (1 - f) * (1 - hit - gap) / (1 - hit) : f));
    const slats = louvreSlats(coords, part, count, toward < 0, leafConfig.isDoubleDoor, leafConfig.strength, hit, moveTo);
    const pieces = slats.map((segment, i) => {
      const turned = part((i + 0.5) / count);
      return { segment, window: [i / count, (i + 1) / count], thickness: 1 - (1 - LOUVRE_OPEN_THICKNESS) * Math.min(turned, 1) };
    });
    return { leaves: [], bars: [], slats, images: { pieces } };
  }
  // Sci-fi pieces move together while pushed or echoing (no stagger).
  if (IMAGE_DOOR_TYPES.includes(type)) return doorPanelShape(doorDoc, coords, o, 1, type === SCIFI ? { ...leafConfig, slam: true } : leafConfig, bars);
  // Foundry's own types: the leaves, swinging toward `toward` for swing and swivel.
  const cfg = SIGNED_PASS_TYPES.includes(type) ? { ...leafConfig, direction: toward >= 0 ? 1 : -1 } : leafConfig;
  const leaves = doorLeaves(coords, o, 1, cfg);
  const fade = isRevealDoor(type);                     // ascend / descend: the image fades as it goes
  const pieces = fade ? mirrorPieces(doorDoc, 1 - 0.85 * o)
    : leaves.map(l => ({ segment: l.segment, window: l.window }));
  return { leaves, bars, images: { pieces } };
}

function segmentsCross([ax, ay, bx, by], [cx, cy, dx, dy]) {
  const d1 = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  const d2 = (bx - ax) * (dy - ay) - (by - ay) * (dx - ax);
  const d3 = (dx - cx) * (ay - cy) - (dy - cy) * (ax - cx);
  const d4 = (dx - cx) * (by - cy) - (dy - cy) * (bx - cx);
  return d1 * d2 < 0 && d3 * d4 < 0;
}

// Where segment p crosses the doorway line (assumes they cross).
function crossingPoint([ax, ay, bx, by], [cx, cy, dx, dy]) {
  const den = (bx - ax) * (dy - cy) - (by - ay) * (dx - cx);
  const t = ((cx - ax) * (dy - cy) - (cy - ay) * (dx - cx)) / den;
  return { x: ax + (bx - ax) * t, y: ay + (by - ay) * t };
}

// Centre of a token at a movement position (waypoint, origin...).
function tokenCenterAt(tokenDoc, pos) {
  if (!pos) return null;
  try {
    const c = tokenDoc.getCenterPoint?.(pos);
    if (c && Number.isFinite(c.x) && Number.isFinite(c.y)) return { x: c.x, y: c.y };
  } catch { /* fall through */ }
  const size = canvas.dimensions?.size ?? 100;
  const w = pos.width ?? tokenDoc.width ?? 1, h = pos.height ?? tokenDoc.height ?? 1;
  return { x: pos.x + (w * size) / 2, y: pos.y + (h * size) / 2 };
}

// The centre-to-centre path of a movement: origin, then every passed waypoint.
// Not assumed to be one straight line or one waypoint per square.
function movementPath(tokenDoc, movement) {
  const points = [movement?.origin, ...(movement?.passed?.waypoints ?? [])]
    .map(p => tokenCenterAt(tokenDoc, p)).filter(Boolean);
  const dest = tokenCenterAt(tokenDoc, movement?.destination);
  if (dest && !points.some(p => Math.abs(p.x - dest.x) < 0.5 && Math.abs(p.y - dest.y) < 0.5)) points.push(dest);
  return points;
}

// What a token touches when it reaches a door: the doorway line, or for an
// Airlock its closed curved shell (which stands out of the doorway, so a
// token meets it before, or after, the doorway line). Proximity measures to
// it too.
function doorTouchSegments(doc) {
  if (doorAnimation(doc).animType === AIRLOCK && doorFlags(doc).enabled) {
    const { airlockArc, airlockFlip } = doorFlags(doc);
    const shell = airlockShape([...doc.c], 0, airlockArc, airlockFlip, false, 1).leaves.map(l => l.segment);
    if (shell.length) return shell;
  }
  return [doc.c];
}

// Whether the movement step (from its start, excluded) reaches the segment,
// joints included: the step's share where it does, or null.
function stepHitsSegment([ax, ay, bx, by], [cx, cy, dx, dy]) {
  const rx = bx - ax, ry = by - ay, sx = dx - cx, sy = dy - cy;
  const den = rx * sy - ry * sx;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((cx - ax) * sy - (cy - ay) * sx) / den;
  const u = ((cx - ax) * ry - (cy - ay) * rx) / den;
  return t > 1e-9 && t <= 1 + 1e-9 && u >= -1e-9 && u <= 1 + 1e-9 ? t : null;
}

// Where a movement path first meets a door: { at, side } or null. `side`:
// which side of the door's own line the token is heading to there (+1 / -1).
function firstDoorContact(path, doc) {
  const touch = doorTouchSegments(doc);
  const [x1, y1, x2, y2] = doc.c;
  for (let i = 1; i < path.length; i++) {
    const step = [path[i - 1].x, path[i - 1].y, path[i].x, path[i].y];
    let best = null;
    for (const seg of touch) {
      // The doorway line: a strict crossing, as before. The shell's pieces
      // meet end to end, so a path through a joint (a token moving square to
      // square often hits one dead on) counts for the pieces it touches.
      const t = touch.length > 1 ? stepHitsSegment(step, seg) : (segmentsCross(step, seg) ? 1 : null);
      if (t === null) continue;
      const at = crossingPoint(step, seg);
      const along = Math.hypot(at.x - step[0], at.y - step[1]);
      if (!best || along < best.along) best = { at, along, seg };
    }
    if (!best) continue;
    // Heading: the crossed piece runs the same way as the doorway (c[0] to c[2]).
    const [sx1, sy1, sx2, sy2] = best.seg;
    const side = Math.sign((sx2 - sx1) * (step[3] - sy1) - (sy2 - sy1) * (step[2] - sx1))
      || Math.sign((x2 - x1) * (step[3] - y1) - (y2 - y1) * (step[2] - x1)) || 1;
    return { at: best.at, side };
  }
  return null;
}

Hooks.on("moveToken", (tokenDoc, movement, operation, user) => {
  if (!canvas.ready || isGloballyDisabled() || tokenDoc.parent !== canvas.scene) return;
  const path = movementPath(tokenDoc, movement);
  if (path.length < 2) return;
  const span = tokenSpan(tokenDoc, movement?.destination?.elevation ?? null);
  for (const wall of canvas.walls.placeables) {
    const doc = wall.document;
    if (!wall.isDoor || !isPassThroughDoor(doc) || activeAnimations.has(doc.id)) continue;
    if (doorwayGap(doc, span) > 0) continue; // over or under the doorway (Use Elevation)
    const contact = firstDoorContact(path, doc);
    if (!contact) continue;
    log(`moveToken: ${tokenDoc.name} passes through door=${wall.id} toward side ${contact.side}`);
    passThroughDoor(doc, tokenDoc, contact.at, contact.side, user);
  }
});

// Echo when closing: a door that has just shut rattles back past closed
// (swing doors swing through to the other side, sliding and rising doors
// bounce), Echo times, smaller each time. Same machinery as pass-through,
// without a token and without the push.
const CLOSE_ECHO_AMPLITUDE = 0.5;

function wantsCloseEcho(doorDoc) {
  const f = doorFlags(doorDoc);
  const type = doorAnimation(doorDoc).animType;
  return f.enabled && f.closingEcho > 0 && !f.destroyed && type !== BLAST && type !== REVOLVING
    && doorDoc.ds !== CONST.WALL_DOOR_STATES.OPEN;
}

// Whether a closing door should accelerate into the frame: it echoes on
// closing and its graphic is ours (Foundry's image, and the ascend/descend
// copy of it, keep Foundry's ease).
function slamsShut(doorDoc) {
  const type = doorAnimation(doorDoc).animType;
  return wantsCloseEcho(doorDoc) && wantsDoorImages(doorDoc) && type !== "ascend" && type !== "descend";
}

// A rattle (api.rattle): the closing echo's settle, small and quick, on a
// shut door Slow Doors runs that isn't moving. Each client shows its own.
const RATTLE_FIRST_MS = 110;
function rattleDoor(doorDoc, { times = 2, strength = 0.25 } = {}) {
  const f = doorFlags(doorDoc);
  if (!f.enabled || f.destroyed || isOpen(doorDoc) || activeAnimations.has(doorDoc.id)) return false;
  const type = doorAnimation(doorDoc).animType;
  if (type === BLAST || type === REVOLVING) return false;
  const n = Math.min(Math.max(Math.round(Number(times) || 2), 1), 6);
  const a = Math.min(Math.max(Number(strength) || 0.25, 0.05), 1);
  const [x1, y1, x2, y2] = doorDoc.c;
  passThroughDoor(doorDoc, null, { x: (x1 + x2) / 2, y: (y1 + y2) / 2 }, openSide(doorAnimation(doorDoc).direction), null,
    { settle: true, echo: n, amplitude: a, firstMs: RATTLE_FIRST_MS });
  return true;
}

function closeEcho(doorDoc) {
  const [x1, y1, x2, y2] = doorDoc.c;
  // It closes from its Open Direction side, so it carries on past to the other.
  passThroughDoor(doorDoc, null, { x: (x1 + x2) / 2, y: (y1 + y2) / 2 }, openSide(doorAnimation(doorDoc).direction), null, { settle: true });
}

function passThroughDoor(doorDoc, tokenDoc, at, side = 1, user = null, { settle = false, echo: echoOver = null, amplitude: ampOver = null, firstMs: firstOver = null } = {}) {
  if (!doorInView(doorDoc)) {
    // Unseen: the door stays at rest, but the macro still runs for the mover.
    if (!settle) doorEvent(doorDoc, "passThrough", { runHere: !!user && user.id === game.user?.id, token: tokenDoc, userId: user?.id ?? null });
    return;
  }
  const EdgeClass = realEdgeOf(doorDoc)?.constructor;
  if (!EdgeClass) return;
  const leafConfig = doorAnimation(doorDoc);
  const type = leafConfig.animType;
  const bars = doorBarLayout(doorDoc);
  const sense = senseOf(doorDoc);
  const coords = [...doorDoc.c];
  const echo = Math.min(Math.max(Math.round(echoOver ?? (settle ? doorFlags(doorDoc).closingEcho : passEcho(doorDoc))), 0), MAX_ECHO);
  const firstMs = firstOver ?? passFirstMs(type, leafConfig.duration);
  const amplitude = ampOver ?? (settle ? CLOSE_ECHO_AMPLITUDE : PASS_AMPLITUDE[type] ?? PASS_DEFAULT_AMPLITUDE);
  const signed = SIGNED_PASS_TYPES.includes(type);
  const size = canvas.dimensions?.size ?? 100;
  const reach = size * 0.75;
  const L = segmentLength(coords) || 1;
  const crossAt = ((at.x - coords[0]) * (coords[2] - coords[0]) + (at.y - coords[1]) * (coords[3] - coords[1])) / (L * L);
  const gapPx = settle ? 0 : Math.max(Number(tokenDoc?.width) || 1, 0.5) * size * 0.35;
  // With Door image Foundry (opt-out), Foundry can't animate a door that
  // doesn't open: this module draws it while it moves.
  const drawOurs = doorGraphicMode(doorDoc) === "core" && DRAWN_DOOR_TYPES.includes(type);
  const requested = performance.now();
  let started = null, lastOpenness = 0, done = false;

  const place = s => {
    lastOpenness = Math.abs(s);
    // Settings read fresh each frame, like the door's own animation.
    const shape = passThroughShape(doorDoc, coords, s, side, { ...doorAnimation(doorDoc), duration: leafConfig.duration },
      doorBarLayout(doorDoc), crossAt, gapPx);
    if (!settle || isPassThroughDoor(doorDoc)) shape.passable = true;
    return placeDoorPanel(EdgeClass, doorDoc, shape, senseOf(doorDoc));
  };
  // Between edge moves (many-edge doors): the picture only.
  const drawOnly = s => {
    lastOpenness = Math.abs(s);
    const shape = passThroughShape(doorDoc, coords, s, side, { ...doorAnimation(doorDoc), duration: leafConfig.duration },
      doorBarLayout(doorDoc), crossAt, gapPx);
    drawShapeImages(doorDoc, shape.images);
  };
  // End: back to the door's closed resting state. reason "superseded" /
  // "cancelled": whoever cancelled owns the cleanup.
  const finish = reason => {
    if (done) return;
    done = true;
    canvas.app.ticker.remove(tick);
    if (activeAnimations.get(doorDoc.id) === anim) activeAnimations.delete(doorDoc.id);
    if (!activeAnimations.has(doorDoc.id)) markDoorBusy(doorDoc, false);
    forcedGraphic.delete(doorDoc.id);
    if (reason !== "complete" || !canvas.ready) return;
    if (!isOpen(doorDoc)) setRealEdgeSense(doorDoc, closedSense(doorDoc));
    deleteDoorEdgesOnly(doorDoc.id);
    if (keepsClosedPanel(doorDoc, doorBarLayout(doorDoc))) placeRestPanel(doorDoc);
    else drawRestImages(doorDoc);
    refreshPerception(doorDoc);
  };
  const tick = () => {
    if (!canvas.ready || !doorDoc.parent?.walls.has(doorDoc.id)) return finish("ended");
    const now = performance.now();
    if (started === null) {
      // Wait for this client's token to reach the doorway.
      if (!settle) {
        const center = tokenDoc?.object?.center;
        const near = center && Math.hypot(center.x - at.x, center.y - at.y) <= reach;
        if (!near && now - requested < PASS_WAIT_MS) return;
      }
      started = now;
      if (!settle) doorEvent(doorDoc, "passThrough", { runHere: !!user && user.id === game.user?.id, token: tokenDoc, userId: user?.id ?? null });
      if (drawOurs) forcedGraphic.set(doorDoc.id, "slice");
      setRealEdgeSense(doorDoc, heldOpenSense()); // the moving panel does the blocking now
      place(0);
      refreshPerception(doorDoc);
      return;
    }
    markDoorBusy(doorDoc, true);
    const { s, done: over } = type === REVOLVING ? revolveTurn(now - started, leafConfig.duration)
      : passSwing(now - started, firstMs, echo, amplitude, signed, settle ? 1 : 0);
    if (!over && doorUnseen(doorDoc)) return; // unseen: skip until it's in view or done
    if (over || edgesDue(doorDoc.id, now)) {
      place(s);
      movingDoorRefresh(doorDoc);
    } else drawOnly(s);
    if (over) finish("complete");
  };
  const anim = {
    targetState: 0,
    get openness() { return lastOpenness; },
    cancel: finish,
    reapply() {
      if (started === null) return [];
      setRealEdgeSense(doorDoc, heldOpenSense());
      return place(0);
    }
  };
  activeAnimations.set(doorDoc.id, anim);
  canvas.app.ticker.add(tick, undefined, PIXI.UPDATE_PRIORITY.HIGH);
}

// Wall fields that change a resting panel's shape or sense.
const PANEL_FIELDS = ["c", "door", "dir", "threshold", "animation", "move", "sight", "light", "sound"];

// Each door's last state seen on this computer, so a shut door being locked
// or unlocked (closed <-> locked: nothing moves) doesn't replay its closing
// animation or fire Closing / Closed (1.47.17). Filled when a scene is drawn
// and on every state change; a door not seen yet acts as before.
const seenDoorState = new Map(); // wallId -> ds
function noteDoorStates() {
  seenDoorState.clear();
  for (const w of canvas.walls?.placeables ?? []) if (w.document?.door) seenDoorState.set(w.document.id, w.document.ds);
}
Hooks.on("canvasReady", noteDoorStates);
Hooks.on("createWall", doc => { if (doc?.door) seenDoorState.set(doc.id, doc.ds); });
Hooks.on("deleteWall", doc => seenDoorState.delete(doc?.id));
// A change between closed and locked: no movement.
function lockOnlyChange(before, after) {
  const { OPEN } = CONST.WALL_DOOR_STATES;
  return before !== undefined && before !== OPEN && after !== OPEN;
}

// React to `ds` changes replicated from whichever client toggled the door.
// Every client runs this independently — nothing to coordinate beyond the
// `ds` value Foundry already syncs. Other edits (our flags, geometry, senses)
// rebuild the door's resting panel.
Hooks.on("updateWall", (doc, change, options, userId) => {
  if (isGloballyDisabled()) return;
  const { enabled } = doorFlags(doc);

  if (change.ds !== undefined) {
    log(`updateWall: door=${doc.id} ds->${change.ds} enabled=${enabled}`);
    const before = seenDoorState.get(doc.id);
    seenDoorState.set(doc.id, change.ds);
    if (!enabled) return;
    if (lockOnlyChange(before, change.ds)) { log(`updateWall: door=${doc.id} locked / unlocked while shut, nothing moves`); return; }
    if (peekLooks.has(doc.id)) peekLooks.delete(doc.id); // opening ends a peek; the animation takes over
    if (isDestroyedDoor(doc)) { // nothing to animate; it keeps blocking nothing
      activeAnimations.get(doc.id)?.cancel("cancelled");
      refreshRestPanel(doc);
      return;
    }
    const { duration, strength, direction, animType } = doorAnimation(doc);
    const targetState = change.ds === CONST.WALL_DOOR_STATES.OPEN ? 1 : 0; // locked = closed
    const runHere = userId === game.user?.id;
    if (options?.slowDoorsProximity) doorEvent(doc, "proximity", { runHere, userId });
    doorEvent(doc, targetState === 1 ? "opening" : "closing", { runHere, userId, detail: { timing: doorTiming(doc, targetState === 1) } });
    animateDoorEdges(doc, targetState, duration, strength, animType, direction, { userId, loop: !!options?.slowDoorsLoop });
    return;
  }

  // Perceptive's peek started or ended (or its gap moved).
  if (perceptiveCompat.touches(change)) updatePeek(doc);

  const touchesPanel = change.flags?.[MODULE_ID] !== undefined || wallProfile.touchesBounds(change)
    || PANEL_FIELDS.some(k => k in change)
    // The door's mural changed: it may now draw the door's sight (no longer
    // glass in the flat view), or cast its light, or stop (1.47.27: any door).
    || (!!doc.door && muralTouched(change));
  if (!touchesPanel) return;
  if (!doc.door && !placedEdges.has(doc.id)) return; // plain wall, nothing of ours on it
  if (activeAnimations.has(doc.id)) return; // the running transition keeps its settings until it ends
  log(`updateWall: door=${doc.id} settings changed, rebuilding resting panel`);
  refreshRestPanel(doc);
  applyDestroyedLook(doc.object);
});

// Internals for the unit tests (test/unit); Foundry never reads this.
export const _test = {
  activeAnimations, airlockArcGeometry, airlockPieceCount, airlockShape, animateDoorEdges, api,
  applyDestroyedLook, autoDoorName, barLayout, barSegments, BLAST, blastShape, ceilingStop,
  checkProximityDoors, crossingPoint, curtainFolds, DEFAULT_WINGS, deleteEdgeEverywhere, distanceToSegment,
  DOOR_FULL, doorBand, doorEvent, doorFlags, doorHeightUnits, doorImages, doorLeaves, doorLightBlockers,
  doorLintels, doorPanelShape, doorPieces, doorShapeBase, doorTiming, doorTouchSegments, doorUnseen,
  drawDoorPieces, drawRestImages, edgesDue, fadeOverheadDoors, findDoorByName, firstDoorContact, forgetDoor,
  forgetFrameTimes, fragmentPieces, fragmentTargets, heldCeilings, iconAnswers, irisAperture, irisBladeCount,
  irisBlades, isAutoDoorName, isGlassDoor, keepDoorImagesCurrent, leafThreshold, LIGHT_TAG, linkEdgeCrossings,
  louvrePart, louvreSlatCount, louvreSlats, makeLeafEdge, MAX_BARS, MAX_BLAST_RADIUS, MAX_DOOR_HEIGHT,
  MAX_ECHO, MAX_PROXIMITY_DISTANCE, MAX_REVEAL_DISTANCE, MAX_WINGS, MIN_REVEAL_PX, MIN_WINGS, movementPath,
  movesUnconstrained, movingDoorRefresh, nearEdges, onMuralGlassChanged, onPreMoveToken, passSwing,
  passThroughShape, peekLooks, PIECE_BOUNDS, pieceDoorById, placedEdges, placeDoorPanel, placeRestPanel,
  pointInPolygon, quality, refreshOptions, refreshRestPanel, removeDoorImages, restoreDoorPanels,
  REVEAL_ARC_STEPS, REVEAL_FUNNEL, REVEAL_TAG, revealEdgeInclusion, revealEndBlend, revealFlat,
  revealIdentifyEdges, revealIris, revealTagById, revolvingShape, ringFootprint, ringPartInRoom, roofs,
  runListedMacro, scifiShape, seenDoorState, seeThroughSeen, segmentLength, segmentsCross, senseOf, shapeBox,
  showRoofs, sourcesReach, syncRestImages, syncRoof, typeTexture
};
