// compat/perceptive.js — the only file that asks about the Perceptive module
// (Saibot393, MIT). Soft dependency (module.json relationships.recommends).
//
// Perceptive's lock peeking: a player ctrl+right-clicks a peekable door and
// looks through a small gap. Perceptive does the seeing itself: for the
// peeking token it ignores the door and everything whose edge.object is the
// door (Slow Doors' panel edges included) and puts straight walls either side
// of a gap; every other token and every light ignores those walls. So Slow
// Doors only draws the door to match: a curtain pulled aside, louvres tilted.
//
// Read through Perceptive's own API (api.PerceptiveFlags) where it has a
// getter, so a renamed flag on its side doesn't break us; the raw flags are
// a fallback.

export const MODULE = "perceptive";

export function isActive() {
  return !!game.modules?.get?.(MODULE)?.active;
}

function flagsApi() {
  return game.modules?.get?.(MODULE)?.api?.PerceptiveFlags ?? null;
}

function rawFlag(doc, key) {
  try { return doc?.getFlag?.(MODULE, key) ?? doc?.flags?.[MODULE]?.[key]; } catch { return doc?.flags?.[MODULE]?.[key]; }
}

const unit = v => Math.min(Math.max(Number(v) || 0, 0), 1);

// Whether this wall carries any Perceptive data (cheap filter for updateWall).
export function touches(change) {
  return change?.flags?.[MODULE] !== undefined;
}

// Whether anyone is peeking through this door right now: { at, size,
// tokenIds }, at and size along the doorway (0 = c[0] end, 1 = c[2] end), or null.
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
