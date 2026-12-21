import { FLAG_SCHEMA } from "../core/flag-schema.js";
import { openSide } from "../core/leaves.js";
import { segmentLength } from "../core/segment.js";
import { passSwing, pushMs, revolveTurn } from "../core/swing-timing.js";
import { typeOf } from "../types/registry.js";
import { doorEvent } from "./door-events.js";
import { doorGraphicMode, wantsDoorImages } from "./door-pictures.js";
import { doorAnimation, isOpen } from "./door-state.js";
import { doors } from "./doors.js";
import { doorInView, edgeClassOf } from "./edges.js";
import { doorFlags } from "./flags.js";
import { run } from "./movement.js";

// A push gives up waiting for the token to arrive after this long.
const PASS_WAIT_MS = 6000;

const CLOSE_ECHO_AMPLITUDE = 0.5;

const RATTLE_FIRST_MS = 110;

function passEcho(doorDoc) {
  return doorFlags(doorDoc).echo ?? typeOf(doorAnimation(doorDoc).animType).passThrough.echo;
}

export function wantsCloseEcho(doorDoc) {
  const f = doorFlags(doorDoc);
  const type = doorAnimation(doorDoc).animType;
  return f.enabled && f.closingEcho > 0 && !f.destroyed && typeOf(type).passThrough.echoes
    && doorDoc.ds !== CONST.WALL_DOOR_STATES.OPEN;
}

// Whether a closing door speeds up into its frame. Foundry's own image, and the copy of it that rising doors show, keep
// Foundry's ease.
export function slamsShut(doorDoc) {
  return wantsCloseEcho(doorDoc) && wantsDoorImages(doorDoc) && typeOf(doorAnimation(doorDoc).animType).slams;
}

// The closing echo's settle, small and quick, on a shut door this module runs. Each client shows its own.
export function rattleDoor(doorDoc, { times = 2, strength = 0.25 } = {}) {
  const f = doorFlags(doorDoc);
  if (!f.enabled || f.destroyed || isOpen(doorDoc) || doors.motions.has(doorDoc.id)) return false;
  const type = doorAnimation(doorDoc).animType;
  if (!typeOf(type).passThrough.echoes) return false;
  const n = Math.min(Math.max(Math.round(Number(times) || 2), 1), 6);
  const a = Math.min(Math.max(Number(strength) || 0.25, 0.05), 1);
  const [x1, y1, x2, y2] = doorDoc.c;
  passThroughDoor(doorDoc, null, { x: (x1 + x2) / 2, y: (y1 + y2) / 2 }, openSide(doorAnimation(doorDoc).direction), null,
    { settle: true, echo: n, amplitude: a, firstMs: RATTLE_FIRST_MS });
  return true;
}

// It closes from its Open Direction side, so it carries on past to the other.
export function closeEcho(doorDoc) {
  const [x1, y1, x2, y2] = doorDoc.c;
  // It closes from its Open Direction side, so it carries on past to the other.
  passThroughDoor(doorDoc, null, { x: (x1 + x2) / 2, y: (y1 + y2) / 2 }, openSide(doorAnimation(doorDoc).direction), null, { settle: true });
}

// Plays the door being pushed aside and settling back; its `ds` stays. `settle`: an echo or a rattle, with no token.
export function passThroughDoor(doorDoc, tokenDoc, at, side = 1, user = null, { settle = false, echo: echoOver = null, amplitude: ampOver = null, firstMs: firstOver = null } = {}) {
  const walkedThrough = () => doorEvent(doorDoc, "passThrough", { runHere: !!user && user.id === game.user?.id, token: tokenDoc, userId: user?.id ?? null });
  if (!doorInView(doorDoc)) {
    // Unseen: the door stays at rest, but the macro still runs for the mover.
    if (!settle) walkedThrough();
    return;
  }
  if (!edgeClassOf(doorDoc)) return;
  const { animType, duration } = doorAnimation(doorDoc);
  const type = typeOf(animType);
  const pass = type.passThrough;
  const coords = doorDoc.c;
  const echo = Math.min(Math.max(Math.round(echoOver ?? (settle ? doorFlags(doorDoc).closingEcho : passEcho(doorDoc))), 0), FLAG_SCHEMA.echo.max);
  const firstMs = firstOver ?? pass.firstMs ?? pushMs(duration);
  const amplitude = ampOver ?? (settle ? CLOSE_ECHO_AMPLITUDE : pass.amplitude);
  const size = canvas.dimensions?.size ?? 100;
  const reach = size * 0.75;
  const L = segmentLength(coords) || 1;
  const push = {
    side,
    at: ((at.x - coords[0]) * (coords[2] - coords[0]) + (at.y - coords[1]) * (coords[3] - coords[1])) / (L * L),
    gap: settle ? 0 : Math.max(Number(tokenDoc?.width) || 1, 0.5) * size * 0.35,
    walked: !settle
  };
  // With Door image Foundry (opt-out), Foundry can't animate a door that
  // doesn't open: this module draws it while it moves.
  const drawOurs = doorGraphicMode(doorDoc) === "core" && type.drawn;
  const arrived = () => {
    const center = tokenDoc?.object?.center;
    return !!center && Math.hypot(center.x - at.x, center.y - at.y) <= reach;
  };

  run(doors.ensure(doorDoc), {
    duration,
    holds: true, // the moving panel does the blocking
    returns: true,
    // A push waits for this client's token to reach the doorway; an echo or a rattle starts on its first tick.
    waitFor: waited => settle || arrived() || waited >= PASS_WAIT_MS,
    onStart(door) {
      if (!settle) walkedThrough();
      if (drawOurs) door.motion.graphic = "slice";
    },
    motion(elapsed) {
      const { s, done } = pass.turns ? revolveTurn(elapsed, duration) : passSwing(elapsed, firstMs, echo, amplitude, pass.signed, settle ? 1 : 0);
      // `|| 0`: an echo starts at -0.
      return { openness: Math.abs(s), done, shapeArgs: { ...push, s: s || 0 } };
    }
  });
}
