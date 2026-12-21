Carry out step 4b of the Slow Doors restructuring: move each branch of `doorShapeBase`, and each type's pass-through shape and timing, into its type file under `scripts/types/`, so that a type object carries `shape`, `passShape` and `timing` beside its capability fields.

## Read first
- `docs/architecture.md`: Part 3 (Layers, Door type registry, Shape contract, Dependency rules) and the step table in Part 4. Steps 0 to 4a are done; `refreshOptions` from step 1 is still open and is not part of this step.
- `docs/code-health-baseline.md`: the baseline and the section "After step 4a", with the fields of a type object, the disagreements kept and the table of rule 7 sites that remain.
- `scripts/types/registry.js`, one type file, and `test/unit/types-registry.test.js`.
- `tools/dependency-rules.mjs`: rule 1 (imports run downward), rule 2 (no host global in `core/` and `types/`) and rule 7.

## State
- Check `git status` and `git log origin/main..main` before you start. Step 3b and step 4a may be unpushed, and 4a may be uncommitted.
- `packs/macros/` carries database changes that belong to no step, and `docs/banner.png` is untracked. Leave both alone and keep them out of every commit.
- `slow-doors.js` is 4,528 lines at Code Health 1.17. `wall-config.js` is 1,270 lines at 2.72. `scripts/types/registry.js` scores 10.
- `scripts/types/` holds 13 type files of 21 lines, data only, and `registry.js` with `TYPES`, `typeOf`, `keysWhere`, `DEFAULT_TYPE` and `FOUNDRY_TYPE`.
- `doorShapeBase` (`slow-doors.js:2415`) holds eight tests of `animType` and falls through to `doorLeaves`. `passThroughBase` (`:4172`) branches on Revolving, Curtains and Louvres, then on `imageFrom`, then on `passThrough.signed`. Timing sits in `doorTiming` (`:3915`), `passFirstMs` (`:4127`), the `ease` choice in `animateDoorEdges` and the Blast `animate` override in the `init` hook.
- The shape functions read `doorFlags(doorDoc)`, `canvas.dimensions`, `quality` and `doorBand` inside. `garage` and `revolving` have no file in `core/` for that reason.
- Rule 7 sites: `slow-doors.js` 18, `wall-config.js` 1, `scripts/core/leaves.js` 9. The baseline lists each and the step it waits for. About 50 further sites test a type through the constants `CURTAINS` to `AIRLOCK`.
- 1,554 unit tests pass. `_test` exports 80 names, among them `doorShapeBase`, `blastShape`, `scifiShape`, `revolvingShape`, `airlockShape` and `passThroughShape`.
- Bench after step 4a, median of three: every flag of one door, uncached 7,462,570 ops/s; moving door, swing 47,561; scifi 6,372; curtains 19,771. Single runs of a moving-door row vary by up to 12%.

## Settled decisions
- Layout shared with Wall Profile and Penumbra: all source under `scripts/`, with `core/`, `host/`, `ui/`, the module's own middle layers, and the entry file at the top. No `compat/` directory and no adapter file in the target.
- One file per type. A type object holds data and pure functions only.
- The shape stays the 20-field object of today. The piece contract is step 5.
- CodeScene is used through its MCP tools only. Add no CodeScene instructions file to the repository.
- Work lands on this fork. Decide design details yourself from best practice and from knowledge of rendering and geometry, and report each decision with its reason. Stop to ask only where this prompt says so.

## The step
1. Take a census with an AST script and report it before changing anything: every site that tests a door type, by function, with the question it asks (shape, pass-through shape, timing, band, default of a flag, other); and for each shape function, every host global, flag and setting it reads.
2. Decide the arguments of `shape`. The target is `shape(door, openness, env)`, where `door` holds the settings the caller has read (flags, coordinates, leaf configuration, bars) and `env` holds what the scene supplies (grid size, distance per pixel, piece detail from the Quality setting, the door's band). Report the fields of each and keep them the same for all 13 types.
3. Convert one type per unit of work, in this order: the five Foundry types (which share `doorLeaves`), Revolving, Airlock, Iris, Curtains, Louvres, Garage, Blast, Sci-fi. Each unit moves the type's branch of `doorShapeBase`, its branch of `passThroughBase`, its helpers and their tests. Code two types share goes to `core/` (fragments for Blast and Sci-fi).
4. `doorShapeBase` and `passThroughBase` become one call each: `typeOf(key).shape(...)` and `typeOf(key).passShape(...)`. `FOUNDRY_TYPE` gets the leaves shape, which is today's fall-through.
5. Move timing: `timing(door, opening)` for `doorTiming`, the first pass-through period for `passFirstMs`, and the ease. Decide whether the Blast `animate` override belongs to the type or to the host, and say why.
6. Replace each remaining single-type test with a capability field or a type function: `keepsClosedPanel`, the proximity default (Sci-fi), the spray default (Blast), `isRevealDoor`, `slamsShut`, `doorBarLayout`, Louvres reading `bars` as slats, `doorRoof`, `doorLightBlockers`, `movingBarBand`, `doorTouchSegments`, `doorControlRetest`, `peekImages`. Delete the eight constants when their last use goes. Extend the field test for each field added.
7. `calculateLeafCoords` in `scripts/core/leaves.js` holds nine type literals. Split it so each Foundry type's file calls its own leaf function.
8. Report how many rule 7 sites and how many type tests each file keeps, and what each waits for.

## Constraints
- A door of every type behaves as before, at rest, moving, pushed through, echoing and peeked at. Where the code disagrees with itself (the Bars disagreements in the baseline), report it and keep today's answer.
- Before converting a type, record its shape at openness 0, 0.25, 0.5, 0.75 and 1, opening and closing, single and double, with and without bars, as a snapshot from the old code. The converted type must match it.
- `scripts/types/` references no host global and imports only from `core/` and `types/`.
- Rule 7 sites must not rise in any file. Record the list with `node tools/dependency-rules.mjs > test/unit/dependency-breaches.json`.
- Run `npm run bench` three times before the first change and three times at the end, compare the medians, and stop if a moving-door row falls by more than the spread of the runs. The shape functions run every frame: build `door` and `env` without a loop over the flag schema.
- Comments: write none unless the reason is non-obvious; no file headers, no restating comments, no version history. Keep each live constraint a moved function carries as one line.
- Run `npm test` after every unit. Run the C2 audit (C2audit skill) and the Code Health comparison with `docs/code-health-baseline.md` (CodeScene MCP tools) once per planned commit. Stop and report if a file scores lower than its baseline.
- `tools/release.mjs` ships `scripts/` whole: confirm each new file ships.
- Commit only when I ask: on `main`, no branch, one commit per logical unit.
- Do not open a browser without asking.

## Report at the end
The arguments of `shape`, `passShape` and `timing`, the fields added to a type object, each decision with its reason, the size and score of `slow-doors.js`, `wall-config.js`, `scripts/core/leaves.js` and each type file, the type tests and rule 7 sites before and after, the `_test` names, the test count and the bench figures before and after. Then update `docs/architecture.md` (step 4b marked done, the "Resume here" note pointed at step 5), delete `docs/step-4b-prompt.md`, record the outcome in `docs/code-health-baseline.md`, and put the prompt for step 5 in `docs/step-5-prompt.md` and in the clipboard.
