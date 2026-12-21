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

const debug = {
  activeAnimations: doors.motions,
  refreshOptions,
  setRefreshOption(name, value) {
    if (!(name in refreshOptions)) return `Unknown option "${name}". Known: ${Object.keys(refreshOptions).join(", ")}`;
    refreshOptions[name] = !!value;
    return `${name} = ${refreshOptions[name]}`;
  },
  syntheticEdges: () => syntheticEdgeIds(),
  getWallBounds: wall => getWallBounds(wall),
  // Foundry's own test of a point. It passes over the vision mask on screen, so it shows whether the data is right.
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
  // The light blockers a door would have at `openness` (0..1).
  doorLightBlockers(doorId, openness = 0.5) {
    const doc = canvas.walls.get(doorId)?.document;
    if (!doc) return `No wall found with id ${doorId}`;
    return { wanted: doorLightsWanted(doc, doorAnimation(doc).animType, doorBarLayout(doc)), doorHeight: doorHeightUnits(doc),
      blockers: doorLightBlockers(doc, [...doc.c], animationOf(doc), openness) };
  }
};

// What other modules ask.
const handshake = {
  // Murals may draw the view through a door, for this module draws none.
  leavesGlassViewToMurals: true,
  // True for every wall whose see-under this module applies itself, in any state.
  managesWall: wallId => managesWall(wallId),
  doorPieces: (...a) => doorPieces(...a)
};

// The diagnostics keep their old names beside `debug` for one release line.
export const api = {
  // A named door's WallDocument, in this scene unless one is given, or null. findWall finds any named wall, and so does
  // this.
  findDoor: (name, scene) => findDoorByName(name, scene ?? canvas.scene),
  findWall: (name, scene) => findDoorByName(name, scene ?? canvas.scene),
  doorName: doorId => { const doc = canvas.walls.get(doorId)?.document; return doc ? doorFlags(doc).name : null; },
  copyDoorSettings: door => copyDoorSettings(door),
  // Answers how many doors changed. Without `doors`, the selected ones.
  pasteDoorSettings: (doors, settings) => pasteDoorSettings(doors ?? null, settings ?? copiedDoorSettings()),
  copiedDoorSettings,
  // How open a door is on this client now: 0 closed .. 1 open, live while it moves.
  doorOpenness(doorId) {
    const anim = doors.motions.get(doorId);
    if (anim && Number.isFinite(anim.openness)) return anim.openness;
    const doc = canvas.walls.get(doorId)?.document;
    return doc && isOpen(doc) ? 1 : 0;
  },
  isDoorMoving: doorId => doors.motions.has(doorId),
  doorTiming(doorId, opening = true) {
    const doc = canvas.walls.get(doorId)?.document;
    return doc ? doorTiming(doc, opening) : `No wall found with id ${doorId}`;
  },
  get doorEvents() { return DOOR_EVENTS; },
  // Runs the macros a door lists for an event.
  runDoorMacro(doorId, event) {
    const doc = canvas.walls.get(doorId)?.document;
    if (!doc) return `No wall found with id ${doorId}`;
    doorEvent(doc, event, { runHere: true, userId: game.user.id });
    return `Fired ${event} on ${doorId}`;
  },
  // Shakes a shut door in its frame for everyone on the scene. `times`: bounces, 1 to 6, default 2. `strength`: how far
  // it moves, 0.05 to 1, default 0.25.
  rattle(doorId, options = {}) {
    const doc = canvas.walls?.get?.(doorId)?.document;
    if (!doc?.door) return `No door found with id ${doorId}`;
    const opts = { times: options.times, strength: options.strength };
    if (!rattleDoor(doc, opts)) return `Door ${doorId} is moving, open, or not one Slow Doors runs`;
    game.socket?.emit?.(SOCKET, { action: "rattle", sceneId: canvas.scene?.id, doorId, options: opts });
    return `Rattled ${doorId}`;
  },
  // Makes a door's bars, or a Sci-fi door's Closed Ring, solid or not. The GM's change applies at once; a player's goes
  // to the connected GM.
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
  // `state` is "open", "closed" or "locked". A change the user may make applies at once; any other goes to the
  // connected GM.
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
  },
  resetAllAnimations: () => resetAllAnimations(),
  ...handshake,
  ...debug,
  debug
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
