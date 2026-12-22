import { smoothstep } from "./ease.js";
import { clamp, clamp01 } from "./segment.js";

// How far a slat `d` px from where a token pushes through turns (0..1):
// fully within the token's half width, easing down to LOUVRE_PART_FAR at
// half the doorway away.
const LOUVRE_PART_FAR = 0.2;

export function louvrePart(d, gapPx, L) {
  const span = Math.max(L * 0.5, 1);
  const t = clamp01((d - gapPx) / span);
  return 1 - (1 - LOUVRE_PART_FAR) * smoothstep(t);
}

// `strength` (Foundry's Animation Strength) scales how far the slats turn,
// up to a quarter turn at 1. `splitAt` (0..1 along the doorway) parts them
// there like a double door: a token pushing through splits them where it hits.
// `openness` may be a function of the slat's centre (0..1 along the doorway),
// so slats can turn by different amounts (parting around a token).
// `moveTo` (optional) maps a slat's centre (0..1) to where it sits now
// (slats sliding apart around a token).
export function louvreSlats(coords, openness, count, { reversed = false, isDoubleDoor = false, strength = 1, splitAt = null, moveTo = null } = {}) {
  const [x1, y1, x2, y2] = coords;
  const L = Math.hypot(x2 - x1, y2 - y1);
  if (L <= 0 || count < 1) return [];
  const ux = (x2 - x1) / L, uy = (y2 - y1) / L;
  const width = L / count, half = width / 2;
  const reach = clamp(Number(strength) || 1, 0.1, 4); // above 1 they spin past a quarter turn
  const turnAt = f => (Math.PI / 2) * reach * clamp01(typeof openness === "function" ? openness(f) : openness) * (reversed ? -1 : 1);
  const split = splitAt ?? (isDoubleDoor ? 0.5 : null);
  const slats = [];
  for (let i = 0; i < count; i++) {
    const f = (i + 0.5) / count;
    const base = turnAt(f);
    const turn = split !== null && f > split ? -base : base;
    const dx = ux * Math.cos(turn) - uy * Math.sin(turn);
    const dy = ux * Math.sin(turn) + uy * Math.cos(turn);
    const at = moveTo ? moveTo(f) : f;
    const cx = x1 + ux * L * at, cy = y1 + uy * L * at;
    slats.push([cx - dx * half, cy - dy * half, cx + dx * half, cy + dy * half]);
  }
  return slats;
}
