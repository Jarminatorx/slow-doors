# Code Health baseline

CodeScene Code Health of every source file, recorded 2026-12-20 at commit `1c65ff8` (module 1.47.42) through the CodeScene MCP server. Step 0 of `docs/architecture.md` recorded it; no restructuring step had moved code. The first recording, at `b91ea19`, preceded the edge-bounds contract: `compat/wall-profile.js` then had 116 lines and scored 8.60, and the two large files scored the same as now.

Scores run from 10.0 (best) to 1.0. A score below 4 is red, 4 to 8.9 yellow, 9 and above green. Each step of `docs/architecture.md`, Part 4, compares its files with this table before it lands.

| File | Lines | Code Health |
|---|---|---|
| `slow-doors.js` | 5,866 | 1.10 |
| `wall-config.js` | 1,277 | 2.66 |
| `compat/perceptive.js` | 59 | 9.19 |
| `compat/wall-murals.js` | 92 | 9.38 |
| `compat/lib-wrapper.js` | 14 | 9.68 |
| `compat/wall-profile.js` | 27 | 10.00 |
| `compat/wall-profile-adapter.js` | 42 | 10.00 |
| `compat/penumbra.js` | 31 | 10.00 |
| `panel.js` | 19 | 10.00 |
| `tools/dependency-rules.mjs` | 228 | 7.90 |

Nine source files, 7,427 lines, and the rule checker. Two files are red, one yellow and seven green.

## Findings behind the two red scores

| Category | `slow-doors.js` | `wall-config.js` |
|---|---|---|
| Functions in one module | 296 by CodeScene's count | — |
| Complex methods (cyclomatic complexity 9 or more) | 88, highest 82 | 25, highest 39 |
| Bumpy roads (several nested blocks in one function) | 22 | 7 |
| Nesting of four or more conditionals | 6 functions | — |
| Functions over 70 lines | 4 | — |
| Functions with more than four arguments | 24 | 2 |
| Complex conditionals | 66 sites | 17 sites |

## Structural measures

The restructuring aims at these figures; the Code Health scores should follow them. The census ran again at `1c65ff8`.

| Measure | Baseline | Step that moves it |
|---|---|---|
| Lookup tables keyed by door type | 20 in two files | 4a |
| Sites that name a door type in `slow-doors.js` | 166: 74 string literals and 92 constant references | 4b |
| Mutable module bindings in `slow-doors.js` | 35: 10 `let` and 25 mutated containers | 6 |
| Movement drivers | 2, and a separate peek loop | 7 |
| Top-level functions in `slow-doors.js` | 249 | 2, 8 |
| Pure functions outside `core/` | 83: 68 direct, 15 through pure callees | 2 |
| Names in the `_test` export of `slow-doors.js` | 115 | 2, 6, 10 |
| Keys in the wall window's `deps` object | 32 | 3 |
| Top-level hook registrations | 31 | 10 |
| Comment lines carrying a version tag in `slow-doors.js` | 118 | 1 |

## Dependency-rule breaches

`node tools/dependency-rules.mjs` lists them, and `test/unit/dependency-breaches.json` records them. `test/unit/dependency-rules.test.js` fails when a file gains a breach.

| Rule | `slow-doors.js` | `wall-config.js` |
|---|---|---|
| 6. Raw flag access outside `host/flags.js` | 54 sites | 16 sites |
| 7. A door type's key as a literal outside `types/` | 74 sites | 16 sites |

Rules 1 to 5, 8 and 9 have no breach yet, because one root file holds the code and the root may import any layer. They start to bind as files move into the layers.

## After step 2

Recorded 2026-12-20 with the 13 files of `scripts/core/` in place. No file scores lower than its baseline.

| File | Lines | Functions | Code Health |
|---|---|---|---|
| `slow-doors.js` | 4,744 | 199 top-level | 1.14 |
| `scripts/core/segment.js` | 100 | 12 | 9.68 |
| `scripts/core/reveal.js` | 250 | 9 | 6.97 |
| `scripts/core/fragments.js` | 183 | 6 | 8.59 |
| `scripts/core/bars.js` | 94 | 4 | 9.68 |
| `scripts/core/heights.js` | 50 | 4 | 8.95 |
| `scripts/core/leaves.js` | 156 | 3 | 8.96 |
| `scripts/core/airlock.js` | 26 | 2 | 10.00 |
| `scripts/core/curtain.js` | 27 | 2 | 10.00 |
| `scripts/core/iris.js` | 72 | 2 | 9.38 |
| `scripts/core/louvre.js` | 41 | 2 | 9.38 |
| `scripts/core/swing-timing.js` | 26 | 2 | 9.68 |
| `scripts/core/random.js` | 15 | 1 | 10.00 |
| `scripts/core/shape.js` | 18 | 1 | 9.50 |
| `tools/dependency-rules.mjs` | 229 | — | 7.90 |

`revealFlat` and `revealIris` hold `reveal.js` at 6.97; both moved unchanged.

| Measure | Baseline | After step 2 |
|---|---|---|
| Top-level functions in `slow-doors.js` | 249 | 199 |
| Pure functions outside `core/` | 83 recorded; 75 by the census of step 2 | 25 |
| Names in the `_test` export of `slow-doors.js` | 115 | 90 |
| Rule 7 sites | `slow-doors.js` 74 | `slow-doors.js` 65, `core/leaves.js` 9 |
| Unit tests | 1,436 | 1,436 |

The census of step 2 treats a function as pure when it references no host global, no import and no mutable module binding, directly or through a callee. It gives 75 at `1c65ff8` and at step 2. The 83 of step 0 came from a looser test that was not kept.

### Pure functions that stay in `slow-doors.js`

| Functions | Reason | Step |
|---|---|---|
| `echoFlag`, `finiteFlag`, `unitFlag`, `doorAnimation`, `liveLeafConfig`, `keepsClosedPanel`, `solidChanges` | They read or write a document's flags | 3 |
| `isRevealDoor`, `passFirstMs`, `typeTexture`, `isModuleTexture`, `doorTiming` | They name door types or the module's texture paths | 4a, 4b |
| `realEdgeId`, `linkEdgeCrossings`, `nearEdges`, `edgeWallDoc`, `isSyntheticEdgeId`, `sourcesReach`, `placeRoofImage`, `doorMeshesOf`, `mirrorPieces`, `isWallPreview` | They take an edge, a placeable, a sprite or a light source | 8 |
| `doorMacroList`, `ceilingPath`, `escapeRegExp` | They belong to the events, ceilings and names features | 10 |

### Findings carried into `core/`

- `pointInRoof` and `pointInPolygon` in `segment.js` have identical bodies.
- In `reveal.js` the comment for `clipAtWall` sits above `visibleParts`; in `bars.js` the comment for `barSegments` sits above `barGaps`.
- `calculateLeafCoords` in `leaves.js` holds nine door-type literals, which step 4b removes.
- `blastExplodesAt` and `blastKnocks` are timing functions in `fragments.js`.

## After step 3a

Recorded 2026-12-20 with `scripts/core/flag-schema.js` and `scripts/host/flags.js` in place. No file scores lower than its baseline.

| File | Lines | Code Health |
|---|---|---|
| `slow-doors.js` | 4,560 | 1.17 |
| `scripts/core/flag-schema.js` | 122 | 10.00 |
| `scripts/host/flags.js` | 148 | 9.38 |
| `scripts/core/airlock.js` | 29 | 10.00 |
| `wall-config.js` | 1,273 | 2.66 |
| `tools/dependency-rules.mjs` | 236 | 7.90 |

`doorFlags` holds `host/flags.js` at 9.38: it moved unchanged, with a cyclomatic complexity of 9.

| Measure | After step 2 | After step 3a |
|---|---|---|
| Top-level functions in `slow-doors.js` | 199 | 187 |
| Names in the `_test` export of `slow-doors.js` | 90 | 80 |
| Rule 6 sites | `slow-doors.js` 54, `wall-config.js` 16 | `slow-doors.js` 0, `wall-config.js` 16 |
| Rule 7 sites | `slow-doors.js` 65, `wall-config.js` 16, `core/leaves.js` 9 | `slow-doors.js` 64, `wall-config.js` 16, `core/leaves.js` 9 |
| Loose limit constants in `slow-doors.js` | 19 | 0 |
| Unit tests | 1,436 | 1,472 |

The schema holds 40 keys: 18 `number`, 12 `bool`, 3 `any`, 2 `choice`, 2 `text`, 2 `level` and 1 `macros`. The 18 numbers divide by rule into 6 `nonzero`, 5 `finite`, 3 `orZero`, 3 `filled` and 1 `positive`.

`test/unit/doors/flag-reader.test.js` reads every key at each limit, beyond it, unset and non-numeric: 1,406 probes. Its snapshot was recorded from the reader in `slow-doors.js` before that reader was deleted, and the reader in `host/flags.js` gives the same answers.

`tools/dependency-rules.mjs` no longer counts the names in the `DOOR_EVENTS` list under rule 7: the event "blast" shares its name with a door type. That accounts for the fall from 65 to 64.

### Disagreements with `wall-config.js`

Step 3b settled these; see "After step 3b".

| Key | Reader | `wall-config.js` |
|---|---|---|
| `airlockArc` maximum | 300 | 180 as the fallback when `deps` carries no limit; `slow-doors.js` passes 300, so the slider runs to 300 |
| `barSeed`, `fragmentSeed` maximum | none | 9999 on the number box |
| `blastRadius`, `proximityDistance` | any fraction | whole numbers (slider step 1) |
| `revealDistance`, `airlockArc` | any fraction | multiples of 5 (slider step 5) |

The other limits and defaults agree: `bars`, `revealDistance`, `blastRadius`, `proximityDistance`, `echo`, `closingEcho`, `pieceScale`, `fragmentLift`, `fragmentDensity`, `wings`, `barRatio` and both randomness sliders. The window writes the literal 0.25 as the placeholder of `overheadOpacity` and 1 as that of `fragmentDensity`; both match the schema.

### Bench

`npm run bench`, median of three runs, in operations a second. `frames.bench.js` gained the first row for this step. The test ticker has no `lastTime`, so the bench reads flags uncached on every call.

| Case | Before | After |
|---|---|---|
| Every flag of one door, uncached | 6,339,308 | 7,490,540 |
| Proximity check | 26,109 | 28,506 |
| Keep images current | 131,929 | 149,478 |
| Moving door, scifi | 5,753 | 6,338 |
| Moving door, swing | 41,775 | 48,002 |
| Moving door, curtains | 18,474 | 20,104 |

A reader that filled its object in a loop over the schema measured 300,000 reads a second, so `readDoorFlags` is one object literal.

### Pure functions that stay in `slow-doors.js`

`echoFlag`, `finiteFlag` and `unitFlag` became number rules of the schema, `solidChanges` moved to `host/flags.js`, and `doorMacroList` became the `macros` kind and `legacyMacroList`. `doorAnimation`, `liveLeafConfig` and `keepsClosedPanel` stay: they read the wall's `animation` field or the object `doorFlags` returns.

## After step 3b

Recorded 2026-12-21 with the wall window reading its limits from `scripts/core/flag-schema.js`. No file scores lower than its baseline. The schema, `host/flags.js` and the snapshot of `test/unit/doors/flag-reader.test.js` are unchanged: a door reads the same value from every stored flag.

| File | Lines | Code Health |
|---|---|---|
| `slow-doors.js` | 4,554 | 1.17 |
| `wall-config.js` | 1,281 | 2.72 |

| Measure | After step 3a | After step 3b |
|---|---|---|
| Keys in the wall window's `deps` object | 30 | 14 |
| Rule 6 sites in `wall-config.js` | 16 | 16 |
| Rule 7 sites in `wall-config.js` | 16 | 16 |
| Flag write sites in `wall-config.js` | 11 | 11 |
| `getFlag` calls in `wall-config.js` | 3 | 3 |
| Unit tests | 1,472 | 1,498 |

The 14 keys that remain are `MODULE_ID` and 13 functions: `doorFlags`, `isGloballyDisabled`, `isProximityDoor`, `doorBand`, `autoDoorName`, `copyDoorSettings`, `pasteDoorSettings`, `copiedDoorSettings`, `selectedDoors`, `typeTexture`, `doorDisplayName`, `doorLightAvailable` and `isPassThroughDefault`. The 16 deleted are the 14 limits, `DOOR_EVENTS` and `DOOR_FULL`.

### Disagreements settled

| Key | Kept | Reason |
|---|---|---|
| `airlockArc` maximum | 300 | The geometry holds. Across 5 doorways, both flips and every degree from 180 to 300, the shell ends on the doorway, every point lies at the radius on the bulge side, the apex matches the sagitta, and the roof polygon's area is within 0.7% of the circular segment. At 300° the pod is 2.0 doorways wide and 1.87 deep. The hint in `lang/en.json` already says "up to 300°". The fallback of 180 never applied in the module; it applied only in the tests, which passed no arc limit. |
| `barSeed`, `fragmentSeed` maximum | none | The seed enters a string key for the hash, so any whole number gives a valid layout. A seed above 9999 set by a macro or pasted from another door already read as stored; a typed one now does too. The reroll button still draws 1 to 9999 (`REROLL_MAX`). |
| Steps of `blastRadius`, `proximityDistance` (1), `revealDistance`, `airlockArc` (5) | In the window; the schema gains no `step` | A step says how finely a control moves. The reader would ignore the field, and a macro may store 2.5 for a radius. The window still rounds a typed `blastRadius` or `proximityDistance` to a whole number, as before. |

### Changes in the window

- A typed seed above 9999 is kept as a whole number. Before, the box clamped it to 9999.
- No other control changed its limits, step or placeholder. `test/unit/wall-config.test.js` compares every slider, percentage, seed box, select and default placeholder with the schema.
- Under test the window now shows the schema's limits. The test support had passed its own: `bars` 12, `revealDistance` 60, `blastRadius` 10, `proximityDistance` 30, an arc of 180 and seven door events. Two tests changed their figures: the `bars` clamp states the schema's maximum, and the seed test clamps a negative seed to 0, with a new test for a seed above 9999.

### Number rules the window cannot tell apart

The window writes `null` or a finite number inside the control's limits. Over those values:

- `finite` and `filled` give the same answer for all 18 keys. They differ only for a stored `""`.
- `orZero` matches both for 15 keys; it differs for `pieceScale`, `echo` and `doorHeight`, where `null` must stay `null`.
- `nonzero` matches `finite` for its six keys (`bars`, `barRatio`, `barRandomness`, `barSeed`, `wings`, `airlockArc`): the default is 0, or the minimum keeps 0 out of the control.
- `positive` on `doorHeight` matches `finite`: the window writes only `null` there.

Proposal for a later step: one rule, `finite`, for all 18 keys. The cost is the reading of values the window never writes (a stored `""`, a word, a zero where the minimum is above zero), so the step needs a decision on each such probe in the reader snapshot.

### C2 audit of the step

- **Once And Only Once** `[local]`: `slider("bars", 1)` and four more calls state a step of 1 for keys the schema marks `round`. A test holds the two together.
- **Once And Only Once** `[local]`: the options of the `graphic` and `spray` selects are written in the window and in the schema. A test holds the two together; step 9 can build the selects from the schema.
- **Boat Anchor** `[local]`: `autoDoorHeight` in the test support's `DOOR_DEPS` has no reader.

### Bench

`npm run bench`, median of three runs, in operations a second. The two sets ran some minutes apart; the row for the flag reader was then measured again back to back, the old tree first.

| Case | Before | After |
|---|---|---|
| Every flag of one door, uncached | 7,238,594 | 7,145,002 |
| Every flag of one door, uncached, back to back | 7,282,566 | 7,375,171 |
| Proximity check | 27,745 | 27,381 |
| Keep images current | 141,685 | 140,917 |
| Moving door, scifi | 5,802 | 5,554 |
| Moving door, swing | 45,656 | 42,941 |
| Moving door, curtains | 18,845 | 19,540 |

The step changes no line of the reader or of any per-frame path, and single runs of the first row ranged from 3.1 to 7.7 million with the machine busy.

## After step 4a

Recorded 2026-12-21 with `scripts/types/` in place. No file scores lower than its baseline.

| File | Lines | Code Health |
|---|---|---|
| `slow-doors.js` | 4,528 | 1.17 |
| `wall-config.js` | 1,270 | 2.72 |
| `scripts/types/registry.js` | 60 | 10.00 |
| `scripts/types/<key>.js`, 13 files | 21 each | no score: each holds one object literal and no function |

| Measure | After step 3b | After step 4a |
|---|---|---|
| Lookup tables keyed by door type | 20 in two files | 0 |
| `addType` calls | 8 | 0: one loop over `TYPES` |
| Type lists written on rows of the wall window | 16, 9 of them inline literals | 0: each built by `typesWith` |
| Rule 7 sites | `slow-doors.js` 64, `wall-config.js` 16, `core/leaves.js` 9 | `slow-doors.js` 18, `wall-config.js` 1, `core/leaves.js` 9 |
| Rule 6 sites in `wall-config.js` | 16 | 16 |
| Keys in the wall window's `deps` object | 14 | 13 |
| Names in the `_test` export of `slow-doors.js` | 80 | 80 |
| Unit tests | 1,498 | 1,554 |

### Fields of a type object

19 fields, the same on all 13 types and on `FOUNDRY_TYPE`. `test/unit/types-registry.test.js` fails and names the field when a type lacks one or carries one the list does not know.

