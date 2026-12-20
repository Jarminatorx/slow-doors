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
