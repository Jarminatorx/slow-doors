import { DOOR_EVENTS } from "../core/flag-schema.js";
import { doors } from "../host/doors.js";
import { doorEdgeCollections, realEdgeId, realEdgeOf, senseOf, syntheticEdgeIds } from "../host/edges.js";
import { doorFlags, mayWriteFlags, readFlag, solidChanges, writeFlags } from "../host/flags.js";
import { doorHeightUnits, getWallBounds, managesWall } from "../host/heights.js";
import { MODULE_ID, SOCKET } from "../host/settings.js";
import { wallDocOf } from "../host/walls.js";
import { copiedDoorSettings, copyDoorSettings, pasteDoorSettings } from "../doors/copied-door.js";
import { doorEvent, doorTiming } from "../doors/door-events.js";
import { findDoorByName } from "../doors/door-names.js";
import { doorPieces } from "../doors/door-pieces.js";
import { rattleDoor } from "../doors/door-pushes.js";
import { doorBarLayout, doorNow, lightBlockers, lightPiecesWanted } from "../doors/door-shapes.js";
import { isOpen, isProximityDoor } from "../doors/door-state.js";
import { reapplyEdges, resetAllAnimations } from "../doors/rest-panels.js";

// The ds value for api.setDoorState's state name, or null.
function doorStateValue(state) {
  const S = CONST.WALL_DOOR_STATES;
  return { open: S.OPEN, closed: S.CLOSED, locked: S.LOCKED }[state] ?? null;
}

// For api.controlDoor: the state an action asks of a door now in state `ds`, or null when it leaves the door alone.
const DOOR_ACTIONS = {
  open: () => "open",
  close: () => "closed",
  toggle: (ds, S) => (ds === S.LOCKED ? null : ds === S.OPEN ? "closed" : "open"),
  lock: () => "locked",
  unlock: (ds, S) => (ds === S.LOCKED ? "closed" : null)
};

