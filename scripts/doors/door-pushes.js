import { FLAG_SCHEMA } from "../core/flag-schema.js";
import { openSide } from "../core/leaves.js";
import { clamp, segmentLength } from "../core/segment.js";
import { passSwing, pushMs, revolveTurn } from "../core/swing-timing.js";
import { doors } from "../host/doors.js";
import { doorInView, edgeClassOf } from "../host/edges.js";
import { doorFlags, isStandingDoor } from "../host/flags.js";
import { doorEvent } from "./door-events.js";
import { doorGraphicMode, wantsDoorImages } from "./door-pictures.js";
import { doorAnimation, doorType, isOpen } from "./door-state.js";
import { run } from "./movement.js";

// A push gives up waiting for the token to arrive after this long.
const PASS_WAIT_MS = 6000;

const CLOSE_ECHO_AMPLITUDE = 0.5;

// A rattle's shakes keep nearly all their swing and time, or only the first would be seen.
const RATTLE = { ms: 110, times: 4, strength: 0.25, decay: 0.85, quicken: 1 };
const RATTLE_REACH = 0.6;   // the first shake opens the door this share of `strength`

function passEcho(doorDoc) {
  return doorFlags(doorDoc).echo ?? doorType(doorDoc).passThrough.echo;
}

export function wantsCloseEcho(doorDoc) {
  const f = doorFlags(doorDoc);
  return f.enabled && f.closingEcho > 0 && !f.destroyed && doorType(doorDoc).passThrough.echoes
    && doorDoc.ds !== CONST.WALL_DOOR_STATES.OPEN;
}

// Whether a closing door speeds up into its frame. Foundry's own image, and the copy of it that rising doors show, keep
// Foundry's ease.
export function slamsShut(doorDoc) {
  return wantsCloseEcho(doorDoc) && wantsDoorImages(doorDoc) && doorType(doorDoc).slams;
}

const atRest = doorDoc => !isOpen(doorDoc) && !doors.motions.has(doorDoc.id);
const rattles = type => type.passThrough.echoes || !!type.rattleShape;
const canRattle = doorDoc => isStandingDoor(doorDoc) && atRest(doorDoc) && rattles(doorType(doorDoc));

// Shakes a shut door this module runs in its frame, small and quick. Each client shows its own.
export function rattleDoor(doorDoc, { times = RATTLE.times, strength = RATTLE.strength } = {}) {
  if (!canRattle(doorDoc)) return false;
  settle(doorDoc, { echo: clamp(Math.round(Number(times) || RATTLE.times), 1, 6), amplitude: clamp(Number(strength) || RATTLE.strength, 0.05, 1) * RATTLE_REACH,
    firstMs: RATTLE.ms, decay: RATTLE.decay, quicken: RATTLE.quicken });
  return true;
}

export const closeEcho = doorDoc => settle(doorDoc, { echo: doorFlags(doorDoc).closingEcho, amplitude: CLOSE_ECHO_AMPLITUDE });

// A door swings in its frame with no token at it. It closes from its Open Direction side, so it carries on past to the other.
function settle(doorDoc, { echo, amplitude, firstMs = null, ...fading }) {
  if (!doorInView(doorDoc)) return;
  const [x1, y1, x2, y2] = doorDoc.c;
  swingAside(doorDoc, { at: { x: (x1 + x2) / 2, y: (y1 + y2) / 2 }, side: openSide(doorAnimation(doorDoc).direction), gap: 0, echo, amplitude, firstMs, fromHump: 1, ...fading });
}

const gridSize = () => canvas.dimensions?.size ?? 100;

function tokenReached(tokenDoc, at) {
  const center = tokenDoc?.object?.center;
  return !!center && Math.hypot(center.x - at.x, center.y - at.y) <= gridSize() * 0.75;
}

function walkedThrough(doorDoc, tokenDoc, user) {
  doorEvent(doorDoc, "passThrough", { runHere: !!user && user.id === game.user?.id, token: tokenDoc, userId: user?.id ?? null });
}

/** Plays the door a token pushes aside, settling back behind it; its `ds` stays. `at`: where the token crosses. */
export function passThroughDoor(doorDoc, tokenDoc, { at, side }, user = null) {
  // Unseen: the door stays at rest, but the macro still runs for the mover.
  if (!doorInView(doorDoc)) return walkedThrough(doorDoc, tokenDoc, user);
  swingAside(doorDoc, {
    at, side, walked: true,
    gap: Math.max(Number(tokenDoc?.width) || 1, 0.5) * gridSize() * 0.35,
    echo: passEcho(doorDoc),
    waitFor: waited => tokenReached(tokenDoc, at) || waited >= PASS_WAIT_MS,
    onStart: () => walkedThrough(doorDoc, tokenDoc, user)
  });
}

// One swing aside and back, with its echoes. `at`: the point it is pushed at; `gap`: how wide it parts what it pushes, in px.
// `walked`: a token goes through. `fromHump`: 1 starts at the first echo. `amplitude` and `firstMs` default to the type's.
function swingAside(doorDoc, { at, side, gap, walked = false, echo, amplitude = null, firstMs = null, fromHump = 0, decay, quicken, waitFor = () => true, onStart }) {
  if (!edgeClassOf(doorDoc)) return;
  const { duration } = doorAnimation(doorDoc);
  const type = doorType(doorDoc);
  const pass = type.passThrough;
  const [x1, y1, x2, y2] = doorDoc.c;
  const L = segmentLength(doorDoc.c) || 1;
  const push = { side, at: ((at.x - x1) * (x2 - x1) + (at.y - y1) * (y2 - y1)) / (L * L), gap, walked };
  const swing = { firstMs: firstMs ?? pass.firstMs ?? pushMs(duration), echo: clamp(Math.round(echo), 0, FLAG_SCHEMA.echo.max),
    amplitude: amplitude ?? pass.amplitude, signed: pass.signed, fromHump, decay, quicken };
  run(doors.ensure(doorDoc), {
    duration,
    holds: true, // the moving panel does the blocking
    returns: true,
    // Foundry cannot animate a door that stays shut, so with Door image Foundry this module draws it while it moves.
    graphic: doorGraphicMode(doorDoc) === "core" && type.drawn ? "slice" : null,
    waitFor,
    onStart,
    motion(elapsed) {
      const { s, done } = pass.turns ? revolveTurn(elapsed, duration) : passSwing(elapsed, swing);
      // `|| 0`: an echo starts at -0.
      return { openness: Math.abs(s), done, shapeArgs: { ...push, s: s || 0 } };
    }
  });
}