| Field | Replaces |
|---|---|
| `key` | The eight constants and the five literals, as each site converts |
| `label`, `imageFrom` | The arguments of `addType`; both `null` on Foundry's five types, whose labels Foundry owns |
| `texture` | `TYPE_TEXTURES` |
| `drawn` | `DRAWN_DOOR_TYPES`; with `imageFrom`, `IMAGE_DOOR_TYPES` and `CORE_DOOR_TYPES` |
| `mural` (`"panel"`, `"leaves"`, `"pieces"`, `null`) | `MURAL_MAPPED_TYPES`, `MURAL_OWN_TYPES` and the two literal lists in `doorPiecesOf` |
| `peek` | `PEEK_TYPES` |
| `reveals` | `SKIP_REVEAL_TYPES`, and `REVEAL_TYPES` in the window |
| `lightBlockers` | `DOOR_LIGHT_TYPES` |
| `ceiling` | `CEILING_TYPES`, and four `"airlock,revolving"` rows |
| `overhead` | The Overhead Opacity row |
| `strength` | `NO_STRENGTH_TYPES`, inverted |
| `bars`, `pieceScale`, `fragments` | `BAR_TYPES`, `SCALE_TYPES`, `FRAGMENT_TYPES` |
| `ring`, `wings`, `arc` | The rows and groups marked `"scifi"`, `"revolving"` and `"airlock"` |
| `passThrough.allowed` | `PASS_TYPES`, and the Blast test in `isPassThroughDoor` |
| `passThrough.default` | `PASS_THROUGH_DEFAULT_TYPES` and the `isPassThroughDefault` key of `deps` |
| `passThrough.signed`, `passThrough.amplitude` | `SIGNED_PASS_TYPES`, `PASS_AMPLITUDE` and `PASS_DEFAULT_AMPLITUDE` |
| `passThrough.echoes` | `ECHO_TYPES`, and the Blast and Revolving tests in `wantsCloseEcho` and `rattleDoor` |
| `passThrough.echo` | `passEcho` in `slow-doors.js` and `defaultEcho` in the window |

### Decisions

| Decision | Reason |
|---|---|
| One file per type, `scripts/types/<key>.js` | Step 4b adds a shape function, a pass-through shape and a timing function to each type, and Blast and Sci-fi bring about 60 lines each. Rule 7 names a type's own file as the one place for its key. A change to one type then touches one file. |
| `FOUNDRY_TYPE` sits in `registry.js` and has `key: null` | It stands for every key the registry does not know, so it belongs to the registry and has no key of its own. |
| The fallback answers `passThrough.allowed: true` and `echoes: true` | No table listed a type from another module, and the engine tested only for Blast and Revolving, so such a door could be walked through once ticked and could echo. Those answers are kept. |
| `reveals` and `lightBlockers` are two fields | Three tables held the same four types. Two of them asked whether the door reveals; the third asks whether the type lays its own light blockers. A type may answer the two apart. |
| Every type states its `passThrough.amplitude` | The table held four entries and a default of 0.75 beside it. Nine types now state 0.75, and the reader needs no default. |
| Core types carry `label: null` | Foundry registers and labels them. A copy of its label keys here would have no reader. |
| The registry freezes each type and its `passThrough` | A type is shared by every door of its kind. |
| `DEFAULT_TYPE` replaces the literal `"swing"` at nine sites | A door with no Animation Type reads as Swing in both files; the registry now says so once. |
| The eight constants (`CURTAINS` to `AIRLOCK`) stay | Each remaining use tests one type to choose a shape or a timing, and step 4b removes those tests with the constants. |
| `typeTexture` stays a key of `deps`; `isPassThroughDefault` goes | The window asks the registry for the type's default itself. The texture needs the module's asset path, which `slow-doors.js` builds. |
| The order of a row's type list follows the registry | The panel kit splits the list and tests membership, so order has no effect. |

### Disagreements found, each kept as it was

- **Bars.** The window marks the Bars group for 11 types, Blast, Sci-fi and Louvres among them. `doorBarLayout` lays no bars for Louvres, Blast, Sci-fi or Airlock, and no code reads `bars` for Blast or Sci-fi; Louvres read it as their slat count. `doorBarLayout` does lay bars for a Revolving door with a stored `bars` of 2 or more, where the window dims the group; `revolvingShape` ignores them.
- **Walk Through and the echoes on a type from another module.** The window dims the three rows, because its lists hold only the 13 types. The engine lets such a door be walked through and echo.
- **`TYPE_TEXTURES` and an inherited name.** The table was a plain object, so a type named `toString` read a function. `typeOf` answers the fallback. No Animation Type carries such a name.

### Rule 7 sites that remain

| File | Sites | Waits for |
|---|---|---|
| `slow-doors.js` | 8: the constants `CURTAINS` to `AIRLOCK` | 4b |
| `slow-doors.js` | 8: `"descend"` in `doorPiecesOf`, `movingBarBand` and `doorLightBlockers`; `"ascend"` and `"descend"` in `isRevealDoor` and `slamsShut`; `"scifi"` in `muralPiecesOf` | 4b: each chooses a shape, a band or a timing for one type |
| `slow-doors.js` | 2: `"blast"` as a door event name in `applyFrame` | 10, with the events feature; the checker exempts only the `DOOR_EVENTS` list |
| `wall-config.js` | 1: `"louvres"` in `watchRelevance`, where Bar Randomness dims because slats replace bars | 4b, when Louvres declare that they read `bars` as slats |
| `scripts/core/leaves.js` | 9: `calculateLeafCoords` | 4b |

### C2 audit of the step

- **Data Class** `[cross-cutting]`: a type object holds data and no behaviour until step 4b gives it `shape` and `timing`.
- **Divergent Change** `[cross-cutting]`: eight fields (`strength`, `bars`, `pieceScale`, `fragments`, `ring`, `wings`, `arc`, `overhead`) have the wall window as their only reader. Step 9 can derive a row's types from the flags a type reads.
- **Misleading Name** `[local]`: `passThroughBase` tests `typeOf(type).imageFrom` to ask whether the type has its own panel shape. Step 4b moves that branch into the type.
- **Once And Only Once** `[local]`: `drawn` is `true` on all 13 types and `false` on the fallback, so it restates membership of the registry.
- **Boat Anchor** `[local]`: `buildSection` still falls back to `DEFAULT_DOOR_TEXTURE` when `deps` carries no `typeTexture`; only a test can omit it.
- **Stringly Typed** `[local]`: the three values of `mural` are bare strings compared at four sites.

### Bench

`npm run bench`, three runs before the first change and three at the end, median in operations a second.

| Case | Before | After |
|---|---|---|
| Every flag of one door, uncached | 7,238,853 | 7,462,570 |
| Proximity check | 27,923 | 28,571 |
| Keep images current | 144,451 | 146,451 |
| Moving door, scifi | 6,045 | 6,372 |
| Moving door, swing | 45,751 | 47,561 |
| Moving door, curtains | 19,517 | 19,771 |

The three runs of a moving-door row spread by 12% for scifi, 2% to 12% for swing and 3% to 4% for curtains. No median fell.

## After step 4b

Recorded 2026-12-21 with each type's shape, pass-through shape and timing in its type file. No file scores lower than its baseline.

| File | Lines | Code Health | Before |
|---|---|---|---|
| `slow-doors.js` | 3,881 | 1.20 | 4,528 lines, 1.17 |
| `wall-config.js` | 1,270 | 2.72 | 2.72 |
| `scripts/core/leaves.js` | 91 | 9.68 | 8.96 |
| `scripts/core/fragments.js` | 183 | 8.59 | 8.59 |
| `scripts/core/heights.js` | 64 | 8.95 | 8.95 |
| `scripts/core/reveal.js` | 253 | 6.97 | 6.97 |
| `scripts/core/shape.js` | 41 | 9.50 | 9.50 |
| `scripts/core/swing-timing.js` | 43 | 9.68 | 9.68 |
| `scripts/core/lights.js` | 21 | 10.00 | new |
| `scripts/core/rise.js` | 35 | 9.38 | new |
| `scripts/core/spray.js` | 70 | 10.00 | new |
| `scripts/types/registry.js` | 93 | 10.00 | 10.00 |
| `scripts/types/airlock.js` | 96 | 10.00 | new functions |
| `scripts/types/blast.js` | 92 | 10.00 | new functions |
| `scripts/types/curtains.js` | 142 | 9.36 | new functions; `curtainFolds` and `curtainBulge` arrived with complexity 12 and 10 |
| `scripts/types/descend.js` | 49 | 10.00 | new functions |
| `scripts/types/garage.js` | 92 | 10.00 | new functions |
| `scripts/types/iris.js` | 91 | 9.68 | new functions |
| `scripts/types/louvres.js` | 97 | 10.00 | new functions |
| `scripts/types/revolving.js` | 96 | 10.00 | new functions |
| `scripts/types/scifi.js` | 65 | 10.00 | new functions |
| `scripts/types/ascend.js`, `slide.js`, `swing.js`, `swivel.js` | 38 to 40 | no score: one object literal and one-line arrows | |

| Measure | After step 4a | After step 4b |
|---|---|---|
| Rule 7 sites | `slow-doors.js` 18, `wall-config.js` 1, `core/leaves.js` 9 | `slow-doors.js` 2, `wall-config.js` 0, `core/leaves.js` 0 |
| Tests of one door type in `slow-doors.js` | about 66: 8 constants, 8 literals and about 50 uses of the constants | 0; the 2 rule 7 sites name the `"blast"` door event |
| `typeOf` reads | `slow-doors.js` 20, `wall-config.js` 3 | `slow-doors.js` 37, `wall-config.js` 4 |
| Fields of a type object | 19 | 33 |
| Names in the `_test` export of `slow-doors.js` | 80 | 72 |
| Unit tests | 1,554 | 1,698 |

### Arguments

| Function | Arguments |
|---|---|
| `shape(door, openness, env)` | Every type. `openness` runs 0 closed to 1 open. |
| `passShape(door, push, env)` | Every type. `push` is `{ s, side, at, gap }`: the signed openness, the side the token heads to, the place it crosses the doorway (0 to 1) and the gap it parts, in px. |
| `timing(door, opening)` | Every type. Answers `{ duration, bashes, blast }` in ms. |
| `explodesAt(door)` | Every type. The openness at which the door bursts, or `null`. |
| `lightBlockers(door, openness, env)` | Ascend, Descend, Garage, Iris; `null` elsewhere. |
| `peek(door, look, env)` | Curtains, Louvres; `null` elsewhere. `look` is `{ amount, at, side, size }`. |
| `roof(door, env)` | Revolving, Airlock; `null` elsewhere. |
| `touch(door, env)` | Airlock; `null` elsewhere. |

`door` is `{ id, coords, flags, strength, direction, isDoubleDoor, duration, slam, bars, closing }`. `flags` is the object `doorFlags` returns, passed whole. `settingsOf` in `slow-doors.js` builds it as one literal.

`env` is `{ gridSize, gridDistance, pixelsPerUnit, detail, lightStrips, band, revealLimits, meshCount }`. `SceneEnv` in `slow-doors.js` reads each from the scene on first use, and keeps `band` and `revealLimits` once read. A test of a type passes a plain object.

### Fields added

| Field | Replaces | True or set for |
|---|---|---|
| `closedPanel` | `keepsClosedPanel`, `placeRestPanel` | Revolving, Airlock |
| `proximity` | The Sci-fi test in `isProximityDoor` | Sci-fi |
| `slams` | `slamsShut` | All but Ascend and Descend |
| `barred` | The four tests in `doorBarLayout` | All but Louvres, Blast, Sci-fi, Airlock |
| `slats` | `"louvres"` in `watchRelevance` | Louvres |
| `sinks` | `"descend"` in `doorPiecesOf` | Descend |
| `snapsShut` | The Blast tests in `animateDoorEdges` and the `init` hook | Blast |
| `ease` (`"inOut"`, `"linear"`) | The Blast and Sci-fi test where `animateDoorEdges` chooses its ease | `"linear"` for Blast, Sci-fi |
| `passThrough.turns` | The Revolving tests in `isPassThroughDoor`, `passThroughDoor`, `placeRestPanel`, `animateDoorEdges` | Revolving |
| `passThrough.firstMs` | `passFirstMs` | 500 for Curtains, Louvres; `null` reads as half the duration |
| `shape`, `passShape`, `timing`, `explodesAt` | `doorShapeBase`, `passThroughBase`, `doorTiming`, the Blast test before the burst | Every type |
| `roof`, `touch` | `doorRoof`, the Airlock tests in `doorTouchSegments` and `doorControlRetest` | Listed above |
| `lightBlockers`, `peek` | The same two fields held `true`; each now holds the function or `null` | Listed above |

### Decisions

| Decision | Reason |
|---|---|
| `door.flags` is the whole object `doorFlags` returns | The host already holds it cached for the frame. Picking the fields a type reads would cost a loop or a list per type. |
| `env` is a class with getters | A frame of one type reads two or three scene values. Reading all eight for every frame would add `revealLimits`, a walk over the scene's walls, to types that never reveal. |
| `door.closing` | A Revolving door turns one wing on with each click, so its shape depends on progress, which the host gives as `1 - openness` when closing. The type turns that back. No other type reads it. |
| The Blast `animate` override stays in the host as `snapShutAnimate` | It writes to Foundry's mesh objects and replaces a function in `CONFIG`, which `types/` may not touch. The type states the fact, `snapsShut`, and the `init` loop applies it to any type that states it. |
| The spray default is an argument of `fragmentLayout` | Only the two shape functions read it, each in its own file. A field would have no other reader. |
| `isRevealDoor` and `movingBarBand` have no field | Their one use sat in the shared shape of Ascend and Descend, now `riseShape` in `core/rise.js`. |
| `muralPiecesOf` asks `typeOf(type).pieceScale`; `heldCeilings` and `isPassThroughDoor` ask `ring` | Each tested Sci-fi for a flag only Sci-fi reads, and a field for that flag existed. |
| `lightBlockers` and `peek` changed from `true` to the function | One field then answers both whether and how. |
| `doorLightBlockers` answers as a rising door for a type with none | The API function did so before for every type but Descend and Iris. |
| `scripts/core/spray.js` | The layout and the height bands Blast and Sci-fi share arrived in `fragments.js` and took it to 8.07. On their own they score 10 and `fragments.js` keeps 8.59. |
| `airlockShape`, `curtainFolds`, `curtainBulge`, `fragmentBandsShape` take an options object | Each had six or more positional arguments once piece detail joined them. |
| `pieceInfo` is set by `pushedOpen` only | As before, a pushed door reports `pieceInfo` only when its type opens partway as a click opens it. |
| The shape snapshot stays as `test/unit/doors/type-shapes.test.js` | 126 snapshots recorded from the old code cover every type at rest, moving, pushed, lit, touched and peeked. Step 5 changes the shape object and can compare against them. |

### Disagreements found, each kept as it was

- **Bars on a Revolving door.** `barred` is `true` for Revolving: `doorBarLayout` lays bars for a stored `bars` of 2 or more and the shape ignores them, as recorded after step 4a.
- **Mirror pieces of a rising door.** The old code laid them on `doorDoc.c`; the type lays them on `door.coords`. The two differ only while a wall is dragged during its own animation.
- **Revolving progress.** The host computes `1 - progress` and the type computes `1 - openness` to get progress back. For a progress that binary floating point does not hold exactly, the result can differ in the last bit. The snapshot values match.

### Rule 7 sites that remain

| File | Sites | Waits for |
|---|---|---|
| `slow-doors.js` | 2: `"blast"` as a door event name in `animateDoorEdges` | 10, with the events feature |

### C2 audit of the step

Fixed before recording: `fragmentLayout` repeated `openSide`; four places spelled the 1,500 ms default duration, now `durationMs`; six shape functions spelled the closed doorway's leaf, now `doorwayLeaf`.

- **Copy-and-Paste** `[cross-cutting]`: each of the 13 type files states all 33 fields, and nine state the same `passThrough` object. The field test depends on every type stating every field. A `defineType` that fills defaults would cut the files and weaken that test; decide at step 5.
- **Once And Only Once** `[cross-cutting]`: `explodesAt(door)` and `timing(door, true).blast` state the same moment, one as a share of the duration and one in rounded ms. The driver needs the unrounded share.
- **Temporary Field** `[cross-cutting]`: `roof`, `touch` and `lightBlockers` receive a `door` whose `strength`, `direction` and `duration` are unset, because their callers hold no animation settings. Step 6 gives each door a record that always holds them.
- **Flag Argument** `[local]`: `riseShape(door, openness, env, sinks)` and `barBand(band, openness, sinks)`.
- **Misleading Name** `[local]`: Sci-fi's `passShape` sets `door.slam` to make the pieces move together; nothing slams.
- **Once And Only Once** `[cross-cutting]`: the clamp to 0..1 appears 12 times across `core/` and `types/`, and the unit vector and normal of a doorway are derived in eight functions of six files. Step 5's piece constructors are the place for both.
- **Error Hiding** `[local]`: `snapShutAnimate` keeps the empty `catch` it had in the `init` hook.

### Bench

`npm run bench` ran three times before the first change on a busy machine; the runs spread by up to 50%, so those medians decide nothing. At the end the old tree (`git archive HEAD`) and the new ran in turn, five times each, on a quiet machine. Median in operations a second, with the range of the five runs.

| Case | Before, busy | Old tree | Step 4b |
|---|---|---|---|
| Every flag of one door, uncached | 5,782,123 | 7,375,027 | 7,542,054 |
| Proximity check | 22,593 | 28,120 | 27,571 |
| Keep images current | 111,113 | 146,732 | 147,398 |
| Moving door, scifi | 3,843 | 5,934 (5,915 to 6,360) | 6,230 (5,466 to 6,847) |
| Moving door, swing | 36,483 | 46,849 (45,636 to 47,825) | 45,847 (45,022 to 46,596) |
| Moving door, curtains | 16,351 | 20,064 (18,361 to 21,235) | 18,340 (17,966 to 20,738) |

Swing fell 2.1% within a 5% spread. Curtains fell 8.6% within a 14% spread, and the ranges overlap from 18,361 to 20,738. Scifi rose 5.0%. No moving-door row fell by more than the spread of its runs.

## After step 5

Recorded 2026-12-21 with every type returning a list of pieces and `placeDoorPanel` laying edges from the role table. No edge id changed, no piece blocks a different sense, and Wall Profile is told what it was told before. No file scores lower than its baseline.

