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
