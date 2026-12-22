import { airlock } from "./airlock.js";
import { ascend } from "./ascend.js";
import { blast } from "./blast.js";
import { curtains } from "./curtains.js";
import { defineType } from "./define.js";
import { descend } from "./descend.js";
import { garage } from "./garage.js";
import { iris } from "./iris.js";
import { louvres } from "./louvres.js";
import { revolving } from "./revolving.js";
import { scifi } from "./scifi.js";
import { slide } from "./slide.js";
import { swing } from "./swing.js";
import { swivel } from "./swivel.js";

// Foundry's five first, then the added types in the order the Animation Type list shows them.
export const TYPES = Object.freeze([swing, swivel, slide, ascend, descend, curtains, iris, louvres, garage, blast, scifi, revolving, airlock]);

export const DEFAULT_TYPE = swing.key;

export const FOUNDRY_TYPE = defineType();

const BY_KEY = new Map(TYPES.map(type => [type.key, type]));

export const typeOf = key => BY_KEY.get(key) ?? FOUNDRY_TYPE;

export const keysWhere = test => TYPES.filter(test).map(type => type.key);
