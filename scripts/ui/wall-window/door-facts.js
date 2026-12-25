import { isGloballyDisabled, runsEveryDoor } from "../../host/settings.js";
import { DOOR, FIELDS } from "./schema.js";

export const showsSections = () => game.user.isGM && !isGloballyDisabled();

export const showsDoor = session => Number(session.get(DOOR)) > 0;

/** The tick as the window shows it: a door with none of its own follows the world. */
export const showsSlowDoorsOn = session => session.get(FIELDS.enabled) ?? runsEveryDoor();
