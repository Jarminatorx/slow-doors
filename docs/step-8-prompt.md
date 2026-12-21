Carry out step 8 of the Slow Doors restructuring: the remaining host code of `slow-doors.js` moves into the services of `scripts/host/`, `host/sweep.js` last.

## Read first
- `docs/architecture.md`: Part 3 (Layers, Host services, Other modules, Dependency rules), the step table in Part 4, and Part 5 for the findings filed under step 8. Steps 0 to 7 are done; `refreshOptions` from step 1 is still open and is no part of this step.
- `docs/code-health-baseline.md`: the baseline and the section "After step 7", with the runner's contract, the host functions it is given, the disagreements kept and the C2 findings left open.
- `scripts/features/transition.js` (the runner and its `host` argument), `scripts/host/doors.js`, `panel.js`, `edges.js`, `flags.js`.
- In `slow-doors.js`, by section: "Door images" (`:861`, 485 lines) with the roof code above it (`:706`), "Perception refresh" (`:1529`) with `movingDoorRefresh`, `placedBox`, `sourcesReach` and `edgesDue` (`:2611`), the sweep wrappers `revealEdgeInclusion` and `revealIdentifyEdges` under "The walls Slow Doors owns the look-down / see-under of" (`:475`), `doorBand`, `doorFrame`, `pieceBand` and the heights code (`:2039`), the six `mural*` helpers, the settings registration under "State" (`:52`), and the eleven libWrapper sites.
- `compat/`: `wall-profile.js`, `wall-profile-adapter.js`, `lib-wrapper.js`, `penumbra.js`, `wall-murals.js`, `perceptive.js`.
- `test/unit/doors/driver-trace.test.js`, `panel-edges.test.js`, `type-shapes.test.js`, `frame-lookups.test.js` and `frames.bench.js`.

## State
- Steps 0 to 7 are committed and pushed: step 7 ends at `8b4049c` on `main`, and the working tree was clean. Check `git status` and `git log origin/main..main` before you start, and report anything that is there.
- `slow-doors.js` is 3,423 lines at Code Health 1.28. `wall-config.js` is 1,270 lines at 2.72. `scripts/features/transition.js` scores 10, `scripts/host/doors.js` 10, `panel.js` 9.15 and `edges.js` 7.78.
- One runner drives every movement: `movementRunner(host).run(door, spec)`. `slow-doors.js` builds it once with twelve host functions (`shape`, `lay`, `draw`, `drawRest`, `unseen`, `edgesDue`, `holdOpen`, `busy`, `refresh`, `refreshMoving`, `shut`, `backToRest`), because a feature may not import the entry file. Each of the twelve takes the door's record.
- The frame path takes the record: `placeShape(door, shape, sense)`, `syncRoof(door, roof)`, `drawShapeImages(door, images)`, `drawDoorPieces(door, pieces, options)`, `removeDoorImages(door)`, `edgesDue(door, now)`, `movingDoorRefresh(door)`. A moving frame looks its record up at most once, and `frame-lookups.test.js` holds that for all 13 types and 4 pushes.
- `host/edges.js` and `host/panel.js` import `compat/wall-profile.js` from the root. `tools/dependency-rules.mjs` records the breach list in `test/unit/dependency-breaches.json`; rule 7 sites: `slow-doors.js` 1, the `"blast"` event name, which waits for step 10.
- 2,076 unit tests pass. `_test` exports 62 names. `driver-trace.test.js` holds 58 traces of the three drivers, recorded from the code before step 7; `panel-edges.test.js` holds 238 edge snapshots and `type-shapes.test.js` 126 shape snapshots.
- `linkEdgeCrossings` and `nearEdges` in `host/edges.js` keep their box tests written out: a shared helper cost a Sci-fi door with heights 19% of its frame. Leave both loops as they are.

## Settled decisions
- Layout shared with Wall Profile and Penumbra: all source under `scripts/`, with `core/`, `host/`, `ui/`, the module's own middle layers, and the entry file at the top. No `compat/` directory and no adapter file in the target.
- The services and what each replaces are the table "Host services" in Part 3. `host/heights.js` is the only file that calls Wall Profile's API, asked for at each call. `compat/wall-profile-adapter.js` and its comparison test are deleted. `compat/penumbra.js` is deleted and `readsHeightBounds` becomes one function of `host/heights.js`. `compat/wall-murals.js` merges into `host/murals.js`. `compat/perceptive.js` stays where it is until step 10.
- The sweep wrapper's rules are each isolated behind one function and no further: mural pieces, shut door walls, lintels, see-under, reveal stretch. Wall Profile's plan moves that geometry later.
- CodeScene is used through its MCP tools only. Add no CodeScene instructions file to the repository.
- Work lands on this fork. Decide design details yourself from best practice, and report each decision with its reason. Stop to ask only where this prompt says so.