| File | Lines | Code Health | Before |
|---|---|---|---|
| `slow-doors.js` | 3,796 | 1.23 | 3,881 lines, 1.20 |
| `wall-config.js` | 1,270 | 2.72 | 2.72 |
| `scripts/core/shape.js` | 114 | 9.68 | 41 lines, 9.50 |
| `scripts/core/leaves.js` | 91 | 9.68 | 9.68 |
| `scripts/core/rise.js` | 36 | 9.68 | 9.38 |
| `scripts/core/spray.js` | 81 | 10.00 | 10.00 |
| `scripts/core/reveal.js` | 257 | 6.97 | 6.97 |
| `scripts/core/fragments.js` | 203 | 8.81 | 183 lines, 8.59 |
| `scripts/core/iris.js` | 73 | 9.38 | 9.38 |
| `scripts/core/segment.js` | 102 | 9.68 | 9.68 |
| `scripts/core/louvre.js`, `bars.js`, `lights.js`, `swing-timing.js` | | 9.38, 9.68, 10.00, 9.68 | the same |
| `scripts/types/define.js` | 78 | 10.00 | new |
| `scripts/types/registry.js` | 27 | 10.00 | 93 lines, 10.00 |
| `scripts/types/airlock.js` | 80 | 10.00 | 96 lines, 10.00 |
| `scripts/types/blast.js` | 78 | 10.00 | 92 lines, 10.00 |
| `scripts/types/curtains.js` | 129 | 9.36 | 142 lines, 9.36 |
| `scripts/types/descend.js` | 28 | 10.00 | 49 lines, 10.00 |
| `scripts/types/garage.js` | 72 | 10.00 | 92 lines, 10.00 |
| `scripts/types/iris.js` | 69 | 9.68 | 91 lines, 9.68 |
| `scripts/types/louvres.js` | 77 | 10.00 | 97 lines, 10.00 |
| `scripts/types/revolving.js` | 77 | 10.00 | 96 lines, 10.00 |
| `scripts/types/scifi.js` | 50 | 10.00 | 65 lines, 10.00 |
| `scripts/types/ascend.js`, `slide.js`, `swing.js`, `swivel.js` | 12 to 17 | 10.00 | 38 to 40 lines, no score |

`scripts/host/panel.js` does not exist: the panel code stays in `slow-doors.js` until step 6 (see Decisions).

`core/fragments.js` first scored 8.26 with `closedRing` building pieces. `closedRing` is now three functions and `fragmentPieces` gave its spiral sweep to `sweep`, which took the file to 8.81.

| Measure | After step 4b | After step 5 |
|---|---|---|
| Fields of a shape | 20, each optional | 8: `pieces` and `images` from the type; `pieceInfo`, `frame`, `roof`, `doorLight`, `ownLights` and `passable` from the host |
| Shape fields `placeDoorPanel` reads to lay edges | 14 | `pieces`, `frame`, `doorLight`, `ownLights`, `passable` |
| Arguments of the edge-laying closure | 7 positional, role inferred from id suffix and nulls | The closure is gone; `layEdge` takes the role's Wall Profile word |
| Tests of an edge id suffix | 3: `-lit`, `-move`, `/-ring\d+$/` | 0 |
| Fields a type file states | 33 each | 7 to 18: the fields in which it differs from `FOUNDRY_TYPE` |
| Rule 7 sites | `slow-doors.js` 2 | `slow-doors.js` 2; `test/unit/dependency-breaches.json` is unchanged |
| Names in the `_test` export of `slow-doors.js` | 72 | 72 |
| Unit tests | 1,698 | 1,938 |

### Census before the change

An AST script (acorn) read `slow-doors.js`, `scripts/core/` and `scripts/types/` at `4820f5f`.

| Shape field | Written by | Read by |
|---|---|---|
| `leaves`, `bars`, `images` | Every type, `core/leaves.js`, `core/rise.js` | `placeDoorPanel`, `shapeBox`, `doorPiecesOf` (`leaves`), `muralPiecesOf`, `drawRestImages`, `drawLeaves`, `passThroughDoor` (`images`), Airlock's `touch` (`leaves`) |
| `barBand` | `riseShape`, Garage | `placeDoorPanel` |
| `reveal` | `riseShape`, Garage, Iris | `placeDoorPanel`, `shapeBox` |
| `particles`, `particleBounds` | `fragmentBandsShape` | `placeDoorPanel`, `shapeBox`, `closedRing` |
| `ringGaps`, `ringGapBounds` | `closedRing` | `placeDoorPanel` |
| `slats`, `curtain` | Louvres, Curtains | `placeDoorPanel`, `shapeBox` |
| `frame`, `roof`, `ceiling`, `lintels`, `lights`, `doorLight` | `framedShape` | `placeDoorPanel`, `shapeBox` |
| `pieceInfo` | `doorPanelShape`, `pushedOpen` | `placeDoorPanel` |
| `passable` | `placeRestPanel`, `placeLeaves`, `passThroughDoor` | `placeDoorPanel` |
| `overheadPieces` | No writer | `placeDoorPanel` |

Leaf markers: `moveOnly` (rise, Blast, Curtains, Garage, Iris, Sci-fi), `keepMove` (Revolving) and `noLight` (`framedShape`).

`add` was called 14 times, and lintels were laid beside it:

| Edge id ends | Stops | Wall Profile | Role now |
|---|---|---|---|
| `leafX` | The door's four senses | `piece` | `leaf`; `drum` where the leaf had `keepMove` |
| `leafX-move` (two calls) | Movement | `piece` | `move` |
| `leafX-barK` | Sight, light, sound | `piece`, with `barBand` where set | `bar` |
| `leafX-barK`, see-through door set to Gaps | Sight and light as the wall has them, the door's sound | `piece` | `solidBar` |
| `leafX-paneK` | Nothing; lays no edge | none | `pane` |
| `ringN` | The wall's own movement | `piece`, own band | `ring` |
| `bitN` | Sight, light, sound | `piece`, own band | `fragment` |
| `slatN`, `foldN`, `foldN-K` | Sight, light | `piece` | `fabric` |
| `lightN` | Light | `light` with heights | `light` |
| `revealN` | Sight | `other` | `reveal` |
| `lintelN` | Sight | `piece` band marked `lintel` | `lintel` |
| any of the above with `-lit` | The light its piece gave up | `light` with heights | Derived by the panel |

Tests of an edge id: `isSyntheticEdgeId`, `dropMuralSightPieces` and `revealIdentifyEdges` test the prefix `slow-doors-`, which asks whether an edge is this module's, and they stay. `placeDoorPanel` tested `-lit` and `-move`, and `heldCeilings` tested `/-ring\d+$/`; all three are gone.

### Piece and role table

A piece is `{ segment, role, window, band, id }`; a `reveal` piece also carries `tag`. `window` is the stretch of the closed doorway a leaf shows, `band` the piece's own height or `null` for the doorway's, and `id` the end of its edge id. `core/shape.js` holds `ROLES` and one constructor per role: `leaf`, `drum`, `move`, `slat`, `fold`, `fragment`, `ring`, `light`, `reveal`, `lintel`. `barredLeaves(leaves, door, band)` expands each leaf of a barred door into `barred`, `move`, and `bar` or `solidBar` and `pane` pieces.

A role takes each sense from one of three sources: the door's sense now (door), the door's sense before Walk Through opened it (held), or the wall document's own (wall).

| Role | Movement | Sight | Light | Sound | Height band | Wall Profile | Lays an edge | `api.doorPieces` |
|---|---|---|---|---|---|---|---|---|
| `leaf` | door | door | door | door | doorway | `piece` | yes | a leaf; counted as laid |
| `drum` | held | door | door | door | doorway | `piece` | yes | a leaf; counted as laid |
| `move` | door | | | | doorway | `piece` | yes | left out while it stops movement |
| `barred` | | | | | | | no | a leaf |
| `bar` | | door | door | door | its own while rising, else doorway | `piece` | yes | counted as laid |
| `solidBar` | | wall | wall | door | doorway | `piece` | yes | |
| `pane` | | | | | | | no | counted as laid |
| `fabric` | | door | door | | doorway | `piece` | yes | counted as laid |
| `fragment` | | door | door | door | its own | `piece` | yes | counted as laid |
| `ring` | wall | | | | its own | `piece` | yes | counted as laid; its edges carry `RING_TAG` |
| `light` | | | door | | its own | `light` | yes | |
| `reveal` | | door | | | | `other` | yes | |
| `lintel` | | door | | | its own | band marked `lintel` | yes | |

Where the shape carries `doorLight`, each piece whose role stops light and is not itself `light` hands its light to a copy with the id `<id>-lit`, registered as `light` with the piece's band or the door's. Where the shape carries `ownLights` (Ascend, Descend, Garage, Iris), such a piece drops its light and the type's `light` pieces stop it.

### Decisions

| Decision | Reason |
|---|---|
| No `solid` field; the role `solidBar` instead | A see-through door set to Gaps gives its bars the wall's sight and light. One row of the table states that. A flag would be a second axis the panel reads beside the role. |
| The role `drum` | A Revolving door's drum keeps stopping tokens on a door they walk through. The old leaf marker `keepMove` said so; the role's movement column reads the held sense. |
| The role `barred` | `api.doorPieces` reports the whole leaf of a barred door, which lays no edge of its own. The whole leaf stays in the list with a role that lays nothing. |
| A piece carries `id` | Every edge id is kept. The constructors compose the ids (`leafA`, `leafA-bar2`, `fold3-1`, `bit7`), so the panel adds only the door's prefix. |
| `tag` sits on `reveal` pieces only | No other role has a reveal tag. |
| The panel derives the `-lit` copies | A copy follows from the role's light column and the shape's `doorLight`. A type that listed them would double its pieces and could list them wrongly. |
| Columns `laid`, `moveOnly`, `leaf`, `ring` in the role table | `pieceGeometry`, `doorPiecesOf` and `heldCeilings` asked these by id suffix or leaf marker. The panel loop names no role. |
| `RING_TAG` on a Closed Ring's edges | `heldCeilings` found ring edges by the regex `/-ring\d+$/`. It now reads the mark the panel sets from the role table. |
| `env.roomWalls` and `door.glassGaps` | The panel cut ring pieces at walls, dropped fragments past a wall, and asked Wall Murals for Gaps. Blast and Sci-fi now apply the walls in `core/`, and `settingsOf` reads Gaps once. The panel does no geometry. |
| `closedRing`, `fragmentBlockers`, `fabric` and `barredLeaf` push onto a list they are given | The piece list is built every frame. One list per shape replaces a list per helper. |
| `pieceGeometry` and `doorPieceInfo` hold the shape's own arrays | The old path copied each segment and each leaf. A type builds a fresh shape every frame, so nothing else writes to them. The saved copies pay for the piece objects where the old shape held bare segments. |
| `framedShape` adds `light` and `lintel` pieces to the type's list | The host knows the wall's heights. The `light` pieces go in before the first `reveal` piece and the lintels last, which keeps the order of the laid edges. |
| `shapeBox` is `piecesBox(pieces)` | Lights, lintels and reveal boundaries are pieces, so the box covers what it covered. |
| `muralPiecesOf` keeps reading `shape.images.pieces` | Wall Murals takes the drawn pieces with their slice of the picture. The blocking pieces differ: a fragment past a wall is drawn and blocks nothing, and a fold cut by bars is several pieces of one drawn fold. |
| The panel code stays in `slow-doors.js` | `placeDoorPanel`, `layEdge` and `registerPieceEdge` write nine module maps (`placedEdges`, `pieceGeometry`, `muralPieces`, `doorPieceInfo`, `pieceDoorById`, `pieceBoundsById`, `revealTagById`, `roofs`, `doorImages`). A `host/panel.js` today would import all nine from the entry file. Step 6 folds them into the door record, and the panel moves with one argument then. |
| `defineType` in `scripts/types/define.js` | A type file states the fields in which it differs from a Foundry type another module registered; `FOUNDRY_TYPE` is `defineType()`. `scripts/types/` fell from 1,067 lines to 819, `define.js` included. `defineType` throws on a field it does not know, and the field test still checks all 33 on every built type. A script compared every field of every type before and after: no difference. |
| `clamp01` in `core/segment.js` | 22 sites spelled the clamp to 0..1. |
| The doorway's unit vector stays written out | 13 sites in 10 functions, in three forms: guarded with `|| 1`, unguarded after an early return, and with the normal signed by a side. A helper would return an object each frame and force one guard on all. |
| `explodesAt` stays beside `timing().blast` | Both call `blastExplodesAt`, which states the moment once. The driver needs the share unrounded and macros get rounded ms; merging the two would add a field to the public `timing` or round the driver's moment. With `defineType`, only Blast states `explodesAt`. |
| `overheadPieces` and `shape.ceiling` are deleted | `overheadPieces` had a reader and no writer. `ceiling` was read only by the function that set it. |

### Snapshots

- `test/unit/doors/panel-edges.test.js` holds 238 snapshots recorded from the old `placeDoorPanel` before any type changed. Each records every edge a door lays (id, segment, senses, wall object, direction, reveal tag, light mark, height band, Wall Profile registration, `pieceDoorById`), with `api.doorPieces`, the roof and the drawn pieces. It covers the 13 types and an unknown type; plain, lit, tuned, ring, glass, low quality, full height and Gaps; opening and closing; single and double; solid, barred and slipped bars; passable; openness 0, 0.25, 0.5, 0.75 and 1; pushed through; and unframed. It guards what a door blocks and reports.
- `test/unit/doors/type-shapes.test.js` holds 126 snapshots. Its shape digests were re-recorded one type at a time, each after the edge snapshot passed for that type, and now hash the piece list with the drawn pieces. It guards the piece list a type returns, its light blockers, touch segments, timing and peek. A peek lays no edge, so this file is its only guard.

### Disagreements found, each kept as it was

- **A passable door's movement block.** A `move` piece of a door tokens walk through blocks nothing, and `pieceGeometry` then counts it as laid with `moveOnly` false, so `api.doorPieces` includes it.
- **Solid bars.** A `solidBar` is left out of `pieceGeometry` while the `pane` beside it, which lays no edge, is counted.
- **Light under `ownLights`.** The old path dropped light from leaves and bars only. The role table drops it from every piece that stops light. The four types with light blockers lay leaves, bars, movement blocks and reveal boundaries, so every reachable shape lays the same edges.

### C2 audit of the step

Fixed before recording: the panel loop tested `piece.role === "ring"`, now the `ring` column; `closedRing` arrived at complexity 12 with five arguments, now three functions; an orphaned comment in `core/leaves.js`.

- **Long Parameter List** `[local]`: `layEdge(lay, id, segment, sense, profile, band, tag)` and `registerPieceEdge(edge, profile, band, frame, wallId)`. Step 6 gives the door record the edge table and both shrink.
- **Stringly Typed** `[local]`: `roleSenses` takes `"copy"`, `"own"` or `null` for the door's light.
- **Action At A Distance** `[cross-cutting]`: `framedShape` splices into the `pieces` array a type returned, and `liftFragments` writes lift and elevation onto the drawn pieces. Both rely on a type building a fresh shape each call.
- **Data Clump** `[cross-cutting]`: the optional `window`, `band` and `tag` of a piece are null on most roles.
- **Flag Argument** `[local]`, carried: `riseShape(door, openness, env, sinks)` and `barBand(band, openness, sinks)`.
- **Misleading Name** `[local]`, carried: Sci-fi's `passShape` sets `door.slam`.
- **Temporary Field** `[cross-cutting]`, carried to step 6: `roof`, `touch` and `lightBlockers` receive a `door` with no animation settings.
- **Lava Flow** `[local]`: `mirrorPieces`, `fragmentCount` and `irisBladeCount` are exported and used only in their own files.

### Bench

The old tree (`git archive HEAD`) and the new ran in turn, five times each, at the end. Before the first change the unchanged tree ran five times. Median in operations a second, with the range of the five runs.

| Case | Start | Old tree, end | Step 5 |
|---|---|---|---|
| Every flag of one door, uncached | 7,678,108 | 7,306,959 | 7,315,987 |
| Proximity check | 27,400 | 27,172 | 26,638 |
| Keep images current | 148,686 | 141,490 | 140,662 |
| Moving door, scifi | 5,875 (5,653 to 6,747) | 6,039 (5,480 to 6,086) | 6,027 (5,833 to 6,362) |
| Moving door, scifi, a light nearby | 12,432 (9,309 to 15,676) | 11,726 (10,044 to 14,899) | 10,319 (7,298 to 10,805) |
| Moving door, swing | 45,733 (40,942 to 47,728) | 45,334 (39,491 to 46,702) | 45,720 (41,818 to 47,728) |
| Moving door, curtains | 18,369 (14,662 to 20,216) | 18,801 (16,640 to 19,647) | 19,961 (12,032 to 20,122) |
| Penumbra reading heights, high, plain | 3,602 | 3,661 | 3,597 |
| Penumbra reading heights, medium, plain | 8,972 | 8,752 | 8,036 |
| Penumbra reading heights, low, plain | 46,924 | 44,787 | 46,116 |

Swing rose 0.9% and curtains 6.2%; scifi fell 0.2%. Scifi with a light nearby fell 12.0%, within a spread of 41% in the old tree's runs and 34% in the new; the nine Penumbra rows, which move the same door beside a light, range from 8.2% down to 6.8% up. No moving-door row fell by more than the spread of its runs.

## After step 6

Recorded 2026-12-21 with one record per door in `scripts/host/doors.js` and the panel in `scripts/host/panel.js`. A door of every type lays the edges it laid before: the 238 edge snapshots and the 126 shape snapshots pass unchanged. No file scores lower than its baseline.

| File | Lines | Code Health | Before |
|---|---|---|---|
| `slow-doors.js` | 3,550 | 1.28 | 3,796 lines, 1.23 |
| `wall-config.js` | 1,270 | 2.72 | 2.72 |
| `scripts/host/doors.js` | 120 | 10.00 | new |
| `scripts/host/panel.js` | 89 | 9.15 | new |
| `scripts/host/edges.js` | 137 | 7.78 | new: 12 functions moved from `slow-doors.js` |
| `scripts/core/rise.js`, `spray.js` | 36, 81 | 9.68, 10.00 | the same |
| `scripts/types/iris.js` | 69 | 9.68 | 9.68 |

