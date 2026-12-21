Carry out step 7 of the Slow Doors restructuring: the movement runner, one driver in `scripts/features/transition.js` for the clicked transition, the pass-through swing and the peek.

## Read first
- `docs/architecture.md`: Part 1 (Movement drivers), Part 3 (Layers, Door runtime, Movement runner, Feature contract, Dependency rules), the step table in Part 4, and in Part 5 the finding M1 on the two drivers and the peek loop. Steps 0 to 6 are done; `refreshOptions` from step 1 is still open and is not part of this step.
- `docs/code-health-baseline.md`: the baseline and the section "After step 6", with the record, the order of `dispose`, the decisions, the disagreements kept and the C2 findings left open.
- `scripts/host/doors.js` (the registry, the record and `motions`), `scripts/host/panel.js`, `scripts/host/edges.js`.
- In `slow-doors.js`: `animateDoorEdges` (`:2795`) with `placeLeaves`, `drawLeaves`, `applyFrame` and its `finally` block; `passThroughDoor` (`:3363`) with `rattleDoor` (`:3344`) and `closeEcho` (`:3357`); `updatePeek` (`:1227`); `endMotion` (`:1575`), `cancelAllAnimations` (`:1584`), `edgesDue` (`:2746`), `doorUnseen` (`:2719`), `markDoorBusy` (`:1370`), `movingDoorRefresh` (`:2630`), `liveLeafConfig` (`:2517`), `animationOf` (`:2024`), `placeShape` (`:850`), and the `updateWall` listener that starts a transition.
- `test/support/animation.js` (`animatedDoor`, `play`), `test/unit/doors/interrupt.test.js`, `iris-run.test.js`, `pass.test.js`, `take.test.js`, `peek.test.js`, `quality.test.js`, `stale-state.test.js` and `frames.bench.js`.

## State
- Step 6 was left on 2026-12-21 as one uncommitted diff in the working tree of `main`, divided into the eleven units that "After step 6" lists under Planned commits. Check `git status` and `git log origin/main..main` before you start, and report what is there. If step 6 is still uncommitted, stop and ask.
- `slow-doors.js` is 3,550 lines at Code Health 1.28. `wall-config.js` is 1,270 lines at 2.72. `scripts/host/doors.js` scores 10, `panel.js` 9.15 and `edges.js` 7.78.
- A door's record is `{ id, doc, motion, edges, pieces, images, roof, peek, caches }`. `motion` is the object a driver builds: `{ targetState, openness, duration, slam, graphic, cancel(reason), reapply() }`. `api.activeAnimations` is `doors.motions`, a read-only view.
- Three drivers each own a ticker callback. `animateDoorEdges` takes six positional arguments and an options object, and handles the quality throttle (`edgesDue`), the unseen skip (`doorUnseen`), supersession from the interrupted door's openness, the hold and hand-back of the real edge, the busy icon, the `blast`, `opened` and `closed` events and the last perception refresh. `passThroughDoor` repeats the ticker, the throttle, supersession, the edge hand-back and the busy icon for a push, a revolving turn, the closing echo and `api.rattle`, and sets `motion.graphic` for a Foundry-type door. `updatePeek` eases `door.peek` on a third ticker and draws the picture only.
- `scripts/features/` does not exist. `tools/dependency-rules.mjs` already knows the layer: rule 3 forbids one feature importing another.
- Rule 7 sites: `slow-doors.js` 2, the `"blast"` event name, which waits for step 10.
- 1,972 unit tests pass. `_test` exports 63 names and no map. `panel-edges.test.js` holds 238 snapshots of every edge a door lays; `type-shapes.test.js` holds 126 of the piece lists.
- Bench after step 6, median of five: moving door, swing 44,917 ops/s; scifi 5,459; scifi with a light nearby 9,660; curtains 18,099; proximity check 32,149. Single runs of the row with a light vary by up to 41%.
- `linkEdgeCrossings` and `nearEdges` in `host/edges.js` keep their box tests written out: a shared helper cost a Sci-fi door with heights 19% of its frame. Leave both loops as they are.

