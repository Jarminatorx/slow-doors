import { FLAG_SCHEMA, legacyMacroList, parserFor } from "../core/flag-schema.js";

const SCOPE = "slow-doors";

const PARSE = Object.fromEntries(Object.entries(FLAG_SCHEMA).map(([key, entry]) => [key, parserFor(entry)]));
const NO_MACROS = FLAG_SCHEMA.macros.default;

let everyDoor = true;

/** Sets the world's answer for a door whose own `enabled` flag is unset. */
export function setEveryDoor(on) {
  everyDoor = on;
}

// A door's own tick decides when set. Otherwise the world setting "Every door" does,
// so a plain Foundry door remains only where someone unticked Slow Doors.
export function slowDoorOn(doc) {
  const own = doc?.getFlag?.(SCOPE, "enabled");
  if (own === true || own === false) return own;
  return everyDoor && !!doc?.door;
}

/** One flag as a door uses it, read past the per-frame cache. */
export function readFlag(doc, key) {
  return PARSE[key](doc.getFlag(SCOPE, key));
}

// Written as one object literal because filling an object key by key in a loop over the schema costs
// about eight times as much per read. test/unit/doors/flag-reader.test.js holds the keys to the schema's.
export function readDoorFlags(doc) {
  const macros = PARSE.macros(doc.getFlag(SCOPE, "macros"));
  return {
    enabled: slowDoorOn(doc),
    lockout: PARSE.lockout(doc.getFlag(SCOPE, "lockout")),
    name: PARSE.name(doc.getFlag(SCOPE, "name")),
    graphic: PARSE.graphic(doc.getFlag(SCOPE, "graphic")),
    revealDistance: PARSE.revealDistance(doc.getFlag(SCOPE, "revealDistance")),
    pieceScale: PARSE.pieceScale(doc.getFlag(SCOPE, "pieceScale")),
    overheadOpacity: PARSE.overheadOpacity(doc.getFlag(SCOPE, "overheadOpacity")),
    useElevation: PARSE.useElevation(doc.getFlag(SCOPE, "useElevation")),
    doorBottom: PARSE.doorBottom(doc.getFlag(SCOPE, "doorBottom")),
    doorTop: PARSE.doorTop(doc.getFlag(SCOPE, "doorTop")),
    doorHeight: PARSE.doorHeight(doc.getFlag(SCOPE, "doorHeight")),
    bars: PARSE.bars(doc.getFlag(SCOPE, "bars")),
    barRatio: PARSE.barRatio(doc.getFlag(SCOPE, "barRatio")),
    barRandomness: PARSE.barRandomness(doc.getFlag(SCOPE, "barRandomness")),
    barSeed: PARSE.barSeed(doc.getFlag(SCOPE, "barSeed")),
    barsSolid: PARSE.barsSolid(doc.getFlag(SCOPE, "barsSolid")),
    blastRadius: PARSE.blastRadius(doc.getFlag(SCOPE, "blastRadius")),
    spray: PARSE.spray(doc.getFlag(SCOPE, "spray")),
    destroyed: PARSE.destroyed(doc.getFlag(SCOPE, "destroyed")),
    doorTypeBefore: PARSE.doorTypeBefore(doc.getFlag(SCOPE, "doorTypeBefore")),
    fragmentRandomness: PARSE.fragmentRandomness(doc.getFlag(SCOPE, "fragmentRandomness")),
    fragmentSeed: PARSE.fragmentSeed(doc.getFlag(SCOPE, "fragmentSeed")),
    fragmentDensity: PARSE.fragmentDensity(doc.getFlag(SCOPE, "fragmentDensity")),
    fragmentLift: PARSE.fragmentLift(doc.getFlag(SCOPE, "fragmentLift")),
    fragmentRing: PARSE.fragmentRing(doc.getFlag(SCOPE, "fragmentRing")),
    ringRoof: PARSE.ringRoof(doc.getFlag(SCOPE, "ringRoof")),
    ceiling: PARSE.ceiling(doc.getFlag(SCOPE, "ceiling")),
    ceilingHolds: PARSE.ceilingHolds(doc.getFlag(SCOPE, "ceilingHolds")),
    roofImage: PARSE.roofImage(doc.getFlag(SCOPE, "roofImage")),
    roofOverhead: PARSE.roofOverhead(doc.getFlag(SCOPE, "roofOverhead")),
    wings: PARSE.wings(doc.getFlag(SCOPE, "wings")),
    airlockArc: PARSE.airlockArc(doc.getFlag(SCOPE, "airlockArc")),
    airlockFlip: PARSE.airlockFlip(doc.getFlag(SCOPE, "airlockFlip")),
    proximity: PARSE.proximity(doc.getFlag(SCOPE, "proximity")),
    proximityDistance: PARSE.proximityDistance(doc.getFlag(SCOPE, "proximityDistance")),
    passThrough: PARSE.passThrough(doc.getFlag(SCOPE, "passThrough")),
    echo: PARSE.echo(doc.getFlag(SCOPE, "echo")),
    closingEcho: PARSE.closingEcho(doc.getFlag(SCOPE, "closingEcho")),
    macroList: PARSE.macroList(doc.getFlag(SCOPE, "macroList")) ?? (macros === NO_MACROS ? [] : legacyMacroList(macros)),
    macros
  };
}

