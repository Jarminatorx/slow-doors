import { DEFAULT_TYPE, typeOf } from "../types/registry.js";
import { doorFlags } from "../host/flags.js";
import { MODULE_ID } from "../host/settings.js";

export function doorNamePrefix(type) {
  const key = type || DEFAULT_TYPE;
  const label = globalThis.CONFIG?.Wall?.animationTypes?.[key]?.label;
  let text = label ? game.i18n.localize(label) : key;
  if (text === label || !text) text = key.charAt(0).toUpperCase() + key.slice(1);
  return /door$/i.test(text) ? text : `${text} door`;
}

export const escapeRegExp = text => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// A type's name and the next number free in the scene: "Slide door 01".
export function autoDoorName(doorDoc, type = doorDoc?.animation?.type || DEFAULT_TYPE) {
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

// Whether `name` is an automatic one of any type, which a change of type may replace.
export function isAutoDoorName(name) {
  if (!name) return true;
  const types = new Set([DEFAULT_TYPE, ...Object.keys(globalThis.CONFIG?.Wall?.animationTypes ?? {})]);
  return [...types].some(t => new RegExp(`^${escapeRegExp(doorNamePrefix(t))} \\d+$`, "i").test(name));
}

// The name a wall is shown by, or null for Foundry's own label. A door Slow Doors no longer runs keeps a typed name but
// not an automatic one.
export function doorDisplayName(doc) {
  if (!doc || typeof doc.getFlag !== "function") return null;
  try {
    const f = doorFlags(doc);
    if (!f.name) return null;
    if (doc.door && !f.enabled && isAutoDoorName(f.name)) return null;
    return f.name;
  } catch { return null; }
}

export function findDoorByName(name, scene = canvas.scene) {
  const wanted = String(name ?? "").trim().toLowerCase();
  if (!wanted) return null;
  for (const wall of scene?.walls ?? []) if (doorFlags(wall).name?.toLowerCase() === wanted) return wall;
  return null;
}

export function typeTexture(type) {
  return `modules/${MODULE_ID}/assets/${typeOf(type).texture}`;
}
