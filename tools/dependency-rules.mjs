import { readdirSync, readFileSync } from "node:fs";
import { posix } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "acorn";
import { analyze } from "eslint-scope";

const LAYERS = ["core", "types", "host", "doors", "features", "ui", "root"];
const ENTRY = "slow-doors.js";
const PURE_LAYERS = new Set(["core", "types"]);

const MODULE = "slow-doors";
const MODULE_NAMES = new Set(["MODULE_ID"]);
const OTHER_MODULES = new Set(["wall-profile", "lib-wrapper", "penumbra", "wall-murals", "perceptive"]);
const MODULE_HOMES = new Set(["host/heights.js", "host/wrap.js", "host/murals.js", "features/peek/perceptive.js"]);
const WRAP_HOME = "host/wrap.js";
const FLAG_HOME = "host/flags.js";
const PANEL_KIT = "panel-kit";
const TYPE_KEYS = new Set([
  "swing", "slide", "ascend", "descend", "swivel", "curtains", "iris", "louvres", "garage", "blast", "scifi", "revolving", "airlock"
]);
// The door event "blast" shares its name with a door type.
const EVENT_LIST = "DOOR_EVENTS";

export const RULES = {
  layers: "1. A file imports only from its own layer or a lower one.",
  pureGlobals: "2. core/ and types/ reference no host global.",
  features: "3. Features never import each other.",
  moduleIds: `4. Another module's id appears as a literal only in ${[...MODULE_HOMES].join(", ")}.`,
  wraps: `5. libWrapper appears only in ${WRAP_HOME}.`,
  rawFlags: `6. Raw getFlag and flags.${MODULE} paths appear only in ${FLAG_HOME}.`,
  typeKeys: "7. A door type's key appears as a literal only in its own type file.",
  panelKit: "8. The panel kit is imported only under ui/, apart from its lib/, which is pure.",
  cycles: "9. No import cycles."
};

// Present in Node and in browsers alike, so a file that uses them still loads in a unit test.
const RUNTIME_GLOBALS = new Set([
  "Array", "ArrayBuffer", "Boolean", "Error", "Float32Array", "Float64Array", "Infinity", "Int32Array", "JSON", "Map",
  "Math", "NaN", "Number", "Object", "Promise", "RegExp", "Set", "String", "Symbol", "TypeError", "Uint8Array",
  "WeakMap", "WeakSet", "clearTimeout", "console", "isFinite", "isNaN", "parseFloat", "parseInt", "setTimeout", "undefined"
]);

const FLAG_PATH = /flags\??\.(?:-=)?(?:slow-doors|\$\{MODULE_ID\})/g;
const FLAG_CALLS = new Set(["getFlag", "setFlag", "unsetFlag"]);

function layerOf(path) {
  if (path === ENTRY) return "root";
  const top = path.split("/")[0];
  if (!LAYERS.includes(top)) throw new Error(`${path} has no layer: move it under a layer directory`);
  return top;
}

const featureOf = path => path.split("/")[1].replace(/\.js$/, "");

function* nodesOf(value) {
  if (Array.isArray(value)) {
    for (const item of value) yield* nodesOf(item);
  } else if (value && typeof value.type === "string") {
    yield value;
    for (const child of Object.values(value)) if (child && typeof child === "object") yield* nodesOf(child);
  }
}

const isModuleId = node => (node?.type === "Identifier" && MODULE_NAMES.has(node.name)) || (node?.type === "Literal" && node.value === MODULE);

function templateText(node) {
  return node.quasis.map((quasi, i) => {
    const hole = node.expressions[i];
    return quasi.value.cooked + (hole ? `\${${hole.type === "Identifier" ? hole.name : ""}}` : "");
  }).join("");
}

function flagSites(node) {
  switch (node.type) {
    case "MemberExpression":
      return node.computed && isModuleId(node.property) ? 1 : 0;
    case "Property":
      return node.computed && isModuleId(node.key) ? 1 : 0;
    case "CallExpression":
      return node.callee.type === "MemberExpression" && FLAG_CALLS.has(node.callee.property.name) && isModuleId(node.arguments[0]) ? 1 : 0;
    case "Literal":
      return typeof node.value === "string" ? [...node.value.matchAll(FLAG_PATH)].length : 0;
    case "TemplateLiteral":
      return [...templateText(node).matchAll(FLAG_PATH)].length;
    default:
      return 0;
  }
}

const literalIn = (node, set) => (node.type === "Literal" && set.has(node.value) ? 1 : 0);

function eventNames(node) {
  if (node.type !== "VariableDeclarator" || node.id.name !== EVENT_LIST) return 0;
  return [...nodesOf(node.init)].reduce((sum, child) => sum + literalIn(child, TYPE_KEYS), 0);
}

function importSource(node) {
  if (node.type === "ImportDeclaration" || node.type === "ExportAllDeclaration" || node.type === "ExportNamedDeclaration") return node.source?.value;
  if (node.type === "ImportExpression" && node.source.type === "Literal") return node.source.value;
  return undefined;
}

