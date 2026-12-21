Carry out step 6 of the Slow Doors restructuring: `scripts/host/doors.js`, one record per door in place of the per-door maps of `slow-doors.js`, with the panel code moved to `scripts/host/panel.js`.

## Read first
- `docs/architecture.md`: Part 1 (Door state), Part 3 (Layers, Door runtime, Shape contract, Host services, Dependency rules), the step table in Part 4, and in Part 5 the finding C2 on the 17 unowned maps. Steps 0 to 5 are done; `refreshOptions` from step 1 is still open and is not part of this step.
- `docs/code-health-baseline.md`: the baseline and the section "After step 5", with the piece and role table, the decisions, the disagreements kept and the C2 findings left open.
- `scripts/core/shape.js` (`ROLES` and the constructors), `scripts/host/flags.js` (the one host service that exists), `scripts/types/define.js`.
- In `slow-doors.js`: the maps listed under State, `placeDoorPanel` (`:1085`) with `layEdge` and `registerPieceEdge` above it, `deleteDoorEdgesOnly` (`:783`), `deleteDoorEdges` (`:895`), `forgetDoor` (`:1592`), `resetAllAnimations` (`:1841`), the two `canvasTearDown` listeners (`:597`, `:3006`), `setPieceBand`, `syncRoof` and `removeRoof`.
- `test/unit/doors/panel-edges.test.js` and `test/support/slow-doors.js`, which reads the `_test` export.

## State
- Steps 0 to 5 are committed and pushed: step 5 is nine commits on `main`, from `dc8b7a5` to the docs commit after `2bdfebf`, and the working tree was clean. Check `git status` and `git log origin/main..main` before you start, and report anything that is there.
- `slow-doors.js` is 3,796 lines at Code Health 1.23. `wall-config.js` is 1,270 lines at 2.72.
- Per-door and per-edge state sits in module maps of `slow-doors.js`. Keyed by door: `activeAnimations`, `placedEdges`, `doorPieceInfo`, `muralPieces`, `pieceGeometry`, `roofs`, `doorImages`, `forcedGraphic`, `peekLooks`, `lastReach`, `lastEdgeFrame`, `proximityNear`, `seenDoorState`, `seeThroughSeen`, and the caches `iconAnswers`, `iconTokenAt`, `revealLimitCache`, `fragmentWallCache`, `shutPushLogged`. Keyed by edge: `pieceDoorById`, `pieceBoundsById`, `revealTagById`. Take the census again: the architecture document counted 17 at `b91ea19` and the list has moved since.
- Three cleanup paths clear different subsets. `deleteDoorEdgesOnly` clears `placedEdges`, `pieceGeometry`, `muralPieces`, `doorPieceInfo` and the door's entries of `pieceDoorById`. `forgetDoor` adds `activeAnimations`, `forcedGraphic`, the images and the roof. `resetAllAnimations` clears `placedEdges` and `doorImages` and leaves `pieceGeometry`, `muralPieces`, `doorPieceInfo`, `pieceDoorById` and `roofs` filled, so `api.doorPieces` reports a door as moving after a reset. `revealTagById` and `pieceBoundsById` are written per edge and never cleared per door, and the sweep wrapper's early exit tests `revealTagById.size`.
- `placeDoorPanel` lays one edge per piece from `ROLES` and writes nine of those maps. `layEdge` takes seven arguments and `registerPieceEdge` five.
- A piece is `{ segment, role, window, band, id }`. A shape is `{ pieces, images }` from the type, with `pieceInfo`, `frame`, `roof`, `doorLight`, `ownLights` and `passable` from the host.
- `roof`, `touch` and `lightBlockers` of a type receive a `door` with no `strength`, `direction` or `duration`, because their callers hold no animation settings.
- Rule 7 sites: `slow-doors.js` 2, the `"blast"` event name, which waits for step 10.
- 1,938 unit tests pass. `_test` exports 72 names, 10 of them maps. `panel-edges.test.js` holds 238 snapshots of every edge a door lays; `type-shapes.test.js` holds 126 of the piece lists.
- Bench after step 5, median of five: moving door, swing 45,720 ops/s; scifi 6,027; scifi with a light nearby 10,319; curtains 19,961. Single runs of the row with a light vary by up to 41%.

