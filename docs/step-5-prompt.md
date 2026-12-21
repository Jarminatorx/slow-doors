Carry out step 5 of the Slow Doors restructuring: the piece contract. A type's `shape` and `passShape` return a list of pieces, each with a role, and the panel code places edges and registers them with Wall Profile from that list.

## Read first
- `docs/architecture.md`: Part 3 (Layers, Door type registry, Shape contract, Other modules, Dependency rules), the step table in Part 4, and in Part 5 the finding on the twenty optional fields of a shape. Steps 0 to 4b are done; `refreshOptions` from step 1 is still open and is not part of this step.
- `docs/code-health-baseline.md`: the baseline and the section "After step 4b", with the arguments of a type's functions, the fields of `door` and `env`, the decisions and the C2 findings left open.
- `scripts/types/registry.js`, two type files (`swing.js` and `scifi.js`), `scripts/core/shape.js`, `scripts/core/rise.js` and `scripts/core/spray.js`.
- In `slow-doors.js`: `placeDoorPanel` (`:1080`) with its `add` closure, `doorPanelShape` (`:2294`), `doorShapeBase` (`:2364`), `muralPiecesOf` (`:845`), `doorPiecesOf` (`:859`) and `placeRestPanel` (`:2853`).
- `test/unit/doors/type-shapes.test.js` and its snapshot file.

## State
- Steps 0 to 4b are committed and pushed: `main` and `origin/main` matched at `d27e374` with a clean working tree. Check `git status` and `git log origin/main..main` before you start, and report anything that is there.
- `slow-doors.js` is 3,881 lines at Code Health 1.20. `wall-config.js` is 1,270 lines at 2.72.
- A type object holds 33 fields. `shape(door, openness, env)` and `passShape(door, push, env)` return the shape object of today: `leaves`, `bars`, `barBand`, `particles`, `particleBounds`, `slats`, `curtain`, `reveal`, `ringGaps`, `ringGapBounds`, `images`, `pieceInfo`, and the host adds `lights`, `lintels`, `roof`, `ceiling`, `passable`, `frame`, `doorLight` and `overheadPieces`.
- `placeDoorPanel` reads each field by name and passes seven positional arguments to `add`, which infers a piece's role from its id suffix (`-move`, `-lit`) and from the arguments that are null, then registers the edge with Wall Profile as `piece`, `lintel`, `light` or `other`.
- `shapeBox` in `scripts/core/shape.js`, `muralPiecesOf` and `doorPiecesOf` read the same fields.
- Rule 7 sites: `slow-doors.js` 2, the `"blast"` event name, which waits for step 10.
- 1,698 unit tests pass. `_test` exports 72 names. The 126 snapshots of `type-shapes.test.js` hold every type's shape from before step 4b: at rest, moving, pushed, lit, touched and peeked.
- Bench after step 4b, median of five on a quiet machine: moving door, swing 45,847 ops/s; scifi 6,230; curtains 18,340. Single runs of a moving-door row vary by up to 14%.

## Settled decisions
- Layout shared with Wall Profile and Penumbra: all source under `scripts/`, with `core/`, `host/`, `ui/`, the module's own middle layers, and the entry file at the top. No `compat/` directory and no adapter file in the target.
- One file per type. A type object holds data and pure functions only.
- The target shape is `{ pieces, images, roof, pieceInfo }` and a piece is `{ segment, role, window, band, solid }`, with the roles `leaf`, `move`, `bar`, `pane`, `fabric`, `fragment`, `ring`, `light`, `reveal`, `lintel`. Adjust the fields and the roles where the census shows a need, and report each change with its reason.
- CodeScene is used through its MCP tools only. Add no CodeScene instructions file to the repository.
- Work lands on this fork. Decide design details yourself from best practice and from knowledge of rendering and geometry, and report each decision with its reason. Stop to ask only where this prompt says so.

