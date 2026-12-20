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
