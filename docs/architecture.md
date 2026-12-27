# Slow Doors architecture

## Resume here

Recorded 2026-12-22. Steps 0, 1, 2, 3a, 3b, 4a, 4b, 5, 6, 7, 8, 9, 10 and 11 are done: every step of Part 4.

- Step 11 (2026-12-23) added `api.resolveDoor`, `api.getSolid` and `api.controlDoor`. "After step 11" in `docs/code-health-baseline.md` holds its outcome.
- `scripts/slow-doors.js` is 35 lines: the list of 19 features and the call that registers each hook once. `docs/code-health-baseline.md` lists the features, the hook table, the decisions and the open C2 findings under "After step 10". `npm test` passes 2,231 tests.
- 2.0.2 ran in a live Foundry 14.367 on 2026-12-23: 20 of the 22 checks passed, and the other two (a Proximity door with the active GM on another scene, Wall Coordinates in the pinned block) are fixed since.
- Still open from step 10: `api.activeAnimations` is the live map. A read-only view changes the public API and needs the owner's word.
- `npm run bench` slows calls between files, which a browser does not. A step that moves code between files needs a native run too; "After step 10" explains it.

Written 2026-12-20 against commit `b91ea19` (module 1.47.42). Part 1 describes the system as it stands. Part 2 lists the constraints any design must meet. Part 3 sets the target design. Part 4 orders the work to reach it. Part 5 lists the findings by their C2 names.

Revised 2026-12-20 at `bc2a45c`, after the edge-bounds contract made Wall Profile and libWrapper required modules. `docs/edge-bounds-contract-changes.md` lists what changed. The size table, the external surface, the constraints and the treatment of other modules are current. The census counts and the line numbers in Part 1 and Part 5 still refer to `b91ea19`; lines after 66 have shifted by a few, and step 0 runs the census again.

The measurements come from an AST census of the source files, a reading of `slow-doors.js` and `wall-config.js`, CodeScene, and the changelog. Line numbers refer to that commit. The document follows the form of Penumbra's `docs/architecture.md`.

## Summary

Slow Doors is 7,427 lines in nine source files. Two files hold 96% of them: `slow-doors.js` (5,866 lines, Code Health 1.1) and `wall-config.js` (1,277 lines, Code Health 2.66). The six `compat/` files and `panel.js` score 9.2 to 10.

Function size is a minor cause. CodeScene finds four functions over 70 lines in `slow-doors.js` and none in `wall-config.js`. The low scores come from 248 top-level functions sharing one scope, 35 mutable module bindings, and branching on the door type in most of them.

Four structural causes explain the state of the code:

1. **A door type has no single definition.** Thirteen types are described by 20 lookup tables in two files, a 78-line `if` chain, and 157 further sites that test the type. A new type touches all of them.
2. **A door's client state has no owner.** Seventeen module-level maps are keyed by door id or edge id. Each cleanup path clears its own subset, and two of them miss entries.
3. **Pure geometry shares a file with Foundry integration.** 83 of the 248 functions touch no host global and no module state. Tests reach them through a 114-name `_test` export after stubbing all of Foundry.
4. **Each kind of door movement has its own driver.** A clicked transition and a walk-through each carry their own ticker loop, frame throttling, cancellation and hand-back of the real edge, and a peek runs a third loop for its picture.

The target design arranges the code in six layers with one-way dependencies and rests on three declared contracts: a door type object, a per-door runtime record, and a shape made of typed pieces. The largest gains come from the door type registry, which removes the type tests, and from the runtime record, which gives cleanup one owner.

## Part 1: The system as it stands

### Size and health

| File | Lines | Functions | Code Health | Concerns mixed |
|---|---|---|---|---|
| `slow-doors.js` | 5,866 | 248 top-level, 516 in all | 1.10 | Foundry, flags, PIXI, pure geometry, API, macros |
| `wall-config.js` | 1,277 | 31 top-level, 160 in all | 2.66 | Foundry, DOM, flags, CSS |
| `compat/wall-profile.js` | 27 | 3 | 10.00 | Re-export of the adapter, with `eyeOf`, `floorAt`, `tokenHeight` |
| `compat/wall-profile-adapter.js` | 42 | 2 | — | Wall Profile's client adapter, vendored unchanged |
| `compat/wall-murals.js` | 92 | 10 | 9.38 | Wall Murals adapter |
| `compat/perceptive.js` | 59 | 6 | 9.19 | Perceptive adapter |
| `compat/penumbra.js` | 31 | 4 | 10.00 | Penumbra adapter |
| `compat/lib-wrapper.js` | 14 | 2 | 9.68 | libWrapper adapter |
| `panel.js` | 19 | 2 | 10.00 | Panel kit instance |

The repository holds 14 commits, and the first is the squashed public release of 1.47.42. The changelog carries the real history: 116 version sections from 1.0 to 1.47.42. Co-change analysis has too little history to use.

The most complex functions in `slow-doors.js`:

| Function | Line | Cyclomatic complexity | Lines |
|---|---|---|---|
| `revealIdentifyEdges` | 2876 | 82 | 136 |
| `fadeOverheadDoors` | 1745 | 47 | 44 |
| `doorShapeBase` | 3225 | 40 | 78 |
| `drawDoorPieces` | 1619 | 40 | 92 |
| the `init` hook | 4492 | 39 | 136 |
| `doorPiecesOf` | 1096 | 32 | 46 |
| `animateDoorEdges` | 4960 | 17 in `applyFrame` alone | 229 |

In `wall-config.js`, `buildSection` runs 348 lines (180 to 527) and its nested handlers reach complexity 30; the `updateWall` listener reaches 39.

### Host independence

Host means any of `game`, `canvas`, `CONFIG`, `CONST`, `foundry`, `Hooks`, `PIXI`, `ui`, `document`, `performance`, the five compat imports, or one of the 35 mutable module bindings.

| Group | Functions | Lines | Share of function lines |
|---|---|---|---|
| Pure, calling no other function in the file | 68 | 755 | 20% |
| Pure, calling only pure functions | 15 | 254 | 7% |
| Host-bound by direct reference | 107 | 2,068 | 54% |
| Host-bound only through a callee | 58 | 724 | 19% |

The pure functions are the strongest part of the design: leaf geometry, bar layout, the reveal funnel, fragment scatter, iris blades, curtain folds, louvre slats, airlock arcs, pass-through swing timing and segment maths. They are scattered through 20 of the 33 banner sections. "Panel shape" holds 16 pure and 14 host-bound functions side by side.

### Door types