`host/panel.js` loses its points to `placeDoorPanel` (complexity 12), `ownBand` (10) and `roleSenses` (9). `host/edges.js` loses its points to `linkEdgeCrossings` (16), `nearEdges` (12) and the six arguments of `makeLeafEdge`; see Decisions for the two loops.

| Measure | After step 5 | After step 6 |
|---|---|---|
| Maps of per-door or per-edge state in `slow-doors.js` | 20 | 0 |
| Other module maps in `slow-doors.js` | 2 | 2: `iconTokenAt` (by token), `shutPushLogged` (by wall) |
| Top-level `let` bindings in `slow-doors.js` | 7 | 8: `proximityCheck` added |
| Cleanup paths | 3, each clearing a different subset | 1 chain: `clearPanel`, `strip`, `dispose` |
| Arguments of `layEdge` | 7 | 4 |
| Arguments of `registerPieceEdge` | 5 | 4 |
| Names in the `_test` export of `slow-doors.js` | 72, 10 of them maps | 63, no map; `doors` is the registry |
| Rule 7 sites | `slow-doors.js` 2 | `slow-doors.js` 2; `test/unit/dependency-breaches.json` is unchanged |
| Unit tests | 1,938 | 1,972 |

### Census before the change

An AST script (acorn and eslint-scope) read `slow-doors.js` at `924479f`: every module-level `Map`, `Set` and `let`, with the functions that write, read and clear it.

| Binding | Key | Kind | Written by | Cleared by | In `_test` |
|---|---|---|---|---|---|
| `activeAnimations` | door | state | `animateDoorEdges`, `passThroughDoor` | `forgetDoor`, `cancelAllAnimations`, each transition's end | yes |
| `placedEdges` | door | state | `placeDoorPanel` | `deleteDoorEdgesOnly`, `resetAllAnimations` | yes |
| `doorPieceInfo`, `muralPieces`, `pieceGeometry` | door | state | `placeDoorPanel` | `deleteDoorEdgesOnly` | no |
| `roofs` | door | state | `syncRoof` | `removeRoof`, `showRoofs` for a destroyed graphic | yes |
| `doorImages` | door | state | `drawDoorPieces` | `removeDoorImages` | yes |
| `forcedGraphic` | door | state | `passThroughDoor` | `forgetDoor`, the push's end | no |
| `peekLooks` | door | state | `updatePeek` | `updatePeek`, `canvasReady`, a change of `ds` | yes |
| `revealTagById` | edge | state | `layEdge` | never | yes |
| `pieceBoundsById` | edge | state | `setPieceBand` | `registerPieceEdge`, for one id laid again without a band | no |
| `pieceDoorById` | edge | state | `layEdge` | `deleteDoorEdgesOnly` | yes |
| `seeThroughSeen` | door | cache | `seeThroughChanged` | `canvasTearDown` | yes |
| `seenDoorState` | door | cache | `noteDoorStates`, `createWall`, `updateWall` | `canvasReady`, `deleteWall` | yes |
| `proximityNear` | door | cache | `checkProximityDoors` | `canvasReady`, a door that is no proximity door | no |
| `lastReach`, `lastEdgeFrame` | door | cache | `movingDoorRefresh`, `edgesDue` | `forgetFrameTimes` | no |
| `iconAnswers` | door | cache | `doorControlVisible` | six hooks, a token that moved | yes |
| `revealLimitCache` | door and coords | cache | `revealLimits` | four hooks | no |
| `fragmentWallCache` | door, coords and reach | cache | `fragmentWalls` | four hooks | no |
| `shutPushLogged` | wall | module | `debugShutPush` | never | no |
| `iconTokenAt` | token | module | the `refreshToken` listener | `canvasReady` | no |
| `edgesChangedQueue` (`Set`) | | module | `edgesChanged` | its own microtask | no |
| `copiedDoor`, `shownCheckFrame`, `imageCheckFrame`, `busyFilter`, `lastLightFrame`, `lastSoundFrame`, `proximityElapsed` (`let`) | | module | one function each | | no |

The step's prompt listed `shutPushLogged` and `iconTokenAt` as keyed by door. The census found `shutPushLogged` keyed by any wall the shut-wall push reports on, and `iconTokenAt` keyed by token. Both stay in `slow-doors.js`.

### Record

| Field | Holds | Replaces |
|---|---|---|
| `id`, `doc` | The wall's id and the document last asked for with | |
| `motion` | The running transition: `{ targetState, openness, duration, slam, graphic, cancel, reapply }`, or `null` | `activeAnimations`, `forcedGraphic` |
| `edges` | The ids of the edges laid, in order | `placedEdges` |
| `pieces` | `{ info, laid, drawn }` from the last panel, or `null` with no panel | `doorPieceInfo`, `pieceGeometry`, `muralPieces` |
| `images` | The PIXI pieces | `doorImages` |
| `roof` | The roof graphic | `roofs` |
| `peek` | The look through a Perceptive gap | `peekLooks` |
| `caches.seenState`, `seeThrough` | The `ds` and the see-through answer last seen | `seenDoorState`, `seeThroughSeen` |
| `caches.near`, `nearCheck` | Whether tokens were near, and at which check | `proximityNear` |
| `caches.reach`, `edgeFrame` | The boxes and the time of the last moving frame | `lastReach`, `lastEdgeFrame` |
| `caches.icon` | The icon retest's last answer | `iconAnswers` |
| `caches.revealLimits`, `roomWalls` | `{ key, value }` each | `revealLimitCache`, `fragmentWallCache` |

The registry holds the records and one index from edge id to `{ door, tag, band, piece }`, which replaces `revealTagById`, `pieceBoundsById` and `pieceDoorById`. It exposes `get(id)`, `ensure(doc)`, `edge(id)`, `edgeCount`, `motions`, iteration over the records, `dispose(id)` and `disposeAll()`.

`dispose(id)` works in this order:

1. It cancels the motion with the reason `"cancelled"`, while the record is still held, and clears it.
2. It removes each edge in the order laid: out of every edge collection, out of Wall Profile's registry, out of the index. The piece report goes with them.
3. It removes the images.
4. It removes the roof.
5. It drops the record, and with it the peek and the caches.

Steps 2 to 4 are `strip()`, and step 2 alone is `clearPanel()`.

### Stale-state fixes

| Defect | Old answer | New answer |
|---|---|---|
| `api.doorPieces` after `api.resetAllAnimations`, for a Swing door reset 400 ms into opening | `{ live: true, state: "moving", open: 0.32 }` | `{ live: false, state: "open", open: 1 }` |
| The sweep wrapper after an Ascend door has opened and shut, with no edge of it left | It walks the sweep's edges: one walk, with 6 entries left in `revealTagById` | It returns at once: no walk |

`test/unit/doors/stale-state.test.js` holds both tests. Each failed on the old code before its fix.

### Decisions

| Decision | Reason |
|---|---|
| The record gains `peek` | A peek is a door's state with its own life: it eases in and out and ends when the door opens. It is no cache. |
| `edges` lists ids, and the registry keeps the index by edge id | Foundry's sweep works on copies of edges, so the sweep wrappers know an id and nothing else. One index answers the reveal tag, the band and the Murals mark, and `clearPanel` empties it, so the sweep's early exit tests `edgeCount`. |
| `pieces` is `{ info, laid, drawn }` or `null` | The three maps were written and cleared together. `null` states "no panel", which `placedEdges.has` stated before. |
| `motion` holds `duration`, `slam` and `graphic` | Item 7 needs the transition's settings on the record, and the forced image mode lived exactly as long as the push that set it. |
| `api.activeAnimations` is `doors.motions`, a read-only view with a Map's read methods | The architecture's target names a read-only view. It has no `set`, `delete` or `clear` and is no instance of `Map`; a caller that wrote to the old Map would have left a transition running with no owner. |
| Three depths of cleanup: `clearPanel`, `strip`, `dispose` | `deleteDoorEdges` and `resetAllAnimations` strip. A dispose there would drop the caches: a shut door that is then locked would replay its closing, a proximity door would miss its next change, and a glass change would go unseen. `forgetDoor` and the scene listeners dispose. |
| `disposeAll()` on `canvasTearDown` and on `canvasReady` | One listener replaces the two `canvasTearDown` listeners. The `canvasReady` call makes every scene start with no record, so the per-cache `canvasReady` clears are deleted. It is registered first in the file, before the listeners that fill records. |
| Wall Profile hears `unregisterEdge` when a scene is torn down | The step prescribes it. The old code never unregistered the edges of a scene that was left; the new scene's rest panels register as before. |
| `resetAllAnimations` removes roofs | A roof belongs to the panel it covers. The old reset removed the panel and left the roof drawn. |
| The registry takes `{ edge, images, roof }` releasers | `host/doors.js` imports nothing. The PIXI code for images and roofs has no host file until step 8. |
| `scripts/host/edges.js` is created in this step | The registry's edge releaser and the panel both need the edge helpers, and a `host/` file must not import the entry file. Twelve functions and the id prefix moved as they were. `tools/dependency-rules.mjs` now follows an import from `scripts/` to a file still at the root. |
| `placeDoorPanel(door, EdgeClass, shape, sense)` lays edges and writes `edges` and `pieces` | The panel takes the record. `placeShape` in `slow-doors.js` then syncs the roof, fills `pieces.drawn` from Wall Murals' mapping and draws the images, which are host code of later steps. |
| `layEdge(lay, edge, profile, band)` and `registerPieceEdge(lay, edge, profile, band)` | The caller builds the Edge and sets its reveal and ring marks, so id, segment, sense and tag left the list. `setPieceBand` is deleted; tests give a hand-made edge its band through `giveBand` in `test/support/heights.js`. |
| `roleSenses(rule, from, shape)` reads `shape.doorLight` and `shape.ownLights` | The two fields replace the strings `"copy"` and `"own"`. |
| `framedShape` returns a new shape with a new piece list | It no longer splices into the list a type returned. The copy costs nothing the bench can see. |
| `settingsOf` defaults to `animationOf(doorDoc)` | `roof`, `touch` and `lightBlockers` now receive `strength`, `direction`, `isDoubleDoor` and `duration`, and the running transition's `duration` and `slam` while the door moves. None of the three reads them today, so no output changed. |
| `revealLimits` and `roomWalls` keep one entry each per door | The old maps grew by one entry per door, coordinates and reach until a wall changed. A door has one set of coordinates at a time. |
| `proximityCheck` counts the checks | The first fold forgot `near` for every wall that is no proximity door, which cost the proximity row 19% on a scene of 3,000 walls. A door now uses its `near` only from the check before, so plain walls cost nothing, and the row is faster than before the step. A test covers a door that stops and starts being a proximity door. |
| `linkEdgeCrossings` and `nearEdges` keep their box tests written out | A shared helper raised the file's score and cost a moving Sci-fi door with heights 19% of its frame. The loops are as they were, and a comment says so. |
| `edgesDue` answers `true` for a door with no record | Nothing is throttled for a door that has laid nothing. |
| `mirrorPieces`, `fragmentCount` and `irisBladeCount` are no longer exported | Each is used only in its own file. |

### Disagreements found, each kept as it was

- **Wall ids repeat across copied scenes.** The old maps were keyed by wall id alone, and so is the registry. `ensure(doc)` rebinds the record to the document it is asked for with, and `updateWall` and `createWall` fire for walls of scenes that are not viewed.
- **A deleted wall's record.** `deleteWall` on the viewed scene disposes of the record. A wall that stops being a door keeps its record until the scene is torn down.

### C2 audit of the step

Fixed before recording: `layEdge` at seven arguments and `registerPieceEdge` at five; the `"copy"` and `"own"` strings; `framedShape` splicing into a type's list; the three unused exports; an orphaned comment above the registry.

- **Sequential Coupling** `[cross-cutting]`: the `canvasReady` call of `disposeAll()` must be registered before the listeners that fill records. Step 10's hook table states the order.
- **Sequential Coupling** `[local]`: `placeShape` fills `pieces.drawn` after the panel has written `pieces`.
- **Data Class** `[cross-cutting]`: `caches` holds nine unrelated fields, each owned by one feature. Step 10 gives each feature its own slot.
- **Action At A Distance** `[cross-cutting]`: `ensure(doc)` rebinds a record to a wall of another scene with the same id.
- **Broken Invariants** `[local]`: `Door.edges` is a public array beside the index. `addEdge` and `clearPanel` keep them in step; four test files assign the array to stand for edges they never built.
- **Long Parameter List** `[local]`: `makeLeafEdge` takes six arguments, moved as it was.
- **Middle Man** `[local]`: `removeDoorImages(id)`, `removeRoof(id)` and `forgetFrameTimes(id)` look a record up and act on it. Steps 7 and 8 hand their callers the record.
- **Hidden Dependencies** `[local]`: `settingsOf` looks the record up when its caller passes no settings.

### Units of the step

The step landed as one commit, `071e3bc`. It was built in these units:

1. `scripts/host/edges.js`, with the resolver fix in `tools/dependency-rules.mjs`.
2. `scripts/host/doors.js` and its unit tests.
3. `placedEdges`, `pieceGeometry`, `muralPieces` and `doorPieceInfo` as the record's `edges` and `pieces`, with the `api.doorPieces` fix.
4. The three edge tables as the registry's index, with the sweep fix.
5. Images and roof.
6. Motion.
7. Caches and peek.
8. `dispose` as the one cleanup.
9. `scripts/host/panel.js`.
10. Settings for `roof`, `touch` and `lightBlockers`, and the C2 leftovers.
11. Documents.

### Bench

The old tree (`git archive HEAD`) and the new ran in turn, five times each, at the end. Before the first change the unchanged tree ran five times. Median in operations a second, with the range of the five runs.

| Case | Start | Old tree, end | Step 6 |
|---|---|---|---|
| Every flag of one door, uncached | 7,282,145 | 6,995,259 | 6,947,257 |
| Proximity check | 25,863 | 24,794 (23,989 to 25,244) | 32,149 (31,605 to 34,457) |
| Keep images current | 141,566 | 130,032 (126,083 to 133,850) | 128,555 (123,548 to 133,888) |
| Fade overhead doors | 203,841 | 194,958 (188,925 to 199,787) | 189,568 (183,980 to 194,445) |
| Moving door, scifi | 5,325 (5,147 to 5,901) | 5,747 (5,117 to 6,024) | 5,459 (5,109 to 5,761) |
| Moving door, scifi, a light nearby | 11,239 (10,520 to 11,950) | 11,088 (9,535 to 14,060) | 9,660 (8,031 to 12,922) |
| Moving door, swing | 45,803 (40,760 to 48,782) | 41,769 (38,208 to 46,323) | 44,917 (38,772 to 46,157) |
| Moving door, curtains | 18,341 (17,369 to 18,884) | 18,401 (17,156 to 19,262) | 18,099 (17,144 to 19,554) |
| Penumbra reading heights, high, plain | 3,561 | 3,326 (2,995 to 3,374) | 3,362 (3,207 to 3,705) |
| Penumbra reading heights, medium, plain | 9,024 | 8,365 (7,196 to 8,683) | 8,676 (8,214 to 9,200) |
| Penumbra reading heights, low, plain | 40,655 | 43,159 (38,803 to 46,948) | 41,979 (38,886 to 48,547) |

Swing rose 7.5%. Curtains fell 1.6% and scifi 5.0%, each inside the range of the old tree's runs. Scifi with a light nearby fell 12.9%, within a spread of 41% in the old tree's runs; the nine Penumbra rows, which move the same door beside a light, range from 2.7% down to 8.9% up. No moving-door row fell by more than the spread of its runs. The proximity check rose 30%, and fading overhead doors fell 2.8%, where `anyRoof()` walks 150 records in place of one `size` read.

A first run of the finished step showed two falls beyond the spread, and both were fixed before this table. The Penumbra rows fell by up to 20% because `linkEdgeCrossings` and `nearEdges` had been given a shared box test; a CPU profile named the two functions, and they are written as they were. The proximity check fell 19% because it looked up a record for each of 3,000 plain walls; `proximityCheck` removed the lookup.

## After step 7

Recorded 2026-12-21 with one movement runner in `scripts/features/transition.js`. A door of every type moves, blocks and reports as before: 58 traces of the three drivers, recorded from the code before the step, pass unchanged, as do the 238 edge snapshots and the 126 shape snapshots. No file scores lower than its baseline.

| File | Lines | Code Health | Before |
|---|---|---|---|
| `slow-doors.js` | 3,423 | 1.28 | 3,550 lines, 1.28 |
| `scripts/features/transition.js` | 171 | 10.00 | new |
| `scripts/host/panel.js` | 89 | 9.15 | 9.15 |
| `scripts/host/doors.js`, `edges.js` | 120, 137 | 10.00, 7.78 | untouched |
| `wall-config.js` | 1,270 | 2.72 | untouched |

| Measure | After step 6 | After step 7 |
|---|---|---|
| Functions that add a ticker callback for a movement | 3: `animateDoorEdges`, `passThroughDoor`, `updatePeek` | 1: `onTicks` in the runner |
| Arguments of `animateDoorEdges` | 6 positional and an options object | `(doorDoc, targetState, { userId, loop })` |
| Lookups of the record in one moving frame | 5 to 9, by type | at most 1, for all 13 types and 4 pushes (`frame-lookups.test.js`) |
| Functions that look a record up by id and act on it | `removeDoorImages`, `removeRoof`, `forgetFrameTimes` | 0: the first takes the record, the other two are deleted |
| Names in the `_test` export of `slow-doors.js` | 63 | 62: `forgetFrameTimes` left, and `settingsOf` became `settingsNow` |
| Rule 7 sites | `slow-doors.js` 2 | `slow-doors.js` 1: the `"blast"` event name is written once, in `onFrame` |
| Unit tests | 1,972 | 2,076: 58 traces, 29 of the runner, 17 of the frame's lookups |

### Census before the change

An AST script (acorn and eslint-scope) read the three drivers at `69bfb78`: each closure variable, each ticker added and removed, and each call that touches the real edge, the busy icon, perception, an event or the record.

