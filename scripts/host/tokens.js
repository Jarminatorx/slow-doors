// The centre of a token at a movement position (a waypoint or an origin).
export function tokenCenterAt(tokenDoc, pos) {
  if (!pos) return null;
  try {
    const c = tokenDoc.getCenterPoint?.(pos);
    if (c && Number.isFinite(c.x) && Number.isFinite(c.y)) return { x: c.x, y: c.y };
  } catch { /* fall through */ }
  const size = canvas.dimensions?.size ?? 100;
  const w = pos.width ?? tokenDoc.width ?? 1, h = pos.height ?? tokenDoc.height ?? 1;
  return { x: pos.x + (w * size) / 2, y: pos.y + (h * size) / 2 };
}

/** This client's vision sources that are switched on. */
export function activeVisionSources() {
  const sources = canvas.effects?.visionSources;
  return [...(sources?.values?.() ?? sources ?? [])].filter(v => v?.active !== false);
}
