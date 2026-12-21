// Penumbra – Wall Murals is optional: every answer is read from its api at each call, since it may load after this
// module and older builds lack parts of it. Murals draws every glass look and decides whether a door is see-through.

const MODULE = "penumbra-wall-murals";

function mod() {
  const m = game.modules?.get?.(MODULE);
  return m?.active ? m : null;
}

export function muralsActive() {
  return !!mod();
}

// Whether the wall carries Murals' flags at all: a cheap test before asking Murals about it.
export function hasMural(wall) {
  const f = wall?.flags?.[MODULE];
  return !!f && typeof f === "object" && Object.keys(f).length > 0;
}

export function touchesMural(change) {
  return change?.flags?.[MODULE] !== undefined;
}

// Murals before 0.10.0 has no api.tintsLight: the same test on its saved flags.
function legacyTintsLight(wall) {
  try {
    const f = wall?.flags?.[MODULE]?.mural;
    return !!f && String(f.image ?? "").trim() !== "" && Number(f.glass) > 0 && (f.opacity ?? 1) > 0;
  } catch { return false; }
}

// Whether the door's mural lets light through somewhere, which makes the door see-through. `wall` is the WallDocument.
export function tintsLight(wall) {
  const m = mod();
  if (!m || !wall) return false;
  const fn = m.api?.tintsLight;
  if (typeof fn !== "function") return legacyTintsLight(wall);
  try { return fn.call(m.api, wall) === true; } catch (err) { console.warn(`slow-doors | Wall Murals' tintsLight failed:`, err); return false; }
}

// A sight sweep's question, `(wallId, viewer)`: whether Murals' eye shadow draws that door for that viewer. null when
// Murals has no such call. Looked up once per sweep, so a sweep with nothing to ask costs nothing.
export function doorSightCover() {
  const m = mod();
  const fn = m?.api?.coversDoorSight;
  if (typeof fn !== "function") return null;
  return (wallId, viewer) => {
    try { return fn.call(m.api, wallId, viewer) === true; } catch (err) { console.warn(`slow-doors | Wall Murals' coversDoorSight failed:`, err); return false; }
  };
}

// Whether the door's mural draws its sight from the picture. Such a door is solid in this module's flat view.
export function drawsDoorSight(wall) {
  const m = mod();
  const fn = m?.api?.drawsDoorSight;
  if (!wall || typeof fn !== "function") return false;
  try { return fn.call(m.api, wall) === true; } catch (err) { console.warn(`slow-doors | Wall Murals' drawsDoorSight failed:`, err); return false; }
}

// "gaps": the bars of a see-through barred door stay solid. "bars", and a Murals without the call: the bars are see-through too.
export function glassParts(wall) {
  const m = mod();
  const fn = m?.api?.glassParts;
  if (!wall || typeof fn !== "function") return "bars";
  try { return fn.call(m.api, wall) === "gaps" ? "gaps" : "bars"; } catch (err) { console.warn(`slow-doors | Wall Murals' glassParts failed:`, err); return "bars"; }
}

// `glassChanged(wall)`: a mural's Glass box changed; the wall is a document, a placeable or an id, or absent for every
// wall. `doorSightChanged()`: Murals' eye shadow started or stopped drawing a door.
export function onMuralChange({ glassChanged, doorSightChanged }) {
  Hooks.on("penumbraWallMurals.glassChanged", glassChanged);
  Hooks.on("penumbraWallMurals.doorSightChanged", doorSightChanged);
}
