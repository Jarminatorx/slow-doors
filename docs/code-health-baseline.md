# Code Health baseline

CodeScene Code Health of every source file, recorded 2026-12-20 at commit `b91ea19` (module 1.47.42) through the CodeScene MCP server. No restructuring step had started.

Scores run from 10.0 (best) to 1.0. A score below 4 is red, 4 to 8.9 yellow, 9 and above green. Each step of `docs/architecture.md`, Part 4, compares its files with this table before its pull request.

| File | Lines | Code Health |
|---|---|---|
| `slow-doors.js` | 5,864 | 1.10 |
| `wall-config.js` | 1,278 | 2.66 |
| `compat/wall-profile.js` | 116 | 8.60 |
| `compat/perceptive.js` | 59 | 9.19 |
| `compat/wall-murals.js` | 92 | 9.38 |
| `compat/lib-wrapper.js` | 14 | 9.68 |
| `compat/penumbra.js` | 31 | 10.00 |
| `panel.js` | 19 | 10.00 |

Eight files, 7,473 lines. Two files are red, one yellow and five green.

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

The restructuring aims at these figures; the Code Health scores should follow them.

| Measure | Baseline | Step that moves it |
|---|---|---|
| Lookup tables keyed by door type | 20 in two files | 4a |
| Sites that test the door type | 157 | 4b |
| Mutable module bindings in `slow-doors.js` | 34 | 6 |
| Movement drivers | 2, and a separate peek loop | 7 |
| Pure functions outside `core/` | 83 | 2 |
| Names in the `_test` export of `slow-doors.js` | 114 | 2, 6, 10 |
| Keys in the wall window's `deps` object | 32 | 3 |
| Top-level hook registrations | 30 | 10 |
| Comment lines carrying a version tag | 120 | 1 |
