import { seededRandom } from "./random.js";
import { ringPartInRoom } from "./reveal.js";
import { clamp01 } from "./segment.js";
import { ring } from "./shape.js";

// The door breaks into fragments (about one per 12px) that fly out from the
// doorway to within Blast Radius. Each fragment's direction, distance, spin
// and timing come from a generator seeded by the door, so every client sees
// the same spray. Fragments block sight, light and sound (not movement), and
// with Door image = Slice each carries its own piece of the door texture.
//   Blast: a run of bashes — chunks knocked out for a moment, harder each
//          time — then in the last half second the door explodes; fragments
//          fly out fast, shrink and fade. Under a second: just the explosion.
//          Always chaotic; nothing is left. Closing snaps back.
//   Sci-fi: the fragments glide out and settle in a perfect ring at the
//          radius (Randomness scatters them), like small machines moving
//          aside; passable from halfway.
// Spray: inward (Open Direction side), all directions, or spiral (the
// pieces swirl out round the doorway's middle and land along a spiral,
// turning the way Open Direction says); Random Seed and Randomness apply to all.
const SPIRAL_TURNS = 1.25;      // turns the landed spiral makes, inside to out
const SPIRAL_INNER = 0.25;      // its inner end, as a share of Blast Radius

const BLAST_EXPLOSION_MS = 500;
const BLAST_SIMPLE_UNDER_MS = 1000;
const BLAST_BASH_EVERY_MS = 400;

// Per-fragment random numbers, from the door id, the Random Seed and the
// fragment count, so every client gets the same spray.
export function fragmentSeeds(doorId, count, kind, seed) {
  const random = seededRandom(`${doorId}:${kind}:${count}:${seed}`);
  return Array.from({ length: count }, () => ({
    side: random() < 0.5 ? 1 : -1,
    spread: random() * 2 - 1,        // off straight out, -1..1
    distance: 0.35 + 0.65 * random(),
    spin: random() * 2 - 1,
    delay: random(),
    fade: 0.45 + 0.55 * random()
  }));
}

// Where each fragment lands (relative to the doorway) and how it lies there.
//   ordered: evenly round a circle of radius R about the door's middle (a
//     half circle when inward), each piece lying along the circle; fragments
//     keep their left-to-right order so paths don't cross.
//   random: scattered out from its place in the door.
// `chaos` (0..1) blends from ordered to random.
export function fragmentTargets(coords, seeds, radiusPx, side, omni, chaos, maxSpread, spiral = false) {
  const [x1, y1, x2, y2] = coords;
  const L = Math.hypot(x2 - x1, y2 - y1);
  const ux = (x2 - x1) / L, uy = (y2 - y1) / L, nx = -uy, ny = ux;
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
  const n = seeds.length, frag = L / n;
  const doorAngle = Math.atan2(uy, ux);
  // Ordered slots: omni alternates sides, each side a half circle from the
  // door's first end round to its second.
  // With an odd count the two sides get ceil and floor of n / 2 slots each:
  // spacing both for ceil leaves a gap at one side's end.
  const perSideOf = i => (omni ? (i % 2 ? Math.floor(n / 2) : Math.ceil(n / 2)) : n) || 1;
  return seeds.map((f, i) => {
    const home = [x1 + ux * frag * (i + 0.5), y1 + uy * frag * (i + 0.5)];
    const ringSide = omni ? (i % 2 ? -side : side) : side;
    const k = omni ? Math.floor(i / 2) : i;
    const theta = Math.PI * (1 - (k + 0.5) / perSideOf(i));  // pi at the first end .. 0 at the second
    const ordered = [mx + radiusPx * (ux * Math.cos(theta) + nx * ringSide * Math.sin(theta)),
                     my + radiusPx * (uy * Math.cos(theta) + ny * ringSide * Math.sin(theta))];
    const orderedAngle = Math.atan2(ny * ringSide * Math.cos(theta) - uy * Math.sin(theta),
                                    nx * ringSide * Math.cos(theta) - ux * Math.sin(theta)); // tangent
    const randomSide = omni ? f.side : side;
    const spread = f.spread * maxSpread;
    const ox = nx * randomSide, oy = ny * randomSide;
    const dx = ox * Math.cos(spread) - oy * Math.sin(spread), dy = ox * Math.sin(spread) + oy * Math.cos(spread);
    const random = [home[0] + dx * radiusPx * f.distance, home[1] + dy * radiusPx * f.distance];
    if (spiral) {
      // Along a spiral from near the middle out to the radius, in door order.
      const share = n > 1 ? i / (n - 1) : 0.5;
      const r = radiusPx * (SPIRAL_INNER + (1 - SPIRAL_INNER) * share);
      const phi = doorAngle + side * 2 * Math.PI * SPIRAL_TURNS * share;
      const lay = [mx + r * Math.cos(phi), my + r * Math.sin(phi)];
      return {
        home, frag, doorAngle, spiral: { side, cx: mx, cy: my },
        to: [lay[0] + (random[0] - lay[0]) * chaos, lay[1] + (random[1] - lay[1]) * chaos],
        endAngle: phi + side * Math.PI / 2 + f.spin * Math.PI * chaos
      };
    }
    return {
      home, frag, doorAngle,
      to: [ordered[0] + (random[0] - ordered[0]) * chaos, ordered[1] + (random[1] - ordered[1]) * chaos],
      endAngle: orderedAngle + f.spin * Math.PI * chaos
    };
  });
}