| | `animateDoorEdges` | `passThroughDoor` | `updatePeek` | |
|---|---|---|---|---|
| Ticker | `HIGH` | `HIGH` | default priority | accident |
| Scene-gone test | `canvas.ready` and the wall still in its scene | the same | the same, and the look still the door's | shared |
| First frame | at once, in the call | on the tick its token arrives, or after 3 s | on the next tick | intent |
| Clock | starts after the first frame | starts before it | none: eases by the frame's length | accident; intent |
| Quality throttle, unseen skip | `edgesDue`, `doorUnseen` | the same | neither: it lays no edge | shared |
| A frame skipped unseen | openness advances, and the next seen frame lays edges | openness stays, and the next seen frame waits its turn | | accident |
| Frame | lay edges or draw the picture | the same | draw the rest picture | shared |
| A frame that throws | caught: the movement ends and the door is restored | uncaught | uncaught | accident |
| `restrictVisibility` each frame | when `refreshOptions.tickRestrictVisibility` is on | never | never | accident; the switch is off |
| Real edge | held open when closing; handed back on the last frame | held open; handed back if the door is shut | untouched | intent |
| Busy icon | set each frame, cleared at the end | the same | untouched | shared |
| Events | `blast` in a frame; `opened` or `closed` after the end | `passThrough` before the first frame | none | intent |
| End | in a microtask after the last tick | inside the last tick | inside the last tick | accident |
| Reasons | `complete`, `ended`, `superseded`, `cancelled` | the same four | ends when the look is replaced | shared |
| `reapply` | lays the frame last drawn | lays the shut position | none | accident |
| Record | `door.motion` | `door.motion`, with `graphic` for a Foundry-type door | `door.peek` | intent |

The trace test showed that three of the accidents are observable: the end in a microtask or inside the tick decides whether `slowDoors.edgesChanged` fires once or twice around the last frame and on which side of `closed`; the openness a push reports after a skipped frame; and the openness a push reports after `api.reapplyEdges`. Each is kept. See the disagreements below.

### Trace test

`test/unit/doors/driver-trace.test.js` plays each driver beat by beat through the `updateWall` and `moveToken` hooks and the API, and snapshots one line per beat: the openness, the motion on the record, the busy state, the real edge's senses, the count of edges and a hash of the picture, then in order every event, macro, change of the real edge, edge removed and laid with its Wall Profile registration, perception refresh with its flags, and `slowDoors.edgesChanged`. The 58 traces cover an open and a close of each of the 13 types, an interruption both ways, a reset mid-move, an unseen door, each quality level, a many-edge door, a Blast door, a slam, a push through, a revolving turn, the closing echo, a rattle, and a peek easing in and out. They were recorded from the old code and never re-recorded.

### Runner contract

`movementRunner(host)` answers `{ run }`, and `run(door, spec)` answers the motion.

| Part | As built | Change from the settled target, with its reason |
|---|---|---|
| `spec.motion(elapsedMs, frameMs)` | Returns `{ openness, done, shapeArgs? }` | `frameMs` is added: the peek eases by the frame's length toward a target that can flip. |
| `spec.targetState`, `duration`, `slam` | Copied to `door.motion` | A type's shape and `api.activeAnimations` read them from the record. |
| `spec.holds` | The real edge is held open from the first frame | Opening, the real edge stops blocking as `ds` flips, so only a close and a push hold it. |
| `spec.returns` | The door's state stays as it was; it ends inside its last tick and goes back to rest | A push ends where it began. The flag also carries the three kept disagreements. |
| `spec.waitFor(waitedMs)` | The first frame waits for a tick on which it answers true | A push starts when its token arrives. |
| `spec.picture`, `spec.alive()` | The movement draws the door at rest and lays nothing | The peek puts no motion on the record, lays no edge and refreshes no perception. |
| `onStart(door)` | Called before the hold and the first frame | `passThrough` fires there, and a Foundry-type door's motion gets its `graphic`. |
| `onFrame(openness)` | Called after the frame's edges are laid and before its perception refresh, on a skipped frame too | `blast` fired at that point of the old frame. |
| `onEnd(reason)` | `complete`, `ended`, `superseded`, `cancelled` | `ended` covers a door that left the canvas and a frame that threw. |
| `door.motion` | `{ targetState, duration, slam, coords, openness, cancel(reason), reapply() }`, and `graphic` on a push | `openness` is a getter over the last frame. `coords` are the door's as the movement started. |
| `host` | Twelve functions, each taking the record: `shape`, `lay`, `draw`, `drawRest`, `unseen`, `edgesDue`, `holdOpen`, `busy`, `refresh`, `refreshMoving`, `shut`, `backToRest` | A feature may not import the entry file. Step 8 gives each a service. |

The settled target said the runner reads the door's settings each frame. `host.shape` does it: `movingShape` in `slow-doors.js` reads `doorAnimation` and `doorBarLayout` on every frame and takes the timing from the motion.

### Drivers after the step

