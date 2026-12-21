import { DOOR_EVENTS } from "../core/flag-schema.js";
import { copiedDoorSettings, copyDoorSettings, pasteDoorSettings } from "../host/copied-door.js";
import { doorEvent, doorTiming } from "../host/door-events.js";
import { findDoorByName } from "../host/door-names.js";
import { doorPieces } from "../host/door-pieces.js";
import { rattleDoor } from "../host/door-pushes.js";
import { doorBarLayout, doorLightBlockers, doorLightsWanted } from "../host/door-shapes.js";
import { animationOf, doorAnimation, isOpen } from "../host/door-state.js";
import { doors } from "../host/doors.js";
import { doorEdgeCollections, realEdgeId, realEdgeOf, senseOf, syntheticEdgeIds } from "../host/edges.js";
import { doorFlags, mayWriteFlags, solidChanges, writeFlags } from "../host/flags.js";
import { doorHeightUnits, getWallBounds, managesWall } from "../host/heights.js";
import { refreshOptions } from "../host/perception.js";
import { reapplyEdges, resetAllAnimations } from "../host/rest-panels.js";
import { MODULE_ID } from "../host/settings.js";

const SOCKET = `module.${MODULE_ID}`;

// The ds value for api.setDoorState's state name, or null.
function doorStateValue(state) {
  const S = CONST.WALL_DOOR_STATES;
  return { open: S.OPEN, closed: S.CLOSED, locked: S.LOCKED }[state] ?? null;
}

export const api = {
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

// Every client shows a rattle. The active GM applies a player's requests: setSolid's two flags, and setDoorState's `ds` on a door.
function listenForRequests() {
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
}

export const apiFeature = {
  id: "api",
  init() {
    game.modules.get(MODULE_ID).api = api;
  },
  hooks: { ready: listenForRequests }
};