## Settled decisions
- Layout shared with Wall Profile and Penumbra: all source under `scripts/`, with `core/`, `host/`, `ui/`, the module's own middle layers, and the entry file at the top. No `compat/` directory and no adapter file in the target.
- The target runner is `run(door, { motion, onStart, onEnd })`, where `motion(elapsedMs)` returns `{ openness, done }` and an optional `shapeArgs`. The runner owns the ticker callback, the quality throttle, the unseen skip, supersession, cancellation, the hold and hand-back of the real edge, the busy icon and the final perception refresh. It reads the door's settings itself each frame. Adjust the contract where the census shows a need, and report each change with its reason.
- CodeScene is used through its MCP tools only. Add no CodeScene instructions file to the repository.
- Work lands on this fork. Decide design details yourself from best practice, and report each decision with its reason. Stop to ask only where this prompt says so.

## The step
1. Take a census with an AST script and report it before changing anything: for each of the three drivers, every closure variable, every ticker it adds and removes, every call that touches the real edge, the busy icon, perception, an event or the record, and each reason it cancels or is cancelled with. Set the three side by side and mark what is shared, what differs by intent and what differs by accident.
2. Record the behaviour before changing it. Write a trace test that plays each driver frame by frame and snapshots, per frame, the openness, whether edges were laid or only the picture drawn, the real edge's senses, the busy state, the events fired and the perception flags asked for. Cover an open and a close, an interruption both ways, a reset mid-move, an unseen door, each quality level, a many-edge door, a Blast door, a slam, a push through, a revolving turn, the closing echo, a rattle, and a peek easing in and out. Record the snapshots from the old code.
3. Decide the runner's contract and report it: its arguments, what a motion returns, what `onStart` and `onEnd` receive, the cancel reasons, and what `door.motion` holds. Write `scripts/features/transition.js` with unit tests that drive it from a stub ticker and clock.
4. Convert one driver per unit of work: the clicked transition first, then the pass-through with its echo, rattle and revolving turn, then the peek. The trace snapshots pass unchanged in every unit.
5. Remove the six positional arguments of `animateDoorEdges`: the runner reads the door's settings each frame. Every `api` function that starts a movement keeps its own arguments.
6. Settle the C2 findings step 6 left where a driver was their caller: `removeDoorImages(id)`, `removeRoof(id)` and `forgetFrameTimes(id)`, which look a record up; `settingsOf` looking the record up when no settings are passed; `placeShape` filling `pieces.drawn` after the panel wrote `pieces`.

## Constraints
- A door of every type moves, blocks and reports as before. The trace snapshots, the 238 edge snapshots and the 126 shape snapshots pass unchanged in every unit; a snapshot that needs re-recording is a reason to stop and ask.
- Every `api` function and every hook keeps its name, arguments and answer. Events fire in the same order with the same payloads.
- Timing holds: a transition that interrupts another starts from the openness the other had reached and takes its full duration; the first and the last frame always run; the ticker callback keeps `PIXI.UPDATE_PRIORITY.HIGH`; a closing door holds its real edge open until its last frame.
- `scripts/core/` and `scripts/types/` reference no host global and import nothing from `scripts/host/` or `scripts/features/`. Rule 7 sites must not rise in any file. Record the list with `node tools/dependency-rules.mjs > test/unit/dependency-breaches.json`.
- Run `npm run bench` on the old tree and the new in turn, five times each, at the start and at the end. Stop if a moving-door row falls by more than the spread of its runs, find the cause with a CPU profile (`npx vitest bench --run --pool=forks --execArgv=--cpu-prof`), and report it. A frame looks up its door's record once.
- Tests reach state through the record or the API. Report the `_test` names that remain.
- Comments: write none unless the reason is non-obvious; no file headers, no restating comments, no version history. Keep each live constraint a moved function carries as one line.
- Run `npm test` after every unit. Run the C2 audit (C2audit skill) and the Code Health comparison with `docs/code-health-baseline.md` (CodeScene MCP tools) once per planned commit. Stop and report if a file scores lower than its baseline.
- `tools/release.mjs` ships `scripts/` whole: confirm each new file ships.
- Stop and ask before any change to the order or the frame on which an event fires, to what Wall Profile is told, or to the order in which edges are removed and laid within a frame.
- Commit only when I ask: on `main`, no branch, one commit per logical unit.
- Do not open a browser without asking.

## Report at the end
The census, the runner's contract, each decision with its reason, what each driver became, the size and score of `slow-doors.js` and `scripts/features/transition.js`, the `_test` names, the test count and the bench figures before and after. Then update `docs/architecture.md` (step 7 marked done, the "Resume here" note pointed at step 8), delete `docs/step-7-prompt.md`, record the outcome in `docs/code-health-baseline.md`, and put the prompt for step 8 in `docs/step-8-prompt.md` and in the clipboard.