| Driver | Now |
|---|---|
| `animateDoorEdges(doorDoc, targetState, { userId, loop })` | Reads the door's animation settings, keeps the Blast snap-shut and the not-in-view exits, cancels the interrupted motion before it reads the slam, and calls `run` with an eased motion, `holds` when closing, `onFrame` for `blast` and `onEnd` for `opened` or `closed` and the closing echo. No longer `async`; nothing awaited it. |
| `passThroughDoor(...)`, arguments unchanged | Calls `run` with `holds`, `returns`, `waitFor` (its token arrived, or 3 s), `onStart` for `passThrough` and the forced picture, and a motion of `passSwing` or `revolveTurn`. The echo and the rattle are the same call with `settle`. |
| `updatePeek(doorDoc, { instant })` | Decides the look as before and calls `run` with `picture`, `alive` (the look is still the door's) and a motion that steps the look by `frameMs / PEEK_MS`. |

`endMotion` and `liveLeafConfig` are deleted. `movingShape`, `shutPanel`, `backToRest` and `movingRefresh` are the host functions the drivers' closures became.

### Decisions

| Decision | Reason |
|---|---|
| The runner takes its host functions as an argument | `features/` may not import the entry file, and the functions have no service until step 8. The runner's own tests hand it a fake host, a stub ticker and a clock. |
| The three kept differences sit behind `spec.returns` | Each is observable in a trace, and a snapshot that needs re-recording is a reason to stop and ask. One flag names the kind of movement that has them. |
| The peek runs through `run` with `picture` | One function owns every ticker callback. The picture path shares the tick, the scene-gone test and the reasons, and nothing else. |
| The peek ticks at `HIGH` | One priority for every movement. The peek draws a picture and lays no edge, so no trace changed. |
| The clock starts after the first frame for a push too | The first frame lays every edge and runs the full refresh; its cost no longer shortens the swing. The traces step a manual clock and did not change. |
| The motion is on the record before the first frame | A type's shape reads `door.motion` through `animationOf` on the first frame as on every other. |
| A frame that throws ends a push and restores its door | The old push left its ticker running after a throw. A failed hold of the real edge is caught for both kinds. |
| `restrictVisibility` runs on a push's frames when `tickRestrictVisibility` is on | One frame path. The switch is off, so nothing changes until step 1's open item settles it. |
| `animateDoorEdges` cancels the interrupted motion itself, before `run` | `slamsShut` reads the picture mode, and a pushed door's motion forces that mode until it is cancelled. |
| `animateDoorEdges` reads `doorAnimation` itself | The six positional arguments were what its one caller read from `doorAnimation`. Tests that passed other values now set them on the door. |
| `placeShape(door, shape, sense)` reads the Edge class from the wall's own edge | Every caller passed the class of the same edge. |
| `placeShape` sets `shape.drawn` before the panel, and `placeDoorPanel` writes it into `pieces` | `pieces` is written once, whole. |
| `settingsOf` has no default for `leafConfig`; `settingsNow(doc, coords)` reads `animationOf` | The frame path hands its settings down: `doorFrame`, `doorLights` and `doorLightBlockers` take `leafConfig`. The rest callers (`heldCeilings`, the touch shell, `api.doorLightBlockers`) say that they read the record. |
| `doorGraphicMode(doorDoc, forced)` | The caller with the record passes the motion's forced mode. |
| `edgesDue(door, now)`, `movingDoorRefresh(door)`, `syncRoof(door, roof)`, `drawShapeImages(door, images)`, `drawDoorPieces(door, pieces, options)`, `removeDoorImages(door)` | The frame has the record. `drawRestImages(doorDoc)` and `placeRestPanel(doorDoc)` stay the entry points that look it up once. |
| `forgetFrameTimes` and `removeRoof` are deleted | The first had no caller left but a test; `syncRoof` drops the roof itself. |

### Disagreements found, each kept as it was

- **The end of a movement.** A clicked movement ends in a microtask after its last tick; a push ends inside it. `slowDoors.edgesChanged` therefore fires twice around a clicked door's last frame, before `closed`, and once for a push.
- **A push skipped unseen.** Its reported openness stays at the last frame drawn, and its next seen frame waits its turn for edges. A clicked movement advances its openness and lays edges on its next seen frame.
- **`reapply` on a push.** It lays the shut position and reports openness 0 until the next frame. A clicked movement lays the frame it last drew.

Unifying any of the three changes a trace snapshot, so each waits for a decision.

### C2 audit of the step

Fixed before recording: the frame function of the runner at complexity 13, split into `skip`, `paint` and `frame`; the two complex conditionals of the tick; the three lookups by id; the hidden lookup in `settingsOf`; `placeShape` writing `pieces.drawn` after the panel.

- **Flag Arguments** `[cross-cutting]`: `spec.returns` selects the end inside the tick, the skip that leaves openness alone and the `reapply` that lays the shut position. It stands until the three disagreements are settled.
- **Flag Arguments** `[local]`: `spec.picture` selects `easePicture`, which shares the tick and the reasons with `move` and nothing else.
- **Interface Segregation** `[cross-cutting]`: the runner's `host` has twelve functions. Step 8 moves each to a service the runner imports.
- **Temporary Field** `[local]`: `door.motion.graphic` is set by the push's `onStart` and read by `doorGraphicMode`.
- **Long Method** `[local]`: `animateDoorEdges` is 110 lines with two early exits that end a movement without the runner: the Blast snap-shut and the door out of view.
- **Once And Only Once** `[local]`: `animateDoorEdges` cancels the interrupted motion and `run` cancels again; the first call is needed before the slam is read.
- **Mutable Global State** `[cross-cutting]`: the frame clocks of `movingDoorRefresh` stay module `let`s until `host/perception.js`.
- **Lava Flow** `[local]`: `slow-doors.js` imports `isSyntheticEdgeId` and never uses it; so it did before the step.

### Bench

The old tree (`git archive HEAD`) and the new ran in turn, five times each, at the end. Before the first change the unchanged tree ran five times. Median in operations a second, with the range of the five runs.

| Case | Start | Old tree, end | Step 7 |
|---|---|---|---|
| Every flag of one door, uncached | 7,590,929 | 7,222,814 (6,010,488 to 7,368,311) | 7,231,479 (7,158,691 to 7,472,261) |
| Proximity check | 36,698 | 35,510 (34,370 to 35,769) | 35,008 (34,455 to 36,431) |
| Keep images current | 147,837 | 139,103 (114,923 to 142,422) | 139,838 (135,402 to 141,058) |
| Fade overhead doors | 209,653 | 198,220 (191,717 to 205,798) | 203,308 (197,122 to 209,868) |
| Moving door, scifi | 5,956 (5,902 to 6,646) | 6,226 (5,494 to 6,270) | 5,248 (3,867 to 6,534) |
| Moving door, scifi, a light nearby | 12,404 (10,474 to 12,946) | 11,214 (9,876 to 12,375) | 11,683 (8,003 to 11,841) |
| Moving door, swing | 46,287 (44,578 to 48,890) | 45,704 (43,372 to 46,331) | 47,299 (45,914 to 48,734) |
| Moving door, curtains | 19,583 (18,525 to 20,389) | 19,809 (18,912 to 20,741) | 19,148 (18,502 to 20,186) |
| Penumbra reading heights, high, plain | 3,856 | 3,919 (3,502 to 4,055) | 3,622 (3,468 to 3,696) |
| Penumbra reading heights, medium, plain | 9,634 | 9,244 (7,528 to 9,602) | 8,896 (7,702 to 9,310) |
| Penumbra reading heights, low, plain | 50,089 | 44,042 (42,920 to 47,622) | 47,346 (45,877 to 48,837) |

Swing rose 3.5% and scifi with a light nearby 4.2%; curtains fell 3.3%, inside the 9% range of the old tree's runs. The nine Penumbra rows range from 7.6% down to 12.1% up, each inside its range.

Scifi fell 15.7% in this table, against a 12% range in the old tree's runs, with the new tree's five runs spread from 3,867 to 6,534. The moving-door file then ran eight more times on each tree in turn:

| Case | Old tree, median of eight | Step 7, median of eight |
|---|---|---|
| Moving door, scifi | 6,289 (5,561 to 6,642) | 6,278 (5,049 to 6,565) |
| Moving door, scifi, a light nearby | 12,675 (10,662 to 15,191) | 13,305 (9,855 to 15,033) |
| Moving door, swing | 46,524 (33,196 to 47,756) | 48,040 (45,656 to 49,736) |
| Moving door, curtains | 20,325 (18,115 to 20,772) | 20,325 (19,688 to 20,754) |

The fall did not repeat, so no CPU profile was taken. A first end-of-step run, made while other work used the machine, is discarded: the old tree's own runs of one row ranged over 119% of their median.

## After step 8

Recorded 2026-12-21 with the host code of `slow-doors.js` in twelve services under `scripts/host/`. A door of every type moves, blocks and reports as before: the 58 traces, the 238 edge snapshots and the 126 shape snapshots pass unchanged, and none was re-recorded. No file scores lower than its baseline.

| File | Lines | Code Health | Before |
|---|---|---|---|
| `slow-doors.js` | 2,204 | 1.56 | 3,423 lines, 1.28 |
| `scripts/host/settings.js` | 96 | 10.00 | new |
| `scripts/host/wrap.js` | 12 | 10.00 | new; `compat/lib-wrapper.js` scored 9.68 |
| `scripts/host/heights.js` | 147 | 9.04 | new; `compat/wall-profile.js` scored 10.00 at 27 lines |
| `scripts/host/murals.js` | 72 | 9.38 | new; `compat/wall-murals.js` scored 9.38 |
| `scripts/host/roofs.js` | 137 | 7.62 | new |
| `scripts/host/images.js` | 254 | 5.74 | new |
| `scripts/host/perception.js` | 152 | 8.17 | new |
| `scripts/host/sweep.js` | 262 | 5.80 | new |
| `scripts/host/edges.js` | 201 | 7.78 | 137 lines, 7.78 |
| `scripts/host/doors.js` | 130 | 10.00 | 10.00 |
| `scripts/host/panel.js` | 89 | 9.15 | 9.15 |
| `scripts/host/flags.js` | 153 | 9.38 | 9.38 |
| `scripts/features/transition.js` | 176 | 10.00 | 10.00 |
| `wall-config.js` | 1,270 | 2.72 | 2.72 |

`host/images.js` loses its points to `drawDoorPieces` (complexity 40, 81 lines) and `fadeDoorImages` (31), both moved as they were. `host/sweep.js` loses its to `dropMuralSightPieces` (26), the wrapper's loop (24, most of it optional chains), `fitReveal` (18), `revealEdgeInclusion` (16), `moveFeet` (16) and `seeUnderShutWall` (15). The complexity-82 function is gone. `host/edges.js` fell to 7.55 when `setRealEdgeSense` (complexity 11) arrived; its loop over the collections became `senseInCollections`, and the file is back at 7.78.

| Measure | After step 7 | After step 8 |
|---|---|---|
| Lines of `slow-doors.js` | 3,423 | 2,204 |
| Top-level functions of `slow-doors.js` | 164 | 98 |
| Files under `compat/` | 6 | 1: `perceptive.js`, until step 10 |
| Files under `scripts/host/` | 4 | 12 |
| Host functions the runner is handed | 12 | 8: `shape`, `lay`, `draw`, `drawRest`, `unseen`, `busy`, `shut`, `backToRest` |
| Names in the `_test` export of `slow-doors.js` | 62 | 38 |
| Breach list | `rawFlags` 16 in `wall-config.js`, `typeKeys` 1 in `slow-doors.js`, with five root files under `PLANNED` | the same two entries, with `wall-config.js`, `panel.js` and `compat/perceptive.js` under `PLANNED` |
| Unit tests | 2,076 | 2,075: the three adapter comparisons left, a `module.json` test and a Penumbra reader test arrived |

### Census before the step

An AST script read `slow-doors.js` at `3fb99f6`: 232 top-level units, of them 164 functions, 1 class, 31 constants, 8 `let`s and 27 statements. About 80 units belonged to a service of Part 3. About 150 belonged to none: names, copy and paste, the API, events and macros, proximity, pass-through, ceilings, the peek, the icon retest, the rest panels and the assembly of a shape. Each is bound to a type or a feature and waits for step 10 or 11.

The call graph would have made three cycles, and three functions needed the type registry, which `host/` may not import:

| Finding | Settled as |
|---|---|
| `pieceBand` in `host/heights.js` reads the record's index: heights → doors → edges → heights | `pieceBand` lives in `host/sweep.js`, its only caller besides tests |
| `fadeOverheadDoors` calls `anyRoof` and `showRoofs`; `syncRoof` calls `doorMeshesOf`: images ↔ roofs | `host/roofs.js` imports `host/images.js`, and the ticker function that calls both stays in the entry file |
| `host/doors.js` needs the releasers of images and roofs, which read records | `host/images.js` and `host/roofs.js` import no registry: `showRoofs(doors, tokens)`, `anyRoof(doors)` and `fadeDoorImages(doors, viewers)` take it |
| `doorFrame` asks the type for its roof | `doorFrame(doorDoc, coords, roofOf)` takes the question; `typeFrame` in the entry file passes the type's `roof` |
| `doorImageSet` asks `doorGraphicMode`, which asks the type | `drawShapeImages(door, images, mode)` and `drawDoorPieces(door, pieces, mode, options)` take the mode; `drawImages` in the entry file reads it |
| `dropMuralSightPieces` asks whether the type's pieces are ones Murals can draw | `identifyEdgesWith(muralDraws)` builds the wrapper around that question |

### Services

| Service | Holds |
|---|---|
| `host/settings.js` | `MODULE_ID`, `debugEnabled`, `log`, `isGloballyDisabled`, `appliesWallChanges`, `quality`, `pieceDetail`, `registerSettings(worldChanged)` |
| `host/wrap.js` | `wrap(target, fn, type, options)` |
| `host/heights.js` | The eleven calls of Wall Profile's API, `eyeOf`, `floorAt`, `tokenHeight`, `readsHeightBounds`, `registerHeightsProvider`, `managesDoc`, `managesWall`, `gridDistance`, `doorBand`, `doorElevations`, `doorHeightUnits`, `doorFrame`, `doorLintels`, `wallBelowDoor`, `tokenSpan`, `doorwayGap` |
| `host/murals.js` | `muralsActive`, `hasMural`, `touchesMural`, `tintsLight`, `doorSightCover`, `drawsDoorSight`, `glassParts`, `onMuralChange` |
| `host/edges.js` | Gained `senseOf`, `isGlassDoor`, `openSense`, `heldOpenSense`, `doorInView`, `setRealEdgeSense`, `edgesGone`, `edgeClassOf` |
| `host/roofs.js` | `syncRoof`, `dropRoof`, `anyRoof`, `showRoofs`; private `syncRoofImage`, `placeRoofImage` |
| `host/images.js` | `doorMeshesOf`, `removeDoorImages`, `dropImages`, `drawShapeImages`, `drawDoorPieces`, `fadeDoorImages`; private `sortLike`, `createDoorImages`, `doorImageSet`, `fadeOf`, `doorImageShown` |
| `host/doors.js` | Gained the instance `doors`, built with the releasers of edges, images and roofs |
| `host/flags.js` | Gained `isDestroyedDoor` |
| `host/perception.js` | `refreshOptions`, `refreshPerception`, `movingDoorRefresh`, `movingRefresh`, `edgesDue`, `lightSourcesNow`, `sourcesReach`; private `placedBox`, `soundSourcesNow` and the two frame clocks |
| `host/sweep.js` | `identifyEdgesWith`, `revealEdgeInclusion`, `pieceBand`; private `dropMuralSightPieces`, `seeUnderShutWall`, `seePastLintel`, `seeUnderPiece`, `pushUnder`, `fitReveal`, `readEye`, `pushEdge`, `passesThreshold`, `edgeWallDoc`, `moveFeet`, `debugShutPush` |

The imports among the twelve make no cycle: `flags` and `murals` import no service; `settings` imports `flags`; `heights` imports `flags` and `settings`; `edges` imports `flags`, `heights`, `murals` and `settings`; `images` imports `edges`, `flags` and `settings`; `roofs` imports `flags`, `heights`, `images` and `settings`; `perception` imports `edges` and `settings`; `panel` imports `edges` and `heights`; `wrap` imports `settings`; `doors` imports `edges`, `images` and `roofs`; `sweep` imports `doors`, `edges`, `heights`, `murals`, `panel` and `settings`.

### Sweep rules

`identifyEdgesWith` applies the rules in the order the old wrapper did: mural pieces over the whole set, then for each edge the shut door wall, the lintel or the piece, and the reveal. The sweep's eye and ground are still read once, by the first edge that asks, with the same calls to Wall Profile.

| Rule | Function |
|---|---|
| Mural pieces | `dropMuralSightPieces` |
| Shut door walls | `seeUnderShutWall` |
| Lintels | `seePastLintel` |
| See-under | `seeUnderPiece`, with `pushUnder` shared by the lintel |
| Reveal stretch | `fitReveal` |

### Decisions

| Decision | Reason |
|---|---|
| `wrap` reports a failed registration with `console.error` and the rest still register | Part 3 asks for a helper that reports a missing target. Before the step three registrations threw inside the `init` hook, which stopped every later statement of that hook, and two logged only with the debug setting on. Foundry 14 has all five targets. |
| `registerSettings(worldChanged)` takes the entry file's reaction to the global switch | The reaction resets movements and restores panels, which live above `host/`. |
| `liveWallConfig` and `compactWallConfig` stay registered in `wall-config.js` | Moving them changes the wall window's file. Step 9 moves both. |
| `MODULE_ID` lives in `host/settings.js` | `edges.js` and `transition.js` each spelled it. `flags.js` keeps its own `SCOPE`, because `settings.js` imports `flags.js`. |
| `isGlassDoor` lives in `host/edges.js` beside `senseOf` | It decides an edge's sense. In `host/murals.js` it would have pulled the flag reader into the one file the tests replace whole. |
| The instance `doors` is built in `host/doors.js` | Step 4 of the prompt hands `Doors` its releasers from `images.js` and `roofs.js`. `host/sweep.js` needs the instance, and a host file may not import the entry file. |
| `fadeOverheadDoors` became `fadeDoorImages` in `host/images.js` and a five-line ticker function in the entry file | The old function called roofs from images. The viewing tokens are still read at most once a frame, and only when a roof or a fading piece needs them. |
| `Door.edges` is a getter over a private array | `addEdge` and `clearPanel` alone change the list, with the index. Five tests that assigned the list now use those two methods. |
| The frame clocks are private `let`s of `host/perception.js` | They throttle lights and sounds across every door, so they belong to the service and to no record. |
| Tests read the services through `host` of `test/support/slow-doors.js` | Each service loads after `installFoundry()`, because `host/flags.js` registers a hook at import. `loadSlowDoors()` imports the nine service files and fills `host`. 241 uses in 34 files moved off `_test`. |
| `test/unit/release.test.js` asserts every file of `scripts/host/` and `compat/perceptive.js` alone under `compat/` | The release ships both directories whole; the test now says so for each new file. |

### Left in `slow-doors.js`

98 functions in 2,204 lines.

| Section | Units | Step |
|---|---|---|
| Public API, the socket | `api`, `doorStateValue`, `SOCKET` | 10 |
| Door names | `doorNamePrefix`, `autoDoorName`, `isAutoDoorName`, `doorDisplayName` and one helper | 10 |
| Copy and paste | `copyDoorSettings`, `pasteDoorSettings`, `selectedDoors`, `findDoorByName`, `typeTexture`, `isOpen`, `doorAnimation` and five helpers | 10 |
| Mural glass, pieces of a door | `seeThroughChanged`, `onMuralGlassChanged`, `muralPiecesOf`, `doorPieces`, `doorPiecesOf`, `deleteDoorEdges`, `deleteDoorEdgesOnly`, `placeShape` | 10 |
| Door images | `applyDestroyedLook`, `doorGraphicMode`, `drawImages`, `wantsDoorImages`, `viewingTokens`, `fadeOverheadDoors`, `drawRestImages`, `syncRestImages`, `keepDoorImagesCurrent`, `forgetDoor` | 10 |
| Peek | `peekImages`, `peekSide`, `updatePeek`, with `compat/perceptive.js` | 10 |
| Door icon | `markDoorBusy`, `doorControlVisible`, `doorControlRetest`, `doorSeenIn3D`, `sightLineBlocked3D` and five helpers | 10 |
| Reset | `cancelAllAnimations`, `resetAllAnimations` | 10 |
| Panel shape | `revealLimits`, `fragmentWalls`, `doorPanelShape`, `doorLights`, `framedShape`, `SceneEnv`, `settingsNow`, `settingsOf`, `doorShapeBase`, `doorBarLayout`, `typeFrame`, `doorLightsWanted` | 10 |
| Ceilings | `ringFootprint`, `heldCeilings`, `ceilingStop`, `ceilingPath`, `onPreMoveToken`, `doorLightBlockers` and three helpers | 10 |
| Rest panels | `keepsClosedPanel`, `placeRestPanel`, `clearRestPanel`, `refreshRestPanel`, `restoreDoorPanels`, `reapplyEdges`, `doorUnseen` | 10 |
| Door transition | `movingShape`, `shutPanel`, `backToRest`, `animateDoorEdges`, `snapShutAnimate` | 10 |
| Events and macros | `doorTiming`, `resolveDoorMacro`, `runListedMacro`, `doorEvent` | 10, then 11 for the macro rules |
| Proximity | `proximityCheck`, `isProximityDoor`, `isProximityWriter`, `checkProximityDoors` | 10 |
| Pass-through | `passThroughShape`, `passThroughBase`, `movementPath`, `doorTouchSegments`, `firstDoorContact`, `rattleDoor`, `closeEcho`, `passThroughDoor`, `noteDoorStates`, `lockOnlyChange` and six helpers | 10 |

The 38 names of `_test`: `animateDoorEdges`, `api`, `applyDestroyedLook`, `autoDoorName`, `ceilingStop`, `checkProximityDoors`, `doorEvent`, `doorLightBlockers`, `doorPanelShape`, `doorPieces`, `doorShapeBase`, `doorTiming`, `doorTouchSegments`, `doorUnseen`, `drawRestImages`, `fadeOverheadDoors`, `findDoorByName`, `firstDoorContact`, `forgetDoor`, `heldCeilings`, `isAutoDoorName`, `keepDoorImagesCurrent`, `movementPath`, `movesUnconstrained`, `onMuralGlassChanged`, `onPreMoveToken`, `passThroughShape`, `peekImages`, `placeRestPanel`, `placeShape`, `refreshRestPanel`, `restoreDoorPanels`, `revealIdentifyEdges`, `ringFootprint`, `runListedMacro`, `settingsNow`, `syncRestImages`, `typeTexture`.

### C2 audit of the step

A second reader audited the whole step once, at its end, and found no critical finding. Fixed before recording: `wrap` kept a set of reported targets no second call could reach; `host/sweep.js` spelled the synthetic-id test twice beside `isSyntheticEdgeId`; three comments in `slow-doors.js` stood over code that had moved; `host/panel.js` imported a service above `core/`.

Step 7's open findings: the runner's `host` fell from twelve functions to eight, and the rest wait for step 10, when the features that own them exist; the frame clocks and `Door.edges` are settled as the table above says; the unused import `isSyntheticEdgeId` left the entry file with the wrapper.

- **Error Hiding** `[local]`: `wrap` catches the failure of a required wrapper, and no caller reads its answer. Without the `_testEdgeInclusion` wrapper the light and reveal edges enter Foundry's sweeps. The decision above stands until a required target can fail.
- **Dependency Inversion** `[cross-cutting]`: `Doors` takes its releasers by injection and `host/doors.js` builds the instance from three imports, so `images.js` and `roofs.js` take the registry as an argument while `sweep.js` imports it. Step 10's composition root settles one route.
- **Once And Only Once** `[cross-cutting]`: `MODULE_ID` in `settings.js`, `SCOPE` in `flags.js` and the literal in the four messages of `murals.js`. The id needs a home that imports nothing.
- **Inconsistent Vocabulary** `[cross-cutting]`: `host` names the layer, the runner's argument and the tests' object.
- **Sequential Coupling** `[local]`, carried: `readEye(view, spanOf)` lets the first edge that asks choose how the span is read. Both ways agree whenever both can run; one way would drop a call of `heightsApply()` per sweep, which changes what Wall Profile is asked.
- **Leaky Abstraction** `[local]`: `get edges()` hands out the live array, and `images` and `roof` stay public fields that two services write.
- **Inconsistent interface** `[local]`: `showRoofs` takes the tokens and `fadeDoorImages` a function that answers them.
- **Hidden Dependency** `[cross-cutting]`: `appliesWallChanges` reads a setting the wall window registers. Step 9.
- **Duplication** `[local]`, carried: `doorLintels` and `wallBelowDoor` each compute `doorBand` twice.
- **Comments** `[local]`, carried from step 7: three comments in `transition.js` begin "Kept as it was".

### Bench

The unchanged tree ran five times before the first change. At the end the old tree (`git archive HEAD`) and the new ran in turn, five times each. Median in operations a second, with the range of the five runs.

| Case | Start | Old tree, end | Step 8 |
|---|---|---|---|
| Every flag of one door, uncached | 7,613,451 | 7,366,630 (7,216,170 to 7,511,219) | 7,417,236 (7,199,541 to 7,458,687) |
| Proximity check | 36,885 | 35,945 (34,980 to 36,463) | 35,477 (34,055 to 35,686) |
| Keep images current | 145,589 | 141,025 (136,135 to 142,287) | 133,877 (131,809 to 137,426) |
| Fade overhead doors | 211,659 | 205,565 (192,938 to 212,386) | 197,570 (195,163 to 204,336) |
| Moving door, scifi | 6,309 | 6,146 (5,914 to 6,397) | 6,157 (5,611 to 6,402) |
| Moving door, scifi, a light nearby | 13,761 | 11,577 (10,356 to 12,735) | 9,943 (9,652 to 12,165) |
| Moving door, swing | 48,337 | 46,183 (42,190 to 47,530) | 47,113 (45,601 to 47,866) |
| Moving door, curtains | 20,307 | 19,867 (19,510 to 20,211) | 18,344 (17,590 to 19,751) |
| Penumbra reading heights, high, plain | 3,724 | 3,655 (3,556 to 3,931) | 3,666 (3,546 to 3,861) |
| Penumbra reading heights, high, Height Scatter 100% | 4,422 | 4,331 (3,792 to 4,493) | 4,047 (3,873 to 4,493) |
| Penumbra reading heights, high, Scatter and Piece Scale 50% | 4,751 | 4,502 (3,747 to 4,716) | 4,090 (3,573 to 4,512) |
| Penumbra reading heights, medium, plain | 9,271 | 8,806 (6,180 to 9,259) | 8,690 (7,505 to 9,159) |
| Penumbra reading heights, medium, Height Scatter 100% | 8,750 | 8,533 (6,829 to 8,920) | 8,152 (7,208 to 8,610) |
| Penumbra reading heights, medium, Scatter and Piece Scale 50% | 9,091 | 8,919 (8,638 to 9,413) | 8,610 (8,276 to 9,102) |
| Penumbra reading heights, low, plain | 49,152 | 47,826 (47,156 to 48,973) | 47,153 (45,838 to 48,508) |
| Penumbra reading heights, low, Height Scatter 100% | 42,901 | 43,180 (39,569 to 43,464) | 36,459 (20,541 to 42,678) |
| Penumbra reading heights, low, Scatter and Piece Scale 50% | 44,297 | 41,662 (39,095 to 44,345) | 41,895 (30,401 to 42,867) |

Two rows fell by more than the range of the old tree's runs: curtains by 7.7% against a range of 3.5%, and low with Height Scatter by 15.6% against 9.0%, with one of the new tree's five runs at 20,541. Every file then ran eight more times on each tree in turn:

| Case | Old tree, median of eight | Step 8, median of eight |
|---|---|---|
| Keep images current | 140,765 (137,584 to 145,066) | 137,800 (134,340 to 140,101) |
| Fade overhead doors | 204,510 (200,910 to 209,973) | 197,640 (195,079 to 205,034) |
| Moving door, scifi | 5,876 (5,113 to 6,264) | 6,263 (5,574 to 6,466) |
| Moving door, scifi, a light nearby | 10,714 (9,944 to 12,518) | 10,142 (9,374 to 14,158) |
| Moving door, swing | 46,610 (44,753 to 47,292) | 46,402 (42,275 to 48,066) |
| Moving door, curtains | 19,657 (18,695 to 20,459) | 19,882 (18,699 to 20,505) |
| Penumbra reading heights, high, Height Scatter 100% | 3,996 (3,860 to 4,460) | 4,001 (3,767 to 4,472) |
| Penumbra reading heights, high, Scatter and Piece Scale 50% | 4,505 (3,965 to 4,670) | 4,490 (4,167 to 4,825) |
| Penumbra reading heights, low, Height Scatter 100% | 40,862 (34,551 to 43,294) | 41,613 (37,872 to 44,196) |

Neither fall repeated: curtains rose 1.1% and low with Height Scatter 1.8%, and the other moving-door and Penumbra rows lie between 5.3% down and 7.1% up, each inside the old tree's range. No CPU profile was taken.

Fade overhead doors fell 3.9% and then 3.4%, inside the old tree's range both times and in the same direction: the ticker now calls two services and hands the second a function for the tokens. It costs a fifth of a microsecond a frame. `frame-lookups.test.js` still holds a moving frame to one lookup of its record.

## After step 9

Recorded 2026-12-22 with the wall window in `scripts/ui/wall-window/`. The window builds the same rows, lays them out the same and writes the same updates: the 77 snapshots recorded from the old code passed unchanged through the split. Three bug fixes followed it, listed below, and changed the section order and the loop. The tests run the window in jsdom, and a live check followed. No file scores lower than its baseline.

| File | Lines | Code Health | Before |
|---|---|---|---|
| `wall-config.js` | gone | — | 1,270 lines, 2.72 |
| `scripts/ui/panel.js` | 11 | 10.00 | `panel.js`, 10.00 |
| `scripts/ui/settings-rows.js` | 7 | 10.00 | new |
| `scripts/ui/wall-window/index.js` | 143 | 8.28 | new |
| `scripts/ui/wall-window/controller.js` | 35 | 10.00 | new |
| `scripts/ui/wall-window/section.js` | 156 | 10.00 | new |
| `scripts/ui/wall-window/rows.js` | 60 | 10.00 | new |
| `scripts/ui/wall-window/field-saving.js` | 103 | 8.67 | new |
| `scripts/ui/wall-window/turn-on.js` | 59 | 9.68 | new |
| `scripts/ui/wall-window/macro-list.js` | 97 | 10.00 | new |
| `scripts/ui/wall-window/door-menu.js` | 36 | 9.63 | new |
| `scripts/ui/wall-window/name-block.js` | 40 | 9.38 | new |
| `scripts/ui/wall-window/height-section.js` | 156 | 8.00 | new |
| `scripts/ui/wall-window/loop-switch.js` | 92 | 8.69 | new |
| `scripts/ui/wall-window/relevance.js` | 61 | 9.15 | new |
| `scripts/ui/wall-window/layout.js` | 99 | 8.79 | new |
| `scripts/ui/wall-window/live-changes.js` | 23 | 9.24 | new |
| `scripts/ui/wall-window/names.js` | 32 | 8.88 | new |
| `scripts/ui/wall-window/form-fields.js` | 8 | 10.00 | new |
| `scripts/ui/wall-window/picture-field.js` | 10 | 10.00 | new |
| `scripts/ui/wall-window/text.js` | 3 | 10.00 | new |
| `scripts/host/settings.js` | 111 | 10.00 | 10.00 |
| `scripts/host/flags.js` | 166 | 9.38 | 9.38 |
| `slow-doors.js` | 2,198 | 1.56 | 1.56 |
| `tools/dependency-rules.mjs` | 230 | 7.90 | 7.90 |
| `tools/release.mjs` | 44 | 9.68 | not recorded |

`height-section.js` loses its points to `sync` (complexity 21), and `loop-switch.js` to `runLoop`.

| Measure | After step 8 | After step 9 |
|---|---|---|
| Expandos | 12 | 0 |
| Raw-flag sites (rule 6) | 16 | 0 |
| Keys in `deps` | 13 | 8: `isProximityDoor`, `autoDoorName`, `copyDoorSettings`, `pasteDoorSettings`, `copiedDoorSettings`, `selectedDoors`, `typeTexture`, `doorDisplayName` |
| Names in the window's `_test` export | 7 | none: the export is gone |
| Names in the `_test` export of `slow-doors.js` | 38 | 38 |
| Breach list | `rawFlags` 16, `typeKeys` 1 | `typeKeys` 1 in `slow-doors.js` |
| Files under `PLANNED` | 3 | 1: `compat/perceptive.js` |
| Unit tests | 2,075 | 2,173 |

### Census before the step

An AST script found 172 functions in `wall-config.js`, 35 of them at the top level. Within `buildSection` the `input` listener, its timer and the `change` listener shared `liveTimers` and `liveLast`. Within `buildHeightSection`, `write` and `save` shared `pending`, `timer` and `lastWrite`.

| Expando | On | Went to |
|---|---|---|
| `_sdLoop` | application | `controller.loop` |
| `_sdRebuildAt` | application | `controller.rebuiltAt` |
| `_sdWidened` | application | `controller.widened`, which outlives a close |
| `_sdLockoutWatch` | window | `controller.watch("lockout")` |
| `_sdRelevanceWatch` | window | `controller.watch("relevance")` |
| `_sdLiveWatch` | window | `controller.watch("live")` |
| `_sdObserver` | section | `controller.watch("placement")` disconnects the observer |
| `_sdLoopSync` | door select | `controller.watch("loopSwitch")` |
| `_sdSyncDoor` | Heights fieldset | `showDoorRows` of `height-section.js`, a plain function |
| `_sdDoorTypeChanged` | section | `turnOnNewDoor` of `turn-on.js`, on `controller.watch("doorType")` |
| `_sdSync` | Heights fieldset | deleted: nothing read it |
| `_sdDoorLight` | section | deleted: it dimmed rows marked `data-sd-needs="light"`, and no row carried the mark |

### Parts

| Part | Holds |
|---|---|
| `index.js` | `installWallConfigUI(deps)`: the hooks, the build, the layout pass and the reaction to a wall that changes elsewhere |
| `controller.js` | `controllerOf(app)`: `loop`, `loopEnd`, `rebuiltAt`, `widened`, `watch(name)`, `release()` |
| `section.js`, `rows.js` | The Slow Doors section, one function per group, and the row and control builders |
| `field-saving.js` | `saveFieldsOnChange`: the live saves of a drag and the save of each change |
| `turn-on.js` | `turnOnDefaults`, `turnOnNewDoor`: the type, image and name a door gets when Slow Doors comes on |
| `macro-list.js` | `macroListHtml`, `wireMacroList` |
| `door-menu.js` | `attachDoorMenu`: copy and paste |
| `name-block.js` | `buildNameBlock` |
| `height-section.js` | `buildHeightSection`, `showDoorRows` |
| `loop-switch.js` | `addLoopSwitch` |
| `relevance.js` | `watchRelevance`, `watchLockoutLength`, `defaultEcho` |
| `layout.js` | `placeDoorSections`, `keepSectionPlaced`, `topElements`, `pruneStalePin`, `retireWallProfileSection` |
| `live-changes.js` | `watchLiveChanges` |
| `names.js` | `showNameInTitle`, `namesInWallTab`, `refreshWallTabs` |
| `form-fields.js`, `picture-field.js`, `text.js` | The fields several parts ask for, Foundry's file picker, and the localized labels |

### Decisions

| Decision | Reason |
|---|---|
| `module.json` names the sheet with `"layer": null` | Foundry puts a sheet with no `layer` key in its `modules` layer, where the kit's unlayered rules outrank it. |
| The Name row's rule reads `.sd-section.sd-name-block` | The sheet now loads before the kit's styles, and the kit's `.sd-section` padding won the tie. A comparison of 5,616 elements then found no difference. This selector is the one change to the CSS, made before the move. |
| `widened` survives a close | Foundry reopens a wall's window with the same application and the width the user left it. |
| One `watch(name)` serves every listener that outlives a render | Each expando of that kind held an `AbortController` and aborted the last one. |
| `host/flags.js` gained `changedFlags`, `fieldOfFlag` and `flagOfField` | The window names a form field after its flag, and only that file may spell the path. |
| `buildSection` became one function per group | The closure shared only the flags, the units and the control builders, and `controlsFor(flags)` answers those. |
| The setting `allDoors` is read without a `try` | `host/settings.js` registers it before any window opens. |
| The test walls answer `getFlag` | The window reads flags through `host/flags.js`, where the tests used to hand it a reader. |

### Bugs found and fixed after the split

The split kept these three. Their fixes form one unit after it, and `test/unit/wall-window-fixes.test.js` pins them.

| Bug | Cause | Fix |
|---|---|---|
| Slow Doors sat above Door Animation, and a moved Door Animation stayed where it landed | Foundry 14 draws `animation.type` inside Door Configuration, and `doorSections` looked at the first `animation.*` field alone | It takes the first fieldset outside Door Configuration that holds an animation field. The Slow Doors section moves and Door Animation stays put, because Foundry's file picker rebuilds itself when it is moved. |
| Loop on a locked door unticked itself without a word | The warning went to `kit.ui.notifications`, which does not exist | It goes to Foundry's `ui.notifications`. |
| A loop ticked again too soon could leave the door open | The second loop read the door's state before the first had put it back, and a loop stopped during an update still waited out its full pause | `controller.loopEnd` makes a loop wait for the one before it, and a stopped loop skips its pause. |

32 of the 77 window snapshots were recorded again. 29 hold the same lines in another order. One holds the uncompacted form with Door Animation above Slow Doors. Two hold the loop: a second tick now opens the closed door, and a stopped loop puts the door back at once. No other control's update changed.

### Live check

The old window and the new ran in Foundry 14.371 on the world `foundry-test`, in a headless browser. For a Swing, a Blast, an Airlock and a Curtains door and a plain wall, the 289 elements of each window's own parts had the same computed styles. Slow Doors sat under Door Animation, also after a change of type and a redraw. Loop ran, was ticked again at once, stopped on the closed door, and warned on a locked one. A changed field sent one update, and Update Wall kept it. The console showed no error. The smoke test of `test/e2e` passes.

### C2 audit of the step

One audit covered the whole step at its end; the prompt asked for one per planned commit. It found nothing critical or major. Fixed before recording: five files spelled the door select's selector, three the tick's and four the detaching of fields from the sheet's form, and `form-fields.js` now holds them; five guards had no test, and `test/unit/wall-window-guards.test.js` pins them.

- **Long Method** `[local]`, carried: `runLoop` and `buildHeightSection` (122 lines).
- **Hidden Dependency** `[cross-cutting]`: `deps` hands the window eight functions of `slow-doors.js`. Step 10 gives them homes.
- **Leaky Encapsulation** `[local]`: `loop`, `loopEnd`, `rebuiltAt` and `widened` are public fields that other parts write.
- **Misplaced Responsibility** `[local]`: `defaultEcho` sits in `relevance.js`, and `section.js` imports it from there.

### Bench

The old tree (`git archive HEAD`) and the new ran in turn, five times each, then five times each again with the new tree first. Median in operations a second, with the range of the five runs of the first round, and the change of the median in each round.

| Case | Old tree | Step 9 | Round 1 | Round 2 |
|---|---|---|---|---|
| keep images current (per frame) | 140,017 (139,747 to 141,997) | 142,421 (138,861 to 145,412) | +1.7% | +1.4% |
| fade overhead doors (per frame) | 207,496 (199,923 to 210,269) | 205,665 (202,807 to 209,853) | -0.9% | +2.7% |
| proximity check (every 200 ms) | 37,253 (36,277 to 38,117) | 37,413 (37,042 to 38,304) | +0.4% | -1.3% |
| every flag of one door, uncached | 7,642,068 (7,373,378 to 7,734,145) | 7,584,383 (7,089,569 to 7,680,650) | -0.8% | +1.1% |
| Moving door, scifi | 6,517 (6,337 to 6,713) | 6,342 (5,741 to 6,702) | -2.7% | -3.6% |
| Moving door, scifi, a light nearby | 10,934 (9,835 to 14,751) | 12,688 (10,798 to 14,922) | +16.0% | +14.5% |
| Moving door, swing | 46,808 (45,209 to 48,122) | 45,473 (42,954 to 48,027) | -2.9% | +2.7% |
| Moving door, curtains | 20,088 (19,986 to 20,683) | 20,004 (19,001 to 20,567) | -0.4% | +2.8% |
| Penumbra reading heights, high, plain | 3,785 (3,692 to 3,933) | 3,754 (3,638 to 4,013) | -0.8% | +1.2% |
| Penumbra reading heights, high, Height Scatter 100% | 4,257 (4,184 to 4,739) | 4,517 (4,098 to 4,576) | +6.1% | +6.5% |
| Penumbra reading heights, high, Scatter + Piece Scale 50% | 4,705 (4,339 to 4,814) | 4,627 (3,952 to 4,780) | -1.7% | -2.6% |
| Penumbra reading heights, medium, plain | 9,429 (7,838 to 9,552) | 9,113 (8,149 to 9,535) | -3.4% | +3.7% |
| Penumbra reading heights, medium, Height Scatter 100% | 8,780 (8,577 to 8,935) | 8,660 (8,466 to 8,917) | -1.4% | +2.9% |
| Penumbra reading heights, medium, Scatter + Piece Scale 50% | 9,369 (9,298 to 9,497) | 9,169 (8,812 to 9,368) | -2.1% | +4.7% |
| Penumbra reading heights, low, plain | 49,053 (48,483 to 49,471) | 47,763 (45,892 to 48,845) | -2.6% | -1.8% |
| Penumbra reading heights, low, Height Scatter 100% | 43,631 (37,927 to 44,225) | 43,406 (38,625 to 44,229) | -0.5% | +0.8% |
| Penumbra reading heights, low, Scatter + Piece Scale 50% | 44,272 (43,704 to 44,860) | 43,672 (42,722 to 44,253) | -1.4% | -2.7% |

In round 1 the median of four rows fell outside the old tree's range: images +1.7%, medium with Scatter and Piece Scale -2.1%, low plain -2.6%, low with Scatter and Piece Scale -1.4%. In round 2 eight rows did, seven of them upward and the proximity check by -1.3%. Two of the slower rows, low plain and low with Scatter and Piece Scale, were slower in both rounds by 1.4% to 2.7%, with overlapping ranges. The two trees differ only in `slow-doors.js` (the window's import, its call and two comment rules), `host/flags.js` (three added functions), `host/settings.js` (two registrations) and `scripts/ui/`, so no frame path changed.

