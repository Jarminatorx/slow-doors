Carry out step 9 of the Slow Doors restructuring: `wall-config.js` splits into `scripts/ui/wall-window/`, one controller per open window replaces the twelve expandos, and the CSS moves to a style sheet.

## Read first
- `docs/architecture.md`: Part 1 (Wall window), Part 3 (Layers, Flag schema, Dependency rules), the step table in Part 4, and Part 5 for the findings filed under step 9 (M5 `buildSection`, the expandos). Steps 0 to 8 are done; `refreshOptions` from step 1 is still open and is no part of this step.
- `docs/code-health-baseline.md`: the baseline, "After step 3b" (what the window reads from the flag schema) and "After step 8" (the services, the decisions and the C2 findings left open).
- `wall-config.js` in full, `panel.js` (the panel kit's entry), and the call `installWallConfigUI({...})` in `slow-doors.js`.
- `scripts/host/settings.js`, `scripts/host/flags.js`, `scripts/host/heights.js` (`wallConfigSection`, `wallBoundsUpdate`, `doorBand`), `scripts/types/registry.js` (`keysWhere`, `typeOf`).
- `test/support/wall-window.js` and the five `test/unit/wall-config*.test.js` files.

## State
- Steps 0 to 8 are committed on `main`: step 8 runs from `bfeec78` to `d8b6c2e`, with its documents after, and the working tree was clean. Check `git status` and `git log origin/main..main` before you start, and report anything that is there.
- `wall-config.js` is 1,270 lines at Code Health 2.72. `buildSection` is one closure that builds the HTML, wires every handler, applies defaults and writes flags; the `updateWall` listener and `buildSection`'s nested handlers carry the file's complexity.
- Twelve expando properties carry state on DOM nodes and on Foundry's application object: `_sdLoop`, `_sdSyncDoor`, `_sdWidened`, `_sdRelevanceWatch`, `_sdRebuildAt`, `_sdObserver`, `_sdLoopSync`, `_sdLockoutWatch`, `_sdLiveWatch`, `_sdDoorTypeChanged`, `_sdDoorLight`, `_sdSync`.
- The file builds its CSS as a template string and appends a `<style>` element. `module.json` names no style sheet.
- `installWallConfigUI(deps)` receives 13 keys from `slow-doors.js`: the module id and 12 functions. `wall-config.js` imports `scripts/host/heights.js` as a namespace, `FLAG_SCHEMA`, `DOOR_EVENTS`, `DOOR_FULL`, the type registry and the panel kit.
- `wall-config.js` registers two settings itself, `liveWallConfig` and `compactWallConfig`, inside `installWallConfigUI`. `host/settings.js` registers the other four and reads `liveWallConfig` in `appliesWallChanges`.
- `tools/dependency-rules.mjs` lists `wall-config.js` and `panel.js` under `PLANNED`, outside the layers. `test/unit/dependency-breaches.json` holds two entries: `rawFlags` 16 sites in `wall-config.js`, and `typeKeys` 1 site in `slow-doors.js` (the `"blast"` event name, which waits for step 10).
- `slow-doors.js` is 2,204 lines at Code Health 1.56. `scripts/host/` holds twelve services. `compat/` holds `perceptive.js` alone, until step 10.
- 2,075 unit tests pass. `_test` of `slow-doors.js` exports 38 names; `_test` of `wall-config.js` exports 7.

## Settled decisions
- Layout shared with Wall Profile and Penumbra: all source under `scripts/`, the wall window under `scripts/ui/wall-window/`. Part 3 names its parts: section, name block, height section, macro list, loop switch, relevance, layout, and `settings-rows`.
- One controller per open window, held in a `WeakMap` keyed by the application. It owns what the expandos hold today and releases it when the window closes.
- The CSS moves to a style sheet that `module.json` names under `styles`.
- The panel kit is imported only under `ui/` (rule 8).
- The window writes flags through `writeFlags` of `host/flags.js`. The 16 raw-flag sites go to zero.
- The six settings are registered in one place, `host/settings.js`, in the order Foundry shows them today.
- CodeScene is used through its MCP tools only. Add no CodeScene instructions file to the repository.
- Work lands on this fork. Decide design details yourself from best practice, and report each decision with its reason. Stop to ask only where this prompt says so.

## The step
1. Take a census with an AST script and report it before changing anything: each function and closure of `wall-config.js`, the DOM state and the expandos it reads and writes, the `deps` keys it uses, the document writes it makes, and the part of Part 3 it belongs to. List the handlers that share mutable locals of `buildSection`, and each expando with its writers, its readers and the moment it is released.
2. Record the window before any change: for each of the 13 types and for a plain wall, a snapshot of the HTML `buildSection` builds, and for each control a snapshot of the document update its change writes. Record them from the old code and never re-record them.
3. Move the two settings into `host/settings.js`, keeping the order of the six.
4. Move the CSS to a style sheet, byte for byte, and name it in `module.json`. Confirm `tools/release.mjs` ships it.
5. Introduce the controller and move the expandos onto it, one expando per unit.
6. Split `buildSection` and its siblings into the files of `scripts/ui/wall-window/`, one part per unit, leaves first. A function moves as it is; a change to its body is a separate unit with its own reason.
7. Replace the raw-flag sites with `host/flags.js`, and shrink `deps`: where a service or a type owns a function the window was handed, the window imports it, and `slow-doors.js` passes only what still lives there.
8. Remove `wall-config.js` and `panel.js` from `PLANNED` in `tools/dependency-rules.mjs` once nothing is left in the root file, and re-record the breach list.

## Constraints
- The window looks and behaves as before: the same rows in the same order for every type, the same labels, hints and limits, the same live preview, the same loop switch, the same copy and paste, the same names. The snapshots of step 2 pass unchanged in every unit; a snapshot that needs re-recording is a reason to stop and ask.
- Every document update keeps its keys, its values and its count: a control that wrote one update writes one update.
- The order of settings in Foundry's settings window holds.
- `scripts/core/` and `scripts/types/` reference no host global. `scripts/host/` imports nothing from `features/`, `ui/` or the root. `scripts/ui/` is imported only by the entry file. Record the breach list with `node tools/dependency-rules.mjs > test/unit/dependency-breaches.json`; the list shrinks and gains nothing.
- Tests import each part from its file. Report the `_test` names that remain in each file.
- Comments: write none unless the reason is non-obvious; no file headers, no restating comments, no version history. Keep each live constraint a moved function carries as one line.
- Run `npm test` after every unit. Run the C2 audit (C2audit skill) and the Code Health comparison with `docs/code-health-baseline.md` (CodeScene MCP tools) once per planned commit. Stop and report if a file scores lower than its baseline.
- Run `npm run bench` on the old tree and the new in turn, five times each, at the end. The step touches no frame path; report any row that falls beyond the spread of its runs.
- Stop and ask before any change to what a control writes, to the order of the rows, to a label or a hint, or to the moment the window applies a change to the wall.
- Commit only when I ask: on `main`, no branch, one commit per logical unit.
- Do not open a browser without asking. A check of the window in a live Foundry needs my go-ahead.

## Report at the end
The census, each part with its functions and its score, each decision with its reason, the expandos and where each went, the remaining `deps` keys, the raw-flag count, the `_test` names, the test count and the bench figures. Then update `docs/architecture.md` (step 9 marked done, the "Resume here" note pointed at step 10), delete `docs/step-9-prompt.md`, record the outcome in `docs/code-health-baseline.md`, and put the prompt for step 10 in `docs/step-10-prompt.md` and in the clipboard.
