import { fullFlag } from "./heights.js";
import { clamp } from "./segment.js";
import { deepFreeze } from "../../node_modules/panel-kit/lib/freeze.js";

export const DOOR_EVENTS = ["opening", "opened", "closing", "closed", "passThrough", "proximity", "blast", "locked"];

/** Each event's name by itself, for the code that fires one. */
export const DOOR_EVENT = Object.fromEntries(DOOR_EVENTS.map(event => [event, event]));

// A number entry's `accepts` names what a stored value must be to count; anything else reads as `default`.
//   nonzero   a number other than zero
//   orZero    anything once set: a value that is no number reads as 0
//   finite    a finite number, where "" counts as 0
//   filled    a finite number, where "" counts as unset
//   positive  a number above zero
// `round` marks a whole number. Distances and heights are in scene units, `airlockArc` in degrees.
export const FLAG_SCHEMA = deepFreeze({
  enabled: { kind: "bool", default: null },
  lockout: { kind: "any", default: true },
  name: { kind: "text" },
  graphic: { kind: "choice", options: ["core", "slice", "tile"] },
  revealDistance: { kind: "number", accepts: "orZero", min: 0, max: 200, default: 60 },
  pieceScale: { kind: "number", accepts: "filled", min: 0.1, max: 4, default: null },
  overheadOpacity: { kind: "number", accepts: "finite", min: 0, max: 1, default: 0.25 },

  doorBottom: { kind: "level" },
  doorTop: { kind: "level" },
  doorHeight: { kind: "number", accepts: "positive", max: 40, default: null },

  bars: { kind: "number", accepts: "nonzero", round: true, min: 0, max: 20, default: 0 },
  barRatio: { kind: "number", accepts: "nonzero", min: 0.05, max: 0.95, default: 0.5 },
  barRandomness: { kind: "number", accepts: "nonzero", min: 0, max: 1, default: 0 },
  barSeed: { kind: "number", accepts: "nonzero", round: true, min: 0, default: 0 },
  barsSolid: { kind: "bool", default: true },

  blastRadius: { kind: "number", accepts: "orZero", min: 0, max: 60, default: 10 },
  spray: { kind: "choice", options: ["inward", "omni", "spiral"] },
  destroyed: { kind: "bool", default: false },
  doorTypeBefore: { kind: "any", default: null },
  fragmentRandomness: { kind: "number", accepts: "finite", min: 0, max: 1, default: 0 },
  fragmentSeed: { kind: "number", accepts: "finite", round: true, min: 0, default: 0 },
  fragmentDensity: { kind: "number", accepts: "filled", min: 0.25, max: 4, default: 1 },
  fragmentLift: { kind: "number", accepts: "filled", min: 0, max: 2, default: 0 },
  fragmentRing: { kind: "bool", default: false },
  ringRoof: { kind: "bool", default: false },

  ceiling: { kind: "bool", default: false },
  ceilingHolds: { kind: "bool", default: false },
  roofImage: { kind: "text" },
  roofOverhead: { kind: "bool", default: false },
  wings: { kind: "number", accepts: "nonzero", round: true, min: 3, max: 6, default: 4 },
  airlockArc: { kind: "number", accepts: "nonzero", min: 10, max: 300, default: 90 },
  airlockFlip: { kind: "bool", default: false },

  proximity: { kind: "bool", default: null },
  proximityDistance: { kind: "number", accepts: "orZero", min: 0, max: 60, default: 10 },
  passThrough: { kind: "bool", default: null },
  echo: { kind: "number", accepts: "finite", round: true, min: 0, max: 6, default: null },
  closingEcho: { kind: "number", accepts: "finite", round: true, min: 0, max: 6, default: 0 },

  macroList: { kind: "macros" },
  macros: { kind: "any", default: {} }
});

const isNumber = raw => raw !== null && raw !== undefined && Number.isFinite(Number(raw));

const fit = (n, { round, min, max }) => clamp(round ? Math.round(n) : n, min, max);

const NUMBER_RULES = {
  nonzero: (limits, fallback) => raw => fit(Number(raw) || fallback, limits),
  orZero: (limits, fallback) => raw => fit(Number(raw ?? fallback) || 0, limits),
  finite: (limits, fallback) => raw => (isNumber(raw) ? fit(Number(raw), limits) : fallback),
  filled: (limits, fallback) => raw => (raw !== "" && isNumber(raw) ? fit(Number(raw), limits) : fallback),
  positive: (limits, fallback) => raw => (Number(raw) > 0 ? fit(Number(raw), limits) : fallback)
};

function numberParser({ accepts, round = false, min = -Infinity, max = Infinity, default: fallback }) {
  const rule = NUMBER_RULES[accepts];
  if (!rule) throw new Error(`No number rule "${accepts}"`);
  return rule({ round, min, max }, fallback);
}

function macroEntries(raw) {
  if (!Array.isArray(raw)) return null;
  return raw.filter(e => e && typeof e === "object").map(e => ({
    macro: typeof e.macro === "string" ? e.macro : "",
    events: Array.isArray(e.events) ? DOOR_EVENTS.filter(ev => e.events.includes(ev)) : []
  }));
}

const PARSERS = {
  bool: ({ default: fallback }) => raw => (typeof raw === "boolean" ? raw : fallback),
  any: ({ default: fallback }) => raw => raw ?? fallback,
  choice: ({ options }) => raw => (options.includes(raw) ? raw : null),
  text: () => raw => (typeof raw === "string" && raw.trim() ? raw.trim() : null),
  number: numberParser,
  level: () => raw => fullFlag(raw !== "" && isNumber(raw) ? Number(raw) : null),
  macros: () => macroEntries
};

/** The function that turns a stored value into the value a door uses, for one schema entry. */
export function parserFor(entry) {
  const make = PARSERS[entry.kind];
  if (!make) throw new Error(`No flag kind "${entry.kind}"`);
  return make(entry);
}

const STORED_KINDS = { bool: "boolean", number: "number", level: "number", choice: "choice", text: "string", macros: "list" };
const KINDS_OF_ANY = { lockout: "boolean", doorTypeBefore: "number", macros: "object" };

/** What the store takes for each flag, in the shape of the panel kit's contract. The parsers above stay the reader. */
export const STORED_FLAGS = deepFreeze(Object.fromEntries(Object.entries(FLAG_SCHEMA).map(([key, { kind, accepts, options, min, max, default: value = null }]) => [key, {
  kind: STORED_KINDS[kind] ?? KINDS_OF_ANY[key], default: value,
  ...(options && { choices: options }), ...(min !== undefined && { min }), ...(max !== undefined && { max }), ...(accepts === "nonzero" && value && { zeroIsNone: true })
}])));

/**
 * The macro entries of the form that preceded `macroList`: `macros` held one macro per event.
 * A macro named on several events gives one entry.
 */
export function legacyMacroList(macros) {
  const list = [];
  for (const ev of DOOR_EVENTS) {
    const ref = macros?.[ev];
    if (!ref || typeof ref !== "string") continue;
    const same = list.find(e => e.macro === ref);
    if (same) same.events.push(ev); else list.push({ macro: ref, events: [ev] });
  }
  return list;
}