// Shapes, icons, sweeps, proximity and pictures read a door's flags many times a frame. The answer is kept per door
// for the frame the ticker's lastTime names and dropped when the wall changes. Before the canvas has a ticker nothing is kept.
const flagCache = new WeakMap();

export function forgetFlags(doc) {
  flagCache.delete(doc);
}

export function doorFlags(doc) {
  const frame = globalThis.canvas?.app?.ticker?.lastTime;
  if (!Number.isFinite(frame) || !doc || typeof doc !== "object") return readDoorFlags(doc);
  const kept = flagCache.get(doc);
  if (kept && kept.frame === frame) return kept.flags;
  const flags = readDoorFlags(doc);
  flagCache.set(doc, { frame, flags });
  return flags;
}

/** Every flag stored on the wall, as stored. */
export function storedFlags(doc) {
  return doc.flags?.[SCOPE] ?? {};
}

export function changesFlags(change) {
  return change.flags?.[SCOPE] !== undefined;
}

/** The flags an update of the wall changes, by name. */
export function changedFlags(change) {
  return change.flags?.[SCOPE] ?? {};
}

const FIELD = `flags.${SCOPE}.`;

/** The name a form field for the flag carries. */
export const fieldOfFlag = key => FIELD + key;

/** The flag a form field is for, or null when it is for something else. */
export const flagOfField = name => (name?.startsWith(FIELD) ? name.slice(FIELD.length) : null);

/** In a set of changes, the value that deletes the flag. */
export const REMOVE = Symbol("remove flag");

function updateData(changes, fields = {}) {
  const data = { ...fields };
  for (const [key, value] of Object.entries(changes)) {
    if (value === REMOVE) data[`flags.${SCOPE}.-=${key}`] = null;
    else data[`flags.${SCOPE}.${key}`] = value;
  }
  return data;
}

// Asked with the change itself: V14 lets a player update a door's ds, so a bare "update" check says yes
// and Foundry then refuses the flag write for Trusted players and below.
export function mayWriteFlags(doc, changes) {
  try {
    const data = foundry.utils.expandObject({ ...updateData(changes), _id: doc.id });
    return doc.canUserModify?.(game.user, "update", data) === true;
  } catch { return game.user?.isGM === true; }
}

/**
 * Writes flags, keyed by flag name, in one update of the wall. `fields` are other fields of the wall
 * that belong in the same update. With nothing to write, no update is sent.
 */
export function writeFlags(doc, changes, options, fields) {
  const data = updateData(changes, fields);
  if (!Object.keys(data).length) return undefined;
  return options ? doc.update(data, options) : doc.update(data);
}

/** Writes `{ doc, changes, fields }` for many walls in one update per scene. */
export async function writeFlagsOfMany(writes, options) {
  const byScene = new Map();
  for (const { doc, changes, fields } of writes) {
    const updates = byScene.get(doc.parent) ?? [];
    updates.push(updateData(changes, { _id: doc.id, ...fields }));
    byScene.set(doc.parent, updates);
  }
  for (const [scene, updates] of byScene) await scene.updateEmbeddedDocuments("Wall", updates, options);
}

/** The flags `api.setSolid` may write, from a request that may come from any player: booleans only, else null. */
export function solidChanges({ bars, ring }) {
  const changes = {};
  if (typeof ring === "boolean") changes.fragmentRing = ring;
  if (typeof bars === "boolean") changes.barsSolid = bars;
  return Object.keys(changes).length ? changes : null;
}

// A destroyed door blocks nothing and keeps no image.
export function isDestroyedDoor(doorDoc) {
  if (!doorDoc) return false;
  const { enabled, destroyed } = doorFlags(doorDoc);
  return enabled && destroyed;
}

/** A door Slow Doors runs that still stands. */
export function isStandingDoor(doorDoc) {
  const { enabled, destroyed } = doorFlags(doorDoc);
  return enabled && !destroyed;
}
