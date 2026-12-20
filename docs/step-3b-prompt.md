Carry out step 3b of the Slow Doors restructuring: feed the wall window's slider limits and placeholders from `scripts/core/flag-schema.js`, delete the `deps` keys that only carried limits, and settle each disagreement between the schema and `wall-config.js`.

## Read first
- `docs/architecture.md`: Part 3 (Flag schema, Wall window, Dependency rules) and the step table in Part 4. Steps 0 to 3a are done; `refreshOptions` from step 1 is still open and is not part of this step.
- `docs/code-health-baseline.md`: the baseline and the section "After step 3a", with its table of disagreements and the bench figures.
- `scripts/core/flag-schema.js` and `scripts/host/flags.js`.

## State
- Step 3a is on `main`, not pushed.
- `core/flag-schema.js` declares 40 keys in 7 kinds: `{ kind, min, max, default }`, with `accepts` and `round` on a number. `host/flags.js` holds `doorFlags`, `readDoorFlags`, `readFlag`, `storedFlags`, `changesFlags`, `mayWriteFlags`, `writeFlags`, `writeFlagsOfMany`, `REMOVE` and `solidChanges`.
- `slow-doors.js` is 4,560 lines at Code Health 1.17 with no rule 6 breach. `wall-config.js` is 1,273 lines at 2.66 with 16 rule 6 sites and 16 rule 7 sites.
- `installWallConfigUI` receives 14 `deps` keys that only carry limits: `MAX_BARS`, `MAX_REVEAL_DISTANCE`, `MAX_BLAST_RADIUS`, `MIN_AIRLOCK_ARC`, `MAX_AIRLOCK_ARC`, `MAX_PROXIMITY_DISTANCE`, `MAX_ECHO`, `MIN_PIECE_SCALE`, `MAX_PIECE_SCALE`, `MAX_FRAGMENT_LIFT`, `MIN_FRAGMENT_DENSITY`, `MAX_FRAGMENT_DENSITY`, `MIN_WINGS`, `MAX_WINGS`. `slow-doors.js` fills them from `FLAG_SCHEMA` today. `DOOR_EVENTS` and `DOOR_FULL` are constants of `core/` that `deps` also carries.
- 1,472 unit tests pass. `_test` exports 80 names. `test/support/wall-window.js` passes its own limits in `DOOR_DEPS` (`MAX_BARS: 12`, `MAX_REVEAL_DISTANCE: 60`, `MAX_BLAST_RADIUS: 10`, `MAX_PROXIMITY_DISTANCE: 30`) and a `DOOR_EVENTS` list of seven.

## Settled decisions
- Layout shared with Wall Profile and Penumbra: all source under `scripts/`, with `core/`, `host/`, `ui/`, the module's own middle layers, and the entry file at the top. No `compat/` directory and no adapter file in the target.
- `wall-config.js` stays at the repository root until step 9; the rule checker treats it as `ui/wall-window.js`, so it may import from `scripts/core/` and `scripts/host/`.
- CodeScene is used through its MCP tools only. Add no CodeScene instructions file to the repository.
- Work lands on this fork. Decide design details yourself from best practice and from knowledge of rendering and geometry, and report each decision with its reason. Stop to ask only where this prompt says so.

## The step
1. Take a census with an AST script and report it before changing anything: every slider, number box, select and placeholder in `wall-config.js` with its key, minimum, maximum, step and default, and the source of each value (a `deps` key, a destructuring default, a literal).
2. `wall-config.js` imports `FLAG_SCHEMA` and takes each limit and each placeholder from the key's entry. Delete the 14 limit keys from `deps`, from the call in `slow-doors.js` and from the destructuring defaults. Import `DOOR_EVENTS` and `DOOR_FULL` from `core/` and delete those two keys as well.
3. Settle each disagreement by choosing the value the reader applies today, unless the geometry shows it wrong:
   - `airlockArc` maximum: 300 in the schema, 180 as the window's fallback. Check `airlockArcGeometry` and `airlockRoof` across 180 to 300 degrees before you keep 300.
   - `barSeed` and `fragmentSeed`: no maximum in the schema, 9999 on the number box.
   - Slider steps: `blastRadius` and `proximityDistance` step 1, `revealDistance` and `airlockArc` step 5, where the reader accepts any fraction. Decide whether the schema gains a `step` field for the window or the steps stay in the window, and say why.
   Report each one with the value kept and the reason. Where you change what a stored value reads as, update the snapshot of `test/unit/doors/flag-reader.test.js` for that key alone and list every changed probe.
4. Point the wall-window tests at the schema: `DOOR_DEPS` loses the deleted keys, and a test that relied on a limit of its own states the schema's value or the reason it differs. Each test keeps what it asserts.
5. The five number rules (`nonzero`, `orZero`, `finite`, `filled`, `positive`) stay as they are. List any pair the window's own writes could never tell apart, as a proposal for a later step.

## Constraints
- A door reads the same values from the same flags before and after, except where step 3 above changes a limit on purpose.
- The wall window shows the same limits, steps and placeholders as before for every key that had no disagreement. Add a test that compares each control's limits with the schema.
- Rule 6 sites in `wall-config.js` must not rise. Its 11 write sites and 3 `getFlag` calls stay unless routing one through `host/flags.js` is needed for this step; report the count either way. Record the list with `node tools/dependency-rules.mjs > test/unit/dependency-breaches.json`.
- `scripts/core/` references no host global (rule 2). `host/` imports only from `core/` and `host/` (rule 1).
- `readDoorFlags` in `host/flags.js` stays one object literal. Run `npm run bench` before the first change and at the end, and stop if the row "every flag of one door, uncached" falls.
- Comments: write none unless the reason is non-obvious; no file headers, no restating comments, no version history.
- Run `npm test` after every unit. Run the C2 audit (C2audit skill) and the Code Health comparison with `docs/code-health-baseline.md` (CodeScene MCP tools) once per planned commit. Stop and report if a file scores lower than its baseline.
- Commit only when I ask: on `main`, no branch, one commit per logical unit.
- Do not open a browser without asking.

## Report at the end
The `deps` keys before and after, each disagreement with the value kept and the reason, the new size and score of `wall-config.js` and `slow-doors.js`, the rule 6 and rule 7 counts, the test count and the bench figures before and after. Then update `docs/architecture.md` (step 3b marked done, the "Resume here" note pointed at step 4a), delete `docs/step-3b-prompt.md`, record the outcome in `docs/code-health-baseline.md`, and put the prompt for step 4a in `docs/step-4a-prompt.md` and in the clipboard.