Eight types are constants (`CURTAINS` to `AIRLOCK`, lines 313 to 320). Five core types (`swing`, `swivel`, `slide`, `ascend`, `descend`) appear only as string literals.

A type's behaviour is recorded in these places:

| Place | Count | Sites |
|---|---|---|
| Lookup tables in `slow-doors.js` | 13 | `TYPE_TEXTURES:603`, `MURAL_MAPPED_TYPES:1076`, `MURAL_OWN_TYPES:1077`, `IMAGE_DOOR_TYPES:1472`, `CORE_DOOR_TYPES:1478`, `DRAWN_DOOR_TYPES:1479`, `PEEK_TYPES:1813`, `DOOR_LIGHT_TYPES:3323`, `CEILING_TYPES:3444`, `SKIP_REVEAL_TYPES:4876`, `SIGNED_PASS_TYPES:5383`, `PASS_AMPLITUDE:5384`, `PASS_THROUGH_DEFAULT_TYPES:5386` |
| Lookup tables in `wall-config.js` | 7 | `NO_STRENGTH_TYPES:117`, `PASS_TYPES:119`, `ECHO_TYPES:121`, `REVEAL_TYPES:122`, `SCALE_TYPES:124`, `FRAGMENT_TYPES:125`, `BAR_TYPES:127`, held as comma-joined strings |
| Registration | 8 calls | `addType` in the `init` hook, lines 4546 to 4574 |
| Shape selection | 1 chain | `doorShapeBase:3225`, nine branches |
| Other type tests | 157 sites | 80 comparisons on `animType`; the rest are constant references and literals in 17 functions |
| Row relevance in the wall window | 16 literals | `types: "airlock,revolving"` on each row |

`SKIP_REVEAL_TYPES`, `DOOR_LIGHT_TYPES` and `REVEAL_TYPES` list the same four types under three names in two files. A type added to one and missed in another gives a door that half works with no error.

The constants disagree in one place already. `wall-config.js:184` defaults `MAX_AIRLOCK_ARC` to 180, and `slow-doors.js` passes 300.

### Door state

`slow-doors.js` keeps 10 top-level `let` bindings and 25 mutated containers. Seventeen of the containers hold per-door or per-edge state:

| Map | Key | Written by |
|---|---|---|
| `activeAnimations:44` | door | `animateDoorEdges`, `passThroughDoor`, `forgetDoor`, `cancelAllAnimations` |
| `placedEdges:47` | door | `placeDoorPanel`, `deleteDoorEdgesOnly`, `resetAllAnimations` |
| `pieceGeometry:1147`, `muralPieces:1081`, `doorPieceInfo:1051` | door | `placeDoorPanel`, `deleteDoorEdgesOnly` |
| `pieceDoorById:1047`, `pieceBoundsById:66`, `revealTagById:59` | edge | `placeDoorPanel` |
| `doorImages:1457`, `roofs:1165`, `forcedGraphic:1483`, `peekLooks:1817` | door | their own sections |
| `lastReach:4780`, `lastEdgeFrame:4868` | door | the per-frame refresh |
| `proximityNear:5272`, `seenDoorState:5786`, `seeThroughSeen:778` | door | their own sections |

Three cleanup paths exist, and each clears a different subset. `deleteDoorEdgesOnly` clears five maps. `forgetDoor` clears a further four. `resetAllAnimations` clears `placedEdges` and `doorImages` and leaves `pieceGeometry`, `muralPieces`, `doorPieceInfo`, `pieceDoorById` and `roofs` filled, so `api.doorPieces` reports a door as moving after a reset. The test conversion found this.

`revealTagById` is written at line 1360 and never cleared. The sweep wrapper's early exit at line 2882 tests `revealTagById.size`, so the exit stops applying after the first reveal door moves in a session.

Step 6 replaced all of this. `scripts/host/doors.js` owns one record per door, the registry keeps one index of placed edges, and `dispose` is the one cleanup. Two maps remain in `slow-doors.js`: `iconTokenAt`, keyed by token, and `shutPushLogged`, a debug throttle keyed by any wall.

### Shape contract

Every type hands `placeDoorPanel` a "shape": a plain object with up to 20 optional fields (`leaves`, `bars`, `reveal`, `lights`, `passable`, `slats`, `particles`, `images`, `curtain`, `ringGaps`, `ringGapBounds`, `particleBounds`, `overheadPieces`, `barBand`, `doorLight`, `frame`, `roof`, `ceiling`, `lintels`, `pieceInfo`). A comment above `placeDoorPanel` (lines 1305 to 1324) documents ten of them.

`placeDoorPanel` (132 lines) knows each field by name and turns it into edges through a closure `add` with seven positional arguments. `add` decides a piece's role from its id suffix (`id.endsWith("-lit")`, `id.endsWith("-move")`) and from which of `tag`, `extra` and `solid` are set. `shapeBox`, `muralPiecesOf`, `doorPiecesOf` and `drawShapeImages` each read the same fields again in their own way.

### Movement drivers

| Driver | Line | Covers |
|---|---|---|
| `animateDoorEdges` | 4960 | A clicked or replicated open or close |
| `passThroughDoor` | 5678 | A token pushing through, the closing echo, `api.rattle` |
| `updatePeek` | 1864 | A Perceptive peek (the picture only; it places no edges) |

The first two each hold their own copy of: a ticker callback at `HIGH` priority, a `place` and a draw-only closure that rebuild the shape from fresh settings, the `edgesDue` quality throttle, the `doorUnseen` skip, a `finish` with the reasons `complete`, `superseded`, `cancelled` and `ended`, the hold and hand-back of the real edge, and an entry in `activeAnimations` with `openness`, `cancel` and `reapply`. `animateDoorEdges` takes six positional arguments that its one caller reads from `doorAnimation(doc)` on the line before.

### Flags and settings

`readDoorFlags` (line 399) reads and clamps 38 of the 40 flag keys in one place, and `doorFlags` caches the result per door per frame. 56 call sites use it. This is the right shape and the target design keeps it.

Three weaknesses remain:

- The limits and defaults live as loose constants (lines 308 to 343) and reach the wall window through a 32-key `deps` object (line 4639). `wall-config.js` restates a default for 15 of them. Two keys are never used (`MAX_DOOR_HEIGHT`, `DEFAULT_WINGS`).
- Writes use `flags.${MODULE_ID}.key` path strings at 17 sites in two files.
- `readDoorFlags` calls `doc.getFlag` up to three times for one key (`graphic`, `spray`, `name`, `fragmentSeed`).

