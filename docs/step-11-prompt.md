Carry out step 11 of the Slow Doors restructuring, the macro review: the rules that the shipped macros repeat move into the API, and each macro keeps only what is its own.

## Read first
- `docs/architecture.md`: Part 1 (External surface), Part 3 (Public API, Dependency rules), row 11 of the step table in Part 4, and M9 in Part 5.
- `docs/code-health-baseline.md`: "After step 10" (the features, the hook table, the three groups of `api`, the open C2 findings and the bench).
- `scripts/features/api.js`, `scripts/host/door-events.js`, `scripts/host/door-names.js`, `scripts/host/flags.js`.
- The 18 macros in `macros/`, `macros/README.md`, `macros/RECIPES.md`, `tools/build-pack.mjs`, `packs/_source/macros/`.
- `test/unit/api.test.js` and `test/unit/hook-order.test.js`, which list the names of `api`.

## State
- Check `git status` and `git log origin/main..main` before you start, and report anything that is there.
- `scripts/slow-doors.js` lists 19 features and registers each hook once. `compat/` and `_test` are gone, and the breach list is empty.
- 2,231 unit tests pass.
- Step 10 has not run in a live Foundry.
- `tools/build-pack.mjs` compiles the pack with `@foundryvtt/foundryvtt-cli`, installed in `tools/`. Foundry must be closed. `--sources-only` writes the JSON alone.

## Settled decisions
- `api.resolveDoor` answers the event's door, else the named door, else the selected door.
- The API gains a getter for the solid flags. It replaces the raw `getFlag` reads in `macros/cage.js` and `macros/closed-ring.js`.
- The open, close, toggle, lock and unlock rules of `macros/door-control.js` move into the API.
- Existing API names keep working. Macro ids stay as they are: doors point at compendium macros by id, and users hold copies in their worlds.
- CodeScene is used through its MCP tools only. Add no CodeScene instructions file to the repository.
- Work lands on this fork. Decide design details yourself from best practice, and report each decision with its reason. Stop to ask only where this prompt says so.

## The step
1. Take a census and report it before changing anything: for each macro, its preamble (module lookup, version check, door lookup, warnings), each API name it calls, each raw flag it reads, and each rule it shares with another macro.
2. Pin what the macros do today: run each one against a stubbed API and record its calls and warnings, before any change.
3. Propose the names, arguments and answers of the new API members, and ask before adding them.
4. Add the members, with tests, one per unit.
5. Move the macros over, one group per unit. A macro on an older Slow Doors still warns the user in place of throwing.
6. Rebuild the pack sources, compare every id with the ids of today, then compile the pack.
7. Bring `macros/README.md`, `macros/RECIPES.md` and the changelog up to date.

## Constraints
- Each macro does what it did, for a GM and for a player, from an event and from the hotbar.
- Every name of `api`, every custom hook, flag, setting and socket message keeps its name and its meaning. The snapshots and the hook trace pass unchanged; a snapshot that needs re-recording is a reason to stop and ask.
- The breach list stays empty (`node tools/dependency-rules.mjs`).
- Comments: write none unless the reason is non-obvious. A macro's header stays: it is the user's documentation and the source of its compendium entry.
- Run `npm test` after every unit. Run the C2 audit (C2audit skill) and the Code Health comparison with `docs/code-health-baseline.md` once per planned commit. Stop and report if a file scores lower than its baseline.
- Stop and ask before any change to the order in which the module reacts to a hook, to the public API beyond the members agreed in part 3, to `activeAnimations` or to `refreshOptions`.
- Commit only when I ask: on `main`, one commit per logical unit.
- Do not open a browser without asking. A check in a live Foundry needs my go-ahead.

## Report at the end
The census, the new API members, each decision with its reason, the lines each macro lost, the ids compared, the test count and the scores. Then update `docs/architecture.md` (step 11 marked done, the "Resume here" note brought up to date), delete `docs/step-11-prompt.md`, and record the outcome in `docs/code-health-baseline.md`.
