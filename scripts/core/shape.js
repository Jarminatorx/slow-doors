import { barGaps, barSegments } from "./bars.js";

// Whose value a role takes for a sense it stops: the door's now, the door's before Walk Through opened it, or its wall's.
export const DOOR = "door", HELD = "held", WALL = "wall";

const role = rule => Object.freeze({ move: null, sight: null, light: null, sound: null, profile: null, laid: false, moveOnly: false, leaf: false, ...rule });

// profile   what Wall Profile is told: "piece" its own band or the doorway's, "light", "lintel", "other" no heights; null lays no edge
// laid      api.doorPieces counts it among the pieces laid down
// moveOnly  api.doorPieces leaves it out while it stops movement
// leaf      api.doorPieces reports it as a leaf
export const ROLES = Object.freeze({
  leaf: role({ move: DOOR, sight: DOOR, light: DOOR, sound: DOOR, profile: "piece", laid: true, leaf: true }),
  drum: role({ move: HELD, sight: DOOR, light: DOOR, sound: DOOR, profile: "piece", laid: true, leaf: true }),
  move: role({ move: DOOR, profile: "piece", laid: true, moveOnly: true }),
  barred: role({ leaf: true }),
  bar: role({ sight: DOOR, light: DOOR, sound: DOOR, profile: "piece", laid: true }),
  solidBar: role({ sight: WALL, light: WALL, sound: DOOR, profile: "piece" }),
  pane: role({ laid: true }),
  fabric: role({ sight: DOOR, light: DOOR, profile: "piece", laid: true }),
  fragment: role({ sight: DOOR, light: DOOR, sound: DOOR, profile: "piece", laid: true }),
  ring: role({ move: WALL, profile: "piece", laid: true }),
  light: role({ light: DOOR, profile: "light" }),
  reveal: role({ sight: DOOR, profile: "other" }),
  lintel: role({ sight: DOOR, profile: "lintel" })
});

// A piece: { segment, role, window, band, id }.
//   window  the stretch of the closed doorway (0 = the c[0] end, 1 = the c[2] end) a leaf shows, start to end; null on the rest
//   band    its own height { bottom, top }; null: the doorway's
//   id      its name within its door: the id of its edge ends with it
const piece = (segment, pieceRole, id, window = null, band = null) => ({ segment, role: pieceRole, window, band, id });

const LEAF_LETTERS = "ABCDEFGH";
const leafId = n => `leaf${LEAF_LETTERS[n] ?? n}`;

// `n` counts the leaves of a door, or the pieces of one role; `k` counts the cuts of one leaf or fold.
export const leaf = (segment, window, n) => piece(segment, "leaf", leafId(n), window);
// A fixed part of the door: it stops tokens on a door they otherwise walk through.
export const drum = (segment, window, n) => piece(segment, "drum", leafId(n), window);
export const move = (segment, n) => piece(segment, "move", `${leafId(n)}-move`);
export const slat = (segment, n) => piece(segment, "fabric", `slat${n}`);
export const fold = (segment, n, k = null) => piece(segment, "fabric", k === null ? `fold${n}` : `fold${n}-${k}`);
export const fragment = (segment, n, band) => piece(segment, "fragment", `bit${n}`, null, band);
// The wall's own movement block along a landed piece or across the gap to its neighbour.
export const ring = (segment, n, band) => piece(segment, "ring", `ring${n}`, null, band);
// It stops light only, between `band.bottom` and `band.top`.
export const light = (segment, n, band) => piece(segment, "light", `light${n}`, null, band);
// It bounds the view through the doorway for an eye on the far side of `tag`.
export const reveal = (segment, n, tag) => ({ ...piece(segment, "reveal", `reveal${n}`), tag });
// The wall above or below the doorway, for eyes within its band.
export const lintel = (segment, n, band) => piece(segment, "lintel", `lintel${n}`, null, band);

// The whole of a leaf laid with bars. It lays no edge.
const barred = whole => piece(whole.segment, "barred", whole.id, whole.window);
const bar = (segment, whole, k, band) => piece(segment, "bar", `${whole.id}-bar${k}`, null, band);
// On a see-through door set to Gaps: a bar stops sight and light as the wall does, and a pane stops nothing.
const solidBar = (segment, whole, k) => piece(segment, "solidBar", `${whole.id}-bar${k}`);
const pane = (segment, whole, k) => piece(segment, "pane", `${whole.id}-pane${k}`);

function barredLeaf(out, whole, door, band) {
  out.push(barred(whole));
  if (door.flags.barsSolid) out.push(piece(whole.segment, "move", `${whole.id}-move`));
  if (door.glassGaps) {
    barSegments(whole, door.bars).forEach((segment, k) => out.push(solidBar(segment, whole, k)));
    barSegments(whole, barGaps(door.bars)).forEach((segment, k) => out.push(pane(segment, whole, k)));
    return;
  }
  barSegments(whole, door.bars).forEach((segment, k) => out.push(bar(segment, whole, k, band)));
}

// Leaf pieces as the door's bars cut them: each whole leaf, its movement block when Bars Solid is on, then its bars.
// `band`: the bars' own height while they rise or sink. A door with no bars keeps its leaves as they are.
export function barredLeaves(leaves, door, band = null) {
  if (!door.bars.length) return leaves;
  const out = [];
  for (const whole of leaves) barredLeaf(out, whole, door, band);
  return out;
}

// The box around every piece of a door's shape, or null.
export function piecesBox(pieces) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const { segment: [ax, ay, bx, by] } of pieces) {
    minX = Math.min(minX, ax, bx); maxX = Math.max(maxX, ax, bx);
    minY = Math.min(minY, ay, by); maxY = Math.max(maxY, ay, by);
  }
  return Number.isFinite(minX) ? { minX: minX - 1, minY: minY - 1, maxX: maxX + 1, maxY: maxY + 1 } : null;
}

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