### Wall window

`wall-config.js` receives its collaborators by injection and never reaches back into `slow-doors.js`. That seam is sound. Inside the file:

- `buildSection` builds the HTML, wires every handler, applies defaults and writes flags in one 348-line closure.
- Twelve expando properties (`_sdLoop`, `_sdSync`, `_sdRelevanceWatch` and others) carry state on DOM nodes and on Foundry's application object.
- The file holds its CSS as a template string.

### Hooks and startup

Importing `slow-doors.js` registers 30 hook listeners at the top level, spread through the file beside the code they serve, and calls `installWallConfigUI`. `updateWall` has seven effective listeners in two files; `canvasReady` has eleven. No single place shows the order in which the module reacts to an event.

Five libWrapper registrations sit in the `init` hook and all pass through `compat/lib-wrapper.js`.

### External surface

| Surface | Size | Known consumers |
|---|---|---|
| `api` object | 28 keys | Shipped macros use 8. Wall Murals uses `doorPieces` and `leavesGlassViewToMurals`. `managesWall` has no caller left in Wall Profile. |
| Custom hooks | One per door event | User macros. Edge changes go out through Wall Profile's `wallProfile.edgesChanged` |
| Registrations with Wall Profile | `registerEdge` for every placed edge (roles `piece`, `lintel`, `light`, `other`); a provider answering `seesUnder`, `appliesWallChanges`, `ownsConfigField` | Wall Profile; Penumbra reads roles and heights from Wall Profile |
| Flags | 40 keys under `flags.slow-doors` | Saved worlds; `closed-ring.js` reads `fragmentRing` |
| Settings | 6 keys | Saved worlds |
| Edge protocol | Ids prefixed `slow-doors-`; the properties `slowDoorsReveal` and `slowDoorsLight` | Slow Doors' own sweep code. No other module reads an edge property or the id prefix |

The API mixes the stable surface with diagnostics (`wallState`, `canSeeThrough`, `forceVisibilityRefresh`, `syntheticEdges`) and with `refreshOptions`, a set of experiment switches whose comment at line 68 says they will be deleted once the minimum is known. It also exposes the live `activeAnimations` map.

### Error handling and guards

`slow-doors.js` holds 43 `try` blocks. Twelve catches are empty and 17 return a default. The file uses optional chaining about 520 times, much of it on objects Foundry guarantees (`canvas.walls?.get?.(id)`).

Some guards exist for the old test harness, which evaluated fragments of the file: `typeof realEdgeOf === "function"` (line 1019) tests a function declared in the same file, and `doorFlags` (line 390) carries a path for "no ticker (tests)". The tests now import the real module, so these paths serve nothing.

### Comments

`slow-doors.js` has 1,487 comment-only lines against 4,003 code lines. 120 comment lines carry a version tag, and many tell the story of a past bug ("1.47.37: ... Pieces had the document's feet, so a 14 ft Proximity door's pieces counted 14 pixels"). `CHANGELOG.md` records the same history. The comments that state a live constraint (never call `canvas.edges.getEdges()` per piece; `MIXED` because a wrapper must be free to skip the chain) are valuable and are buried among the rest.

### Tests

| Tier | Size | Seam |
|---|---|---|
| Unit (Vitest) | 1,424 tests | `test/support/slow-doors.js` installs Foundry stubs, mocks three compat modules by file path, installs a Wall Profile stub, imports the module and returns `_test` |
| Bench | 1 file | The same loader |
| End to end (Playwright, real Foundry) | Local only | — |

The `_test` export lists 114 names: 27 pure functions, 58 host-bound functions, 11 mutable maps and 18 constants. A test of pure geometry pays for a full Foundry stub and a module import, and tests reach into the maps to set up and inspect state.

## Part 2: Constraints

1. **Foundry owns walls, their edges and the sweep.** Slow Doors never moves a real edge. It changes the real edge's sense and places synthetic edges beside it.
2. **Synthetic edges are client-local and derived.** Every client rebuilds them from the replicated `ds` value and its own clock. An edge rebuild (`initializeEdges`) drops them, and the module re-places them.
3. **A moved edge is a new edge.** Foundry's quadtree follows an edge only through a real remove and re-add.
4. **Foundry sweeps copies of edges.** A tag set on an edge is lost on the copy, so the module keeps id-keyed side tables.
5. **Edges carry no height.** Wall Profile holds the height of every edge by edge id. Slow Doors registers each edge it places and unregisters each edge it removes. Wall Profile clears its registry when the canvas is torn down, and every registration makes it work out each viewer's strips again.
6. **Integration is by wrapping.** libWrapper is required. A `WRAPPER` must call through; the two that skip the chain are `MIXED`. A wrap target that a Foundry version lacks is the one remaining reason for a feature to be off.
7. **Per-frame cost is budgeted.** A moving door rebuilds edges at a rate set by the Quality setting, refreshes lights and sounds only when a source reaches the door, and skips work for doors nobody sees. `canvas.edges.getEdges()` is never called per piece.
8. **Only the wall window and the API write documents.** A player's API request goes to the active GM over the socket.
9. **Every setting is read fresh each frame,** so a change in the wall window shows on a moving door.
10. **Two modules are required and three are optional.** Wall Profile owns heights and libWrapper owns wrapping; both are always present, and an error inside either surfaces. Wall Murals owns glass, Penumbra draws finite shadows and Perceptive owns peeking; each may be absent, older than expected, or loaded after Slow Doors.
11. **No build step.** The module ships raw ES modules. `tools/release.mjs` ships a named allowlist, and `node_modules/panel-kit` ships with it.
12. **Stable external surface.** The eight API methods the macros use, the three handshake members, the custom hooks, the flag keys, the settings keys and the edge protocol listed in Part 1.
13. **Upstream.** Development continues on this fork. A later upstream change to `slow-doors.js` is ported by hand.

## Part 3: Target design

### Alternatives considered

**A. Split the two files along their banner sections.** This is the cheapest option and raises every per-file score. The type tests, the 17 maps and the duplicated drivers move into more files unchanged, and the files would import each other in a mesh because the sections share state.

**B. Layers, a door type registry, a door runtime record and a declared shape.** Recommended. It removes the four structural causes and fits every constraint.

**C. A class per door type with a shared base class.** The types share behaviour by capability: Garage reveals like Ascend, draws overhead like Iris and carries bars like Swing. A hierarchy would force each type to inherit behaviour it rejects. Type objects composed from shared functions fit the facts.

### Central idea

Three things exist in the domain, and the code names none of them:

