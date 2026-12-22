// Test fixture (1.47.26): two reveal shapes Slow Doors no longer uses (the
// reveal funnel and revealIris replaced them). Kept here, word for word, so
// the tests that build reveal edges with them still check revealEdgeInclusion
// and the iris aperture on the same shapes as before. Not part of the module.
//
// oldReveal(constants) takes REVEAL_ARC_STEPS and MIN_REVEAL_PX (from
// scripts/core/reveal.js) and returns { revealBoundary, revealCircle }.

let REVEAL_ARC_STEPS, MIN_REVEAL_PX;

export function oldReveal(constants) {
  ({ REVEAL_ARC_STEPS, MIN_REVEAL_PX } = constants);
  return { revealBoundary, revealCircle };
}

// The reveal boundary for a door segment at `radius`: [{ segment, tag }].
function revealBoundary(coords, radius) {
  const [x1, y1, x2, y2] = coords;
  const len = Math.hypot(x2 - x1, y2 - y1);
  if (len <= 0) return [];
  const ux = (x2 - x1) / len, uy = (y2 - y1) / len;
  const out = [];
  for (const side of [1, -1]) {
    // Points at +n have a positive cross product with the door, so `side`
    // doubles as the sign revealEdgeInclusion compares against.
    const nx = -uy * side, ny = ux * side;
    const points = [];
    for (let k = 0; k <= REVEAL_ARC_STEPS; k++) {        // around the first end
      const a = (Math.PI / 2) * (k / REVEAL_ARC_STEPS);
      points.push([x1 - ux * radius * Math.cos(a) + nx * radius * Math.sin(a),
                   y1 - uy * radius * Math.cos(a) + ny * radius * Math.sin(a)]);
    }
    for (let k = REVEAL_ARC_STEPS; k >= 0; k--) {        // around the second end
      const a = (Math.PI / 2) * (k / REVEAL_ARC_STEPS);
      points.push([x2 + ux * radius * Math.cos(a) + nx * radius * Math.sin(a),
                   y2 + uy * radius * Math.cos(a) + ny * radius * Math.sin(a)]);
    }
    const tag = { ax: x1, ay: y1, bx: x2, by: y2, side };
    for (let i = 1; i < points.length; i++) {
      out.push({ segment: [...points[i - 1], ...points[i]], tag });
    }
  }
  return out;
}

// Half circles of `radius` around the doorway's middle, one per side, tagged
// like the reveal boundary so each only limits viewers across the door.
function revealCircle(coords, radius) {
  const [x1, y1, x2, y2] = coords;
  const L = Math.hypot(x2 - x1, y2 - y1);
  if (L <= 0 || radius < MIN_REVEAL_PX) return [];
  const ux = (x2 - x1) / L, uy = (y2 - y1) / L;
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
  const steps = REVEAL_ARC_STEPS * 2;
  const out = [];
  for (const side of [1, -1]) {
    const nx = -uy * side, ny = ux * side;
    const tag = { ax: x1, ay: y1, bx: x2, by: y2, side };
    let prev = null;
    for (let k = 0; k <= steps; k++) {
      const a = Math.PI * (k / steps);
      const pt = [mx + ux * radius * Math.cos(a) + nx * radius * Math.sin(a),
                  my + uy * radius * Math.cos(a) + ny * radius * Math.sin(a)];
      if (prev) out.push({ segment: [...prev, ...pt], tag });
      prev = pt;
    }
  }
  return out;
}
