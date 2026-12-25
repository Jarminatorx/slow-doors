import { STORED_FLAGS } from "../../core/flag-schema.js";
import { fieldOfFlag } from "../../host/flags.js";
import { MODULE_ID } from "../../host/settings.js";
import { defineSchema } from "../../../node_modules/panel-kit/lib/settings.js";
import { text } from "./text.js";

export const FIELDS = Object.fromEntries(Object.keys(STORED_FLAGS).map(key => [key, fieldOfFlag(key)]));
export const HEIGHT_FIELDS = Object.fromEntries(["wallTop", "wallBottom", "doorTop", "doorBottom"].map(key => [key, `sd-height-${key}`]));
export const DOOR = "door", TYPE = "animation.type", TEXTURE = "animation.texture", DURATION = "animation.duration", STRENGTH = "animation.strength";

const CONTROLS = { number: "slider", boolean: "tick", choice: "choice", string: "text" };
const OWN_CONTROLS = { barSeed: "number", fragmentSeed: "number", roofImage: "file" };
const NO_ROW = new Set(["doorTypeBefore", "doorHeight", "macroList", "macros"]);
const ACTIONS = new Set(["destroyed", "doorTypeBefore"]);

const settingOf = key => ({
  key,
  stored: STORED_FLAGS[key],
  ...(!NO_ROW.has(key) && { shown: { control: OWN_CONTROLS[key] ?? CONTROLS[STORED_FLAGS[key].kind] } }),
  ...(ACTIONS.has(key) && { commit: "action" })
});
const words = key => text(key[0].toUpperCase() + key.slice(1));
const schemaOf = (name, settings) => defineSchema({ module: MODULE_ID, name, text: words, settings });

const ELSEWHERE = new Set(["name", "doorTop", "doorBottom", "doorHeight"]);

export const nameSchema = schemaOf(fieldOfFlag, [settingOf("name")]);

const height = (key, store) => ({ key, stored: { kind: "number", default: null }, shown: { control: "slider" }, store });

export const heightSchema = schemaOf(key => HEIGHT_FIELDS[key] ?? fieldOfFlag(key), [
  height("wallTop", "wallHeights"), height("wallBottom", "wallHeights"), height("doorTop", "doorHeights"), height("doorBottom", "doorHeights"),
  settingOf("doorHeight")
]);

// A change of the type makes this client write the type's image and its automatic name after it (features/type-defaults.js).
export const doorSchema = schemaOf(key => FIELDS[key] ?? key, [
  ...Object.keys(STORED_FLAGS).filter(key => !ELSEWHERE.has(key)).map(settingOf),
  { key: TYPE, stored: { kind: "string", default: null }, follows: [TEXTURE, FIELDS.name] }
]);
