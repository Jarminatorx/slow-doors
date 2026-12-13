// Runs every Slow Doors test: the door suites (test/doors/*.test.mjs, plain
// Node, Foundry stubbed), the ready-made macros (test/macros, from the macros
// chat) and the wall-window tests (test/*.test.mjs, need
// jsdom: npm i -D jsdom). From the module folder: node test/run-all.mjs
// The benchmark (test/doors/bench.mjs) isn't a test; run it on its own.
import { readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const here = fileURLToPath(new URL(".", import.meta.url));
const files = [
  ...readdirSync(`${here}doors`).filter(f => f.endsWith(".test.mjs")).map(f => `${here}doors/${f}`),
  ...readdirSync(here).filter(f => f.endsWith(".test.mjs")).map(f => `${here}${f}`),
  ...readdirSync(`${here}macros`).filter(f => f.endsWith(".test.mjs")).map(f => `${here}macros/${f}`)
];
let failed = 0;
for (const file of files) {
  const name = file.slice(here.length);
  try {
    const out = execFileSync(process.execPath, [file], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    const last = out.trim().split("\n").filter(l => !/^Slow Doors/.test(l)).pop() ?? "";
    const ok = /all passed|all ok/.test(last);
    if (!ok) failed++;
    console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : `: ${last}`}`);
  } catch (err) {
    failed++;
    const msg = (err.stdout || err.stderr || String(err)).trim().split("\n").filter(Boolean).slice(-3).join(" | ");
    console.log(`FAIL ${name}: ${msg}`);
  }
}
console.log(failed ? `\n${failed} of ${files.length} failed` : `\nall ${files.length} passed`);
process.exitCode = failed ? 1 : 0;
