Carry out step 10 of the Slow Doors restructuring: the features of `slow-doors.js` move into `scripts/features/`, each exports one feature object, and the entry file becomes the composition root that registers each hook once.

## Read first
- `docs/architecture.md`: Part 1 (Hooks and startup, External surface), Part 3 (Layers, Feature contract and composition root, Public API, Treatment of other modules, Dependency rules), the step table in Part 4, and Part 5 for M9 and M10. Steps 0 to 9 are done; `refreshOptions` from step 1 is still open and waits on a live-scene test.
- `docs/code-health-baseline.md`: "After step 8" (the table "Left in `slow-doors.js`", which names the units of each section and the open C2 findings) and "After step 9" (the window's `deps` and the behaviour found and kept).
- `slow-doors.js` in full, `compat/perceptive.js`, `scripts/features/transition.js`, `scripts/ui/wall-window/index.js`, and the twelve services of `scripts/host/`.
- `test/support/slow-doors.js`, and the tests that read `_test`.

## State
- Check `git status` and `git log origin/main..main` before you start, and report anything that is there. Step 9 may be uncommitted: ask before you build on it.
- `slow-doors.js` is 2,198 lines at Code Health 1.56, with about 98 top-level functions. Its hook listeners register at import, spread through the file; `updateWall`, `canvasReady`, `init` and `deleteWall` each have several, and `scripts/host/flags.js` and the wall window register their own.
- `installWallConfigUI(deps)` receives eight functions: `isProximityDoor`, `autoDoorName`, `copyDoorSettings`, `pasteDoorSettings`, `copiedDoorSettings`, `selectedDoors`, `typeTexture`, `doorDisplayName`.
- The movement runner is handed eight host functions: `shape`, `lay`, `draw`, `drawRest`, `unseen`, `busy`, `shut`, `backToRest`.
- `compat/` holds `perceptive.js` alone. `PLANNED` in `tools/dependency-rules.mjs` holds that one file. The breach list holds one entry: `typeKeys` 1 in `slow-doors.js`, the `"blast"` event name.
- 2,166 unit tests pass. `_test` of `slow-doors.js` exports 38 names.
- Step 9's window has run in jsdom only, unless a later note says otherwise.

## Settled decisions
- All source under `scripts/`. A feature exports `{ id, registerSettings, init, hooks }`, and importing its file has no side effect.
- The entry file holds the ordered list of features and registers each hook once, calling the features in list order. The order of today's reactions to each hook holds.
- Features never import each other; shared code moves down (rule 3).
- `compat/perceptive.js` moves into the peek feature's own directory, `compat/` goes, and `tools/release.mjs` stops naming it.
- `features/api.js` builds the `api` object in three groups: the stable surface, the handshake members and `api.debug`. The existing top-level names of the diagnostics stay as aliases for one release line.
- The entry file moves under `scripts/` last, with the `esmodules` path in `module.json`.
- CodeScene is used through its MCP tools only. Add no CodeScene instructions file to the repository.
- Work lands on this fork. Decide design details yourself from best practice, and report each decision with its reason. Stop to ask only where this prompt says so.

## The step
1. Take a census with an AST script and report it before changing anything: each top-level unit of `slow-doors.js`, the feature it belongs to, the units and mutable bindings it shares with other features, and each hook registration with its position in the order Foundry calls them today.
2. Record the order before any change: for each hook, a trace of the reactions it causes and the writes they make, on a scene with a door of every type. Record it from the old code and never re-record it.
3. Settle where shared code goes: what two features need moves down to `host/`, `core/` or `types/`, one move per unit.
4. Move one feature per unit into `scripts/features/`, leaves first, with its listeners still registered in the same order. A function moves as it is; a change to its body is a separate unit with its own reason.
5. Replace the import-time registrations with the feature list and the hook table.
6. Build `api` in `features/api.js` and add `api.debug`.
7. Hand the wall window and the runner what they need from the features, and report what remains of both lists.
8. Move Perceptive into the peek feature, delete `compat/`, move the entry file, empty `PLANNED`, and re-record the breach list.

## Constraints
- A door of every type moves, blocks and reports as before. The 58 traces, the 238 edge snapshots, the 126 shape snapshots, the 77 window snapshots and the hook traces of step 2 pass unchanged; a snapshot that needs re-recording is a reason to stop and ask.
- Every name of `api`, every custom hook, every flag, every setting and every socket message keeps its name and its meaning. Shipped macros and other modules read them.
- `scripts/core/` and `scripts/types/` reference no host global. `scripts/host/` imports nothing from `features/`, `ui/` or the root. Record the breach list with `node tools/dependency-rules.mjs > test/unit/dependency-breaches.json`; the list shrinks and gains nothing.
- Tests import each part from its file. Report the `_test` names that remain.
- Comments: write none unless the reason is non-obvious; no file headers, no restating comments, no version history. Keep each live constraint a moved function carries as one line.
- Run `npm test` after every unit. Run the C2 audit (C2audit skill) and the Code Health comparison with `docs/code-health-baseline.md` (CodeScene MCP tools) once per planned commit. Stop and report if a file scores lower than its baseline.
- Run `npm run bench` on the old tree and the new in turn, five times each, at the end, with the order swapped for a second round. Report any row that falls beyond the spread of its runs.
- Stop and ask before any change to the order in which the module reacts to a hook, to the public API, or to `refreshOptions`.
- Commit only when I ask: on `main`, no branch, one commit per logical unit.
- Do not open a browser without asking. A check in a live Foundry needs my go-ahead.

## Report at the end
The census, each feature with its functions and its score, the hook table, each decision with its reason, what remains of `deps` and of the runner's host, the `_test` names, the test count and the bench figures. Then update `docs/architecture.md` (step 10 marked done, the "Resume here" note pointed at step 11), delete `docs/step-10-prompt.md`, record the outcome in `docs/code-health-baseline.md`, and put the prompt for step 11 in `docs/step-11-prompt.md` and in the clipboard.
