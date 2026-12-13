// compat/wall-murals.js — the only file that asks about Penumbra – Wall Murals
// (`penumbra-wall-murals`). A soft dependency: everything is read live from
// its API each time, never cached (it may load after us, and older builds
// lack parts of it).
//
// Glass doors: every glass look (tint, Frost, Ripple, stained glass, the light
// through it) is Murals' (Slow Doors 1.47.29), and since 1.47.32 whether a door
// is see-through at all (Slow Doors has no See-through tick). Slow Doors reports where the
// door's pieces and doorway are (api.doorPieces) and keeps what blocks: a
// mural's Glass box makes the door see-through (tintsLight), a mural that draws
// the door's sight makes it solid in the flat view (drawsDoorSight), and while
// Murals draws that sight for a token the door's pieces leave its sweep
// (doorSightCover).

export const MODULE = "penumbra-wall-murals";

function mod() {
  const m = game.modules?.get?.(MODULE);
  return m?.active ? m : null;
}

export function isActive() {
  return !!mod();
}

// Whether the wall carries Murals' flags at all: a cheap check before asking
// Murals anything about it (only this file reads Murals' flags).
export function hasMural(wall) {
  const f = wall?.flags?.[MODULE];
  return !!f && typeof f === "object" && Object.keys(f).length > 0;
}

// Whether a wall update touched Murals' flags.
export function touchesMural(change) {
  return change?.flags?.[MODULE] !== undefined;
}

// Murals before 0.10.0 had no API for this; the test agreed with it then,
// on its saved flags. Used only when the API is missing.
function legacyTintsLight(wall) {
  try {
    const f = wall?.flags?.[MODULE]?.mural;
    return !!f && String(f.image ?? "").trim() !== "" && Number(f.glass) > 0 && (f.opacity ?? 1) > 0;
  } catch { return false; }
}

// Whether the door's mural takes over its glass (Murals 0.10.0:
// api.tintsLight(wall)). `wall` is the WallDocument.
export function tintsLight(wall) {
  const m = mod();
  if (!m || !wall) return false;
  const fn = m.api?.tintsLight;
  if (typeof fn !== "function") return legacyTintsLight(wall);
  try { return fn.call(m.api, wall) === true; } catch (err) { console.warn(`slow-doors | Wall Murals' tintsLight failed:`, err); return false; }
}

// Murals' eye shadow can draw a door's sight in 3D (Murals 0.15.x; every
// piece of the door since Slow Doors 1.47.27). The answer is read live each
// time, never kept, and false when Murals or the call is missing, so Slow
// Doors' own flat view applies.

// The sight sweep's own function, or null when Murals has no such call
// (looked up once per sweep, so a sweep with nothing to ask costs nothing).
export function doorSightCover() {
  const m = mod();
  const fn = m?.api?.coversDoorSight;
  if (typeof fn !== "function") return null;
  return (wallId, viewer) => {
    try { return fn.call(m.api, wallId, viewer) === true; } catch (err) { console.warn(`slow-doors | Wall Murals' coversDoorSight failed:`, err); return false; }
  };
}

// Whether the door's mural draws its sight from the picture (Murals 0.15.19:
// api.drawsDoorSight(wall)), whatever its Glass box says. Then the door is
// never see-through in Slow Doors' flat view (1.47.27). Read live.
export function drawsDoorSight(wall) {
  const m = mod();
  const fn = m?.api?.drawsDoorSight;
  if (!wall || typeof fn !== "function") return false;
  try { return fn.call(m.api, wall) === true; } catch (err) { console.warn(`slow-doors | Wall Murals' drawsDoorSight failed:`, err); return false; }
}

// Which parts of a see-through barred door are see-through (Slow Doors
// 1.47.32; Murals' own Bars / Gaps choice): api.glassParts(wall) -> "bars" |
// "gaps". "gaps" = the bars stay solid; anything else, or no such call yet =
// "bars" (the bars see-through too), as Slow Doors' default always was.
export function glassParts(wall) {
  const m = mod();
  const fn = m?.api?.glassParts;
  if (!wall || typeof fn !== "function") return "bars";
  try { return fn.call(m.api, wall) === "gaps" ? "gaps" : "bars"; } catch (err) { console.warn(`slow-doors | Wall Murals' glassParts failed:`, err); return "bars"; }
}
