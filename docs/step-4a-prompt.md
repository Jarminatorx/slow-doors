Carry out step 4a of the Slow Doors restructuring: create `scripts/types/registry.js` with one object per door type holding only the capability fields, and replace the 20 lookup tables with registry queries.

## Read first
- `docs/architecture.md`: Part 1 (the table of lookup tables), Part 3 (Door type registry, Flag schema, Dependency rules) and the step table in Part 4. Steps 0 to 3b are done; `refreshOptions` from step 1 is still open and is not part of this step.
- `docs/code-health-baseline.md`: the baseline, and the sections "After step 3a" and "After step 3b".
- `tools/dependency-rules.mjs`: rule 2 (no host global in `core/` and `types/`) and rule 7 (a type's key as a literal only in its own type file).

## State
- Steps 0 to 3a are pushed. Check `git status` and `git log origin/main..main` for step 3b before you start.
- `packs/macros/` carries database changes that belong to no step. Leave them alone and keep them out of every commit.
- `slow-doors.js` is 4,554 lines at Code Health 1.17. `wall-config.js` is 1,281 lines at 2.72 with 16 rule 6 sites and 16 rule 7 sites. `slow-doors.js` has 64 rule 7 sites and `scripts/core/leaves.js` has 9.
- 13 lookup tables sit in `slow-doors.js` and 7 in `wall-config.js`, the latter as comma-joined strings read by `data-sd-types`. The line numbers in Part 1 of `docs/architecture.md` refer to `b91ea19` and have shifted. `addType` registers the eight added types with Foundry inside the `init` hook.
- `installWallConfigUI` receives 14 `deps` keys. `isPassThroughDefault` and `typeTexture` answer from tables that this step moves.
- 1,498 unit tests pass. `_test` exports 80 names.
- Bench after step 3b, median of three: every flag of one door, uncached 7,145,002 ops/s; moving door, swing 42,941; scifi 5,554; curtains 19,540. Single runs vary by several percent.

## Settled decisions
- Layout shared with Wall Profile and Penumbra: all source under `scripts/`, with `core/`, `host/`, `ui/`, the module's own middle layers, and the entry file at the top. No `compat/` directory and no adapter file in the target.
- `wall-config.js` stays at the repository root until step 9; the rule checker treats it as `ui/wall-window.js`.
- CodeScene is used through its MCP tools only. Add no CodeScene instructions file to the repository.
- Work lands on this fork. Decide design details yourself from best practice and from knowledge of rendering and geometry, and report each decision with its reason. Stop to ask only where this prompt says so.

## The step
1. Take a census with an AST script and report it before changing anything: every table keyed by door type in both files with its line, its members and each site that reads it; every `addType` call; and every other site that answers a question about a type from a literal list.
2. Write one object per type, the five core types included, with the capability fields the tables hold today: label, `imageFrom`, texture, and one field per table. `shape` and `timing` wait for step 4b. Decide whether the 13 objects sit in one file or in `scripts/types/<key>.js`, given that 4b adds a shape function to each, and say why.
3. `registry.js` holds the ordered list and answers `typeOf(key)`. A key the registry does not know resolves to one declared fallback that leaves the door to Foundry. Add a test that every registered type declares every field.
4. Replace each table with a registry query, one table per unit of work. `addType` becomes a loop over the registry. The wall window builds each `data-sd-types` list from the registry.
5. Report how many rule 7 sites each file keeps and what each remaining site waits for.

## Constraints
- A door of every type behaves as before. Each table's membership is unchanged; where two tables disagree about a type, report it and keep today's answer.
- `scripts/types/` references no host global. A type object holds data and pure functions only.
- Rule 7 sites must not rise in any file. Record the list with `node tools/dependency-rules.mjs > test/unit/dependency-breaches.json`.
- Run `npm run bench` three times before the first change and three times at the end, compare the medians, and stop if a moving-door row falls by more than the spread of the runs.
- Comments: write none unless the reason is non-obvious; no file headers, no restating comments, no version history.
- Run `npm test` after every unit. Run the C2 audit (C2audit skill) and the Code Health comparison with `docs/code-health-baseline.md` (CodeScene MCP tools) once per planned commit. Stop and report if a file scores lower than its baseline.
- `tools/release.mjs` ships a named allowlist: confirm `scripts/types/` ships.
- Commit only when I ask: on `main`, no branch, one commit per logical unit.
- Do not open a browser without asking.

## Report at the end
The tables before and after, the fields of a type object, each decision with its reason, the size and score of `slow-doors.js`, `wall-config.js` and each new file, the rule 6 and rule 7 counts, the `deps` keys, the test count and the bench figures before and after. Then update `docs/architecture.md` (step 4a marked done, the "Resume here" note pointed at step 4b), delete `docs/step-4a-prompt.md`, record the outcome in `docs/code-health-baseline.md`, and put the prompt for step 4b in `docs/step-4b-prompt.md` and in the clipboard.
