// The box around every segment of a door's shape (pieces, folds, lights,
// reveal, lintels), or null.
export function shapeBox(shape) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const take = seg => {
    if (!seg || seg.length < 4) return;
    minX = Math.min(minX, seg[0], seg[2]); maxX = Math.max(maxX, seg[0], seg[2]);
    minY = Math.min(minY, seg[1], seg[3]); maxY = Math.max(maxY, seg[1], seg[3]);
  };
  for (const l of shape?.leaves ?? []) take(l.segment);
  for (const seg of shape?.particles ?? []) take(seg);
  for (const seg of shape?.slats ?? []) take(seg);
  for (const f of shape?.curtain ?? []) take(f.segment);
  for (const l of shape?.lights ?? []) take(l.segment);
  for (const r of shape?.reveal ?? []) take(r.segment);
  for (const l of shape?.lintels ?? []) take(l.segment);
  return Number.isFinite(minX) ? { minX: minX - 1, minY: minY - 1, maxX: maxX + 1, maxY: maxY + 1 } : null;
}
