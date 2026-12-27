import { applyDestroyedLook } from "../../doors/door-pictures.js";
import { refreshRestPanel } from "../../doors/rest-panels.js";
import { doors } from "../../host/doors.js";
import { forgetFlags } from "../../host/flags.js";
import { FIELDS, HEIGHT_FIELDS } from "./schema.js";

const { name, macros, macroList, ...DRAWN } = FIELDS;

// Foundry announces no update for a value that only this client shows.
const isUnannounced = ({ phase, origin }) => phase === "input" || origin === "restore" || origin === "rejected";

/** The door on the map follows a drag in the window before anything is saved. */
export function followPreviews({ document: doc, session }) {
  return session.subscribe(changes => {
    if (!changes.some(isUnannounced)) return;
    forgetFlags(doc);
    if (doors.motions.has(doc.id) || (!doc.door && !doors.get(doc.id)?.pieces)) return;
    refreshRestPanel(doc);
    applyDestroyedLook(doc.object);
  }, [...Object.values(DRAWN), ...Object.values(HEIGHT_FIELDS)]);
}
