import { changedFlags, doorFlags, writeFlags } from "../host/flags.js";
import { MODULE_ID } from "../host/settings.js";
import { autoDoorName, isAutoDoorName, typeTexture } from "../doors/door-names.js";

// No image yet, or one of this module's.
function isModuleTexture(src) {
  return !src || String(src).startsWith(`modules/${MODULE_ID}/assets/`);
}

// An automatic name and a module image follow the door's type, in one update by whoever changed it. A name or an image that
// came with the type stays: a closing wall window restores all three together.
function followType(doc, change, options, userId) {
  if (change.animation?.type === undefined || userId !== game.user?.id) return;
  if (options?.slowDoorsPaste) return; // pasted settings bring their own names (pasteDoorSettings)
  const { enabled, name } = doorFlags(doc);
  if (!enabled) return;
  const type = doc.animation?.type;
  const changes = {}, fields = {};
  if (changedFlags(change).name === undefined && isAutoDoorName(name)) {
    const next = autoDoorName(doc, type);
    if (next !== name) changes.name = next;
  }
  if (type && change.animation.texture === undefined && isModuleTexture(doc.animation?.texture)) {
    const texture = typeTexture(type);
    if (texture !== doc.animation?.texture) fields["animation.texture"] = texture;
  }
  writeFlags(doc, changes, { render: false }, fields);
}

export const typeDefaults = {
  id: "type-defaults",
  hooks: { updateWall: followType }
};
