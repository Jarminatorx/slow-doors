// Compute this instant's leaf segment(s) for a door mid-transition.
// `progress` runs 0 -> 1 over the transition's own duration; `targetState` is the
// door state (0 closed / 1 open) being animated toward. ascend/descend doors
// normally reveal instead (doorPanelShape); here they fall back to slide — a true vertical reveal has
// no clean analog as a single 2D wall edge.
function calculateLeafCoords(coords, progress, targetState, strength, animType, direction = 1, isDoubleDoor = false) {
  const [x1, y1, x2, y2] = coords;
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  const dx = x2 - x1, dy = y2 - y1;
  const effectiveType = (animType === "ascend" || animType === "descend") ? "slide" : animType;
  const t = targetState === 1 ? progress : 1 - progress;
  const isReversed = Number(direction) === 2 || Number(direction) === -1;

  // A slide door pins its anchor endpoint (touching whatever wall it's
  // connected to) and moves only the free endpoint, past the anchor into the
  // cavity. The free endpoint passes exactly through the anchor's position at
  // the transition's midpoint, which would momentarily collapse the segment to
  // zero length — never allow that: some vision modules crash outright on a
  // truly zero-length edge. `anchorEnd` says which endpoint must never move.
  function ensureNonDegenerate(seg, anchorEnd = "a") {
    const [sx1, sy1, sx2, sy2] = seg;
    const distSq = (sx2 - sx1) ** 2 + (sy2 - sy1) ** 2;
    if (distSq >= 1) return seg;
    const dirLenSq = dx * dx + dy * dy;
    const pushX = dirLenSq > 0 ? dx / Math.sqrt(dirLenSq) : 1;
    const pushY = dirLenSq > 0 ? dy / Math.sqrt(dirLenSq) : 0;
    if (anchorEnd === "b") return [sx2 - pushX, sy2 - pushY, sx2, sy2];
    return [sx1, sy1, sx1 + pushX, sy1 + pushY];
  }

  // windowA/windowB: which stretch of the closed doorway (0 = c[0..1] end,
  // 1 = c[2..3] end) each leaf segment shows, start to end. Bars are laid out
  // along the doorway, so this is what keeps them attached to the physical
  // door as it moves — including the part of a sliding door hidden in the wall.
  function finish(leafA, leafB, anchorA = "a", anchorB = "a", windowA = [0, 1], windowB = [0.5, 1]) {
    return {
      leafA: leafA ? ensureNonDegenerate(leafA, anchorA) : null,
      leafB: leafB ? ensureNonDegenerate(leafB, anchorB) : null,
      windowA,
      windowB
    };
  }

  if (!isDoubleDoor) {
    if (effectiveType === "swing") {
      const angle = (Math.PI / 2) * strength * t * (isReversed ? -1 : 1);
      const rx = x1 + dx * Math.cos(angle) - dy * Math.sin(angle);
      const ry = y1 + dx * Math.sin(angle) + dy * Math.cos(angle);
      return finish([x1, y1, rx, ry], null);
    }
    if (effectiveType === "swivel") {
      const angle = (Math.PI / 2) * strength * t * direction;
      const dx1 = x1 - mx, dy1 = y1 - my;
      const dx2 = x2 - mx, dy2 = y2 - my;
      return finish([
        mx + dx1 * Math.cos(angle) - dy1 * Math.sin(angle),
        my + dx1 * Math.sin(angle) + dy1 * Math.cos(angle),
        mx + dx2 * Math.cos(angle) - dy2 * Math.sin(angle),
        my + dx2 * Math.sin(angle) + dy2 * Math.cos(angle)
      ], null);
    }
    if (effectiveType === "slide") {
      // Pocket door: keep the anchor endpoint (the one touching whatever wall
      // this door is connected to) exactly fixed for the whole transition, and
      // only move the free endpoint — past the anchor, into the cavity. This
      // reaches the same final rest position as a pure rigid translation would,
      // but the anchor endpoint never separates from its neighboring wall
      // mid-transition, which a true translation does for the entire duration
      // and which produces a visible gap/triangle artifact in the vision
      // polygon against whatever wall it's connected to.
      //
      // The live animation is paced 1x — it reaches the anchor exactly when the
      // visible transition ends, matching the door graphic's own pace. Nothing
      // past the anchor is visually distinguishable (it's inside the wall
      // cavity), so going the rest of the way to the true rest position happens
      // as a single instantaneous step (extended=true) once the animation is
      // already finished, not as part of the paced motion.
      const reach = 1; // reach only the anchor — matches the door graphic's own pace exactly, one continuous phase, no snap
      const factor = t * strength * reach;
      const shown = Math.min(Math.max(factor, 0), 1); // doorway fraction slid out of view
      if (isReversed) {
        const freeX = x1 + factor * (x2 - x1);
        const freeY = y1 + factor * (y2 - y1);
        return finish([freeX, freeY, x2, y2], null, "b", "a", [0, 1 - shown]);
      }
      const freeX = x2 + factor * (x1 - x2);
      const freeY = y2 + factor * (y1 - y2);
      return finish([x1, y1, freeX, freeY], null, "a", "a", [shown, 1]);
    }
    return finish(coords, null);
  }

  // Double door
  if (effectiveType === "swing") {
    const baseAngle = (Math.PI / 2) * strength * t;
    const angleA = isReversed ? -baseAngle : baseAngle;
    const angleB = isReversed ? baseAngle : -baseAngle;
    const ax2 = x1 + (mx - x1) * Math.cos(angleA) - (my - y1) * Math.sin(angleA);
    const ay2 = y1 + (mx - x1) * Math.sin(angleA) + (my - y1) * Math.cos(angleA);
    const bx1 = x2 + (mx - x2) * Math.cos(angleB) - (my - y2) * Math.sin(angleB);
    const by1 = y2 + (mx - x2) * Math.sin(angleB) + (my - y2) * Math.cos(angleB);
    return finish([x1, y1, ax2, ay2], [bx1, by1, x2, y2], "a", "a", [0, 0.5], [0.5, 1]);
  }
  if (effectiveType === "swivel") {
    const angle = (Math.PI / 2) * strength * t * direction;
    const ax = (x1 + mx) / 2, ay = (y1 + my) / 2;
    const bx = (mx + x2) / 2, by = (my + y2) / 2;
    return finish(
      [
        ax + (x1 - ax) * Math.cos(angle) - (y1 - ay) * Math.sin(angle),
        ay + (x1 - ax) * Math.sin(angle) + (y1 - ay) * Math.cos(angle),
        ax + (mx - ax) * Math.cos(angle) - (my - ay) * Math.sin(angle),
        ay + (mx - ax) * Math.sin(angle) + (my - ay) * Math.cos(angle)
      ],
      [
        bx + (mx - bx) * Math.cos(-angle) - (my - by) * Math.sin(-angle),
        by + (mx - bx) * Math.sin(-angle) + (my - by) * Math.cos(-angle),
        bx + (x2 - bx) * Math.cos(-angle) - (y2 - by) * Math.sin(-angle),
        by + (x2 - bx) * Math.sin(-angle) + (y2 - by) * Math.cos(-angle)
      ],
      "a", "a", [0, 0.5], [0.5, 1]
    );
  }
  if (effectiveType === "slide") {
    // Each leaf pins its own outer endpoint (touching the wall on that side)
    // and only its inner endpoint moves — past that anchor, into the cavity —
    // for the same anti-gap-artifact reason as the single-leaf case above, and
    // the same 1x-live-pace / instant-final-extension split as above.
    const reach = 1; // reach only the anchor — matches the door graphic's own pace exactly, one continuous phase, no snap
    const factor = t * strength * reach;
    const shown = Math.min(Math.max(factor, 0), 1) * 0.5; // doorway fraction each leaf slid out of view
    const freeAx = mx + factor * (x1 - mx), freeAy = my + factor * (y1 - my);
    const freeBx = mx + factor * (x2 - mx), freeBy = my + factor * (y2 - my);
    return finish(
      [x1, y1, freeAx, freeAy],
      [freeBx, freeBy, x2, y2],
      "a", "b", [shown, 0.5], [0.5, 1 - shown]
    );
  }
  return finish(coords, coords, "a", "a", [0, 1], [0, 1]);
}

// calculateLeafCoords() as a list of leaves: [{ segment, window }].
export function doorLeaves(coords, progress, targetState, { strength, direction, animType, isDoubleDoor }) {
  const { leafA, leafB, windowA, windowB } =
    calculateLeafCoords(coords, progress, targetState, strength, animType, direction, isDoubleDoor);
  const leaves = [{ segment: leafA, window: windowA }];
  if (isDoubleDoor && leafB) leaves.push({ segment: leafB, window: windowB });
  return leaves;
}

// Which side of the doorway Open Direction points to (+1 / -1).
export function openSide(direction) {
  return Number(direction) === 2 || Number(direction) === -1 ? -1 : 1;
}