function scan(source) {
  const ast = parse(source, { ecmaVersion: "latest", sourceType: "module", ranges: true });
  const found = { imports: new Set(), flags: 0, wraps: 0, moduleIds: 0, typeKeys: 0 };
  for (const node of nodesOf(ast)) {
    const from = importSource(node);
    if (from) {
      found.imports.add(from);
      continue;
    }
    found.flags += flagSites(node);
    found.wraps += node.type === "Identifier" && node.name === "libWrapper" ? 1 : 0;
    found.moduleIds += literalIn(node, OTHER_MODULES);
    found.typeKeys += literalIn(node, TYPE_KEYS) - eventNames(node);
  }
  const free = analyze(ast, { ecmaVersion: 2022, sourceType: "module" }).globalScope.through.map(ref => ref.identifier.name);
  found.globals = [...new Set(free)].filter(name => !RUNTIME_GLOBALS.has(name)).sort();
  return found;
}

const isPanelKit = specifier => specifier.split("/").includes(PANEL_KIT) && !specifier.includes(`${PANEL_KIT}/lib/`);

function resolve(from, specifier, known) {
  if (!specifier.startsWith(".") || specifier.includes("node_modules/")) return null;
  const target = posix.normalize(posix.join(posix.dirname(from), specifier));
  if (!known.has(target)) throw new Error(`${from} imports ${specifier}, which is no runtime file`);
  return target;
}

function cyclesIn(graph) {
  const index = new Map(), low = new Map(), stack = [], cycles = [];
  const visit = file => {
    index.set(file, index.size);
    low.set(file, index.get(file));
    stack.push(file);
    for (const next of graph.get(file)) {
      if (!index.has(next)) {
        visit(next);
        low.set(file, Math.min(low.get(file), low.get(next)));
      } else if (stack.includes(next)) {
        low.set(file, Math.min(low.get(file), index.get(next)));
      }
    }
    if (low.get(file) !== index.get(file)) return;
    const members = stack.splice(stack.indexOf(file));
    if (members.length > 1 || graph.get(file).has(file)) cycles.push(members.sort().join(" <-> "));
  };
  for (const file of graph.keys()) if (!index.has(file)) visit(file);
  return cycles.sort();
}

function recordImport(breaches, file, target) {
  const layer = layerOf(file), targetLayer = layerOf(target);
  const edge = `${file} -> ${target}`;
  if (LAYERS.indexOf(targetLayer) > LAYERS.indexOf(layer)) breaches.layers.push(`${edge} (${layer} -> ${targetLayer})`);
  if (layer === "features" && targetLayer === "features" && featureOf(file) !== featureOf(target)) breaches.features.push(edge);
}

const ownsTypeKey = file => file.startsWith("types/");

// Each counted rule: the breach list it fills, the count the scan found, and whether `file` may hold such sites.
const SITE_RULES = [
  ["moduleIds", found => found.moduleIds, file => MODULE_HOMES.has(file)],
  ["wraps", found => found.wraps, file => file === WRAP_HOME],
  ["rawFlags", found => found.flags, file => file === FLAG_HOME],
  ["typeKeys", found => found.typeKeys, ownsTypeKey]
];

function recordSites(breaches, file, found) {
  const layer = layerOf(file);
  if (PURE_LAYERS.has(layer)) breaches.pureGlobals.push(...found.globals.map(name => `${file} uses ${name}`));
  for (const [rule, count, isHome] of SITE_RULES) {
    const sites = count(found);
    if (sites && !isHome(file)) breaches[rule][file] = sites;
  }
  if (layer !== "ui" && [...found.imports].some(isPanelKit)) breaches.panelKit.push(file);
}

/** The breaches of each rule in `sources`, a map from a path under the module's source root to the file's text. */
export function findBreaches(sources) {
  const known = new Set(Object.keys(sources));
  const breaches = { layers: [], pureGlobals: [], features: [], moduleIds: {}, wraps: {}, rawFlags: {}, typeKeys: {}, panelKit: [], cycles: [] };
  const graph = new Map();

  for (const file of [...known].sort()) {
    const found = scan(sources[file]);
    const targets = [...found.imports].sort().map(specifier => resolve(file, specifier, known)).filter(Boolean);
    for (const target of targets) recordImport(breaches, file, target);
    graph.set(file, new Set(targets));

    recordSites(breaches, file, found);
  }

  breaches.cycles = cyclesIn(graph);
  return breaches;
}

const newEntries = (rule, list, was = []) => list.filter(breach => !was.includes(breach)).map(breach => `${RULES[rule]} ${breach}`);

const grownCounts = (rule, counts, was = {}) => Object.entries(counts)
  .filter(([file, sites]) => sites > (was[file] ?? 0))
  .map(([file, sites]) => `${RULES[rule]} ${file} has ${sites} sites, ${was[file] ?? 0} recorded`);

/** The breaches in `found` that `recorded` lacks: a new entry, or a file with more sites than its recorded count. */
export function growth(found, recorded) {
  return Object.entries(found).flatMap(([rule, value]) =>
    (Array.isArray(value) ? newEntries(rule, value, recorded[rule]) : grownCounts(rule, value, recorded[rule])));
}

/** The module's runtime files, keyed by their path under scripts/. */
export function readSources(root = fileURLToPath(new URL("../scripts/", import.meta.url))) {
  const names = readdirSync(root, { recursive: true }).map(name => name.split("\\").join("/")).filter(name => name.endsWith(".js"));
  return Object.fromEntries(names.map(name => [name, readFileSync(posix.join(root, name), "utf8")]));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  console.log(JSON.stringify(findBreaches(readSources()), null, 2));
}
