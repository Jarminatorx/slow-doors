import { DEFAULT_TYPE } from "../types/registry.js";
import { REMOVE, doorFlags, storedFlags, writeFlagsOfMany } from "../host/flags.js";
import { wallDocOf } from "../host/walls.js";
import { doorDisplayName, doorNamePrefix, escapeRegExp, isAutoDoorName } from "./door-names.js";

const NOT_COPIED = ["name", "destroyed", "doorTypeBefore", "wallBounds", "macros"];
let copiedDoor = null; // { from, flags, animation, doorSound }: this client's, unsaved until pasted

const docOf = docOrId => (typeof docOrId === "string" ? wallDocOf(docOrId) ?? canvas.scene?.walls?.get?.(docOrId) : docOrId?.document ?? docOrId);

const cloneData = v => (globalThis.foundry?.utils?.deepClone ? foundry.utils.deepClone(v) : JSON.parse(JSON.stringify(v ?? null)));

export function copyDoorSettings(docOrId) {
  const doc = docOf(docOrId);
  if (!doc?.door) return null;
  const flags = cloneData(storedFlags(doc)) ?? {};
  for (const k of NOT_COPIED) delete flags[k];
  const raw = doc.animation?.toObject?.() ?? doc.animation ?? {};
  copiedDoor = { from: doorDisplayName(doc) ?? doc.id, flags, animation: cloneData(raw) ?? {}, doorSound: doc.doorSound ?? null };
  return copiedDoor;
}

export const copiedDoorSettings = () => copiedDoor;

export function selectedDoors() {
  return (canvas.walls?.controlled ?? []).map(w => w.document).filter(d => d?.door);
}

// Pastes onto `targets`, or the selected doors, and answers how many changed. A door keeps a typed name; an automatic
// one, or none, becomes the new type's next number.
export async function pasteDoorSettings(targets = null, settings = copiedDoor) {
  if (!settings || !game.user?.isGM) return 0;
  const docs = (targets ?? selectedDoors()).map(docOf).filter(d => d?.door);
  if (!docs.length) return 0;
  const type = settings.animation?.type || DEFAULT_TYPE;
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
  const writes = docs.map(doc => {
    const fields = { animation: cloneData(settings.animation) };
    if (settings.doorSound !== undefined) fields.doorSound = settings.doorSound;
    const changes = {};
    for (const [k, v] of Object.entries(settings.flags)) changes[k] = cloneData(v);
    for (const k of Object.keys(storedFlags(doc))) {
      if (!(k in settings.flags) && !NOT_COPIED.includes(k)) changes[k] = REMOVE;
    }
    const name = doorFlags(doc).name;
    if (settings.flags.enabled === true && (!name || isAutoDoorName(name))) changes.name = nameFor(doc);
    return { doc, changes, fields };
  });
  await writeFlagsOfMany(writes, { slowDoorsPaste: true });
  return docs.length;
}
