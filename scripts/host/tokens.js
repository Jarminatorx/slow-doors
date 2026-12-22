// The centre of a token at a movement position (a waypoint or an origin).
export function tokenCenterAt(tokenDoc, pos) {
  if (!pos) return null;
  const { x, y } = tokenDoc.getCenterPoint(pos);
  return { x, y };
}

/** This client's vision sources that are switched on. */
export function activeVisionSources() {
  const sources = canvas.effects?.visionSources;
  return [...(sources?.values?.() ?? sources ?? [])].filter(v => v?.active !== false);
}
