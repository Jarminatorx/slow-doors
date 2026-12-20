# Edge-bounds contract: changes to Slow Doors

Written 2026-12-20 for the session that carries on the restructuring in `docs/architecture.md`. That document was written against `b91ea19`. Eight commits landed on top of it (`dac3655` to `bc2a45c`), and `main` now holds them. Read this before starting step 0 and correct `docs/architecture.md` where the two disagree.

The plan the work followed is `../wall-profile/docs/plans/edge-bounds-contract.md`.

## Summary

Wall Profile now holds the heights of every edge Slow Doors makes. Slow Doors registers each edge with Wall Profile by id and reads heights back through Wall Profile's API. No height marker stays on an edge. Wall Profile and libWrapper are required modules.

## Changes

| Area | Before (`b91ea19`) | Now |
|---|---|---|
| `module.json` | `wall-profile` and `lib-wrapper` under `recommends` | Both under `requires`, Wall Profile 0.8.0 minimum. Penumbra stays under `recommends`, minimum 0.56.0 |
| `compat/wall-profile-adapter.js` | absent | Wall Profile's client adapter, vendored unchanged (42 lines). `test/unit/wall-profile-adapter.test.js` compares it with `../wall-profile/client/wall-profile-adapter.js` and skips where that checkout is absent |
| `compat/wall-profile.js` | 116 lines, 20 functions, Code Health 8.60, with copies of Wall Profile's rules | 27 lines, Code Health 10.0. It re-exports the adapter and adds `eyeOf`, `floorAt(poly)` and `tokenHeight`. `sourceSpan`, `blocksSpan`, `boundsPaths` and `touchesBounds` are gone |
| Edge heights | `edge.slowDoorsPieceBounds` and `edge.heightBounds` written on the edge | `wallProfile.registerEdge(id, { bottom, top, role, wallId })` for every edge `placeDoorPanel` places, `unregisterEdge(id)` in `deleteEdgeEverywhere`. Roles: `piece`, `lintel`, `light`, and `other` for a reveal funnel or a piece with no bounds of its own |
| `pieceBand(edge)` | Read the marker | `pieceBoundsById` gives `frame`, `lintel` and `risen`; `wallProfile.edgeBounds(edge)` gives `bottom` and `top` |
| `setPieceBand(edge, band, wallId)` | absent | The one place a piece or lintel gets its band: `pieceBoundsById` and the registry |
| The `add` closure in `placeDoorPanel` | Fifth parameter `extra`, an object merged onto the edge | Fifth parameter `light`, the `{ bottom, top }` of a light-only copy |
| Provider | `api.managesWall` asked by Wall Profile | `wallProfile.registerProvider("slow-doors", { seesUnder, appliesWallChanges, ownsConfigField })` at `setup`. `api.managesWall` stays on the API and Wall Profile no longer calls it |
| Look-down on door walls | Own eye, floor and push-factor arithmetic | `wallProfile.pushFactor` and `wallProfile.floorAt` |
| Token height for ceilings | Eye above feet, else depth × grid distance | Eye above feet from Wall Profile alone |
| Wall Profile absent | Branches throughout, errors swallowed | No such branches. An error inside Wall Profile's API surfaces |
| Tests | 1,431 | 1,424. `test/support/wall-profile.js` is a stub that restates Wall Profile's rules and exports `registered`, `providers` and `lightBounds`; `test/support/wall-window.js` installs it |

Still in place: the `slowDoorsReveal` and `slowDoorsLight` tags (Slow Doors' own sweep code reads them), `revealTagById`, the `slow-doors-` id prefix, the `slowDoors.edgesChanged` hook, and `api.managesWall`.

## Corrections to `docs/architecture.md`

- **Summary and Size and health.** `compat/wall-profile.js` is 27 lines at 10.0, and `compat/wall-profile-adapter.js` is a sixth `compat/` file. `slow-doors.js` is 5,866 lines and still scores 1.1. Line numbers after line 66 have shifted by a few lines.
- **Door state.** `pieceBoundsById` no longer mirrors a property on the edge. It holds only what Wall Profile does not: `frame`, `lintel`, `risen`. Wall Profile's registry is a second store keyed by edge id that `host/doors.js` must clear with the rest; `deleteEdgeEverywhere` does that today.
- **External surface, Edge protocol.** The row now reads: ids prefixed `slow-doors-`; the properties `slowDoorsReveal` and `slowDoorsLight`; heights and roles in Wall Profile's registry. Penumbra and Wall Profile read the registry. Wall Profile no longer uses `api.managesWall` or the `slowDoors.edgesChanged` hook; Penumbra's Bounce still listens for the hook.
- **Tests.** 1,424 tests. Tests read a piece's band with `SD.pieceBand(edge)` and a light copy's with `lightBounds(edge)`; `SD.PIECE_BOUNDS` is gone from `_test`.
- **Constraint 10.** Wall Profile and libWrapper are hard dependencies. Wall Murals, Penumbra and Perceptive stay soft.
- **Host services, `host/heights.js`.** It takes over what `compat/wall-profile.js` and the vendored adapter do and calls Wall Profile's API directly (Shared layout, below).
- **Source directory.** The document assumes the root. The shared layout puts everything under `scripts/`, which changes `esmodules` in `module.json` and the `SHIPPED` list in `tools/release.mjs`.
- **Step 5, the piece contract.** Each piece now needs a role for the registry. Put `role` (`piece`, `lintel`, `light`, `other`) on the typed piece so `host/panel.js` registers from the contract and the "id-suffix role tests" go with the `add` closure.
- **Step 6, `host/doors.js`.** `dispose` must unregister each of the door's edges from Wall Profile. Wall Profile clears its whole registry on `canvasTearDown`, so Slow Doors registers again for each scene it draws.
- **Step 10, `api.debug`.** `api.managesWall` has no caller left in Wall Profile. Check Wall Murals before removing it.

## Shared layout

Decided 2026-12-20, recorded in `../wall-profile/docs/plans/wall-profile-restructuring.md` under Decisions. Slow Doors, Wall Profile and Penumbra share one layout:

- All source sits under `scripts/`: `core/`, `host/`, `ui/`, and the entry file with the API at the top. The layers between `host/` and `ui/` are each module's own.
- `host/` is everything the module can rely on being there: Foundry, PIXI and the required modules. An optional module is outside it.
- No module has a `compat/` directory or an adapter file. A required module is called through its API from the one `host/` file that needs it; an optional module is asked from the one file that uses the answer.
- The vendored `wall-profile-adapter.js` goes: `host/heights.js` calls `game.modules.get("wall-profile").api` directly. Wall Profile deletes `client/wall-profile-adapter.js` once both clients have released without their copy, and the adapter comparison test goes with it.

Wall Profile moved to this layout on its `scripts-layout` branch (`a2110db`).

## Open points

- `readsHeightBounds` in `compat/penumbra.js` names a marker that is gone. A rename awaits approval.
- Penumbra 0.56.0 as the minimum is an assumption: Penumbra's `module.json` still says 0.55.0.
- Wall Profile's checkout says 0.9.0. Foundry keeps Slow Doors off while Wall Profile's version is below 0.8.0, so e2e runs need that checkout current.
- A stale GM login in the test Foundry makes `npm run test:e2e` fail at login. Stop leftover headless browsers and rerun.
