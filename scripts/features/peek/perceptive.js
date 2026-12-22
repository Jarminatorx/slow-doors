import { clamp01 } from "../../core/segment.js";

// Perceptive does the seeing: for the peeking token it ignores the door and every edge whose `object` is the door, and puts
// walls either side of a gap. This module draws the door to match. A getter of its API is asked first, its raw flag second.
export const MODULE = "perceptive";

export function isActive() {
  return !!game.modules?.get?.(MODULE)?.active;
}

function flagsApi() {
  return game.modules?.get?.(MODULE)?.api?.PerceptiveFlags ?? null;
}

function rawFlag(doc, key) {
  return doc.flags[MODULE]?.[key];
}

const unit = v => clamp01(Number(v) || 0);

export function touches(change) {
  return change?.flags?.[MODULE] !== undefined;
}

// Who peeks through this door now: { at, size, tokenIds }, or null. `at` and `size` run along the doorway, 0 at its first end.
export function peek(doorDoc) {
  if (!isActive() || !doorDoc) return null;
  const api = flagsApi();
  let tokenIds = [];
  try {
    if (api?.isLockpeekedby) {
      // No public "who peeks" getter: ask about each token on the scene.
      const tokens = doorDoc.parent?.tokens ?? [];
      for (const t of tokens.values?.() ?? tokens) if (api.isLockpeekedby(doorDoc, t.id)) tokenIds.push(t.id);
    } else {
      const ids = rawFlag(doorDoc, "LockpeekedbyFlag");
      if (Array.isArray(ids)) tokenIds = ids.filter(Boolean);
    }
  } catch { return null; }
  if (!tokenIds.length) return null;
  let at = 0.5, size = 0.1;
  try {
    at = api?.LockPeekingPosition ? api.LockPeekingPosition(doorDoc) : unit(rawFlag(doorDoc, "LockPeekPositionFlag") ?? 0.5);
    size = api?.LockPeekingSize ? api.LockPeekingSize(doorDoc) : unit(rawFlag(doorDoc, "LockPeekSizeFlag") ?? 0.1);
  } catch { /* defaults */ }
  return { at: unit(at), size: unit(size), tokenIds };
}

const MOVEMENT = "DoorMovementFlag", STILL = "none";

// Perceptive's door moving ("swing" or "slide") keeps a wall of its own where the wheel left the door. A Slow Doors door
// draws and blocks by its own movement, so the two would disagree.
export function movesDoor(doc, change) {
  return (change.flags?.[MODULE]?.[MOVEMENT] ?? rawFlag(doc, MOVEMENT) ?? STILL) !== STILL;
}

// Perceptive deletes its moving wall itself once the type is "none".
export function stopDoorMoving(change) {
  change.flags = { ...change.flags, [MODULE]: { ...change.flags?.[MODULE], [MOVEMENT]: STILL } };
}

export function lockMovementField(root, hint) {
  const select = root.querySelector(`select[name="flags.${MODULE}.${MOVEMENT}"]`);
  if (!select) return;
  select.value = STILL;
  select.disabled = true;
  select.title = hint;
}