## The step
1. Take a census with an AST script and report it before changing anything: for each function still in `slow-doors.js`, the host globals it reads, the functions it calls and is called by, and the service of Part 3 it belongs to. List the functions that belong to no service, the cycles between services the call graph would create, and each function a service would need from the entry file.
2. Extract one service per unit of work, leaves of the call graph first: `host/settings.js`, `host/wrap.js`, `host/heights.js`, `host/murals.js`, `host/roofs.js`, `host/images.js`, `host/perception.js`, then `host/sweep.js`. A function moves as it is; a change to its body is a separate unit with its own reason.
3. `host/heights.js` takes `compat/wall-profile.js`, and `host/edges.js` and `host/panel.js` import it in place of the root file. Delete `compat/wall-profile-adapter.js` with its comparison test, `compat/lib-wrapper.js`, `compat/penumbra.js` and `compat/wall-murals.js` as their services land.
4. `Doors` takes its `images` and `roof` releasers from `host/images.js` and `host/roofs.js`.
5. Shrink the runner's `host` argument: where a service now owns a function the runner was handed, `features/transition.js` imports it, and the entry file passes only what still lives there.
6. Split the sweep wrapper into one function per rule. The complexity-82 function goes.
7. Settle the C2 findings step 7 left open where a service is their home: the frame clocks of `movingDoorRefresh` as module `let`s, `Door.edges` as a public array beside the index, and the unused import `isSyntheticEdgeId`.

## Constraints
- A door of every type moves, blocks and reports as before. The 58 trace snapshots, the 238 edge snapshots and the 126 shape snapshots pass unchanged in every unit; a snapshot that needs re-recording is a reason to stop and ask.
- Every `api` function and every hook keeps its name, arguments and answer. Events fire in the same order with the same payloads.
- The order of listeners holds: `disposeAll()` on `canvasReady` stays registered before every listener that fills a record, and each libWrapper registration keeps its target, its type and its place in the order.
- `scripts/core/` and `scripts/types/` reference no host global and import nothing from `scripts/host/` or `scripts/features/`. `scripts/host/` imports nothing from `features/`, `ui/` or the root, once `compat/wall-profile.js` has moved. Rule 7 sites must not rise in any file. Record the list with `node tools/dependency-rules.mjs > test/unit/dependency-breaches.json`; the list shrinks and gains nothing.
- Run `npm run bench` on the old tree and the new in turn, five times each, at the start and at the end. Stop if a moving-door or Penumbra row falls by more than the spread of its runs, find the cause with a CPU profile (`npx vitest bench --run --pool=forks --execArgv=--cpu-prof`), and report it. A frame looks up its door's record at most once.
- Tests reach state through the record or the API, and import a service's functions from its file. Report the `_test` names that remain.
- Comments: write none unless the reason is non-obvious; no file headers, no restating comments, no version history. Keep each live constraint a moved function carries as one line.
- Run `npm test` after every unit. Run the C2 audit (C2audit skill) and the Code Health comparison with `docs/code-health-baseline.md` (CodeScene MCP tools) once per planned commit. Stop and report if a file scores lower than its baseline.
- `tools/release.mjs` ships `scripts/` and `compat/` whole: confirm each new file ships, and that `compat/` still ships `perceptive.js`.
- Stop and ask before any change to what Wall Profile is told, to the order in which the sweep's rules apply, to the order in which edges are removed and laid within a frame, or to the order or the frame on which an event fires.
- Commit only when I ask: on `main`, no branch, one commit per logical unit.
- Do not open a browser without asking.

## Report at the end
The census, each service with its functions and its score, each decision with its reason, the functions left in `slow-doors.js` and the step that moves each, the size and score of `slow-doors.js`, the runner's remaining `host` argument, the `_test` names, the test count and the bench figures before and after. Then update `docs/architecture.md` (step 8 marked done, the "Resume here" note pointed at step 9), delete `docs/step-8-prompt.md`, record the outcome in `docs/code-health-baseline.md`, and put the prompt for step 9 in `docs/step-9-prompt.md` and in the clipboard.