- **A door type** is a description: its label, its sample image, the shape it takes at a given openness, and its capabilities (reveals, draws overhead, takes a ceiling, lets tokens through by default).
- **A door** on this client is one record: its resting or moving state, the edges placed for it, its images, its roof, its caches.
- **A shape** is a list of pieces, each with a segment, a role and a height band.

The core computes shapes. The host places them and owns the records. Features decide when a door moves. Under this split no feature tests a type by name.

### Layers

```
scripts/
  slow-doors.js      composition root: the list of parts and the hook table
    │
   ui/               the wall window
    │
 features/           transition, rest, pass-through, proximity, peek, ceilings,
    │                events and macros, names, copy and paste, api
 doors/              door behaviour: shapes, state, movement, rest panels, pictures
    │
 host/               Foundry, PIXI and the required modules
    │
 types/              one file per door type, and the registry
    │
 core/               pure geometry, the flag schema, the shape contract
```

Each layer imports only from layers below it. The audit of 2026-12-22 split `doors/` from `host/`: thirteen files of door behaviour that several features share had gathered among the platform services, and `host/` now holds the services alone. Step 10 put `types/` below `host/`: shared code that asks the registry also needs Foundry, and the type files import `core/` alone. The target has no `compat/` directory; the section Other modules gives each of its six files a home.

The three modules share one layout. All source sits under `scripts/`: `core/`, `host/`, `ui/`, and an entry file with the API at the top. No module has a `compat/` directory or an adapter file. A required module is called through its API from the one `host/` file that needs it; an optional module is asked from the one file that uses the answer. `host/` is everything the module can rely on being there: Foundry, PIXI and the required modules. An optional module is outside it. Wall Profile and libWrapper are required, so heights and wrapping are host services. The other layers are each module's own: `types/`, `doors/` and `features/` here, `height-model/` and `vision/` in Wall Profile, `light/` and `effects/` in Penumbra. Paths in this document are relative to `scripts/`. To match, Wall Profile moves its source under `scripts/` while `client/` stays at its root, because that path is published.

| Layer | Contents | Globals permitted |
|---|---|---|
| `core/` | `segment` (length, crossing, distance, polygon tests), `random` (the seeded generator that bars and fragments share), `leaves`, `bars`, `reveal` (funnel and iris boundary), `fragments`, `curtain`, `louvre`, `iris`, `airlock`, `garage`, `revolving`, `swing-timing`, `heights` (band and see-under arithmetic), `shape` (the piece contract), `flag-schema` | none |
| `host/` | The services listed below | `game`, `canvas`, `CONFIG`, `CONST`, `foundry`, `Hooks`, `PIXI`, `performance` |
| `types/` | `registry.js` and thirteen type files | none; a type receives what it needs as arguments |
| `doors/` | `door-state`, `door-shapes` (the door view and its shapes), `movement` and `movement-runner`, `rest-panels`, `door-pushes`, `door-pictures`, `door-pieces`, `door-events`, `door-names`, `copied-door`, `busy-icon`, `unseen` | as `host/` |
| `features/` | The parts listed above, each exporting one feature object | as `host/` |
| `ui/` | `wall-window/` (section, name block, height section, macro list, loop switch, relevance, layout), `settings-rows` | as `host/`, plus `document` and the panel kit |

`types/` permits no globals because a type's shape is a function of the door's settings, its coordinates and an openness. Today's shape functions take `doorDoc` and read flags inside; under the target they take a settings object the caller has read.

### Door type registry

```js
export const garage = {
  key: "garage",
  label: "SLOWDOORS.AnimationTypes.Garage",
  imageFrom: "ascend",
  texture: "samples/garage-steel.webp",
  reveals: true,
  lightBlockers: true,
  overhead: true,
  ceiling: false,
  peek: false,
  passThrough: { default: false, signed: false, amplitude: null, echo: 1 },
  mural: "mapped",
  ease: "inOut",
  keepsClosedPanel: false,
  shape(door, openness, env) {},
  timing(door, opening) {},
};
```

As built in steps 4a and 4b, a type holds 33 fields; `scripts/types/registry.js` describes each, with the fields of `door`, `env`, `push` and `look`. The host builds `door` with `settingsOf` and `env` with `SceneEnv`, whose getters read the scene on first use.

`registry.js` holds the ordered list and answers `typeOf(key)`. The five core types get objects too, so `"swing"` stops being a string literal. A type registered by another module and unknown to the registry resolves to a declared fallback that leaves the door to Foundry, which is today's behaviour stated once.

This replaces the 20 lookup tables, the `addType` calls, `doorShapeBase`, and the type tests. A test asserts that every registered type declares every field, so a missing capability fails at startup and names the field.

The wall window reads row relevance from the registry and the flag schema. A row for `wings` is relevant to the types that declare `wings`.

### Shape contract

A type returns `{ pieces, images }`, and the host adds `pieceInfo`, `frame`, `roof`, `doorLight`, `ownLights` and `passable`. A piece is:

```js
{ segment, role, window, band, id }
```

`role` is one of `leaf`, `drum`, `move`, `barred`, `bar`, `fabric`, `fragment`, `ring`, `light`, `reveal`, `lintel`. `ROLES` in `core/shape.js` gives each role one row: the source of each sense it stops, the word Wall Profile is told, and its part in `api.doorPieces`. `core/shape.js` exports a constructor per role and `barredLeaves`, which expands a barred leaf into `barred`, `move` and `bar` pieces. `id` is the end of the piece's edge id. `docs/code-health-baseline.md`, "After step 5", holds the table.

`placeDoorPanel` loops over the pieces, reads the role table, and names no role and no shape field beyond `pieces`, `frame`, `doorLight`, `ownLights` and `passable`. `piecesBox` and the piece report for `api.doorPieces` read the same list; the Wall Murals export reads `images.pieces`, the drawn pieces.

### Door runtime

`host/doors.js` owns one record per door:

```js
{ id, doc, motion, edges, pieces, images, roof, peek, caches }
```

`motion` is the running movement or null, and holds the `duration` and `slam` it started with. `edges` lists the placed ids in the order laid; the registry keeps one index from edge id to `{ door, tag, band, piece }`, which replaces the three id-keyed side tables and answers a sweep that holds a copy of an edge. `pieces` is what the panel last laid, for `api.doorPieces`. `peek` is the door's look through a Perceptive gap. `caches` holds what the per-door maps held for throttling and change detection.

