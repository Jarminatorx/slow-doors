import { airlock } from "./airlock.js";
import { ascend } from "./ascend.js";
import { blast } from "./blast.js";
import { curtains } from "./curtains.js";
import { descend } from "./descend.js";
import { garage } from "./garage.js";
import { iris } from "./iris.js";
import { louvres } from "./louvres.js";
import { revolving } from "./revolving.js";
import { scifi } from "./scifi.js";
import { slide } from "./slide.js";
import { swing } from "./swing.js";
import { swivel } from "./swivel.js";

const frozen = type => {
  Object.freeze(type.passThrough);
  return Object.freeze(type);
};

// imageFrom  the Foundry type whose image movement an added type borrows; null on Foundry's own five
// mural      what api.doorPieces reports: "panel" one rising panel, "leaves" the leaves, "pieces" each drawn piece with its slice of the picture, null no mapping
// strength   the type uses Foundry's Animation Strength
// passThrough.default  Walk Through is on until unticked
// passThrough.signed   a push swings it one way and the echo swings it the other
// passThrough.echo     the Walk-through Echo count when unset

// Foundry's five first, then the added types in the order the Animation Type list shows them.
export const TYPES = Object.freeze([swing, swivel, slide, ascend, descend, curtains, iris, louvres, garage, blast, scifi, revolving, airlock].map(frozen));

export const DEFAULT_TYPE = swing.key;

// An Animation Type another module registered. Slow Doors draws nothing for it and Foundry animates its image;
// a pass-through or an echo moves plain leaves.
export const FOUNDRY_TYPE = frozen({
  key: null,
  label: null,
  imageFrom: null,
  texture: swing.texture,
  drawn: false,
  mural: null,
  peek: false,
  reveals: false,
  lightBlockers: false,
  ceiling: false,
  overhead: false,
  strength: true,
  bars: false,
  pieceScale: false,
  fragments: false,
  ring: false,
  wings: false,
  arc: false,
  passThrough: { allowed: true, default: false, signed: false, amplitude: 0.75, echoes: true, echo: 0 }
});

const BY_KEY = new Map(TYPES.map(type => [type.key, type]));

export const typeOf = key => BY_KEY.get(key) ?? FOUNDRY_TYPE;

export const keysWhere = test => TYPES.filter(test).map(type => type.key);
