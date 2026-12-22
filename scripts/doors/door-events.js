import { typeOf } from "../types/registry.js";
import { doorFlags } from "../host/flags.js";
import { MODULE_ID, log } from "../host/settings.js";
import { doorAnimation } from "./door-state.js";

// When things happen in a door's animation, in ms from its start: { duration, bashes: [{ at, strength }], blast }.
export function doorTiming(doorDoc, opening = true) {
  const { duration, animType } = doorAnimation(doorDoc);
  return typeOf(animType).timing({ duration }, opening);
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

const AsyncFunction = (async () => {}).constructor;

// Core runs a Script macro only for a user who owns it, so a GM's macro would do nothing when a player clicks the door.
// Only a GM edits a door's list, so a Script macro on it runs here as core runs one, with the player's own permissions.
export function runListedMacro(macro, context) {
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

// Fires slowDoors.<event> on every client, and with `runHere` the macros listed for it, once, for whoever caused it.
export function doorEvent(doorDoc, event, { runHere = false, token = null, userId = null, detail = null } = {}) {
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