## Settled decisions
- Layout shared with Wall Profile and Penumbra: all source under `scripts/`, with `core/`, `host/`, `ui/`, the module's own middle layers, and the entry file at the top. No `compat/` directory and no adapter file in the target.
- The target record is `{ id, doc, motion, edges, pieces, images, roof, caches }`. `edges` holds the placed ids with their tags and bands, which replaces the three id-keyed tables. The registry exposes `get(id)`, `ensure(doc)`, `dispose(id)` and `disposeAll()`. Adjust the fields where the census shows a need, and report each change with its reason.
- CodeScene is used through its MCP tools only. Add no CodeScene instructions file to the repository.
- Work lands on this fork. Decide design details yourself from best practice, and report each decision with its reason. Stop to ask only where this prompt says so.

## The step
1. Take a census with an AST script and report it before changing anything: every module-level `Map`, `Set` and `let` of `slow-doors.js`, its key, each function that writes it, each that reads it, each that clears it, and whether `_test` exports it. Mark each as per-door state, per-edge state, a cache or module state.
2. Decide the record and report it: its fields, which map each replaces, and what `dispose` does in order. Write `scripts/host/doors.js` with the registry and its unit tests.
3. Fold one map into the record per unit of work, in an order that keeps each unit small: the maps `placeDoorPanel` writes first (`placedEdges`, `pieceGeometry`, `muralPieces`, `doorPieceInfo`), then the three edge tables as the record's `edges`, then images and roof, then motion, then the caches. Each unit converts the map's writers, readers and tests.
4. Make `dispose(id)` the one cleanup: it removes the door's edges, unregisters them from Wall Profile, and drops its images, roof, motion and caches. `forgetDoor`, `deleteDoorEdges`, `resetAllAnimations` and both `canvasTearDown` listeners call it or `disposeAll()`. Each record registers its edges again when a scene is drawn.
5. Write a test for each stale-state defect before fixing it: `api.doorPieces` after `resetAllAnimations`, and the sweep wrapper's early exit after a reveal door has moved and stopped.
6. Move `placeDoorPanel`, `layEdge`, `registerPieceEdge` and `roleSenses` to `scripts/host/panel.js` once the maps they write are in the record. The panel takes the record; cut `layEdge` and `registerPieceEdge` to four arguments or fewer.
7. Give `roof`, `touch` and `lightBlockers` a `door` that always holds its animation settings, from the record.
8. Settle the C2 findings step 5 left: the `"copy"` and `"own"` strings of `roleSenses`; `framedShape` splicing into the list a type returned; the three exports used only in their own files (`mirrorPieces`, `fragmentCount`, `irisBladeCount`).

## Constraints
- A door of every type blocks and reports as before. The 238 edge snapshots and the 126 shape snapshots pass unchanged in every unit; a snapshot that needs re-recording is a reason to stop and ask.
- The two stale-state fixes change behaviour on purpose. Report the old and the new answer of each, and change nothing else that a user or another module can observe.
- Every `api` function and every hook keeps its name, arguments and answer.
- `scripts/core/` and `scripts/types/` reference no host global and import nothing from `scripts/host/`. Rule 7 sites must not rise in any file. Record the list with `node tools/dependency-rules.mjs > test/unit/dependency-breaches.json`.
- Run `npm run bench` on the old tree and the new in turn, five times each, at the start and at the end. Stop if a moving-door row falls by more than the spread of its runs. A frame looks up its door's record once: measure before adding a lookup per edge.
- Tests reach state through the record or the API. Remove each map from `_test` as it folds, and report the names that remain.
- Comments: write none unless the reason is non-obvious; no file headers, no restating comments, no version history. Keep each live constraint a moved function carries as one line.
- Run `npm test` after every unit. Run the C2 audit (C2audit skill) and the Code Health comparison with `docs/code-health-baseline.md` (CodeScene MCP tools) once per planned commit. Stop and report if a file scores lower than its baseline.
- `tools/release.mjs` ships `scripts/` whole: confirm each new file ships.
- Stop and ask before any change to what Wall Profile is told or to the order in which edges are removed and laid within a frame.
- Commit only when I ask: on `main`, no branch, one commit per logical unit.
- Do not open a browser without asking.

## Report at the end
The census, the record with the map each field replaces, each decision with its reason, the order of `dispose`, the old and new answer of each stale-state fix, the size and score of `slow-doors.js`, `scripts/host/doors.js` and `scripts/host/panel.js`, the `_test` names, the test count and the bench figures before and after. Then update `docs/architecture.md` (step 6 marked done, the "Resume here" note pointed at step 7), delete `docs/step-6-prompt.md`, record the outcome in `docs/code-health-baseline.md`, and put the prompt for step 7 in `docs/step-7-prompt.md` and in the clipboard.
