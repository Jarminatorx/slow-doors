// Enhanced Wall Height (id "enhanced-wall-height"), soft dependency: the only
// file that talks to it. Read live each time (shared conventions §3).

export const MODULE = "enhanced-wall-height";

function api() {
  const mod = game.modules?.get?.(MODULE);
  return mod?.active ? mod.api ?? null : null;
}

// The ground under a sweep's line of sight (EWH 0.5.2: api.floorAt({ poly })),
// so Slow Doors' see-under edges meet EWH's strips on the same ground (EWH's
// answer to Slow Doors' flag, 2026-11-21; terrain comes through it later).
// null when EWH, the call or a finite answer is missing: Slow Doors' own rule.
export function floorAt(poly) {
  try {
    const a = api();
    if (typeof a?.floorAt !== "function") return null;
    const v = a.floorAt({ poly });
    return Number.isFinite(v) ? v : null;
  } catch { return null; }
}
