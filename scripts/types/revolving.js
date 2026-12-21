import { FLAG_SCHEMA } from "../core/flag-schema.js";
import { openSide } from "../core/leaves.js";
import { drum, leaf, pushOpenness } from "../core/shape.js";
import { neverExplodes, plainTiming } from "../core/swing-timing.js";

const SEAL = 0.06;           // radians the drum reaches past a resting wing
const DRUM_STEPS = 6;        // segments per drum wall
const DRUM_THICKNESS = 0.6;  // x the door's thickness

// The wall is the drum's diameter. Wings meet at its middle, and two curved drum walls bulge out from the wall's
// ends, each a little wider than the gap between wings, so a wing always seals it. `turn` is in wings, signed.
export function revolvingShape(coords, wings, turn = 0, detail = 1) {
  const [x1, y1, x2, y2] = coords;
  const L = Math.hypot(x2 - x1, y2 - y1) || 1;
  const ux = (x2 - x1) / L, uy = (y2 - y1) / L, nx = -uy, ny = ux;
  const cx = (x1 + x2) / 2, cy = (y1 + y2) / 2, R = L / 2;
  const limits = FLAG_SCHEMA.wings;
  const n = Math.min(Math.max(Math.round(wings) || limits.default, limits.min), limits.max);
  const step = (2 * Math.PI) / n;
  const at = a => [cx + R * (Math.cos(a) * ux + Math.sin(a) * nx), cy + R * (Math.cos(a) * uy + Math.sin(a) * ny)];
  const pieces = [], drawn = [];
  for (let k = 0; k < n; k++) {
    const segment = [cx, cy, ...at(step / 2 + k * step + turn * step)];
    pieces.push(leaf(segment, [0.5, 1], k));
    drawn.push({ segment, window: [0.5, 1] });
  }
  const half = step / 2 + SEAL;
  for (const mid of [0, Math.PI]) {             // around the c[2] end, then the c[0] end
    const steps = Math.max(2, Math.round(DRUM_STEPS / detail));
    for (let j = 0; j < steps; j++) {
      const a0 = mid - half + (2 * half * j) / steps, a1 = mid - half + (2 * half * (j + 1)) / steps;
      const segment = [...at(a0), ...at(a1)];
      const window = [j / steps, (j + 1) / steps];
      pieces.push(drum(segment, window, pieces.length));
      drawn.push({ segment, window, thickness: DRUM_THICKNESS });
    }
  }
  return { pieces, images: { pieces: drawn } };
}

// Each click turns it one wing on, whichever state it goes to: both look the same.
function shape(door, openness, env) {
  const progress = door.closing ? 1 - openness : openness;
  return revolvingShape(door.coords, door.flags.wings, progress * openSide(door.direction), env.detail);
}

// A push on the c[2] half toward the + side turns it one way, on the c[0] half the other.
function passShape(door, push, env) {
  const turn = Math.sign((push.at - 0.5) * push.side) || openSide(door.direction);
  return revolvingShape(door.coords, door.flags.wings, pushOpenness(push) * turn, env.detail);
}

// The roof over the drum, which straddles the wall.
function roof(door, env) {
  const [x1, y1, x2, y2] = door.coords;
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
  const n = 32, R = (Math.hypot(x2 - x1, y2 - y1) || 1) / 2;
  return { polygon: Array.from({ length: n }, (_, i) => [mx + R * Math.cos((2 * Math.PI * i) / n), my + R * Math.sin((2 * Math.PI * i) / n)]),
    top: env.band.top, wallTop: env.band.wallTop, both: true, angle: Math.atan2(y2 - y1, x2 - x1) };
}

export const revolving = {
  key: "revolving",
  label: "SLOWDOORS.AnimationTypes.Revolving",
  imageFrom: "swivel",
  texture: "samples/revolving-glass.webp",
  drawn: true,
  mural: null,
  peek: null,
  reveals: false,
  lightBlockers: null,
  ceiling: true,
  overhead: true,
  strength: false,
  bars: false,
  pieceScale: false,
  fragments: false,
  ring: false,
  wings: true,
  arc: false,
  passThrough: { allowed: true, default: true, signed: false, amplitude: 0.75, echoes: false, echo: 0, turns: true, firstMs: null },
  closedPanel: true,
  proximity: false,
  slams: true,
  barred: true,
  slats: false,
  sinks: false,
  snapsShut: false,
  ease: "inOut",
  shape,
  passShape,
  timing: plainTiming,
  explodesAt: neverExplodes,
  roof,
  touch: null
};