const debug = {
  activeAnimations: doors.motions,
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
    const doc = wallDocOf(doorId);
    if (!doc) return `No wall found with id ${doorId}`;
    const view = doorNow(doc);
    return { wanted: lightPiecesWanted(view), doorHeight: doorHeightUnits(doc), blockers: lightBlockers(view, openness) };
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
  findDoor: (name, scene) => findDoorByName(name, scene ?? canvas.scene),
  findWall: (name, scene) => findDoorByName(name, scene ?? canvas.scene),
  doorName: doorId => { const doc = wallDocOf(doorId); return doc ? doorFlags(doc).name : null; },
  // The door a macro is for: the event's (`scope.door`), else the one named `scope.name`, else the selected one, else null.
  resolveDoor: ({ door, name } = {}) =>
    door ?? findDoorByName(name, canvas.scene) ?? canvas.walls.controlled[0]?.document ?? null,
  copyDoorSettings: door => copyDoorSettings(door),
  // Answers how many doors changed. Without `doors`, the selected ones.
  pasteDoorSettings: (doors, settings) => pasteDoorSettings(doors ?? null, settings ?? copiedDoorSettings()),
  copiedDoorSettings,
  // How open a door is on this client now: 0 closed .. 1 open, live while it moves.
  doorOpenness(doorId) {
    const anim = doors.motions.get(doorId);
    if (anim && Number.isFinite(anim.openness)) return anim.openness;
    const doc = wallDocOf(doorId);
    return doc && isOpen(doc) ? 1 : 0;
  },
  isDoorMoving: doorId => doors.motions.has(doorId),
  doorTiming(doorId, opening = true) {
    const doc = wallDocOf(doorId);
    return doc ? doorTiming(doc, opening) : `No wall found with id ${doorId}`;
  },
  get doorEvents() { return DOOR_EVENTS; },
  runDoorMacro(doorId, event) {
    const doc = wallDocOf(doorId);
    if (!doc) return `No wall found with id ${doorId}`;
    doorEvent(doc, event, { runHere: true, userId: game.user.id });
    return `Fired ${event} on ${doorId}`;
  },
  // Shakes a shut door in its frame for everyone on the scene. `times`: bounces, 1 to 6, default 2. `strength`: how far
  // it moves, 0.05 to 1, default 0.25.
  rattle(doorId, options = {}) {
    const doc = wallDocOf(doorId);
    if (!doc?.door) return `No door found with id ${doorId}`;
    const opts = { times: options.times, strength: options.strength };
    if (!rattleDoor(doc, opts)) return `Door ${doorId} is moving, open, or not one Slow Doors runs`;
    game.socket?.emit?.(SOCKET, { action: "rattle", sceneId: canvas.scene?.id, doorId, options: opts });
    return `Rattled ${doorId}`;
  },
  // What setSolid sets, as { bars, ring }, or null without such a wall.
  getSolid(doorId) {
    const doc = wallDocOf(doorId);
    return doc ? { bars: readFlag(doc, "barsSolid"), ring: readFlag(doc, "fragmentRing") } : null;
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
  // `action` is "open", "close", "toggle", "lock" or "unlock". A locked door doesn't toggle, and unlocking a door that
  // isn't locked leaves it as it is. Answers and permissions are setDoorState's.
  async controlDoor(doorId, action, sceneId = canvas.scene?.id) {
    if (!Object.hasOwn(DOOR_ACTIONS, action)) return `Unknown action "${action}": use ${Object.keys(DOOR_ACTIONS).join(", ")}`;
    const doc = game.scenes.get(sceneId)?.walls.get(doorId);
    if (!doc?.door) return `No door found with id ${doorId}`;
    const state = DOOR_ACTIONS[action](doc.ds, CONST.WALL_DOOR_STATES);
    if (!state) return `Door ${doorId} is ${doc.ds === CONST.WALL_DOOR_STATES.LOCKED ? "locked" : "not locked"}: nothing to ${action}`;
    return api.setDoorState(doorId, state, sceneId);
  },
  resetAllAnimations: () => resetAllAnimations(),
  ...handshake,
  ...debug,
  debug
};

function rattleHere(msg) {
  if (msg.sceneId !== canvas.scene?.id) return;
  const doc = wallDocOf(msg.doorId);
  if (doc) rattleDoor(doc, msg.options ?? {});
}

const playerRequests = {
  async setSolid(doc, msg) {
    const changes = solidChanges(msg);
    if (changes) await writeFlags(doc, changes);
  },
  async setDoorState(doc, msg) {
    const ds = doorStateValue(msg.state);
    if (ds === null || !doc.door || doc.ds === ds) return;
    await doc.update({ ds });
  },
  // A Proximity door on a scene that only players view: one of them watches its tokens (features/proximity.js).
  async proximity(doc, msg) {
    const { OPEN, CLOSED, LOCKED } = CONST.WALL_DOOR_STATES;
    const ds = msg.near ? OPEN : CLOSED;
    if (!isProximityDoor(doc) || doc.ds === LOCKED || doc.ds === ds) return;
    await doc.update({ ds }, { slowDoorsProximity: true, render: false });
  }
};

async function applyForPlayer(msg) {
  const doc = game.scenes.get(msg?.sceneId)?.walls.get(msg?.doorId);
  if (!doc || !Object.hasOwn(playerRequests, msg.action)) return;
  try { await playerRequests[msg.action](doc, msg); }
  catch (err) { console.error(`${MODULE_ID} | ${msg.action} for a player failed:`, err); }
}

// Every client shows a rattle. The active GM applies a player's requests: setSolid's two flags, and `ds` on a door for
// setDoorState and proximity.
function listenForRequests() {
  game.socket?.on?.(SOCKET, msg => {
    if (msg?.action === "rattle") return rattleHere(msg);
    if (game.user?.isActiveGM) return applyForPlayer(msg);
  });
}

export const apiFeature = {
  id: "api",
  init() {
    game.modules.get(MODULE_ID).api = api;
  },
  hooks: { ready: listenForRequests }
};