## After step 10

Recorded 2026-12-22 with the features in `scripts/features/` and the entry file at `scripts/slow-doors.js`. Doors move, block and report as before: the 58 traces, 238 edge snapshots, 126 shape snapshots and 77 window snapshots pass unchanged, and so does the hook trace recorded from the old code. No file that has a baseline scores lower than it.

| File | Lines | Code Health | Before |
|---|---|---|---|
| `scripts/slow-doors.js` | 35 | 10.00 | `slow-doors.js`, 2,198 lines, 1.56 |
| `scripts/host/busy-icon.js` | 35 | 9.63 | new, from `slow-doors.js` |
| `scripts/host/copied-door.js` | 68 | 8.81 | new, from `slow-doors.js` |
| `scripts/host/door-events.js` | 65 | 9.26 | new, from `slow-doors.js` |
| `scripts/host/door-names.js` | 56 | 8.59 | new, from `slow-doors.js` |
| `scripts/host/door-pictures.js` | 53 | 9.24 | new, from `slow-doors.js` |
| `scripts/host/door-pieces.js` | 92 | 8.77 | new, from `slow-doors.js` |
| `scripts/host/door-pushes.js` | 108 | 8.61 | new, from `slow-doors.js` |
| `scripts/host/door-shapes.js` | 212 | 8.41 | new, from `slow-doors.js` |
| `scripts/host/door-state.js` | 54 | 9.38 | new, from `slow-doors.js` |
| `scripts/host/hook-table.js` | 50 | 10.00 | new |
| `scripts/host/movement.js` | 59 | 10.00 | new, from `slow-doors.js` |
| `scripts/host/rest-panels.js` | 101 | 8.19 | new, from `slow-doors.js` |
| `scripts/host/ticker.js` | 9 | 10.00 | new |
| `scripts/host/tokens.js` | 11 | 9.68 | new, from `slow-doors.js` |
| `scripts/host/unseen.js` | 32 | 8.54 | new, from `slow-doors.js` |
| `scripts/host/movement-runner.js` | 176 | 10.00 | `scripts/features/transition.js`, 10.00 |
| `scripts/host/flags.js` | 169 | 9.38 | 9.38 |
| `scripts/host/murals.js` | 71 | 9.38 | 9.38 |
| `scripts/features/animation-types.js` | 33 | 9.38 | new, from `slow-doors.js` |
| `scripts/features/api.js` | 194 | 7.92 | new, from `slow-doors.js` |
| `scripts/features/ceilings.js` | 139 | 6.05 | new, from `slow-doors.js` |
| `scripts/features/door-clicks.js` | 33 | 9.52 | new, from `slow-doors.js` |
| `scripts/features/door-icon.js` | 150 | 7.40 | new, from `slow-doors.js` |
| `scripts/features/door-images.js` | 81 | 8.15 | new, from `slow-doors.js` |
| `scripts/features/glass.js` | 35 | 9.50 | new, from `slow-doors.js` |
| `scripts/features/overhead.js` | 22 | 10.00 | new, from `slow-doors.js` |
| `scripts/features/pass-through.js` | 67 | 8.81 | new, from `slow-doors.js` |
| `scripts/features/proximity.js` | 67 | 9.09 | new, from `slow-doors.js` |
| `scripts/features/records.js` | 12 | no score given | new, from `slow-doors.js` |
| `scripts/features/rest-panels.js` | 64 | 9.66 | new, from `slow-doors.js` |
| `scripts/features/sight.js` | 23 | 10.00 | new, from `slow-doors.js` |
| `scripts/features/transition.js` | 166 | 8.59 | new, from `slow-doors.js` |
| `scripts/features/type-defaults.js` | 32 | 9.40 | new, from `slow-doors.js` |
| `scripts/features/walls-tab.js` | 14 | 10.00 | new, from `slow-doors.js` |
| `scripts/features/peek/first-peek.js` | 13 | 10.00 | new, from `slow-doors.js` |
| `scripts/features/peek/index.js` | 13 | 10.00 | new, from `slow-doors.js` |
| `scripts/features/peek/look.js` | 59 | 9.18 | new, from `slow-doors.js` |
| `scripts/features/peek/perceptive.js` | 45 | 9.19 | `compat/perceptive.js`, 9.19 |
| `scripts/ui/wall-window/index.js` | 147 | 9.09 | 8.28 |
| `scripts/ui/wall-window/names.js` | 34 | 8.93 | 8.88 |
| `scripts/core/flag-schema.js` | 125 | 10.00 | 10.00 |
| `tools/dependency-rules.mjs` | 212 | 7.90 | 7.90 |

The code of `slow-doors.js` scored 1.56 as one file. Three of its new homes stay under 8: `ceilings.js`, `door-icon.js` and `api.js`. Their functions moved as they were. The name `scripts/features/transition.js` now holds the clicked door's transition; the runner that scored 10.00 under that name is `scripts/host/movement-runner.js` and still scores 10.00.

| Measure | After step 9 | After step 10 |
|---|---|---|
| Lines of the entry file | 2,198 | 35 |
| Top-level functions of the entry file | 98 | 0 |
| Names in `_test` | 38 | none: the export is gone |
| Keys in the wall window's `deps` | 8 | none: the window imports from `host/` |
| Functions handed to the runner | 8 | 8, all from `host/` |
| Files under `compat/` | 1 | none: the directory is gone |
| Breach list | `typeKeys` 1 | empty |
| Unit tests | 2,173 when the step 10 prompt was written | 2,231 |

### Features in list order