## The step
1. Take a census with an AST script and report it before changing anything: every field of the shape object, the functions that write it and the functions that read it; every call of `add` with the role its arguments imply, the senses it blocks and the Wall Profile role it registers; every test of an edge id suffix.
2. Decide the piece and the role table: for each role, the senses it stops, whether it carries a height band, and its Wall Profile role. Report the table. `core/shape.js` exports one constructor per role and the function that expands a barred leaf into `move`, `bar` and `pane` pieces.
3. Write the piece path of `placeDoorPanel` beside the old one. It loops over `shape.pieces` and reads the role table; it names no shape field. A shape with `pieces` takes the new path and a shape without takes the old one, until the last type converts.
4. Convert one type per unit of work, in this order: the five Foundry types, Revolving, Airlock, Iris, Curtains, Louvres, Garage, Blast, Sci-fi. Each unit converts `shape` and `passShape`, the shared code in `core/` the type uses, and the type's tests.
5. Convert what the host adds to a shape (bars, lights, lintels, the closed ring, the moving bar band) to pieces.
6. Point `shapeBox`, `muralPiecesOf` and `doorPiecesOf` at the piece list.
7. Delete the old path of `placeDoorPanel`, the `add` closure and the id-suffix tests. Move the panel code to `scripts/host/panel.js` if it then stands on its own; say why if it stays.
8. Settle the C2 findings step 4b left for this step: a `defineType` that fills defaults, against 13 files that each state 33 fields; the clamp and the doorway's unit vector, each written many times; `explodesAt` beside `timing().blast`.

## Constraints
- A door of every type blocks sight, light, sound and movement as before, at rest, moving, pushed through, echoing and peeked at, and reports the same pieces to Wall Murals and to `api.doorPieces`. Where the code disagrees with itself, report it and keep today's answer.
- Before converting a type, record what `placeDoorPanel` lays for it from the old code: each edge's id, segment, senses, height band and Wall Profile registration, at openness 0, 0.25, 0.5, 0.75 and 1, opening and closing, single and double, with and without bars, pushed and peeked. The converted type must lay the same edges. Edge ids are read by other code and by Wall Profile; keep them unless the census shows no reader, and report any that change.
- `type-shapes.test.js` compares the shape object, which this step replaces. Convert it to compare pieces once the edge snapshot covers a type, and say what each snapshot then guards.
- `scripts/types/` and `scripts/core/` reference no host global. Rule 7 sites must not rise in any file. Record the list with `node tools/dependency-rules.mjs > test/unit/dependency-breaches.json`.
- Run `npm run bench` on the old tree and the new in turn, five times each, at the start and at the end. Stop if a moving-door row falls by more than the spread of its runs. The piece list is built every frame: allocate no more objects per piece than the old shape did per segment, and measure before adding a layer.
- Comments: write none unless the reason is non-obvious; no file headers, no restating comments, no version history. Keep each live constraint a moved function carries as one line.
- Run `npm test` after every unit. Run the C2 audit (C2audit skill) and the Code Health comparison with `docs/code-health-baseline.md` (CodeScene MCP tools) once per planned commit. Stop and report if a file scores lower than its baseline.
- `tools/release.mjs` ships `scripts/` whole: confirm each new file ships.
- This step carries the highest risk of the sequence: every door's blocking passes through it. Stop and ask before any change to the senses a piece blocks, to an edge id, or to what Wall Profile is told.
- Commit only when I ask: on `main`, no branch, one commit per logical unit.
- Do not open a browser without asking.

## Report at the end
The piece and the role table, each decision with its reason, the fields of the shape that remain, the size and score of `slow-doors.js`, `scripts/core/shape.js`, `scripts/host/panel.js` and each type file, the `_test` names, the test count and the bench figures before and after. Then update `docs/architecture.md` (step 5 marked done, the "Resume here" note pointed at step 6), delete `docs/step-5-prompt.md`, record the outcome in `docs/code-health-baseline.md`, and put the prompt for step 6 in `docs/step-6-prompt.md` and in the clipboard.
