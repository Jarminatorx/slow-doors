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

// A push: { s, side, at, gap }. `s` is the signed openness, `side` the side the token heads to (+1 / -1),
// `at` where it crosses the doorway (0..1) and `gap` how wide it parts what it pushes, in px.
export const pushOpenness = push => Math.min(Math.abs(push.s), 1);

// The side things move to right now: the push's side, and the other on the swing back.
export const pushToward = push => push.side * (push.s < 0 ? -1 : 1);

export const pieceInfo = (animType, openness, coords) => ({ openness: Math.min(Math.max(openness, 0), 1), animType, coords: [...coords] });

// Pushed, the door opens partway as a click opens it.
export function pushedOpen(type, door, push, env) {
  const openness = pushOpenness(push);
  const shape = type.shape(door, openness, env);
  shape.pieceInfo = pieceInfo(type.key, openness, door.coords);
  return shape;
}

// A peek: { amount, at, side, size }. How far it has opened, eased at both ends.
export function lookAmount(look) {
  const a = Math.min(Math.max(look.amount, 0), 1);
  return a * a * (3 - 2 * a);
}
