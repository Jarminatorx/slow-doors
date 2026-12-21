import { doorFlags, fieldOfFlag, readFlag, writeFlags } from "../../host/flags.js";
import { DEFAULT_TYPE } from "../../types/registry.js";
import { doorSelect, enabledTick } from "./form-fields.js";
import { pictureOf, showPicture } from "./picture-field.js";

const fieldIn = (app, name) => app.element?.querySelector?.(`[name="${name}"]`) ?? null;

function defaultType(app, wallDoc) {
  const select = fieldIn(app, "animation.type");
  if (select ? select.value : wallDoc.animation?.type) return {};
  if (select) {
    select.value = DEFAULT_TYPE;
    select.dispatchEvent(new Event("change", { bubbles: true }));
  }
  return { "animation.type": DEFAULT_TYPE };
}

// An image the user picked stays; an empty one, or another type's own, becomes this type's.
function defaultPicture(app, wallDoc, texture) {
  if (!texture) return {};
  const picker = fieldIn(app, "animation.texture");
  const current = picker ? pictureOf(picker) : wallDoc.animation?.texture;
  const ownFolder = texture.slice(0, texture.indexOf("/assets/") + 8);
  if (current === texture || (current && !String(current).startsWith(ownFolder))) return {};
  if (picker) showPicture(picker, texture);
  return { "animation.texture": texture };
}

function defaultName(app, wallDoc, type, autoDoorName) {
  if (doorFlags(wallDoc).name) return {};
  const auto = autoDoorName(wallDoc, type);
  if (!auto) return {};
  const box = fieldIn(app, fieldOfFlag("name"));
  if (box) { box.value = auto; box.placeholder = auto; }
  return { name: auto };
}

/**
 * What a door lacks when Slow Doors comes on for it: an Animation Type, that type's image and a name. Shows them in the
 * window, so Update Wall agrees, and answers the wall's fields and the flags to write.
 */
export function turnOnDefaults(app, wallDoc, { typeTexture, autoDoorName }) {
  const typeNow = () => fieldIn(app, "animation.type")?.value || wallDoc.animation?.type || DEFAULT_TYPE;
  const texture = typeTexture(typeNow());
  const fields = { ...defaultType(app, wallDoc), ...defaultPicture(app, wallDoc, texture) };
  return { fields, changes: defaultName(app, wallDoc, fields["animation.type"] ?? typeNow(), autoDoorName) };
}

/**
 * A wall that becomes a door with the tick on, and no setting of its own, comes on as if ticked. The tick itself stays
 * unwritten, so the door keeps following the world's setting.
 */
export async function turnOnNewDoor(app, wallDoc, section, deps) {
  const isDoor = Number(doorSelect(app.element)?.value) > 0;
  if (!isDoor || !enabledTick(section)?.checked) return;
  if (readFlag(wallDoc, "enabled") !== null) return;
  const { fields, changes } = turnOnDefaults(app, wallDoc, deps);
  await writeFlags(wallDoc, changes, { render: false }, fields);
}