The registry exposes `get(id)`, `ensure(doc)`, `edge(id)`, `edgeCount`, `motions`, `dispose(id)` and `disposeAll()`. Cleanup has three depths, each built on the one before. `clearPanel()` removes the door's edges, with their Wall Profile registrations and index entries, and its piece report. `strip()` adds the images and the roof. `dispose(id)` ends the motion first, strips, and drops the record with its peek and caches. `deleteDoorEdges` and `resetAllAnimations` strip, because a reset that dropped the caches would forget which doors were shut, near a token or see-through. `forgetDoor` disposes, and `canvasTearDown` and `canvasReady` call `disposeAll()`. This removed the two stale-state defects by construction.

### Movement runner

`doors/movement-runner.js` holds the one runner, and `doors/movement.js` builds it with the door services:

```js
const { run } = movementRunner(host)
run(door, { motion, targetState, duration, slam, graphic, holds, returns, waitFor, picture, alive, onStart, onFrame, onEnd })
```

Built in step 7. `motion(elapsedMs, frameMs)` returns `{ openness, done }` and an optional `shapeArgs`. The runner owns the ticker callback, the quality throttle, the unseen skip, supersession, cancellation, the hold and hand-back of the real edge, the busy icon and the final perception refresh. A clicked transition, a pass-through swing, a revolving turn, a closing echo, a rattle and a peek each supply a motion. `host.shape` builds one door view each frame (`doorView` in `doors/door-shapes.js`), which reads the door's settings, scene and height band once, so `animateDoorEdges` takes the door, the target state and `{ userId, loop }`.

| Field | Meaning |
|---|---|
| `targetState`, `duration`, `slam` | What `door.motion` reports; a type's shape reads them |
| `holds` | The real edge stays open while the door moves |
| `returns` | The door's state stays as it was: the movement ends inside its last tick and the door goes back to rest |
| `waitFor(waitedMs)` | The first frame waits for a tick on which this answers true |
| `picture`, `alive()` | The movement draws the door at rest and lays nothing; it ends once `alive()` answers false |
| `onStart(door)` | Before the hold and the first frame |
| `onFrame(openness)` | After the frame's edges are laid and before its perception refresh; on a frame skipped unseen too |
| `onEnd(reason)` | `complete`, `ended` (the door left the canvas, or a frame failed), `superseded`, `cancelled` |

`run` answers the motion and puts it on the record: `{ targetState, duration, slam, coords, openness, cancel(reason), reapply() }`. `docs/code-health-baseline.md` records the contract's reasons under "After step 7".

### Host services

| Service | Replaces |
|---|---|
| `host/doors.js` | The per-door and per-edge maps and three cleanup paths |
| `host/edges.js` | `allEdgeCollections`, `realEdgeOf`, `setRealEdgeSense`, `deleteEdgeEverywhere`, `linkEdgeCrossings`, `nearEdges`: the functions filed today under "See-through doors" |
| `host/panel.js` | `placeDoorPanel` and its `add` closure |
| `host/sweep.js` | `revealEdgeInclusion` and `identifyEdgesWith`, which builds `revealIdentifyEdges` with one function per rule: mural pieces, shut door walls, lintels, see-under, reveal stretch. It holds `pieceBand`, which reads the record's index |
| `host/perception.js` | `refreshPerception`, `movingDoorRefresh`, the source-reach tests and the frame clocks |
| `host/images.js`, `host/roofs.js` | The PIXI code for door pieces and roofs |
| `host/flags.js` | `readDoorFlags`, `doorFlags`, the per-frame cache, and one `writeFlags(doc, changes)` |
| `host/settings.js` | Registration and reads of the six settings |
| `host/wrap.js` | The five libWrapper registrations through one `wrap(target, fn, type)` that reports a missing target once, as Wall Profile's does; `compat/lib-wrapper.js` |
| `host/heights.js` | `doorBand`, the provider registration, `edgesChanged`, `lightEdgesRead`, and `eyeOf`, `floorAt`, `tokenHeight` from `compat/wall-profile.js`; the only file that calls Wall Profile's API, asked for at each call because Wall Profile attaches it at `init`. The frame and lintel arithmetic is `doorwayFrame` and `lintelsOf` in `core/heights.js` |
| `host/murals.js` | `compat/wall-murals.js` merged with the six `mural*` helpers that wrap it, and the two `wallMurals.*` listeners |

### Other modules

Wall Profile's edge-bounds contract replaced a pattern that Slow Doors still follows toward its other neighbours. Before it, each side kept an adapter that named the other module, read its markers and guarded every call. Now the module that owns a fact publishes the contract: it takes registrations, it answers through its API, and no party recognises another by name, id prefix or edge property. The same contract removed 89 lines of copied rules from `compat/wall-profile.js`.

Three rules follow for Slow Doors:

1. **A required module needs no adapter of its own.** Its calls go straight into the host service that uses them.
2. **A sibling module registers its answers with the owner of the question.** Slow Doors owns doors, so a module with something to say about a door registers a provider with Slow Doors, as Slow Doors registers one with Wall Profile.
3. **An optional module is asked from the one file that uses the answer.** That file carries the guards for a module that is absent, old or loaded late.

| File today | Relationship | Target |
|---|---|---|
| `compat/wall-profile-adapter.js` | Required; Wall Profile's file | Deleted with its comparison test. It holds one line per API function and adds nothing the API lacks |
| `compat/wall-profile.js` | Required | Folded into `host/heights.js` |
| `compat/lib-wrapper.js` | Required | Folded into `host/wrap.js`. `isActive`, the `false` return, `lockoutAvailable`, the `ready` warning and its `NoLibWrapper` string go |
| `compat/penumbra.js` | Optional, sibling | Deleted. `wantsLightThrottle` is false for every Penumbra since 0.11, and `module.json` names 0.56.0, so the throttle branch at `slow-doors.js:4795` goes with it. Whether any module draws `light` edges is Wall Profile's `lightEdgesRead`, asked through `host/heights.js`. |
| `compat/wall-murals.js` | Optional, sibling | Merged into `host/murals.js` now. Murals is optional, so this file is the one recorded exception to the meaning of `host/`. Later a provider: Murals registers `{ tintsLight, drawsDoorSight, coversDoorSight }` with Slow Doors and reports a change through one call, and `host/murals.js` goes |
| `compat/perceptive.js` | Optional, third party | Moved into the peek feature's own directory at step 10: `features/peek/perceptive.js` |

Two of these were settled in Wall Profile on 2026-12-22, and one waits on another repository:

