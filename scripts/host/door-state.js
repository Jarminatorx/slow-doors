import { DEFAULT_TYPE, typeOf } from "../types/registry.js";
import { doors } from "./doors.js";
import { openSense, senseOf } from "./edges.js";
import { doorFlags, isDestroyedDoor } from "./flags.js";

export function isOpen(doorDoc) {
  return doorDoc.ds === CONST.WALL_DOOR_STATES.OPEN;
}

export function doorAnimation(doc) {
  const config = doc.animation || {};
  return {
    duration: config.duration !== undefined ? Number(config.duration) : 1500,
    strength: config.strength !== undefined ? parseFloat(config.strength) : 1.0,
    direction: config.direction !== undefined ? Number(config.direction) : 1,
    animType: config.type || DEFAULT_TYPE,
    isDoubleDoor: config.double === true
  };
}

// A door's animation settings now: its own, with the duration and slam of its running transition.
export function animationOf(doorDoc) {
  const own = doorAnimation(doorDoc);
  const motion = doors.get(doorDoc.id)?.motion;
  return motion ? { ...own, duration: motion.duration ?? own.duration, slam: motion.slam } : own;
}

export function isPassThroughDoor(doorDoc) {
  if (!doorDoc?.door) return false;
  const f = doorFlags(doorDoc);
  const type = typeOf(doorAnimation(doorDoc).animType);
  const { CLOSED, OPEN } = CONST.WALL_DOOR_STATES;
  // A door that turns looks the same open or shut: either way it turns (not locked).
  const state = doorDoc.ds === CLOSED || (type.passThrough.turns && doorDoc.ds === OPEN);
  if (!f.enabled || f.destroyed || !state) return false;
  if (Number(doorDoc.door) === (CONST.WALL_DOOR_TYPES?.SECRET ?? 2)) return false; // walking through would give it away
  if (!type.passThrough.allowed) return false;
  if (type.ring && f.fragmentRing) return false; // a Closed Ring is a cage, shut too, until a macro lets go
  return f.passThrough ?? type.passThrough.default;
}

// What a closed door's real Edge blocks: what its wall does, less movement when it can be walked through.
export function closedSense(doorDoc) {
  if (isDestroyedDoor(doorDoc)) return openSense(); // nothing left to block, until the GM unticks Destroyed
  const sense = senseOf(doorDoc);
  return isPassThroughDoor(doorDoc) ? { ...sense, move: CONST.EDGE_SENSE_TYPES.NONE } : sense;
}

export function isProximityDoor(doorDoc) {
  if (!doorDoc?.door) return false;
  const f = doorFlags(doorDoc);
  if (!f.enabled || f.destroyed) return false;
  return f.proximity ?? typeOf(doorAnimation(doorDoc).animType).proximity;
}