// Fragments at flight progress `e` (0 in the door .. 1 landed): pieces for
// placeDoorPanel images, each { segment, window, alpha, thickness, hidden }.
// The angle from `from` round to `to`, turning the way of `side`.
function sweep(side, from, to) {
  let d = to - from;
  while (side > 0 && d <= 0) d += 2 * Math.PI;
  while (side < 0 && d >= 0) d -= 2 * Math.PI;
  return d;
}

// `grow` (Piece Scale, Sci-fi): each piece ends at this many times its size,
// growing or shrinking as it flies (Blast pieces always shrink away).
export function fragmentPieces(seeds, targets, e, blast, maxDelay, slam = false, grow = 1) {
  const n = seeds.length;
  return seeds.map((f, i) => {
    const { home, frag, doorAngle, to, endAngle } = targets[i];
    const delay = f.delay * maxDelay;
    const t = clamp01((e - delay) / (1 - delay));
    const flown = blast ? 1 - Math.pow(1 - t, 3) : slam ? 1 - (1 - t) * (1 - t) : (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
    let cx = home[0] + (to[0] - home[0]) * flown, cy = home[1] + (to[1] - home[1]) * flown;
    const sp = targets[i].spiral;
    if (sp) {
      // Swirling out: round the middle the spiral's way, out to its place.
      const rh = Math.hypot(home[0] - sp.cx, home[1] - sp.cy), ah = Math.atan2(home[1] - sp.cy, home[0] - sp.cx);
      const rt = Math.hypot(to[0] - sp.cx, to[1] - sp.cy), at = Math.atan2(to[1] - sp.cy, to[0] - sp.cx);
      const rr = rh + (rt - rh) * flown, aa = ah + sweep(sp.side, ah, at) * flown;
      cx = sp.cx + rr * Math.cos(aa); cy = sp.cy + rr * Math.sin(aa);
    }
    // Turn the short way from the door's angle to the landing angle.
    let turn = endAngle - doorAngle;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    const a = doorAngle + turn * flown;
    const size = blast ? 1 - t : 1 + (grow - 1) * flown;
    const half = (frag * size) / 2;
    const alpha = blast ? clamp01(1 - t / f.fade) : 1;
    return {
      segment: [cx - Math.cos(a) * half, cy - Math.sin(a) * half, cx + Math.cos(a) * half, cy + Math.sin(a) * half],
      window: [i / n, (i + 1) / n], alpha, thickness: size, flown,
      hidden: frag * size < 1 || alpha <= 0.02
    };
  });
}

// The openness (share of the duration) at which a blast door explodes.
export function blastExplodesAt(duration) {
  const ms = Number(duration) > 0 ? Number(duration) : 1500;
  const explosionMs = ms < BLAST_SIMPLE_UNDER_MS ? ms : Math.min(BLAST_EXPLOSION_MS, ms);
  return 1 - explosionMs / ms;
}

// The bashes before a blast door bursts: [{ at (openness), strength (0..1) }],
// evenly spaced, harder each time. None when it just explodes (under 1 s).
export function blastKnocks(duration) {
  const ms = Number(duration) > 0 ? Number(duration) : 1500;
  const pre = blastExplodesAt(ms);
  if (!(pre > 0)) return [];
  const n = Math.max(1, Math.floor((pre * ms) / BLAST_BASH_EVERY_MS));
  return Array.from({ length: n }, (_, k) => ({ at: (pre * (k + 1)) / (n + 1), strength: 0.15 + 0.45 * ((k + 1) / n) }));
}

// Closed Ring: a landed Sci-fi ring tokens can't slip through. Onto `out`, a ring piece along each landed fragment and
// across each gap to its neighbour round the doorway's middle; sight, light and sound still pass between them. A gap
// is joined only between two fragments that have both landed, so the ring closes as they arrive and opens as they
// leave. Each join stands from the lower fragment's bottom to the higher one's top. `bands`: one per drawn fragment,
// or null. `walls`: the room's, where a ring piece is cut.
export function closedRing(out, drawn, coords, { bands, walls }) {
  const shown = roundTheDoorway(drawn, coords);
  if (shown.length < 3) return out;
  let n = 0;
  const lay = (segment, band) => {
    const part = walls ? ringPartInRoom(walls, segment) : segment;
    if (part) out.push(ring(part, n, band));
    n++;
  };
  shown.forEach((a, k) => {
    const b = shown[(k + 1) % shown.length];
    if (landed(a)) lay(a.piece.segment, bandAt(bands, a));
    const gap = ringGap(a, b);
    if (gap) lay(gap, joinBand(bandAt(bands, a), bandAt(bands, b)));
  });
  return out;
}

const landed = at => at.piece.flown >= 1;
const bandAt = (bands, at) => (bands ? bands[at.i] : null);

// The gap from one landed fragment to the next, or null where they touch or either still flies.
function ringGap(a, b) {
  if (!landed(a) || !landed(b)) return null;
  const gap = nearestEnds(a.piece.segment, b.piece.segment);
  return gap.d >= 1 ? gap.seg : null;
}

// The fragments in view, in order of angle round the doorway's middle: [{ piece, i }], `i` its place among the drawn.
function roundTheDoorway(drawn, [x1, y1, x2, y2]) {
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
  const angle = ({ piece }) => { const [ax, ay, bx, by] = piece.segment; return Math.atan2((ay + by) / 2 - my, (ax + bx) / 2 - mx); };
  return drawn.map((piece, i) => ({ piece, i })).filter(({ piece }) => !piece.hidden).sort((a, b) => angle(a) - angle(b));
}

const joinBand = (a, b) => (a && b ? { bottom: Math.min(a.bottom, b.bottom), top: Math.max(a.top, b.top) } : null);

function nearestEnds([a1x, a1y, a2x, a2y], [b1x, b1y, b2x, b2y]) {
  let best = null;
  for (const [px, py] of [[a1x, a1y], [a2x, a2y]]) for (const [qx, qy] of [[b1x, b1y], [b2x, b2y]]) {
    const d = Math.hypot(qx - px, qy - py);
    if (!best || d < best.d) best = { d, seg: [px, py, qx, qy] };
  }
  return best;
}