- **Wall Profile:** done 2026-12-22. It fires `wallProfile.edgesChanged`, Penumbra's edge clock listens to that, and Slow Doors fires no edge hook of its own. Slow Doors calls Wall Profile's `edgesChanged()` when it changes a door's own Edge in place.
- **Wall Profile:** done 2026-12-22. `lightEdgesRead()` answers "some module reads `light` edges", and `readsHeightBounds` is gone.
- **Wall Murals:** provider registration. Its repository is absent from this machine, and its `api.doorPieces` use needs checking before `api.managesWall` goes.

Wall Profile's plan names a later move of all wall geometry, lintels and door pieces included, into one home. The sweep wrapper's look-down and lintel rules are the code that would leave. Step 8 therefore isolates each rule behind its own function and stops there.

`test/support/wall-profile.js` restates Wall Profile's rules for the tests, and Penumbra carries its own copy in `test/unit/wall-profile-stub.js`. Wall Profile should publish one test stub with its release.

### Flag schema

`core/flag-schema.js` declares each key once:

```js
wings: { kind: "number", accepts: "nonzero", round: true, min: 3, max: 6, default: 4 },
overheadOpacity: { kind: "number", accepts: "finite", min: 0, max: 1, default: 0.25 },
barsSolid: { kind: "bool", default: true },
```

Seven kinds cover the 40 keys: `bool`, `any`, `choice`, `text`, `number`, `level` and `macros`. A number entry's `accepts` names what a stored value must be to count (`nonzero`, `orZero`, `finite`, `filled`, `positive`); anything else reads as the default. The five rules record what the reader did before the schema, where zero, a blank and a word were treated differently from key to key. `parserFor(entry)` turns an entry into the function that reads a stored value.

`host/flags.js` builds one parser per key from the schema. `readDoorFlags` names each key in one object literal, because filling the object in a loop over the schema costs about eight times as much per read; a test holds its keys to the schema's. The file also holds `doorFlags` with the per-frame cache, `readFlag` for one key past the cache, `storedFlags`, `changesFlags`, `mayWriteFlags`, `writeFlags(doc, changes, options, fields)` and `writeFlagsOfMany(writes, options)`, which sends one update per scene. A change of `REMOVE` deletes the flag. The module's flag scope is named only there.

The wall window imports the schema and takes each slider's limits and each default placeholder from the key's entry. A slider's step stays in the window: the step says how finely a control moves, and the reader accepts any value between the limits. `deps` holds 8 functions, all of which still live in `slow-doors.js`.

### Feature contract and composition root

Each part under `features/` and `ui/` exports one object:

```js
export const feature = {
  id: "proximity",
  registerSettings() {},
  init() {},
  hooks: { canvasReady() {}, updateWall(doc, change, options, userId) {} },
};
```

`scripts/slow-doors.js` holds the ordered list of features, and `host/hook-table.js` registers each hook once and calls the features in list order. The order of the seven `updateWall` reactions becomes a property of that list. Importing a feature file has no side effect.

### Public API

`features/api.js` builds the `api` object in three groups: the stable surface, the handshake members, and `api.debug` for diagnostics. The existing top-level names of the diagnostics stay as aliases for one release line. `refreshOptions` is settled first (step 1) and then removed. `activeAnimations` is exposed as a read-only view.

### Dependency rules

A unit test parses the imports of every source file and fails on a breach:

1. A file imports only from its own layer or a lower one.
2. `core/` and `types/` reference no host global.
3. Features never import each other; shared code moves down.
4. Another module's id appears as a literal only in `host/heights.js`, `host/wrap.js`, `host/murals.js` and the peek feature's Perceptive file.
5. `libWrapper` appears only in `host/wrap.js`.
6. Raw `getFlag` and `flags.slow-doors` paths appear only in `host/flags.js`.
7. A door type's key appears as a literal only in its own type file.
8. The panel kit is imported only under `ui/`, apart from its `lib/`, which is pure.
9. No import cycles.

The test starts with the list of current breaches and fails when the list grows.

### Testing under the target design

Tests of `core/` and `types/` import the files directly and need no stub. Features import their services from `host/`, and a test replaces a service by its file. The `_test` export went at step 10, when the last host-bound internal had a home. The existing 1,424 tests and the frame bench pin behaviour throughout; each step moves tests to the new seam without changing what they assert.

## Part 4: Gap and sequence

Each step leaves the module releasable with all tests passing. The registry comes before the file splits, because splitting first would spread the type tests across more files.

