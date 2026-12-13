// Builds the Slow Doors Macros compendium from macros/*.js.
//
//   cd tools && npm install          (once)
//   node build-pack.mjs              (close Foundry first: it locks the pack)
//   node build-pack.mjs --foundry "C:/Program Files/Foundry Virtual Tabletop/resources/app"
//                                    (also checks every icon exists in Foundry's own files)
//   node build-pack.mjs --sources-only   (writes the JSON sources, skips compiling)
//
// Each macro file starts with a header comment. Lines like "// @name Knock"
// give the compendium entry: @name, @folder (one folder per theme), @img
// (an icon, from Foundry's icons/ where possible), @events (which door
// events to tick; "manual" for hotbar macros), @needs (other modules). The
// @ lines are left out of the macro's code in the compendium.
//
// Output: packs/_source/macros/*.json (readable, diffable) and packs/macros
// (the LevelDB pack Foundry V14 loads). Ids come from the file names, so they
// stay the same from build to build and doors that point at a compendium
// macro keep working.
import { readdirSync, readFileSync, writeFileSync, mkdirSync, rmSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const root = fileURLToPath(new URL("..", import.meta.url));
const macroDir = join(root, "macros");
const sourceDir = join(root, "packs", "_source", "macros");
const packDir = join(root, "packs", "macros");
const argv = process.argv.slice(2);
const foundryPath = argv.includes("--foundry") ? argv[argv.indexOf("--foundry") + 1] : null;
const sourcesOnly = argv.includes("--sources-only");

// Folders in the order they appear in the compendium.
const FOLDER_ORDER = ["Locked doors", "Door logic", "Sound and shake", "Effects", "Tools"];
const EVENTS = ["opening", "opened", "closing", "closed", "passThrough", "proximity", "blast", "locked", "manual"];

// A 16-character Foundry id that always comes out the same for the same text.
export function stableId(text) {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  const bytes = createHash("sha256").update(text).digest();
  return Array.from(bytes.subarray(0, 16), b => chars[b % chars.length]).join("");
}

// The @ lines of a macro's header comment, and its code without them.
export function readMacro(file, text) {
  const meta = {}, kept = [];
  let inHeader = true;
  for (const line of text.split("\n")) {
    if (inHeader && !line.startsWith("//")) inHeader = false;
    const m = inHeader && line.match(/^\/\/\s*@(\w+)\s+(.*)$/);
    if (m) meta[m[1]] = m[2].trim();
    else kept.push(line);
  }
  const problems = [];
  for (const key of ["name", "folder", "img", "events"]) if (!meta[key]) problems.push(`${file}: no @${key} line`);
  const events = (meta.events ?? "").split(",").map(s => s.trim()).filter(Boolean);
  for (const e of events) if (!EVENTS.includes(e)) problems.push(`${file}: unknown event "${e}"`);
  if (meta.folder && !FOLDER_ORDER.includes(meta.folder)) problems.push(`${file}: folder "${meta.folder}" isn't in FOLDER_ORDER`);
  return { meta: { ...meta, events }, command: kept.join("\n").trim() + "\n", problems };
}

export function buildSources(files) {
  const problems = [], docs = [];
  const folders = FOLDER_ORDER.map((name, i) => ({
    _id: stableId(`folder:${name}`), name, type: "Macro", folder: null, sorting: "a", sort: (i + 1) * 100000,
    color: null, description: "", flags: {}, _key: `!folders!${stableId(`folder:${name}`)}`
  }));
  for (const [file, text] of files) {
    const { meta, command, problems: p } = readMacro(file, text);
    problems.push(...p);
    if (p.length) continue;
    const _id = stableId(`macro:${file}`);
    docs.push({
      _id, _key: `!macros!${_id}`, name: meta.name, type: "script", scope: "global", img: meta.img, command,
      folder: folders.find(f => f.name === meta.folder)._id, sort: 0, ownership: { default: 0 },
      flags: { "slow-doors": { file, events: meta.events, needs: meta.needs ?? null } }
    });
  }
  const used = new Set(docs.map(d => d.folder));
  return { docs, folders: folders.filter(f => used.has(f._id)), problems };
}

async function main() {
  const files = readdirSync(macroDir).filter(f => f.endsWith(".js")).sort()
    .map(f => [f, readFileSync(join(macroDir, f), "utf8")]);
  const { docs, folders, problems } = buildSources(files);
  if (foundryPath) {
    for (const d of docs) if (!d.img.startsWith("modules/") && !existsSync(join(foundryPath, "public", d.img)) && !existsSync(join(foundryPath, d.img))) {
      problems.push(`${d.flags["slow-doors"].file}: icon ${d.img} isn't in Foundry's files`);
    }
  }
  if (problems.length) { console.error(problems.join("\n")); process.exit(1); }

  rmSync(sourceDir, { recursive: true, force: true });
  mkdirSync(sourceDir, { recursive: true });
  const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  for (const f of folders) writeFileSync(join(sourceDir, `_folder-${slug(f.name)}.json`), JSON.stringify(f, null, 2) + "\n");
  for (const d of docs) writeFileSync(join(sourceDir, `${slug(d.name)}.json`), JSON.stringify(d, null, 2) + "\n");
  console.log(`Wrote ${docs.length} macros in ${folders.length} folders to packs/_source/macros`);
  if (sourcesOnly) return;

  let compilePack;
  try { ({ compilePack } = await import("@foundryvtt/foundryvtt-cli")); }
  catch { console.error("The Foundry CLI isn't installed: run npm install in the tools folder."); process.exit(1); }
  rmSync(packDir, { recursive: true, force: true });
  await compilePack(sourceDir, packDir, { log: false });
  console.log("Compiled packs/macros (LevelDB)");
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await main();
