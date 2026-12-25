import { DEFAULT_TYPE } from "../../types/registry.js";
import { runsEveryDoor } from "../../host/settings.js";
import { autoDoorName, typeTexture } from "../../doors/door-names.js";
import { showsDoor } from "./door-facts.js";
import { DOOR, FIELDS, TEXTURE, TYPE } from "./schema.js";

// An image the user picked stays; an empty one, or another type's own, becomes this type's.
function lacksPicture(current, texture) {
  if (!texture || current === texture) return false;
  const ownFolder = texture.slice(0, texture.indexOf("/assets/") + 8);
  return !current || String(current).startsWith(ownFolder);
}

/** What a door lacks when Slow Doors comes on for it, by field: an Animation Type, that type's image and a name. */
function turnOnDefaults(session, doc) {
  const type = session.get(TYPE) || DEFAULT_TYPE, texture = typeTexture(type);
  return {
    ...(!session.get(TYPE) && { [TYPE]: type }),
    ...(lacksPicture(session.get(TEXTURE), texture) && { [TEXTURE]: texture }),
    ...(!session.get(FIELDS.name) && { [FIELDS.name]: autoDoorName(doc, type) })
  };
}

/**
 * A door gets its defaults when its tick goes on, and when a wall becomes a door that follows the world's setting. Its
 * tick then stays unwritten, so it keeps following.
 */
export function fillNewDoors({ document: doc, session }) {
  const comesOn = ({ name, value, origin }) => {
    if (origin !== "user") return false;
    return name === DOOR ? showsDoor(session) && session.get(FIELDS.enabled) === null && runsEveryDoor() : value === true;
  };
  return session.subscribe(changes => { if (changes.some(comesOn)) session.setMany(turnOnDefaults(session, doc)); }, [DOOR, FIELDS.enabled]);
}