| Step | Work | Removes | Risk |
|---|---|---|---|
| 0 | Done 2026-12-20. `tools/dependency-rules.mjs` checks the nine rules, `test/unit/dependency-breaches.json` records today's breaches, and `docs/code-health-baseline.md` holds the scores and the census at `1c65ff8`. | — | none |
| 1 | Done 2026-12-20, and `refreshOptions` on 2026-12-23. Settle and delete `refreshOptions`. Delete the test-harness guards and the two unused `deps` keys. Delete what the required modules made dead: the libWrapper-absent paths, the light throttle, and the second `try` around each Murals call. Move version history out of comments, keeping each live constraint as one line. | The 120 version-tagged comment lines and the bug stories around them, six switches, dead paths | low |
| 2 | Done 2026-12-20. `scripts/core/` holds 50 pure functions in 13 files, and their tests import those files directly. The census counts 75 pure functions under the stated test, where step 0 recorded 83; `docs/code-health-baseline.md` lists the 25 that stay and the step that moves each. `garage` and `revolving` have no file yet: every function of theirs reads `quality` or `doorFlags`. | Pure code from the hub; 25 names from `_test` | low: moves only |
| 3a | Done 2026-12-20. `core/flag-schema.js` declares 40 keys in 7 kinds, and `host/flags.js` holds the reader, the per-frame cache and the writers. The 6 path-building sites of `slow-doors.js` go through `writeFlags` and `writeFlagsOfMany`; the other 11 of the 17 sit in `wall-config.js`. `docs/code-health-baseline.md` records the outcome and the two disagreements with `wall-config.js`. | 19 loose limit constants, 54 raw flag sites in `slow-doors.js`, 10 names from `_test` | low |
| 3b | Done 2026-12-21. `wall-config.js` imports `FLAG_SCHEMA`, `DOOR_EVENTS` and `DOOR_FULL` from `scripts/core/`, and `deps` fell from 30 keys to 14. The arc slider runs to 300°, the seed boxes lost their ceiling of 9999, and the slider steps stay in the window. `docs/code-health-baseline.md` records each decision. The 11 write sites of `wall-config.js` stay until a step is given them. | 16 `deps` keys, the arc-limit disagreement | low |
| 4a | Done 2026-12-21. `scripts/types/` holds one file per type and `registry.js`, which lists the 13 types in order, answers `typeOf(key)` and declares `FOUNDRY_TYPE`, the fallback for a key it does not know. A type object holds 19 capability fields. The 20 tables, the `addType` calls and the wall window's 16 row lists are registry queries, and `deps` fell from 14 keys to 13. `docs/code-health-baseline.md` records the fields, the decisions and the disagreements found. | 20 tables, `addType`, 46 rule 7 sites in `slow-doors.js` and 15 in `wall-config.js` | low: data only |
| 4b | Done 2026-12-21. A type object holds 33 fields: its capabilities, `shape(door, openness, env)`, `passShape(door, push, env)`, `timing(door, opening)`, `explodesAt(door)`, and `lightBlockers`, `peek`, `roof` and `touch` where it has them. `doorShapeBase` and `passThroughBase` are one call each, the eight type constants are gone, and `slow-doors.js` fell from 4,528 lines to 3,881. `scripts/core/` gained `lights.js`, `rise.js` and `spray.js` for code two types share. `docs/code-health-baseline.md` records the arguments, the fields, the decisions and the bench. | `doorShapeBase`'s branches, the constants `CURTAINS` to `AIRLOCK`, 16 rule 7 sites in `slow-doors.js`, 1 in `wall-config.js`, 9 in `core/leaves.js`, 8 names from `_test` | medium |
| 5 | Done 2026-12-21. Every type's `shape` and `passShape` return `{ pieces, images }`, each piece with one of 13 roles, and `placeDoorPanel` lays edges and registers them with Wall Profile from the role table in `core/shape.js`. No edge id, blocked sense or Wall Profile registration changed: 238 edge snapshots recorded from the old code pass. `defineType` fills a type's defaults and `clamp01` replaces 22 spelled clamps. The panel code stays in `slow-doors.js` until step 6. `docs/code-health-baseline.md` records the census, the role table, the decisions and the bench. | The 20-field shape object, the `add` closure, id-suffix role tests | high: every door's blocking passes through it |
| 6 | Done 2026-12-21. `scripts/host/doors.js` owns one record per door and the index of placed edges; 20 maps of `slow-doors.js` folded into it and 2 remain. `scripts/host/panel.js` holds `placeDoorPanel`, `layEdge`, `registerPieceEdge` and `roleSenses`, and `scripts/host/edges.js` the edge collections. `dispose` unregisters a door's edges from Wall Profile, `disposeAll` runs when a scene is torn down and when one is drawn, and the rest panels register again for each scene. The 238 edge snapshots and 126 shape snapshots pass unchanged. `docs/code-health-baseline.md` records the census, the record, the decisions and the bench. | Three cleanup paths, both stale-state defects, 10 maps from `_test` | medium |
| 7 | Done 2026-12-21. `scripts/features/transition.js` holds one runner, and `animateDoorEdges`, `passThroughDoor` and `updatePeek` each hand it a motion. 58 traces of the three drivers, recorded from the old code, pass unchanged beside the 238 edge snapshots and the 126 shape snapshots. `animateDoorEdges` lost its six positional arguments, the frame path takes the door's record, and a moving frame looks its record up at most once. Three differences between a clicked movement and a push are kept behind `spec.returns`. `docs/code-health-baseline.md` records the census, the contract and the decisions. | The second driver, the peek loop, `endMotion`, `liveLeafConfig`, three lookups by id | high: timing and supersession |
| 8 | Done 2026-12-21. `scripts/host/` holds twelve services, and `slow-doors.js` fell from 3,423 lines to 2,204. `host/heights.js` alone calls Wall Profile's API; the adapter, its comparison test and four more `compat/` files are deleted. The sweep wrapper is one function per rule in `host/sweep.js`. The runner imports four functions from services and is handed eight. The traces, the edge snapshots and the shape snapshots pass unchanged. `docs/code-health-baseline.md` records the census, the decisions and the bench. Step 10 moves Perceptive into the peek feature and deletes `compat/`. | The complexity-82 wrapper | medium |
| 9 | Done 2026-12-22. `scripts/ui/wall-window/` holds the window in 18 files, and `wall-config.js` and the root `panel.js` are gone. One controller per window, held in a `WeakMap`, owns the loop, the time of the last picture change, the widening and every listener that outlives a render. `styles/wall-window.css` holds the CSS byte for byte. The window writes flags through `host/flags.js`, `host/settings.js` registers all six settings, and `deps` fell from 13 keys to 8. The 77 window snapshots recorded from the old code passed unchanged through the split. Three bugs found on the way were fixed after it, and 32 snapshots were recorded again for those fixes. Panel kit 4 replaced the controller, the live saves and the placing code later: `index.js` offers two contributions to the kit's window host, `schema.js` describes the settings, and the kit's session previews, saves and restores. `docs/code-health-baseline.md` records the census, the parts, the decisions and the bench. | `buildSection`, the 12 expandos, 16 rule 6 sites, 5 `deps` keys, the `_test` export of the window | medium |
| 10 | Done 2026-12-22. `scripts/features/` holds 18 features and the wall window is the nineteenth. The entry file is `scripts/slow-doors.js`, 35 lines, and registers each hook once. Fifteen files joined `scripts/host/` for code that several features share, and the runner moved there. `api` has three groups, with the diagnostics under `api.debug`. `compat/`, `_test`, the window's `deps` and the last breach are gone. Every snapshot passes unchanged, and so does the hook trace recorded from the old code. `docs/code-health-baseline.md` records the features, the hook table, the decisions and the bench. | Import-time side effects, scattered listeners | low |
| 11 | Macro review. Add `api.resolveDoor` (the event's door, else the named door, else the selected door) and a getter for the solid flags. Move the open, close, toggle, lock and unlock rules of `macros/door-control.js` into the API. Cut the preamble from the 18 macros and rebuild the pack. Existing API names keep working, and macro ids stay as they are: doors point at compendium macros by id, and users hold copies in their worlds. | 18 copies of the door and version preamble, the two raw `getFlag` reads in `cage.js` and `closed-ring.js` | low |

`tools/release.mjs` ships a named allowlist. Step 2 creates `scripts/` and names it in `SHIPPED` once, and each file leaves the root as its step moves it. The entry file moves last, at step 10, with the `esmodules` path in `module.json`. Step 9 added `styles` to the list.

### Review cadence

Commits are grouped into logical units: one service extracted, one type converted, or one step of the table where the step is small. Each unit gets a C2 audit of its diff and a Code Health comparison with the baseline before it lands.

### Decisions that shape the sequence

**Upstream.** Settled 2026-12-20: the work lands on this fork and the break with upstream is accepted.

**Source directory.** Settled 2026-12-20: `scripts/` in all three modules. The files ship as written, and `src/` would promise a build step.

**Adapter and `compat/`.** Settled 2026-12-20: both go, in all three modules. Wall Profile's API is the contract, and `host/heights.js` calls it directly.

**Shared code with Penumbra and Wall Profile.** All three modules carry a wrap helper, a flag reader and segment maths. The panel kit shows that a shared package works. Extracting a second shared package waits until Slow Doors' `host/` services exist and can be compared with Penumbra's.

**`refreshOptions`.** Settled 2026-12-23: all five went. In a live scene, sight, light, token visibility and door icons came out the same with each switch off and with all off. Before that: four of the five switches are on and one is off. Step 1 needs a decision on each: keep the call or delete it. The traces quoted in the comments decided `tickRestrictVisibility`; the other four need the same test in a live scene. The sixth, `onEdgeChange`, went on 2026-12-22: it called `WallDocument#_onEdgeChange` with no arguments inside an empty catch, and in Foundry 14 that call throws before it does anything.

## Part 5: Findings by C2 name

Each finding carries a severity and a scope tag. `[local]` findings can land at any time. `[cross-cutting]` findings wait for the step named.

### Critical

**C1. Thirteen door types defined across 20 tables and 157 tests — Switch Statements, Shotgun Surgery** `[cross-cutting]`
`slow-doors.js:3225`, the tables listed in Part 1. Adding or changing a type edits two files in over 30 places with no check that all were found. Step 4.

**C2. Per-door state in 17 unowned maps — Mutable Global State, Broken Invariants** `[cross-cutting]`
`slow-doors.js:44` to `5786`. Three cleanup paths clear different subsets; `resetAllAnimations:2225` leaves five maps filled and `revealTagById:59` is never cleared. Step 6, done: `host/doors.js` owns the record and `dispose` is the one cleanup.

**C3. `slow-doors.js` as the whole module — God Class, Divergent Change** `[cross-cutting]`
248 functions and 33 sections in one scope; every feature and every fix edits this file. Steps 2 to 10.

### Major

**M1. Two movement drivers and a peek loop — Once And Only Once** `[cross-cutting]`
`slow-doors.js:4960`, `5678`, `1864`. Ticker, throttle, supersession and edge hand-back are written twice, and the peek adds a third ticker loop. Step 7. Done 2026-12-21: one runner in `scripts/features/transition.js`.

**M2. The shape object — Stringly Typed, Sequential Coupling** `[cross-cutting]`
`slow-doors.js:1325`. Twenty optional fields; a piece's role is inferred from its id suffix and from which positional arguments are null. Step 5. Done at step 5.

**M3. Pure geometry inside the host file — Hard To Test, Hidden Dependencies** `[cross-cutting]`
83 pure functions reachable only through `_test` and a full Foundry stub. Step 2.
**Resolution (2026-12-20):** 50 functions moved to `scripts/core/` and their tests import them directly. 25 more pass the purity test and stay until their host or type file exists: steps 3, 4 and 8.

**M4. `revealIdentifyEdges` — Long Method, Arrow Anti-Pattern** `[local]`
`slow-doors.js:2876`. Complexity 82; five height rules in one loop with shared mutable locals. Step 8, or earlier as a split into private helpers.

**M5. `buildSection` — Long Method** `[local]`
`wall-config.js:180`. HTML, wiring, defaults and writes in one 348-line closure. Step 9, done.

**M6. The 32-key `deps` object — Long Parameter List, Data Clump** `[cross-cutting]`
`slow-doors.js:4639`. Seventeen keys are limits that belong to a flag schema; 15 are defaulted again on the receiving side and one default disagrees. Step 3.

**M7. Parameters that travel together — Data Clump** `[cross-cutting]`
`coords`, `doorDoc` and `leafConfig` appear together in seven functions; 37 functions take five or more parameters; `animateDoorEdges` takes six values its caller just read from the document it also passes. Steps 4b and 7.

**M8. Version history in comments — Comments as Deodorant** `[local]`
120 version-tagged comment lines; `CHANGELOG.md` holds the same record. Step 1.

**M9. Experiment switches in the public API — Lava Flow, Leaky Abstraction** `[local]`
`slow-doors.js:74`, `110`. `refreshOptions` is marked temporary and is exported; `activeAnimations` is exported as the live map. Steps 1 and 10.

**M10. Import-time side effects — Action At A Distance** `[cross-cutting]`
30 top-level hook registrations and one install call run on import; the order of seven `updateWall` reactions follows file order. Step 10, done.

### Minor

**m1. Guards for a retired test harness — Defensive Programming Overreach** `[local]`
`slow-doors.js:1019`, `390`, `477`, `533`. Step 1.

**m2. Empty catches — Error Hiding** `[local]`
Twelve in `slow-doors.js`, seven in `wall-config.js`. Several wrap calls that cannot throw. Each stays only where a comment names the failure it expects.

**m3. Wall window state on foreign objects — Inappropriate Intimacy** `[local]`
Twelve `_sd*` expandos on DOM nodes and on Foundry's application. Step 9, done.

**m4. `doorPieces` — Middle Man** `[local]`
`slow-doors.js:1093` only calls `doorPiecesOf`. Step 10, done.

**m5. Edge management filed under "See-through doors" — Misleading Names** `[local]`
39 functions and 470 lines; six concern glass. Step 8.

**m6. Repeated flag reads — Once And Only Once** `[local]`
`readDoorFlags:413`, `416`, `427`, `462` call `getFlag` two or three times for one key. Step 3.

**m7. Core type names as bare strings — Magic Strings** `[cross-cutting]`
74 string literals for types beside 92 constant references. Step 4a.

### Clean

- **Module boundary.** No file names another module outside `compat/`, and each file there is small. The six `mural*` helpers in `slow-doors.js` guard calls that `compat/wall-murals.js` already guards.
- **Wall window seam.** `wall-config.js` takes its collaborators by injection and makes no call back into the main file.
- **Flag reads.** One reader with clamping and a per-frame cache.
- **Document writes.** Confined to the wall window and the API, with the GM relay for players.
- **Abstraction.** No speculative interfaces, no inheritance, no premature generality.
- **Release.** An allowlist with a forbidden-entry check and a test.