| # | Feature | File | Functions |
|---|---|---|---|
| 1 | `records` | `features/records.js` | none at the top level |
| 2 | `api` | `features/api.js` | `doorStateValue`, `listenForRequests` |
| 3 | `animation-types` | `features/animation-types.js` | `snapShutAnimate`, `addAnimationTypes` |
| 4 | `door-clicks` | `features/door-clicks.js` | `clickDoor` |
| 5 | `type-defaults` | `features/type-defaults.js` | `isModuleTexture`, `followType` |
| 6 | `first-peek` | `features/peek/first-peek.js` | `showPeeks` |
| 7 | `door-images` | `features/door-images.js` | `isWallPreview`, `syncRestImages`, `keepDoorImagesCurrent`, `forgetDoor`, `dropDeletedDoor`, `redrawImages` |
| 8 | `door-icon` | `features/door-icon.js` | `dropIconAnswers`, `dropWhenMoved`, `doorControlVisible`, `doorControlRetest`, `losShapes`, `doorSeenIn3D`, `sightLineBlocked3D` |
| 9 | `walls-tab` | `features/walls-tab.js` | `entryLabel` |
| 10 | `ceilings` | `features/ceilings.js` | `ringFootprint`, `heldCeilings`, `ceilingStop`, `movesUnconstrained`, `ceilingPath`, `onPreMoveToken`, `holdToken` |
| 11 | `sight` | `features/sight.js` | none at the top level |
| 12 | `glass` | `features/glass.js` | `seeThroughChanged`, `onMuralGlassChanged` |
| 13 | `wall-window` | `ui/wall-window/index.js` | `windowsOf`, `followWall`, `addSections`, `followDoorType`, `watchSection`, `putNameFirst`, `widenOnce`, `compactWindow`, `arrangeWindow`, `drawWindow`, `followWindows` |
| 14 | `overhead` | `features/overhead.js` | `fadeOverheadDoors` |
| 15 | `peek` | `features/peek/index.js` | `followPeek` |
| 16 | `rest-panels` | `features/rest-panels.js` | `drawRest`, `layAfterRebuild`, `followSettings` |
| 17 | `proximity` | `features/proximity.js` | `isProximityWriter`, `checkProximityDoors` |
| 18 | `pass-through` | `features/pass-through.js` | `movementPath`, `firstDoorContact`, `pushCrossedDoors` |
| 19 | `transition` | `features/transition.js` | `animateDoorEdges`, `noteDoorStates`, `noteNewDoor`, `forgetState`, `lockOnlyChange`, `followState` |

`rest-panels` registers the settings. `api`, `animation-types`, `door-clicks`, `door-icon`, `sight`, `walls-tab` and `wall-window` act at `init`.

### Hook table

The entry file registers each hook once. `setup` and `ready` fire once. Each hook calls its features in this order.

| Hook | Features |
|---|---|
| `canvasTearDown` | records |
| `canvasReady` | records, first-peek, door-images, door-icon, overhead, rest-panels, proximity, transition |
| `updateWall` | records, type-defaults, door-icon, sight, wall-window, peek, rest-panels, transition |
| `ready` | api |
| `refreshWall` | door-images |
| `deleteWall` | door-images, door-icon, sight, transition |
| `createWall` | door-icon, sight, transition |
| `controlToken` | door-icon |
| `updateToken` | door-icon |
| `refreshToken` | door-icon |
| `preMoveToken` | ceilings |
| `setup` | sight |
| `GLASS_CHANGED` of `host/murals.js` | glass |
| `DOOR_SIGHT_CHANGED` of `host/murals.js` | glass |
| `renderSettingsConfig` | wall-window |
| `renderWallTab` | wall-window |
| `renderWallConfig` | wall-window |
| `closeWallConfig` | wall-window |
| `initializeEdges` | rest-panels |
| `moveToken` | pass-through |

### Decisions

| Decision | Reason |
|---|---|
| `types/` sits below `host/` | Shared code that asks the type registry also needs Foundry, and the type files import `core/` alone. |
| What two features need is a file in `host/` | Features never import each other. |
| The runner moved to `host/` | Three features run movements. |
| The peek has two entries in the list, `first-peek` and `peek` | Its `canvasReady` reaction runs early and its `updateWall` reaction runs just before `rest-panels`. One entry could hold one of the two orders. |
| The hook table guards each feature through `Hooks.onError` | Foundry guards a listener. One listener now stands for many features, so a failure in one would have stopped the rest. |
| A `false` answer reaches Foundry after every feature has run | `preMoveToken` cancels a move this way. |
| All features register their settings before any `init` runs | An `init` may read any setting. |
| `followSettings` reads the flags and drops the answer | The hook trace holds the order of that read. It can go once the trace may change. |
| `DOOR_EVENT` in `core/flag-schema.js` names the blast event | It was the last breach: the event shares its word with a door type. |
| `PLANNED` left `tools/dependency-rules.mjs` | It was empty. |
| `api.activeAnimations` stays the live map, and `refreshOptions` stays | Both are public. The read-only view and the removal in `docs/architecture.md` wait for the owner's word. |

`api` has three groups. `api.debug` holds `activeAnimations`, `refreshOptions`, `setRefreshOption`, `syntheticEdges`, `getWallBounds`, `canSeeThrough`, `forceVisibilityRefresh`, `wallState`, `reapplyEdges` and `doorLightBlockers`, and each keeps its old name on `api` for one release line. The handshake members are `leavesGlassViewToMurals`, `managesWall` and `doorPieces`. The rest is the stable surface. `debug` is the only new name.

### C2 audit of the step

One audit and one Code Health comparison covered the whole step at its end; the prompt asked for both per planned commit. The audit found nothing critical. Fixed before recording: `doorPieces` only called `doorPiecesOf` (finding m4), a comment in `door-images.js` said the same thing twice, and three comments in `api.js` restated the code.

- **Long Method** `[local]`, carried: `animateDoorEdges`, `doorPieces`, `revealLimits` and `doorControlRetest`.
- **Once And Only Once** `[local]`, carried: `pasteDoorSettings` numbers automatic names with its own copy of the loop in `autoDoorName`.
- **Once And Only Once** `[local]`, carried: `setSolid` and `setDoorState` each spell the check for a connected GM.
- **Long Parameter List** `[cross-cutting]`, carried: `passThroughShape` takes eight parameters and `doorPanelShape` six.
- **Leaky Abstraction** `[cross-cutting]`, carried: `api.activeAnimations` is the live map (M9).

### Bench

`npm run bench` ran on the old tree (`git archive 62aa460`) and the new in turn, five times each, then five times each again with the new tree first. Median in operations a second, with the range of the five runs of the first round.

| Case | Old tree | Step 10 | Round 1 | Round 2 |
|---|---|---|---|---|
| keep images current (per frame) | 142,161 (138,964 to 145,604) | 139,373 (131,546 to 140,378) | -2.0% | -3.8% |
| fade overhead doors (per frame) | 204,219 (201,639 to 208,352) | 207,819 (204,096 to 208,850) | +1.8% | +2.4% |
| proximity check (every 200 ms) | 37,882 (37,629 to 39,043) | 21,441 (20,856 to 21,701) | -43.4% | -42.7% |
| every flag of one door, uncached | 7,635,987 (7,495,528 to 7,788,371) | 7,631,014 (7,573,935 to 7,737,254) | -0.1% | +0.2% |
| scifi | 6,455 (6,408 to 6,647) | 6,075 (5,750 to 6,397) | -5.9% | -4.3% |
| scifi, a light nearby | 11,071 (9,762 to 14,787) | 11,582 (11,292 to 13,353) | +4.6% | +8.7% |
| swing | 47,937 (46,486 to 48,621) | 40,293 (33,801 to 41,677) | -15.9% | -10.8% |
| curtains | 20,515 (19,797 to 20,902) | 18,985 (18,802 to 19,966) | -7.5% | -3.1% |
| high, plain | 3,718 (3,602 to 4,061) | 3,772 (3,555 to 3,978) | +1.4% | +2.3% |
| high, Height Scatter 100% | 4,294 (4,070 to 4,647) | 4,432 (4,201 to 4,515) | +3.2% | +4.6% |
| high, Scatter + Piece Scale 50% | 4,582 (4,346 to 4,746) | 4,498 (4,245 to 4,767) | -1.8% | -6.4% |
| medium, plain | 9,423 (8,252 to 9,491) | 9,079 (8,526 to 9,331) | -3.6% | +8.4% |
| medium, Height Scatter 100% | 8,826 (8,748 to 8,919) | 8,573 (8,320 to 8,709) | -2.9% | -4.0% |
| medium, Scatter + Piece Scale 50% | 9,363 (9,248 to 9,434) | 9,059 (9,021 to 9,133) | -3.2% | -0.6% |
| low, plain | 48,734 (46,552 to 51,717) | 46,405 (45,162 to 47,461) | -4.8% | -6.5% |
| low, Height Scatter 100% | 43,337 (40,036 to 44,018) | 41,292 (37,471 to 43,107) | -4.7% | -4.2% |
| low, Scatter + Piece Scale 50% | 41,708 (39,681 to 43,558) | 41,281 (40,338 to 41,985) | -1.0% | -3.3% |

The proximity check fell by 43% and swing by 11% to 16%, in both rounds. Vitest causes this. It rewrites a call to an imported function as a property lookup on the module's object, and the step turned calls inside one file into calls between files. The proximity check asks `isProximityDoor` about each of 3,150 walls.

The same bench file then ran on both trees as native modules under Node 24, the way a browser loads them, in the same order and number of runs:

| Case | Old tree | Step 10 | Round 1 | Round 2 |
|---|---|---|---|---|
| keep images current (per frame) | 149,877 (147,812 to 150,822) | 151,991 (151,162 to 154,629) | +1.4% | +1.2% |
| fade overhead doors (per frame) | 214,155 (210,779 to 216,579) | 217,727 (210,021 to 218,715) | +1.7% | -0.7% |
| proximity check (every 200 ms) | 39,376 (38,664 to 39,572) | 39,885 (38,028 to 41,621) | +1.3% | +2.7% |
| every flag of one door, uncached | 9,072,165 (8,944,783 to 9,145,489) | 9,112,374 (9,046,649 to 9,566,718) | +0.4% | -1.6% |
| scifi | 16,985 (15,969 to 17,394) | 16,417 (16,272 to 16,993) | -3.3% | +1.0% |
| scifi, a light nearby | 19,077 (17,916 to 19,363) | 19,056 (17,962 to 19,340) | -0.1% | +1.1% |
| swing | 55,406 (53,858 to 58,613) | 55,635 (55,393 to 56,132) | +0.4% | +1.8% |
| curtains | 26,109 (22,927 to 26,666) | 26,127 (24,129 to 26,952) | +0.1% | -0.1% |
| high, plain | 5,477 (5,464 to 5,645) | 5,461 (5,422 to 5,594) | -0.3% | -1.9% |
| high, Height Scatter 100% | 5,311 (5,288 to 5,465) | 5,406 (5,296 to 5,448) | +1.8% | -1.5% |
| high, Scatter + Piece Scale 50% | 5,467 (5,257 to 5,542) | 5,303 (5,073 to 5,422) | -3.0% | +3.5% |
| medium, plain | 10,454 (10,278 to 10,599) | 10,512 (10,283 to 10,692) | +0.6% | +0.7% |
| medium, Height Scatter 100% | 10,259 (9,828 to 10,368) | 10,126 (9,988 to 10,277) | -1.3% | +0.1% |
| medium, Scatter + Piece Scale 50% | 10,124 (9,946 to 10,250) | 9,897 (9,810 to 10,131) | -2.2% | -0.6% |
| low, plain | 55,641 (54,020 to 57,931) | 56,151 (55,909 to 58,658) | +0.9% | -0.9% |
| low, Height Scatter 100% | 47,863 (46,185 to 52,687) | 48,077 (46,910 to 51,510) | +0.4% | -0.1% |
| low, Scatter + Piece Scale 50% | 51,394 (44,637 to 51,782) | 51,856 (48,572 to 54,317) | +0.9% | -1.9% |

No row is slower in both rounds beyond the range of the old tree's runs. The proximity check rose by 1.3% and 2.7%, and swing by 0.4% and 1.8%. `npm run bench` still suits a comparison of two trees with the same file layout; a step that moves code between files needs the native run.

## After the audit of 2026-12-22

Recorded 2026-12-22 after a C2 audit of the whole of `scripts/` and a file-level pass over the files CodeScene's project scan flagged. 2,234 tests pass with every snapshot unchanged, and the rule checker reports no breach.

### Structure

| Before | After |
|---|---|
| Thirteen files of door behaviour sat among the platform services in `host/` | `scripts/doors/` holds them, a layer between `host/` and `features/` |
| Each shape function read the door's settings, scene and band for itself | One door view per door per frame reads them once: `doorView` and `doorNow` in `doors/door-shapes.js` |
| `passThroughDoor` played a push, an echo and a rattle behind a `settle` flag | `passThroughDoor` plays a push; `closeEcho` and `rattleDoor` share `settle` |
| The frame and lintel arithmetic lived in `host/heights.js` | `doorwayFrame` and `lintelsOf` in `core/heights.js`, pure |
| Sprites carried `_sdAlpha`, `_sdFade` and `sortLayerBefore` | Two weak maps in `host/images.js` |

### Scores

| File | Before | After |
|---|---|---|
| `scripts/features/transition.js` | 8.59 | 9.66 |
| `scripts/features/ceilings.js` | 6.05 | 9.38 |
| `scripts/doors/door-pushes.js` | 8.61 | 9.68 |
| `scripts/features/api.js` | 8.21 | 8.81 |
| `scripts/host/images.js` | 5.95 | 8.08 |
| `scripts/host/sweep.js` | 5.97 | 9.68 |
| `scripts/core/reveal.js` | 6.97 | 9.32 |
| `scripts/host/edges.js` | 7.78 | 8.03 |
| `tools/dependency-rules.mjs` | 7.90 | 8.34 |

The project scan taken before the file-level pass gave 9.58 for the project and 9.84 for its hotspots.

### Left as they are

| Item | Reason |
|---|---|
| `linkEdgeCrossings` and `nearEdges` in `host/edges.js` | Their box tests stay written out: a shared helper cost a moving door a fifth of its frame |
| `test/unit/doors/type-shapes.test.js`, 8.44 | Its loops name the snapshots; a change of structure renames them |
| `barLayout`'s `spreadPx` | Tests pin its behaviour at a spread above 0, though every caller passes 0 |
| The unit-vector arithmetic repeated at 13 sites | The sites differ in how they treat a zero length, and one helper would change numbers the snapshots hold |
| The `<div ` patches of panel-kit markup | They need an option in the panel kit, a separate package |
| `followSettings`' unused flag read, `refreshOptions`, the `findWall` alias, the `Motions` shim | Each touches the hook trace or the public API |

### Guards the platform makes unnecessary

`host/sweep.js` runs inside Foundry's sweep and trusts what Foundry 14.371 guarantees there, read from its source: every edge has two ends and an `applyThreshold`; a polygon has an origin with an elevation, a config with a bounding box and an external radius, a level and a Set of edges. Three reads stay optional because the value can be absent: a sweep's source object, a door's record for an edge, and a band's frame.

| Change | Reason |
|---|---|
| A moved or clipped edge is built as `Edge#clone` builds one, from the edge itself | The hand-written copy left out `darkness` and `priority` |
| A movement sweep reads the feet from `origin.elevation` alone | Foundry fills it from the source or the level's base |
| The threshold test is `edge.applyThreshold` | It makes the checks the wrapper repeated |
| The test stubs build polygons with `asPolygon`, and the `Edge` stub takes Foundry's named options alone | A copy of a stub edge now loses its tags, as a real one does |

### The sweep of catches and existence guards

The rest of `scripts/` got the same treatment on 2026-12-22, each removal checked against Foundry 14.371's source.

| Change | Reason |
|---|---|
| 29 catch blocks around the module's own code go | A failure reaches the hook table's guard or the movement runner, which report it |
| `Hooks.callAll` runs without a try | Foundry guards each listener |
| Settings are read without a fallback | Every feature registers its settings before any feature starts |
| `wrap()` registers and lets a missing target throw | A silent miss left a feature off with no report |
| About 30 reads of `CONST`, `PIXI`, `foundry.*` and `ui` lose their `?.` and literal fallbacks | Foundry 14 guarantees each |
| The busy icon greys with its filter alone | `PIXI.ColorMatrixFilter` always exists; the tint fallback never ran |
| `refreshOptions.onEdgeChange` and its call go | The call passed no arguments, and Foundry 14's method throws without them, inside an empty catch |

The hook-order and driver traces changed in three ways, each checked by script against the old snapshot: `icon tint ffffff` became `icon clear`, the `onEdgeChange` entry went, and the airlock door gained its `roof=set` and `roof=null` lines, which the stub without `PIXI.Graphics` had hidden.

The catches that stay stand at a boundary:

| Catch | Boundary |
|---|---|
| `doors/door-events.js` macro runs, `ui/wall-window/macro-list.js` | A user's macro, a typed macro reference, dragged data |
| `host/hook-table.js` `guarded` | Many features share one Foundry listener |
| `doors/movement-runner.js` `safely`, `features/door-images.js` | A ticker frame |
| `host/images.js` | A door image that fails falls back to Foundry's |
| `.catch` on document updates and texture loads | Async saves and loads that the server or the network may refuse |
| `host/murals.js`, `features/peek/perceptive.js` | Another module's API |

Open: `host/murals.js` keeps checks for Wall Murals builds before 0.10.0, because `module.json` names no minimum version. The `?.` reads on data (a door without a record, a wall without a placeable, a sweep without a source) were left as they are.

## After step 11

- **Census of the 18 macros.** All 18 looked the module up and checked for one API member; two also compared the version. 15 found their door with the same expression, and `cage.js` with a door name before it. `door-control.js` and `door-in-the-wind.js` take several doors, `decontamination.js` a token. `cage.js` and `closed-ring.js` read the flag `fragmentRing` raw. `door-control.js` held the open, close, toggle, lock and unlock rules.
- **New members.** `resolveDoor({ door, name })` takes a macro's `scope` as it is, so no macro tests for a missing `door`. `getSolid(doorId)` answers what `setSolid` takes. `controlDoor(doorId, action)` works through `setDoorState`, so its permissions and answers are the same.
- **Kept as they were:** `decontamination.js` and `door-in-the-wind.js`, which share no door rule. `cage.js` still puts its DOOR before the event's door.
- **Behaviour.** The old and new macros ran side by side in 8,400 cases (every event and by hand, three door states, GM and player, ring on and off, a door selected or not, a good and a bad roll). Calls, warnings, chat, sounds and effects were the same in all.
- **New macros:** `reveal-secret-door.js`, `locked-look.js`, `jammed-door.js`. They hold `[TEXT NEEDED n]` where the owner writes the wording. `reveal-secret-door.js` reads the flag `destroyed` raw, for no member answers it.
- **Pack.** 18 ids as before, 3 new.
- **Tests.** 2,313, with the 85 snapshots that differ on x86.
- **Not run:** the C2 audit and the CodeScene comparison, and a check in a live Foundry.
