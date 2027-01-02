# Changelog

## Unreleased
- **A rattle is easier to see.** It is four shakes that fade slowly, where it was two quick ones. `api.rattle`'s `times` is 4 unless given, and each shake lasts about a tenth of a second.
- **Louvres: Bars at 1 is one board, and Bars at 0 reads Auto.** Both picked a number of slats for the door's width, with nothing to say so.
- **The guided test reports two checks correctly.** Walk up to the door said "shut" when you pressed Walk away before it had finished looking, and Open the door could miss "opening" when pressed again while it was still shutting the door.

## 2.4.0
- **Wall heights apply from Foundry's Wall Palette.** Changing Wall Top, Wall Bottom, Door Top or Door Bottom there and pressing Apply did nothing. The rows also follow the selection: they kept the first wall's heights when you selected another.
- **Animation Duration and Door Animation Strength have the kit's slider and number box.** Drag either one, or type in the box. Duration's slider runs from 100 to 5000 ms, and the box takes any longer time.
- **The Light, Sight and Sound proximity distances can be dragged sideways**, as every other number in the wall window can.
- Panel kit 4.3.0: the kit gives Foundry's own numbers their drag and sliders, so Slow Doors no longer carries its own code for them. A drag saves once, on release.
- **Each height slider moves only with its own number.** Moving a wall height used to slide the other three. Door Top, Door Bottom and Wall Top now share one scale.
- **A door height keeps its number when the wall gets shorter.** The row shows "Limited to 6 ft" while the wall limits it. The box used to change to the wall's height and stay there after the wall was raised again.
- **A wall height stops at the other one.** A Wall Bottom typed above Wall Top used to overwrite Wall Top.
- **Reset Test takes the check's answer back**, so a check you reset counts as not done.

## 2.3.0
- **An empty checkbox in the wall window has an outline** in Foundry's dark theme.
- **An open window follows a change of Foundry's theme.** Its labels and its pinned top and bottom kept the old theme's colours.
- **The mouse wheel scrolls the wall window over a slider.** It used to change the slider. Drag the slider or its number box to set it.
- **The wall window edits the door live.** A slider or a number moves the door on your screen as you drag or type, and saves once you let go. Update Wall keeps the changes. The close button and Escape put back what the window opened with. Pasted settings, Destroyed, Save as World Default and the name an unnamed door gets stand.
- **Every section of the wall window folds**, with Compact Wall Configuration off too. Foundry's own sections start open once: the shared panel kit now remembers them.
- **The wall window reads properly in Foundry's light theme.** Its pinned top and bottom were dark, with dark text on them. Defaults, units and small notes have more contrast in both themes.
- **Each section folds from its top left corner.** The box's edge runs down from the arrow, and a folded section is its title and a straight line. The boxes have more room inside, and section titles have no icons.
- **The groups inside a section have full-size titles**, with their rows indented underneath.
- **Greyed-out rows are easier to read.** They show at 70% strength, up from 45%.
- **Units stand inside their number boxes**, and the boxes in our sections end level with the menus.
- **Another GM's change shows in the open window**, and stays when you close it.
- **Apply Wall Changes Immediately is gone from the settings.** It is always on.
- **Use Elevation is gone from Proximity.** It is always on: a door saved with it off now measures in 3D too, where the scene's Advanced Vision is on. A token far above the doorway no longer opens such a door.
- **Rows that cannot apply to the door's animation type are hidden.** They were greyed. A row that waits on another row's value stays greyed and usable.
- **A new animation type, its image and its name go back together** when you close the window.
- **Beside an older Wall Profile (2.1.0 or earlier) or Wall Murals (0.77 or earlier), the sections keep their order** and each change saves once.

## 2.2.0
- **Wall Murals 2.0.0 has a new module id, `wall-murals`, and Slow Doors reads that id alone.** Update the two together: a Wall Murals before 2.0.0 (`penumbra-wall-murals`) no longer reaches a door, and murals from it are set up again. The rule for murals from before 0.10.0 is gone.
- **A barred door's bars stay solid under a see-through mural.** The bars act as a mask: the mural's picture and base show between them. A barred door with a see-through mural showed the picture alone before; set Bars to 0 for that. `api.glassParts` is no longer asked of Wall Murals.
- `api.doorPieces` gives a door's `bars`, `[{ segment, bottom?, top? }]`, so Wall Murals draws them in its shadows and its view.

## 2.1.0
- The pencil that Monk's Wall Enhancement adds beside Wall Coordinates stays when the wall window redraws. It went with the old copy of the row.
- **Three new macros in the Slow Doors Macros compendium:** Reveal secret door, Locked look and Jammed door.
- **Blast doors shudder.** A rattle knocks a shut Blast door in its frame, still whole and still blocking. Before, `api.rattle` and the macros that use it left it still.
- **New for macros:** `api.resolveDoor`, `api.getSolid` and `api.controlDoor`. The ready-made macros use them, do what they did before, and need this version. Imported copies of the older ones keep working.

## 2.0.4
- **Proximity doors work on a scene the active GM isn't viewing.** Only the active GM's client watched for tokens, and only on the scene it had open, so the doors of any other scene stayed as they were. Now another GM who views the scene watches its doors, and with no GM there one player's client does and asks the GM's to move them. A GM must still be connected.
- **Wall Coordinates stays at the top of the wall window** with Name and Levels, as it should. Foundry's box for it has no field name, so it scrolled away.
- The refresh at the start and the end of a door's movement does less work: calls that repeated what Foundry's own refresh does are gone, and so are `api.refreshOptions` and `api.setRefreshOption`, which switched them for testing.

## 2.0.3
- **The checks panel keeps its own look and wording beside another module's copy.** With Penumbra on at another version, the older panel's styles squeezed the check titles into a narrow column and changed some labels (foundry-test 0.12.1).

## 2.0.2
- **The checks panel has three pages: the test library, a test and a check.** Each check states its initial conditions and the result to expect, and a new test opens on its first check. **Open test library** in the settings replaces Open test scenes. A world that holds the old test scenes keeps them: delete their folder to import the new ones.
- **A pass can have a note, as a failure can.** Pass with note stands under Pass. The results page has **Copy results** and **Export results**, which saves the answers and notes as a file.
- The test turns on Slow Doors for Every Door while it runs, so its doors move in a world that has it off.
- The panel and the e2e tests come from foundry-test 0.12.0.

## 2.0.1
- `module.json` gives the install address of Wall Profile, so Foundry can install it with this module.
- **Panel kit 2.0.0.** A menu closed by a choice drops its listeners, so the door menu in the wall window takes every choice; before, every second one was lost. The kit's form rows and rows built from field descriptions come with it, and Slow Doors uses none of what the kit removed.

## 2.0.0
- **Penumbra, Wall Profile and Slow Doors release together as 2.0.0.** Penumbra and Slow Doors read every height and edge change through Wall Profile's new API, so both need Wall Profile 2.0.0, and Slow Doors works with Penumbra from 2.0.0. Update all three together.
- **Perceptive's door movement stays off on a Slow Doors door.** Saving a door with both set turns Perceptive's swing or slide to None and tells the GM, and the field is locked in the wall window. A door with Slow Doors unticked keeps it.
- The Slow Doors section of the wall window sits under Foundry's Door Animation.
- Ticking Loop on a locked door says that the door must be unlocked first.
- Unticking Loop and ticking it again at once no longer leaves the door open.
- **`api.debug` holds the diagnostics.** Their old names on `api` keep working for one release line.
- An error in one part of Slow Doors no longer stops the parts that start after it.
- The entry file is `scripts/slow-doors.js`. Return to Setup after updating so Foundry reads the new path.
- **Wall Profile and libWrapper are required.** `module.json` moves both from `recommends` to `requires`, with Wall Profile 0.9.0 as the minimum. Wall Profile conflicts with the Wall Height module, so a world that runs Wall Height can no longer run Slow Doors. A scene with Advanced Vision off, and a wall with no height set, behave as before: full height.
- **Wall Profile holds the heights of door edges.** Slow Doors registers each piece, lintel and light copy with Wall Profile by edge id and unregisters it when the edge goes, and registers as the provider that looks under its own door walls. Its sweep code reads a piece's bounds back from Wall Profile. Every other edge it places (a reveal funnel, a piece with no bounds of its own) is registered with the role `other`.
- **No height markers on edges.** Slow Doors no longer writes `edge.slowDoorsPieceBounds` or `edge.heightBounds`; a reader asks Wall Profile (`edgeBounds`, `edgeRole`). Penumbra 0.56.0 is the first that does, and `module.json` names it as the minimum Penumbra. The `slowDoorsLight` and `slowDoorsReveal` tags and `api.managesWall` stay.
- **The `slowDoors.edgesChanged` hook is gone.** Wall Profile fires `wallProfile.edgesChanged` when a door's edges change, once a tick. Slow Doors tells Wall Profile when it holds a door's own Edge open or hands it back (`edgesChanged`). A macro or module that listened for the old hook listens for Wall Profile's; it carries no door.
- Light-only door edges are placed while Wall Profile says a module reads them (`lightEdgesRead`). Slow Doors no longer asks whether Penumbra is active.
- Slow Doors answers Wall Profile's questions about a wall's window as a provider: whether it saves each change itself (`appliesWallChanges`) and which fields are its own (`ownsConfigField`).
- `compat/wall-profile-adapter.js` is Wall Profile's client adapter, vendored unchanged; a unit test compares it with the published file. `compat/wall-profile.js` is built on it and loses its copies of Wall Profile's rules: the sweep span, the inclusion rule, the flag paths, the fieldset lookup, the level-base fallback for the ground and the push-factor arithmetic.
- A token's height for ceilings is its eye above its feet, from Wall Profile alone; the fallback to the token's depth × the grid distance is gone.
- An error inside Wall Profile's API now surfaces in the console; before, Slow Doors swallowed it and treated the wall as full height.
- The paths for a missing libWrapper are gone: the start-up warning, and doors that stayed solid in place of the reveal. Lights follow a moving door at the rate the Quality setting allows; the slower rate for Penumbra older than 0.11 is gone.
- `scripts/core/` holds the module's pure geometry in 13 files, moved unchanged out of `slow-doors.js`, and the release zip ships `scripts/`.
- `tools/dependency-rules.mjs` checks the dependency rules of `docs/architecture.md`, and a unit test fails when a file gains a breach beyond `test/unit/dependency-breaches.json`.
- **The Slow Doors Test Scenes compendium** holds ten scenes with 22 checks: every door type, sight, light, walking through, proximity, locks, events, ceilings and the wall window. **Open test scenes** in the settings lists them, with Penumbra's when it is on. A panel sets up each check and says what to look for. `test/scenes/doors-check-macro.js` is their source.
- e2e runs on foundry-test 0.9.0, which can log in to Foundry 14, against the shared world `foundry-test` (`npx foundry-test create-world`).
- Tests sit in `test/unit` and `test/e2e`. `npm test` runs the unit tests under vitest (`node test/run-all.mjs` is gone); `npm run test:e2e` runs a smoke test against a real Foundry through `foundry-test`. Run `npm install` after pulling.
- `node tools/release.mjs` builds the release zip from an allowlist and fails if `test/`, `package.json`, `package-lock.json` or any `node_modules` entry but `panel-kit` gets in.
- The panel kit is the `panel-kit` npm package (`github:rune-goblin/panel-kit`, pinned in `package.json`), loaded from `node_modules/panel-kit/`; the `kit/` folder is gone. Run `npm install` after pulling. The release zip carries `node_modules/panel-kit/` and still leaves out the rest of `node_modules`.
- **Heights come from Wall Profile.** Slow Doors reads and writes every height through Wall Profile's API (`game.modules.get("wall-profile").api`), asked for each time a feature runs: wall tops and bottoms, a token's eye, a sweep's span, the ground for seeing under, and the token height that ceilings hold. `compat/wall-profile.js`, the one file that talks to it, replaces `wall-bounds.js`, `compat/wall-height.js` and `compat/enhanced-wall-height.js`. Scenes made for Wall Height load with full-height walls.
- `wall-profile` takes the place of `wall-height` in `module.json`. Walls saved with Slow Doors' own wall height (`flags.slow-doors.wallBounds`) load at full height.
- The wall window's height section is now called **Heights**. Wall Top and Wall Bottom save through Wall Profile and hide its own two boxes.

## 1.47.42
- **Wall Murals can draw Slow Doors' own door types** (Jarminator and the Murals chat, 12-07). `api.doorPieces` now gives each piece its slice of the door picture (`u`, the same slice Slow Doors draws it with) for **Louvres** (each slat), **Curtains** (each fold), **Airlock** (the shell's sections), **Sci-fi** and **Blast** (each fragment, with its own `bottom` / `top` when Height Scatter lifts it), and **Garage** reports one rising panel, as Ascend does. While Murals draws such a door for a token, all its pieces leave that token's sight sweep, as for Swing / Slide. Not yet: Iris (blades hang overhead) and Revolving (each wing shows half the picture), and Sci-fi pieces grown past 100% (they float overhead).
- **Old setting names no longer read** (Jarminator): the old Close Echo checkbox (`closeEcho`), bar Randomness / Seed standing in for a Blast or Sci-fi door's own (from before 1.26), the Airlock-only Ceiling (`airlockCeiling`, 1.44.0–1.44.2) and Roof Opacity (`roofFade`). A door last saved under one of those now shows the setting's default: Closing Echo 0, Fragments Randomness / Seed 0, Ceiling off, Overhead Opacity 25%.
- Piece Scale's help no longer mentions Solid fragments (removed in 1.47.35): grown Sci-fi pieces block nothing.

## 1.47.41
- **A ceiling stops a token's head, not its feet** (Jarminator 2026-12-04: rising from below, a 5 ft token went up to the 8 ft roof before it was stopped, and the roof showed from inside). Rising under a held ceiling, a token now stops where its head meets it: feet at the ceiling less the token's height, so a 5 ft token under an 8 ft roof rises 3 ft. Its height: Wall Height's own token height when set, else the token's depth (its Z size) × the grid distance; when neither is known, just under the ceiling as before. A token whose head is already at or past the ceiling doesn't rise. Coming down from above is unchanged (it lands on the roof).

## 1.47.40
- **Ceilings that hold tokens** (Jarminator 2026-12-04). Foundry never checks a change of elevation against anything, so a caged token could simply fly up out of a Closed Ring. Two new door settings, off by default: **Ring Roof** (Sci-fi with Closed Ring: an invisible roof at the ring's top while the ring stands) and **Ceiling Holds Tokens** (Airlock and Revolving with Ceiling: the roof at Door Top). A move that would take a token up through such a ceiling inside its footprint, or down through it from above, stops at the ceiling with a warning ("… is stopped by a ceiling."): from inside just under it, from above on it. Everyone is held, the GM too, unless unconstrained movement is on in the token controls. Checked before each move on the mover's own client (V14's `preMoveToken`: the move is cancelled and the token moved again as far as the ceiling); nothing runs per frame.

## 1.47.39
- **Fix: a Closed Ring let a raised token walk out** (Jarminator 2026-12-04: a 10 ft Sci-fi ring held a token at 0 ft but not at 5 ft). With heights on, a moving door piece stopped a token only when the token's whole height fitted inside the piece's band, so a token whose head reached above Door Top slipped through. For movement, a piece (ring edges included) now stops a token whose feet are within its band: from its bottom up to, not including, its top. A token flying at or above Door Top still passes over it. Sight and light keep Wall Height's rule.
- **The Slow Doors sliders now change the door while you drag**, not only on release: each saves as it moves, at most once every 120 ms (as the Wall Height rows already did); releasing saves the final value.
- **Fix: door icons in the dark.** The icon retest of Slow Doors' doors needed the spot by the door to be lit, so with no light near a token saw no door icons at any Darkness Level. A spot in a token's line of sight now counts, lit or not. Secret doors and the 3D sight-line check work as before.

## 1.47.38
- Panel kit 1.10.1 (from the kit page, sha256-checked; was 1.8.0). 1.10.0: the kit's number boxes take any value (`step="any"`, no min / max), so a value off a box's step can no longer stop a sheet saving; Tab goes box to box; no dead zone on curved sliders. 1.9.0 and 1.10.1 are for Penumbra and Wall Murals only.
- Typed numbers on Slow Doors' plain sliders (Bars, Fragments, …) are still kept in range: the range now comes from the linked slider, since the kit's box no longer has one. The Seed boxes take any value too (rounded, 0–9999).

## 1.47.37
- **Fix: Proximity and Reverse Proximity sight on Slow Doors doors while they move or stand open** (Jarminator's report 2026-11-30). A door's pieces took the wall's Proximity distance as the wall document stores it (feet), while Foundry measures it in pixels (as the wall's own Edge carries it). So a 14 ft Proximity door's pieces counted 14 pixels: Proximity blocked from the click until the door was shut again (black), Reverse Proximity never blocked (the doorway vanished). Pieces now carry the wall Edge's own distances.
- Panel kit 1.8.0 (from the kit page, sha256-checked; was 1.6.5): `kit/` now also holds `preview.js` (1.7.0, the shared preview card and window) and `fx.js` (1.8.0, shared image motions), which `kit.js` imports. Both are for Penumbra and Wall Murals; nothing to change in Slow Doors.

## 1.47.36
- **Slow Doors Macros: the macros chat's full set** (18 macros), dropped in as delivered: new **Closed ring** (Effects; Sequencer: an energy fence joining the landed pieces and / or a shimmering floor circle while a Sci-fi door's Closed Ring is up; Opened / Closing events); **Cage** now switches the Closed Ring (`api.setSolid(id, { ring })`); Airlock cycle, Auto-close, Bash it down, Chain reaction, Door control, Pick the lock and Relock on close lock and unlock through `api.setDoorState` (a player's change goes to the GM). `macros/`, `packs/macros` and `packs/_source/macros` rebuilt together. No Slow Doors code changed.

## 1.47.35
- **Solid fragments removed** (Jarminator 2026-11-29: "has never really worked"). Foundry stops a token only where its centre's path crosses an edge, so small Blast / Sci-fi pieces rarely lay on it. For a cage, Closed Ring (Sci-fi). The old `fragmentsSolid` flag stays saved, unread: fragments block as bars do (sight and light, not movement), and grown Sci-fi pieces floating overhead block nothing.
- A shut Sci-fi door with Closed Ring on can't be walked through (Solid fragments did that before), so a caged door stays a cage when shut.
- `api.setSolid(doorId, { fragments })` is gone: it changes nothing and says to use `{ ring }`. Cage (the macros chat's) should switch `ring`.

## 1.47.34
- **Fix: a hole in the Closed Ring where a wall crosses it.** A ring edge whose middle lay past a nearby wall was dropped whole (as fragments are, so they don't block the next room), leaving a gap between the ring and the wall (zigzag walls through the ring, 2026-11-29). Now such an edge is cut where it meets the wall: the ring runs up to the wall and the wall closes the rest. An edge wholly past a wall still places nothing.
- `api.setSolid(doorId, { ring: true / false })` switches a door's Closed Ring (a player's change goes to the GM, as for `bars` / `fragments`), so a Cage macro can lock a cage tokens can't slip out of.

## 1.47.33
- **Closed Ring now stops tokens, not sight** (Jarminator: "an impassable one, not a visible closure"). A landed Sci-fi ring gets movement-only edges along each piece and across each gap, so no token slips through anywhere. Sight, light and sound pass between the pieces as before. It uses the wall's own Movement, even on a walk-through door. 1.47.31's ring blocked sight and light instead.
- **Density goes down to 25%** (was 100%–400%): fewer, wider-spaced pieces; never fewer than 2.

## 1.47.32
- **See-through removed** (Jarminator 2026-11-28): no See-through group in the wall window (its tick and See-through Parts). Without Wall Murals a door and its bars block as the wall says: bars are just bars, as before glass. A door is see-through only while its Wall Murals mural lets light through (`api.tintsLight`), and on a barred door Murals says which parts (new handshake `api.glassParts(wall)` → `"bars"`, the default, or `"gaps"`; until Murals has it, the bars are see-through too, as Slow Doors' default always was). Doors saved with the old tick keep their `glass` / `glassBars` flags, unread: **a door that was see-through only by that tick now blocks.**
- Gone with it: the wall window's hand-over note ("Set by the door's mural") and its refresh on Murals' hooks; compat `muralOwnsGlass`.

## 1.47.31
- **Density** (Fragments, Blast and Sci-fi): multiplies the number of pieces, 100%–400% (up to 160 pieces). Smaller gaps; more pieces cost more while the door moves.
- **Closed Ring** (Fragments, Sci-fi, off by default): once the pieces have landed, short edges join each piece to its neighbour, so the ring stops sight, light and sound like a wall. Tokens still pass between the pieces unless Solid fragments is on. The ring closes as the pieces land and opens as they leave; with Height Scatter each join stands from the lower piece's bottom to the higher one's top. Not while pieces float overhead (Piece Scale over 100%).
- **Fix: macros using `api.setSolid` (e.g. Cage) failed for Trusted players and below** ("User … lacks permission to update Wall"). V14 lets players change a door's open state, so Slow Doors' permission check (asked without the change) said yes and the flag write was refused. It now asks with the change itself, and a player's change goes to the connected GM as intended.
- Panel kit 1.6.5 (from the kit page, sha256-checked): tighter Game Settings rows whose spacing no longer jumps after a click (1.6.3–1.6.5), indented sub-group titles, one clipboard for Copy / Paste across modules (1.6.4). Nothing to change in Slow Doors.

## 1.47.30
- Panel kit 1.6.2 (from the kit's page, sha256-checked; was 1.6). 1.6.1: a weighted slider with a numeric "none" end starts its curve one step from that end, so on Door Top and Door Bottom the first real height sits right beside ∞. 1.6.2: Game Settings rows are roomier, with one line of description under each title (Slow Doors' six settings already have their short lines). 
- **Seeing under raised doors uses Enhanced Wall Height's ground** when EWH runs (`api.floorAt({ poly })`, EWH 0.5.2, its answer to Slow Doors' flag): Slow Doors' pushed edges and EWH's strips always meet on the same ground, terrain included once EWH has it. Without EWH, or without an answer, the base of the sweep's level as before. New `compat/enhanced-wall-height.js`.

## 1.47.29
Last of three builds handing bars' and glass's looks to Wall Murals.
- **Glass is now See-through.** The wall window's Glass group and tick are called *See-through*: the door stops movement (and sound, as its wall says) but not sight or light. *Bars and Glass* is now *See-through Parts* (Bars / Gaps), doing what it did. Flags keep their names (`glass`, `glassBars`), so every door keeps its setting.
- **Slow Doors draws no glass look any more:** Tint, Strength, Frost and the presets are gone from the wall window, and with them the screen copy (FrostGrab), the glass overlay, Frost's blur, the old scene-layer tint (no WebGL2), `api.glassTest` and the light filter Slow Doors wrote on edges for Penumbra (`edge.lightFilter`). Tinted, frosted or stained glass and the coloured light through it are a Wall Murals mural with Glass. Without Murals a see-through door is clear glass. Old Tint, Strength and Frost values stay saved, unread.
- With Gaps, the gaps no longer place edges: they blocked nothing and only carried the light filter.
- Unchanged: a mural's Glass box makes a door see-through, a mural drawing the door's sight makes it solid in the flat view (1.47.27), `api.leavesGlassViewToMurals` (now true for every door), `slowDoors.edgesChanged`, `edge.heightBounds`.
- Penumbra's shared conventions (rev. 2) still describe Slow Doors writing `lightFilter` and its Frost: a note for the Penumbra chat.

## 1.47.28
Second of three builds handing bars' and glass's looks to Wall Murals.
- **Picture bars removed.** The world setting *Bars from Image*, each door's *Bars Image* row, `image-bars.js` and the sample `assets/samples/bars-grille.webp` are gone; `api.doorPieces` no longer has `barsImage`. Bars from a picture, and the 3D view through them, are Wall Murals' own (its door mural, Sight from the image). A door that had a Bars Image now has its classic bars (Bars, Bar Width, Randomness), or none; its old `barsImage` flag stays saved but is never read.
- Slow Doors no longer asks Murals `castsDoorLight` or listens to `penumbraWallMurals.doorLightChanged`: those were only for picture bars. A mural door whose light Murals casts should have its wall's Light set to None (as Murals' *3D bars* switch already asks).
- Classic bars, Solid bars, Bars and Glass and 1.47.27's rule (while Murals draws a door's sight, all its pieces step aside for that token) are unchanged.

## 1.47.27
First of three builds handing bars' and glass's looks to Wall Murals.
- **While Wall Murals draws a door's sight for your token, every piece of that door steps aside** for that token's sight, not only bars made from a picture: leaves, classic bars, panes and fragments, and the door's own wall edge while it's shut. Murals' view (its eye shadow) then decides what's seen through the door. Asked live once per door per sweep (`api.coversDoorSight(wallId, viewer)`), only for walls that carry a mural. Only Swing, Swivel, Slide, Ascend and Descend doors (the types whose pieces Murals can draw from `doorPieces`): on Slow Doors' own types the pieces always stay.
- **A door whose mural draws its sight is never see-through in Slow Doors' own flat view,** even with Glass ticked or the mural's Glass box on: whenever Murals isn't drawing it (no token selected, Murals off), it blocks as a solid door, or by its classic bars. So nothing is ever seen that the door would hide without Murals.
- Any change to a door's mural now places the door's pieces again (before: only doors with a Bars Image), so the flat view follows the mural at once. Murals' flags are read only in `compat/wall-murals.js`.

## 1.47.26
Tune-up: old code removed, nothing players see changes.
- Removed helpers nothing called any more: the old reveal boundary and reveal circle (the reveal funnel and the iris's own reveal replaced them; the tests that built reveal edges with them now take them from `test/fixtures/old-reveal.js`), `visibleSegments`, and two unused constants (`ROOF_FADE_ALPHA`, `EDGE_FRAME_MS`, whose note gave the wrong rate).
- Lintels no longer carry the unused `floor` field in `edge.slowDoorsPieceBounds` (looking down has reached the ground since 1.47.8). The agreed fields for Enhanced Wall Height (`bottom`, `top`, `frame`, `lintel`) are unchanged.
- `compat/wall-height.js`: notes say which parts were read from Wall Height 4.1.2's source and which were checked in Foundry against 7.0.8 (the version in use).
- An unused string (`SLOWDOORS.WallConfig.Enabled`) is gone from lang.
- A comment describing `revealEdgeInclusion` had drifted above another function; it's back above its own.
- Glass and picture-bar code is untouched (it goes in the hand-over to Wall Murals).

## 1.47.25
- **One field for picture bars.** The *Bars from Image* tick is gone: setting a door's **Bars Image** turns picture bars on (with the world setting *Bars from Image* on); empty = classic bars. A door's own picture is no longer read for bars. Its hint says the 3D view comes with Wall Murals (its *3D bars* switch).
- **One owner for a door's glass look.** A door whose mural draws its sight from its picture (Murals 0.15.19's `api.drawsDoorSight`) gets no tint, Frost or light filter from Slow Doors, Glass box ticked or not, and its Glass rows show as handed over. So Slow Doors' tint no longer draws the doorway's square over Murals' 3D view. It doesn't make the door glass: its bars still block whenever Murals can't draw the view.
- Slow Doors places a door's pieces again on Murals' `penumbraWallMurals.doorLightChanged` (its picture finished loading, the live preview), so its bars let light by or block it as `castsDoorLight` now says.

## 1.47.24
- **Frost keeps the glass's edges crisp.** The view through glass was masked to its wedges and then blurred, at Frost's lowered resolution, so the edges of the bars (or a door's ends) came out rough and jaggy. Now the view is blurred first and then cut by the wedges: blurred inside, crisp at the edges.
- **A door with a mural's Glass on is a glass door,** whatever Slow Doors' own (dimmed) Glass tick says. Unticking that tick had made the door's bars solid under Murals' glass, while Murals still tinted the gaps. With the mural's Glass off, the door's own tick decides again.

## 1.47.23
- **Barred Ascend, Descend and Garage doors: the bars move with the door.** Their bars stood in the doorway at full height the whole way and popped off when the door was fully open (and back at the start of closing). Now each bar carries a height band that rises with an Ascend or Garage door (its bottom lifts by the share opened) or sinks with a Descend door (its top lowers), so they're seen under (or over) as they go, by the same see-under rule as every other piece. A bar in the door's line that has risen off the floor is seen under by its own bottom (README, *Heights*).
- `api.doorPieces` adds `barsImage`: the door's Bars Image while Bars from Image is on for it, for Wall Murals to draw its 3D view from the same picture.

## 1.47.22
- **Bars Image** (temporary, under Bars from Image in the Bars group): a picture of the bars seen from the front, read across the whole doorway, used instead of the door's own picture. So bars can be tried without changing how the door looks. A sample to try: `assets/samples/bars-grille.webp` (nine bars, three crossbars; flat sight uses the upright bars).

## 1.47.21
- **Bars from Image finds bars in the portcullis sample.** 1.47.20 counted a column as a bar only when it was at least half opaque across the door's thickness. Seen from above, the portcullis is a rail every column crosses (25 % opaque) with posts a little thicker (38 %), so it found none and the door quietly kept its classic bars. A column is now a bar when it's more opaque than the middle between the picture's least and most opaque columns; a picture whose columns are all alike has nothing to split (the console says so once).

## 1.47.20
- **Bars from Image** (world setting, off by default; then a door's own *Bars from Image* tick in the Bars group): Swing, Swivel, Slide, Ascend and Descend doors take their bars from their own picture. Opaque columns block sight, light and sound, see-through ones are gaps (a portcullis, a grille). The picture is read once in the background; until then, or for a picture with no gaps, the door keeps its classic bars. Everything else bars do (shut doors keeping their pieces, Solid bars, Bars and Glass) works the same.
- **With Wall Murals:** while Murals says its eye shadow draws that door for your token (`api.coversDoorSight`), the door's image bars leave that token's sight and Murals' 3D view takes over; while Murals casts the door's light from its image (`api.castsDoorLight`), the bars let light by. Both are asked live; without them (older Murals, Murals off) the flat bars apply.
- All of it is in `image-bars.js` and three marked places in `slow-doors.js`: with the setting off, nothing in it runs.

## 1.47.19
- **Panel kit 1.6:** compact Game Settings (Slow Doors' rows on one line each, the description behind a (?), a short description after it). Kit 1.5's pieces replace Slow Doors' own copies: sub-groups (`ui.sub`, same keys, so open / closed carries over), dimming by Animation Type (`followSelect`), Glass handed to Wall Murals (`handOver`, now also refreshed live on Murals' glass change and wall updates), the on / off box in the legend (`ui.legend`), typed saving (`fieldValue`), percent rows that keep the 0–1 share in their own field (`ui.range` scale: Bar Ratio, Piece Scale, Height Scatter, Overhead Opacity, Glass Strength, Glass Frost), and the scroll keeper (`keepScroll`, shared with Wall Murals in the same window).
- Percent rows are now the kit's weighted rows (a typed box beside the slider); a typed value outside the row's range is kept within it.

## 1.47.18
- **The ground for seeing under and looking down is the sweep's own level** (Enhanced Wall Height 0.5.0's rule): the base of the level the token is on, else the viewed level's, else 0. A token on another level than the one being viewed is no longer seen under from the wrong floor.
- **Proximity / Reverse Proximity door walls:** a piece, lintel or shut door wall that lets this viewer through by its threshold isn't pushed for seeing under or looking down (it isn't there for them). Pieces already carried the wall's threshold.
- The eye stays the token's losHeight (Wall Height's span on a token can be its feet alone, 1.47.3).

## 1.47.17
- **The Slow Doors Macros compendium** (from the macros chat): 17 ready-made door macros (knock, pick the lock, bash it down, relock on close, auto-close, chain reaction, airlock cycle, alarm, cage, door control and more) in folders. Players have Observer on the pack. `macros/` holds them as files with `README.md` (what each does, which event to tick) and `RECIPES.md` (patterns for your own). Their sources and the pack builder stay out of the release.
- **`api.setDoorState(doorId, "open" | "closed" | "locked")`**: like `setSolid`, the GM's change applies at once and a player's goes to the connected GM (warning when none is). The ready-made lock macros use it.
- **Players can run a door's macros.** Core runs a Script macro only for someone with at least Limited ownership of it, so a GM's world macro on a door (Rattle included) did nothing when a player set it off. A Script macro in a door's Macros list (only a GM edits that list) now runs for that player the way core runs one; what it does still goes by the player's permissions.
- **Locking or unlocking a shut door no longer replays its closing** (the whole close animation, and the Closing / Closed macros fired again).

## 1.47.16
More moving-door speed, from the same Performance recordings (2026-11-14):
- **Door icons are no longer retested for every door on every frame while a door moves.** Each door's answer is kept 200 ms, but the kept answers were thrown away whenever any token refreshed, which Foundry does on every visibility refresh. Now they're dropped only when a token actually moves or changes elevation (and, as before, when walls or tokens change).
- **Token hiding runs once a frame, not two or three times.** The moving door also called it itself, before Foundry's own pass in the same frame, with last frame's vision.
- **Door Motion Quality Medium moves every door's blocking about 30 times a second** (before: every frame for ordinary doors, 30 a second for many-piece doors). Each move rebuilds your tokens' vision, the biggest remaining per-frame cost. Pictures still move every frame; High is unchanged (every frame).
- **A door's settings are read once per frame** instead of many times (shapes, icons, sight sweeps, proximity, pictures), and read afresh when the wall changes.
- **Sight sweeps read only a shut door's wall height** instead of all its settings.

## 1.47.15
Speed: Jarminator's Performance recordings (2026-11-14) of Iris door 03, Iris door 04 and Slide door 02 looping showed where a moving door's time went.
- **Moving doors no longer make Foundry redo every crossing in the scene, once per piece, every frame.** To keep the sight sweep right where a moving piece crosses a wall, Slow Doors records each piece's crossings with the edges near it. It asked Foundry's `canvas.edges.getEdges()` for those edges, and in V14 that call first redoes the crossings of every edge in the scene. With one call per piece, that was most of a moving door's cost: about 23 ms a frame for Iris door 04 and 10 ms for Slide door 02. Now the edges near the whole door are gathered once per frame from the collection itself, and each piece is checked against that short list (and against the door's other pieces placed in the same frame, as before).

## 1.47.14
- **Compact wall window: the pinned top keeps up with a redraw.** When the wall is saved while its window is open (Enhanced Wall Height 0.4.11's Live Wall Points saves as you drag a point), Foundry redraws the window's fields, but the pinned block (Name, Wall Coordinates, Levels) still held the previous render's copies and kept them: Levels showed twice (pinned and under Wall Coordinates) and the pinned Coordinates could show the old points (reported by EWH, 2026-11-11). Before pinning, stale copies with a fresh one elsewhere in the window are now dropped, and the fresh ones are pinned.

## 1.47.13
Speed: Jarminator's checks (2026-11-11) found the glass view tint cost 3–7 fps on its own (about 17 with other modules) whenever a token was selected, even with every door still.
- **Glass is drawn the way Wall Murals draw theirs.** The view through a glass door used to be a layer redrawn every frame through three filter passes (a soft-edge blur, a mask from Foundry's vision texture and a Multiply filter), over the whole view through the glass. With WebGL2 it's now drawn as Murals (0.13.1+) draw their glass: on the overlay above everything, one copy of the finished picture per look (Tint and Frost), coloured by the sprite's tint (the colour mixed toward white by Strength, as the light filter and Murals' tint), blurred by Frost, cut out by the wedges through the glass inside each viewer's line of sight. Its edges are crisp instead of softened. The masks change only when vision does. Without WebGL2 the old layer is kept.
- **Glass views off screen cost nothing:** while none is on screen, the overlay (and its screen copy) is skipped.
- **The screen copy is flipped when it's taken from the screen itself** (as Murals' grab), so Frost and the tint show the view the right way up whichever way Foundry draws the stage.
- **Proximity doors are checked five times a second, as meant, instead of every frame.** PIXI hands each ticker listener a frame ratio, not the ticker, so every frame counted as a whole check period (about 1 ms a frame in the test scene, whose Sci-fi doors are proximity doors by default). The frost refresh and the Perceptive peek look's fade had the same slip (they assumed 60 fps).

## 1.47.12
- **No more one-frame wedge at the free end of a raised door.** A leaf just starting to swing (or just about to shut) still counts as standing in the door's line for a frame, and is seen under like the wall. It was pushed from where it actually was, a pixel or two off the line toward the viewer, so its free end landed a few pixels short of the wall's see-under line: a thin wedge along the far side and bottom edge of the shadow, away from the hinge, just after the click and at the very end of a close (Jarminator, 2026-11-11). It's now pushed from its spot on the door's line.
- The Debug log of the shut-wall push skips walls that stand on the ground (it listed every door).

## 1.47.11
- **The shut door's wall is pushed at rest, for real this time.** In V14 a wall's Edge carries the WallDocument itself as its `object`, not the Wall on the canvas, so 1.47.9 / 1.47.10 looked for `object.document`, found nothing and skipped the shut wall (Jarminator's console check, 2026-11-11). Both are read now.

## 1.47.10
From Enhanced Wall Height's trace of 1.47.9 (door wall 8–108 ft, eye 29.45): the shut door's wall was never seen under at rest (1.001×, expected 1.373×); the 1.374× during a swing came from the door's pieces.
- **The shut door's wall is found by its Wall**, not by matching the edge's id to the Wall's, and whether Slow Doors runs the door is asked of the wall each time instead of a list built once (which could be built before the walls were drawn). So a still, shut door is pushed in every sight sweep, including after loading with no door ever moved.
- `api.managesWall(wallId)` asks the wall directly too (a lookup and a flag).
- With the client setting *Debug* on, the console shows what the shut-wall push did (eye, ground, Wall Bottom / Top, k, pushed), at most twice a second per door.

## 1.47.9
For Enhanced Wall Height 0.4.8 (agreed split: Slow Doors owns its door walls' seeing under in every state; EWH keeps its strips and token hiding):
- **The shut door's wall is seen under too.** Under a raised wall (Wall Bottom above the ground), an eye within the wall saw under the door's pieces while it moved, but a shut door's wall went back to plain Wall Height and blocked right at the wall: without EWH the view stepped in at the end of every close. Now the shut wall is pushed by (eye − ground) / (eye − Wall Bottom), the same as its pieces; a line pushed right out of the sweep's box is dropped.
- **`api.managesWall(wallId)`**: true for every Slow Doors door wall, in any state (a Set, rebuilt after wall changes or the Every Door setting), so EWH skips its own see-under there instead of both modules moving the same wall.

## 1.47.8
From Jarminator's first look with Enhanced Wall Height's lintel strips (a door 11.5–19.5 ft in a wall 8–108 ft, tokens at 15–30 ft):
- **Looking down through a doorway reaches the ground.** The wall above the doorway was pushed back only to where the line of sight met Door Bottom, not the ground, so a dark wedge stood in the doorway between that line and EWH's strip (which uses the ground), and the gap nearly closed for a higher token. It now looks down to the ground, the same rule as seeing under a raised wall, with Door Top as the bottom.
- **Pieces out of the door's line are seen under too.** A swung leaf (or raised fragment) above the ground blocked right where it stood for an eye within its height; now it's seen under by its own bottom, as EWH does for raised walls. One rule for every piece and lintel (README *Heights*, 5 and 6).

## 1.47.7
For Penumbra – Wall Murals 0.13.1:
- **Mural glass takes over the view.** On a door whose mural's Glass is on (`tintsLight`), Slow Doors now draws no view tint and no Frost (Murals draw the view through the glass: tint, Frost and Ripple). Before, it tinted the view from `glassOf` and kept its own Frost.
- **Handshake:** `api.leavesGlassViewToMurals = true`, so Murals know they may draw the view on Slow Doors' doors.
- **Wall window:** on such a door the Glass rows are dimmed with the note "Glass from the Mural section" (still there: unticking the mural's Glass hands the glass back).
- Sight is unchanged: the glass door stays see-through.

## 1.47.6
From Jarminator's 1.47.5 notes:
- **Height Scatter shows more.** A raised piece is drawn a third bigger per doorway height (was a quarter): about two thirds bigger at the top of Height Scatter 200%.
- **Low rooms too.** A piece's picture grows by how high it was thrown, even where the wall's top holds it lower (a 10 ft wall over an 8 ft door let pieces rise 2 ft at most, so they barely grew). Looks only: it still blocks, and sorts among tokens, at its real height.

## 1.47.5
From Jarminator's 1.47.4 notes:
- **Overhead pieces keep their opacity.** A piece at its own height saved its opacity before setting it for the frame, so each redraw multiplied the fade in again until the piece vanished, and then drew one frame at full opacity (seen when moving the Overhead Opacity slider, and after closing and opening the door). It now always draws at its own opacity times its fade.
- **A wall made a door in the window comes on properly.** With Slow Doors for Every Door, the tick showed on but the section stayed dimmed and no Animation Type was set until the tick was clicked off and on. Now the section shows as the tick does, and choosing a door type with the tick on sets the Animation Type, image and name as ticking does (the tick itself still isn't saved, so the door keeps following the world setting).

## 1.47.4
From Jarminator's 1.47.3 notes:
- **Much less work per frame.** With Slow Doors on every door, the door-icon retest ran for every door on every visibility refresh (every frame while a door moves), including its 3D check. Its answer is now kept 200 ms per door, and dropped whenever a wall or token changes. The Iris also tried every wall in the scene for every piece of its reveal, every frame; now only walls near the reveal.
- **A new door gets Slow Doors.** In the wall window the Slow Doors tick showed off for a wall that wasn't a door yet, so choosing Door Type "Door" and saving wrote "off". The tick now shows the door's own setting, else Slow Doors for Every Door.
- **Fragments really go overhead.** A piece is drawn at its top (as an overhead tile at that elevation), so tall pieces standing on the floor (Piece Scale above 100%) cover tokens lower than their top and fade when one stands among them. Before, they were drawn at their bottom, level with tokens on the floor, which drew over them.
- **Overhead Opacity** replaces Roof Opacity and covers everything a door draws overhead: Overhead roofs, Sci-fi and Blast pieces, an open Iris's blades, a raised Garage door (25% by default; the old Roof Opacity is still read).

## 1.47.3
From Jarminator's 1.47.2 notes:
- **Iris: no popping near other walls.** 1.47.2 moved reveal points that ran past a wall onto the wall, which dragged segments across open floor beside the wall's end as the circle grew. Now the part of each segment behind a wall (seen from the doorway's middle, or a side's door end) is cut out exactly and the rest stays where it was (`visibleParts`).
- **No pop on a door in a raised wall, again.** Wall Height's span on a token can be its elevation alone, so 1.47.2's "top of the span" was still the token's feet. Seeing under and looking down now use the token's eye (Wall Height's losHeight) directly, as Enhanced Wall Height does.
- **Door icons hidden behind walls in 3D.** 1.47.2's retest made them visible from above over walls in between. Now, with heights, the door must also be in sight at Door Top (or eye level, for a door taller than the eye): the sight line from a token's eye mustn't pass through another wall's height on the way.
- **Sci-fi ring: no gap.** With an odd number of pieces, both sides were spaced for the larger half, leaving one slot empty at one end.
- **The wall window no longer jumps on a door click.** Any scroll the user didn't make (wheel, keys, scroll bar, touch) is put straight back, whenever it happens; any scrolled element is remembered, not only the two known ones.
- **Fragments are always drawn by height** (the Overhead option is gone, and with it "By size"): each piece at its own elevation among tokens, now fading like an overhead tile while one of your tokens lower than it is under it, and blocking within its own height at any Piece Scale. Raised pieces grow 25% per doorway height of lift (50% at the top of Height Scatter 200%).
- **Roof Opacity** for Roof Overhead: how much of the roof stays while your token is under it.

## 1.47.2
- **Iris: no more flashing lines in other gaps.** Its reveal (the circle of view and its funnel sides) now stops at walls, as the flat reveal of Ascend / Descend / Garage does; past a wall it showed in the room beyond in any view not clipped to the viewer's own wedge through the doorway. Its funnel sides also carry role "side", so a viewer's own sweep drops them, as for the flat reveal.
- **No pop as a door in a raised wall starts or stops.** Seeing under a raised wall (1.47.1) and looking down through a doorway used the bottom of a token's Wall Height span (its elevation) as the eye; Enhanced Wall Height uses the top (losHeight). The door's pieces were seen under a little further than the wall around them, so the view jumped as the door started to open or finished closing. Both now use the eye.
- **Over and under by Wall Height's rule.** For pieces beyond the doorway, a token now counts as above the doorway when its eye is above Door Top, and below it when its feet are below Door Bottom (these were the other way round, the same only for a light's point span).
- **Slow Doors for Every Door** (new world setting, on by default): a door whose Slow Doors tick has never been set counts as a Slow Doors door; untick a door to leave it to Foundry. Off: only ticked doors, as before.
- **Door icons no longer vanish as a token rises.** Foundry judged a door's icon at the wall's elevation; with Wall Height, shut doors in low walls lost their icons above them (and didn't always come back until 0 ft), while doors holding a Slow Doors panel kept theirs through Slow Doors' retest. It happens to plain Foundry doors too (a door with Slow Doors off lost its icon and picture the same way), so it comes from Wall Height's heights, not Slow Doors; plain doors are left to Enhanced Wall Height. The retest now covers every door Slow Doors runs, panel or not, and tests the spots beside the door as plain places on the map against your tokens' sight. Secret doors (for players) and doors on other levels stay hidden.
- **Blast and Sci-fi pieces stay in their room.** A piece out past a sight-blocking wall (seen from the doorway's middle) blocks nothing there; before, fragments and a Sci-fi ring wider than the room cut sight in the rooms next door.

## 1.47.1
- **Seeing under a raised wall, door included.** With Wall Bottom above the ground and an eye within the wall, the pieces standing in the doorway's line (a shut or sliding leaf, the wall above and below the doorway) are now seen under like the wall itself (pushed by (eye − ground) / (eye − Wall Bottom), as Enhanced Wall Height does for walls). Before, they blocked right at the door's line, so a wall flashed there as the door started to open or finished closing (Jarminator, a 7.5–94 ft wall with a door 11–29 ft and a token at 35 ft). The wall above the doorway takes the further of looking down through the doorway and seeing under the wall.
- **Roof Overhead** (Ceiling): the roof also shows like an overhead tile, for everyone, at Door Top, fading while one of your tokens is under it.

## 1.47.0
Fixes (from Jarminator's 1.46 notes):
- **Doors seen from above the floor.** Pieces standing in the doorway itself (a shut or sliding leaf, louvre slats turning on their middles, an Iris's opening) were put on either side of the door's line by rounding, frame by frame. For an eye above Door Top, Slide and Iris doors flickered and louvre slats vanished. They now count as reached through the doorway from either side, so they block.
- **No flash of a whole wall's shadow as a door closes in a Penumbra light.** On the last frame of closing the pieces carried no heights (and, since 1.45, no wall), so Penumbra treated them as endlessly tall. They now carry the doorway's band, and the wall above and below its own, shut too.
- **A Revolving door's roof stays while a token walks it round.** Walk-through shapes had no frame: no roof, no wall above the doorway, no light heights. Every shape a door places now goes through the same height model.
- **The wall window no longer jumps to the top** when the door is clicked on the canvas: only your own scrolling (wheel, keys, scroll bar, touch) is remembered, and the place is put back over the next frames.
- A glass door's real Edge carries its light filter only when it is the glass (shut, no panel); held open under a barred door's panel, or open, it doesn't.

New:
- **Use Elevation** (Proximity, on by default; with Wall Height's heights): Proximity measures in 3D to the doorway's band, and Walk through only reacts to tokens within it.
- **Wall Height sliders**: 0.1 steps under 2 ft (0.5 under 20, then 1), and they reach below the floor (0 a fifth of the way along) wherever nothing lower limits them.
- **Wider wall window** (560 px, once per window) and a fixed label column, so sliders are longer. The **Slow Doors tick** moved onto the section's title.
- **Spray: Spiral** for Blast and Sci-fi.
- **Height Scatter**: raised pieces are drawn bigger (10% per grid square). **Overhead** (Fragments): *By height* draws each piece at its own elevation among tokens, and grown Sci-fi pieces then keep blocking within their band.
- **Roof Image** for a Ceiling (Airlock, Revolving).
- **Bars and Glass** on barred glass doors: *Bars Are Glass* (as before) or *Gaps Are Glass* (solid bars, glass panes between them).
- **`api.rattle(doorId, { times, strength })`**, a **Locked** macro event (a click on a locked door), and `macros/rattle-locked-door.js`.

## 1.46.1
- **Mural glass also re-read on Murals' `penumbraWallMurals.glassChanged` hook**, not only on wall updates. Given a wall (document, placeable or id) only that door is checked; with none, every glass door. The view tint is redrawn and the door's edges rebuilt when `tintsLight` / `glassOf` changed.

## 1.46.0
For Penumbra – Wall Murals 0.10.0:
- **`api.doorPieces` reports the doorway**: `doorway: { bottom, top }`, Door Bottom to Door Top (absolute, scene units), for every door, moving or at rest, from the one height model (`doorFrame`). Murals put the image on the doorway and make the wall around it solid.
- **The glass takeover asks Murals** (`api.tintsLight(wall)`) instead of reading its flags. The flag test stays only for older Murals without the API, and nothing is taken over while Murals is inactive (before, a leftover mural flag switched the door's glass off).
- **Door glass tinted from the mural**: on a taken-over door the view through the glass takes the mural's colour, strength and transmission (`api.glassOf(wall)`), read again on every update of the wall; the door's edges are rebuilt when the takeover starts or ends. Frost stays Slow Doors'.
- New `compat/wall-murals.js`, the only file that asks about Murals.

## 1.45.0
**One height model for every door type**, replacing the patches of 1.44.6–1.44.12 (see *Heights* in the README). With Wall Height's heights on:
- **Pieces stand in the doorway's band.** Every piece of every door type (leaves, Airlock shells, curtain folds, slats, bars, fragments, Revolving wings) stands from Door Bottom to Door Top. Before, they took their wall's full height from Wall Height: an Airlock's 12 ft shell in a 31 ft wall blocked like the wall. A token above a piece in its own room sees over it.
- **Through the opening.** A piece beyond the door's line is reached through the doorway, under the wall above it, so it blocks an eye above the doorway unless that eye is above the whole wall. This replaces 1.44.12's Airlock-only rule. A token above the wall sees over the door, as it sees over the wall.
- **The wall above the doorway always blocks** while a door isn't simply shut, also on walls with no top. 1.44.6 left it out there, so an Auto doorway in an unbounded wall could be seen through at any height.
- **Ceiling roofs a footprint: Airlock (its pod) and now Revolving (its drum).**
  - On other types it did nothing useful; for a door that blocks all the way up, set Door Top to ∞.
  - A roof shows to tokens that see its top: above it on its side, or above the whole wall (1.44.10 hid it from the room side even then).
  - It stops looking down through the doorway from its side.
- **Looking down** through a doorway (1.44.10) follows the same rules, and its moved edge now has its crossings with other walls redone in that viewer's sight. The rising doors' clipped far line too. Before, Foundry could build the view from crossings that weren't there.

## 1.44.12
- **A roofed Airlock's shell blocks from the doorway side at every height.** A token on the doorway side of the wall with its eye above the roof could see past the shell into the room outside. The only way to the shell from there is down through the doorway, under the roof, where it's a full wall. Looking over the shell is still possible from outside it, above the roof.

## 1.44.11
- **A roofed Airlock blocks the room beyond from its pod's side.** In 1.44.10 a token levitating beside the pod (eye above the roof, below the wall's top) could look down through the doorway into the room beyond. The roof is in front of the doorway from that side, so there's nothing to look down through: the wall above the doorway blocks again. You still see over the lower walls either side, and the roof. From the room side the look-down stays.

## 1.44.10
- **Looking down through an open doorway.** A token whose eye is above a doorway's top but below the wall's top no longer has the whole doorway go dark. It looks down through the opening and sees the floor beyond, out to where that line of sight meets it. That's further the closer the eye is to the doorway's top, less the higher it rises, the way a rising door uncovers the room. For each viewer, the wall above the doorway moves out to that line (only where Wall Height's heights apply). Above the wall's top, Wall Height's own rule: you see over it.
- **A roofed Airlock's roof shows only from the pod's side of the wall.** From inside the room you're behind the wall and see under the roof through the doorway, never its top (it showed as a dark shape from a token levitating in the room).

## 1.44.9
- **Your token no longer disappears under a roofed Airlock's roof.** A token whose eye was above the roof but whose feet weren't (10–20 ft over a 12 ft roof) was drawn under the roof and hidden; only its view should change. The roof now always sits just under the viewing tokens it shows for, and stays over the pod's floor and anything standing in it.

## 1.44.8
- **Height-aware sight follows Wall Height, and only Wall Height.** Slow Doors' edges with a height band use exactly Wall Height's rule, from its eye level, and only where Wall Height applies it: active, with the scene's Advanced Vision on. Those edges are the wall above and below an open doorway, Height Scatter's pieces and a roofed door's pieces.
  - Without Wall Height there are no heights, as in Foundry: an open doorway is open whatever Door Top says, and floating pieces block at every height.
  - The made-up eye height from 1.44.6 (about 5.3 ft above a token's elevation without Wall Height) is gone.
  - A roofed Airlock's roof shows only for a token whose Wall Height eye level is above it.
  - All of this lives in `compat/wall-height.js` (`heightsApply`, `sourceSpan`, `blocksSpan`, `eyeOf`), checked against Wall Height 4.1.2's own code.

## 1.44.7
- **Ceiling is a roof at Door Top.** Below Door Top the door's pieces block at every height, as before. A token whose eye is above it now looks over the pieces, and the wall above the doorway still blocks, shut too.
  - A roofed Airlock's pod gets a roof drawn over it while your token's eye is above it. A token standing on top of the airlock sees its own room, but not into the pod or through to the room beyond.
  - Door Top at ∞: no roof; the pieces block all the way up, as in 1.44.3.
- **Door Top and Door Bottom have ∞ / -∞ at their slider ends**: as tall and as low as the wall. With everything at ∞ the door is a plain door (no extra blockers; Penumbra light stopped full height). Rising doors and fragments move by the Auto height when the doorway has no top.
- **Sci-fi pieces grown past 100% float overhead**, like the Iris's blades: drawn above tokens, faded while your token is under them, and they no longer stop sight or light, so the door icon no longer gets lost among them. Solid fragments still stop movement.
- Confirmed in Foundry: wall names, Piece Scale, Height Scatter, the ∞ wall slider ends, the Loop footer switch, pinning in the compact layout, copy / paste.

## 1.44.6
- **Door Top and Door Bottom limit sight, not just light.** While a door is open or moving, the wall above Door Top and below a raised Door Bottom stops sight for eyes at those heights. A token can no longer see through a 0.5 ft doorway, or through a hatch 32 ft above its head.
  - These are sight-only edges along the doorway that carry their height band, checked like Height Scatter's pieces.
  - The edge above is placed when the wall has a top or Door Top is set, so an unbounded wall at Auto behaves as before.
- **A token's eye height without Wall Height:** about 5.3 ft above its elevation (Wall Height's default 6 ft token, eyes at 89%, scaled to the grid). With Wall Height, its own eye level as before. Lights keep their elevation. This also applies to seeing under Height Scatter's floating pieces.
- **Wall Height sliders reach 200 ft** (40 grid squares) before ∞, with 20 ft at halfway, so low heights stay easy to set.
- Sight lines through rising doors (1.44.5): confirmed in Foundry.

## 1.44.5
- **No more flashes of extra walls in other gaps** (from 1.44.4) while Ascend, Descend and Garage doors move. 1.44.4 opened the uncovering view's sides out from the start. Where a sight update wasn't clipped to the viewer's view through the doorway, those long sides showed through neighbouring gaps. The placed sides are the narrow funnel again.
- **The slant fix moves into each viewer's own view**: when the view through the doorway is worked out, the funnel's sides are dropped and the far line is stretched across that viewer's whole view. So a slanted line of sight still isn't cut by a side.

## 1.44.4
- **Ascend, Descend, Garage and Iris: no more line across a slanted view.** A token looking through a moving door at an angle saw the view cut by a line from the door's end about halfway through the movement: the side of the uncovering view, which only widened a little until the last fifth. Since 1.42.3 each viewer's uncovering walls only apply to their own view through that doorway, so the sides now start fully opened out and only the far line cuts the view. (Without that per-viewer clip, the narrow funnel as before.)
- Name and Levels pinned at the top: confirmed in Foundry.

## 1.44.3
- **Copy and paste door settings.** Right-click the Slow Doors title in a door's window to copy this door's settings, paste them here, or paste them onto every door selected on the canvas. This copies all Slow Doors settings plus the door's animation (type, image, duration, strength, direction, double, flip) and door sound. It doesn't copy the name, Destroyed or the wall's height. Typed names stay; automatic names get the new type's next number, distinct across the doors pasted at once. Right-click any field to copy or paste just its value. API: `copyDoorSettings(door)`, `pasteDoorSettings(doors)`, `copiedDoorSettings()`.
- **Ceiling for every door type** (1.44.0–1.44.2: Airlock only; that flag still counts). A shut door with Ceiling holds its wall's own Edge open and blocks with a roofed panel instead, as barred doors do, so it blocks at every height open, moving or shut. Its pieces never let light over their top.
- Height Scatter checked for speed: it adds no edges (Penumbra already gets one light-only copy per piece; scatter only gives each its own height), and Low quality already drops those copies. `test/doors/bench.mjs` has the numbers.

## 1.44.2
- **Panel kit 1.4**: weighted sliders, `ui.range`'s `rest` (a word placeholder no longer moves the slider), `compact.pinTop`, `footerSwitch`; pinned parts reach over the window's padding in whole pixels and keep the scroll bar's room.
  - Wall Top, Wall Bottom, Door Top and Door Bottom now use the kit's weighted slider. The curve and ranges are the same as 1.44.0; Wall Top's far end shows ∞, Wall Bottom's left end -∞. Saving at most every 120 ms while dragging stays in Slow Doors.
  - Name, Wall Coordinates and Levels are pinned with the kit's `pinTop` (compact layout; otherwise Name is simply first).
  - Loop is the kit's footer switch.
  - Piece Scale's slider rests at 100% at Auto through the kit's `rest`.
  - Removed Slow Doors' own weighted slider, sticky block, padding fix and Loop switch markup, and their CSS.

## 1.44.1
For Penumbra – Wall Murals.
- **`api.doorPieces`: an open door still has its pieces.** A swung or swivelled leaf reports where it stands open; a raised or sunk door reports its shifted `bottom` / `top`; a slid-away leaf has an empty `u` range (it's inside the wall). Before, open meant no pieces, so an open glass door stopped casting.
- **Every door wall gets an answer**, also doors Slow Doors doesn't run: their leaves at rest, from the door's own animation settings (Swing, Swivel, Slide, Ascend, Descend, double or not, Open Direction, Strength), by the same layout Slow Doors' edges follow. A new `live` field says which: `true` = what Slow Doors has laid down right now (moving, or resting with a panel), `false` = the door at rest. `null` now only for walls that aren't doors. A destroyed door is open with no pieces.

## 1.44.0
Wall window and heights.
- **Name for any wall**, not just Slow Doors doors. It shows in the window title and the Walls tab, and `api.findDoor` / the new `api.findWall` find it. Plain walls get no automatic name.
- **Pinned at the top**: Name, Wall Coordinates and Levels stay in view while the rest of the window scrolls.
- **Wall Height under Door Configuration**, with **Door Top and Door Bottom** under it in place of the single Door Height. All four are weighted sliders (finer near the floor, any value in the box) that **save as you drag**, so a looping door follows live.
  - Wall Top and Wall Bottom write Wall Height's flags when it's active (its own boxes are hidden), otherwise Slow Doors' own wall height. Blank or the far end = no limit.
  - Door Top and Bottom are kept within the wall. A raised Door Bottom leaves wall below the doorway, which keeps stopping light (Penumbra). A Door Height from before 1.44 still counts as Door Top's Auto until a door slider moves.
  - `api.doorPieces` (Wall Murals): Ascend / Descend `bottom` and `top` now start from Door Bottom.
- **Piece Scale** (Iris, Sci-fi): how big pieces are once fully open, 10%–400% of their closed size, growing or shrinking as they move. Auto keeps today's look (Iris blades stretch into an overlapping ring and grow twice as thick; Sci-fi pieces keep their size). Sci-fi pieces block sight at their new size and are that much shorter or taller.
- **Height Scatter** (Sci-fi, Blast): the pieces lift off the floor as they fly, each by its own seeded amount up to 0–200% of the doorway's height. About a third stay on the floor, and none goes through the wall's top.
  - Tokens see under or over floating pieces, from Wall Height's eye level or their own elevation.
  - With Penumbra, each piece's light-only edge carries its own `heightBounds`, so every piece casts its own shadow.
- **Airlock Ceiling**: caps the airlock so its shell blocks sight and light at every height. A token higher than the wall can't look over it any more. (The shell's edges carry no Wall, so Wall Height doesn't apply its top.)

## 1.43.0
For Penumbra – Wall Murals (stained glass doors).
- **`api.doorPieces(door)`**: a door's pieces right now, with the slice of the image each carries (`u`) for Swing, Swivel, Slide, Ascend and Descend, and current `bottom` / `top` for Ascend and Descend. Open: none. Murals redraw on `slowDoors.edgesChanged`.
- **A glass mural takes over the door's glass:** on a door wall whose mural has an image and Glass above 0, Slow Doors' flat tint and `edge.lightFilter` step aside. Frost stays.

## 1.42.3
- **Rising and sinking doors (Ascend, Descend, Garage) no longer show moving lines through other doorways.** The invisible walls that uncover the room behind such a door now only affect what is seen through that door (each viewer's own view through it), not views through neighbouring openings.

## 1.42.2
- **Ascend, Descend and Garage: no more line flashing across the map** at the end of opening / start of closing. The far line of the uncovering view now moves out of sight as the door finishes, and stops at walls.
- The module zip no longer includes the test tooling (`node_modules`, `package.json`, tests).

## 1.42.1
- **Loop + Animation Type change no longer throws.** While Loop runs, each open/close step waits until a change to the door's animation (type, texture, double…) has settled and the door's picture is rebuilt.
- **Airlock: the door icon shows from the bulge side** when the door is shut (visibility is also tested just outside the shell's middle).

## 1.42.0
Follows the shared conventions with Penumbra and Heightmaps, revision 1.
- **Glass edges carry `edge.lightFilter = { color, transmission, diffusion }`** (the tint mixed toward white by Strength; transmission 1; Frost as diffusion), on every glass piece, the door's own edge while it rests shut, and moving glass. Glass pieces that block nothing are still placed, to carry it. Nothing reads it yet (Penumbra will), so light passes plain as before.
- **`slowDoors.edgesChanged`** fires (at most once per door per tick) whenever a door's edges change: every frame while it moves, once when it stops.
- **Frost's blur is set in grid squares** (0.32 squares at 100%), so it looks the same at every zoom; quality still only changes the resolution it's drawn at.

## 1.41.1
- Frost: shadows and walls beyond the glass blur too (the frost is clipped to the view through the glass, no longer to Foundry's vision mask, whose holes are those shadows).

## 1.41.0
- **Frost blurs the finished picture**: lighting, shadows, walls and fog beyond the glass blur too, not just the floor and tokens. Right after Foundry draws the scene, Slow Doors copies what's on screen (a graphics-card copy, no re-render) and draws it blurred where you see through frosted glass, in the same frame. Stronger at 100%. Lower quality blurs at a coarser resolution, same blur. Needs WebGL2 (every current browser); otherwise the previous Frost.

## 1.40.1
- Glass stays exactly in place while you pan or zoom: its screen-shaped parts (Foundry's vision mask, the frost copy) follow the view every frame, from the view as it is now rather than as last drawn.
- Glass Preset removed for now (a whole-door preset is planned).

## 1.40.0
- **Glass shows again**: drawn back inside the scene layer (Foundry V14 doesn't draw anything placed between the scene and lighting, which is why 1.39.0 showed nothing), still clipped by Foundry's own soft vision mask.
- **Frost** draws its own small copy of the scene (without the glass) and blurs it: about 4, 8 or 16 times a second at 15%, 30% or 50% resolution for Low, Medium and High. The same blur at every level, so every player makes out the same.

## 1.39.1
- `api.glassTest({ place, mask, soft })`: switches for finding out why glass shows nothing on a given setup (where it is drawn, what clips it, Foundry's soft edges on or off).

## 1.39.0
- **Glass edges match Foundry's vision.** The tint is clipped by Foundry's own vision mask (soft exactly where and as much as the view is) and its edges softened with Foundry's own blur filter at Foundry's strength, instead of a blur of our own: no doubled soft edge (the dark line), and bars aren't over-blurred. With several tokens selected each token's view still bounds its own glass.
- **Glass is drawn between the scene and the lighting** (no longer inside the scene layer), so lighting and fog fall on it like on everything else.
- **Frost blurs Foundry's own live image of the scene**: no extra render, always current, and no more dark patch. The same blur at every Door Motion Quality, so every player makes out the same; lower quality draws it coarser (Low at a fifth of the resolution).

## 1.38.0
- **Glass: no more dark "drop shadow" edges.** Foundry draws the edges of vision soft; the tint's edges were hard, and the two side by side read as a dark line along every bar's shadow. The tint now gets Foundry's own softness (one blur over the whole glass layer, following Foundry's soft-edge setting: hard when Foundry's are hard).
- **Frost is a real blur** of what you see through the glass: a half-resolution snapshot of the scene under the view, blurred and clipped to it, refreshed when vision changes and about 7 times a second while frosted glass is in view. Off at Low Door Motion Quality. (The 1.37 ice pattern is gone.)
- **Iris: no pop.** Once its circle is wider than the doorway an Iris has no glass left; it no longer falls back to tinting the whole doorway.

## 1.37.0
- **Glass on every door type**: the glass is now taken from every piece the door lays down, whatever it blocks, so Curtains, Louvres, Garage, Ascend, Descend, Iris, Blast and Sci-fi pieces, Airlock and Revolving all tint (rising doors tint their doorway until fully open).
- **No full-room flash** when an Iris or Airlock closes: while a door moves, only its own pieces tint, never the whole doorway as a stand-in.
- **Cleaner edges**: pieces are stretched only where they meet another piece (no seam between curtain folds or airlock pieces), not at the glass's free ends, where it let thin strips of tint show past the door at high Strength.
- **Frost** is now ice: fern-like crystals and specks over the view through the glass, with a light haze (a pattern drawn once and tiled; pinned to the scene, so it doesn't swim as you move). Still no blur.

## 1.36.1
- Glass: the tint reaches 2 px past each end of the glass, so no hairline seam shows along its edges (the line of sight trims the rest).

## 1.36.0
- **Glass, more of it**: the tint now follows the door's own pieces, shut, open or moving (each bar, leaf, slat, curtain fold or airlock piece; not through the gaps between bars). Pieces whose views overlap no longer darken twice. **Frost**: a pale haze over the view (a flat wash, no blur, so it stays cheap). **Preset**: Clear, Smoked, Frosted, Stained red / blue / green / amber, Force field (fills Tint, Strength and Frost, and ticks Glass).

## 1.35.0
- **Glass doors (first try, to get a feel for it)**: a **Glass** group in the Slow Doors section, for every door type: Glass, Tint, Strength. A glass door stops movement (and sound, as its wall says) but not sight or light, and while it's shut, whatever your tokens see through it is washed with its tint. Drawn only on screen and only redrawn when Foundry recomputes vision, so it costs next to nothing. Not yet: blur, ripple, tinted light, the tint while the door moves or stands open. No Penumbra involvement.

## 1.34.0
- **Doors nobody can see aren't animated**, at every quality level: a moving door that none of this computer's tokens can see, and that no light reaches, skips its frames (no picture, no edges, no sight or light rebuild). It jumps into place if it comes into view mid-move. Never for Ascend, Descend, Garage and Iris (their reveal reaches far past the doorway), and never for a GM with no token selected.
- **Low quality: lights follow a moving door about 6 times a second** instead of waiting until it stops, so Foundry's lighting doesn't sit frozen while Penumbra redraws its own shadows. Sounds still catch up at the end.

## 1.33.0
- **Door images follow the type**: every type has its own image (the first sample of its pair; the plank door for Swing). It goes on when Slow Doors is ticked and whenever Animation Type changes, as long as the door still shows one of the module's images. Your own image is never replaced.
- **Door Animation is back right under Door Configuration** in the wall window, with Slow Doors under it.
- **Door Motion Quality: three levels** (Low, Medium default, High). Low now saves much more: half as many pieces on many-piece doors (curtain pleats, iris blades, Blast and Sci-fi pieces, automatic louvre slats, revolving drum, Airlock), lights and sounds rebuilt only when the door stops, blocking at ~20/s (~12/s for many-piece doors), no light through moving doors. Medium is the old default; High updates every door every frame. A saved "Highest" reads as High.
- **Door names on screen**: a Slow Doors door's Name replaces its id in the wall window's title and in the Walls tab.
- **Airlock**: Walk through and Open when near now go by the curved shell instead of the doorway line, so it opens as a token meets it, from either side. Arc goes up to 300° (a round pod wider than the doorway).

## 1.32.1
- **Fix: libWrapper error "did not chain the call to the next wrapper"** (with knock-on errors blamed on Wall Height and Penumbra). Slow Doors' check on which edges Foundry's sight sweep sees was registered as a libWrapper WRAPPER but deliberately skips the rest for its own light-only and reveal edges; libWrapper requires a WRAPPER to always call through and switched it off. It is now registered as MIXED. Present since the reveal was added; it showed once doors placed those edges (light through moving doors, Door Height). New test: every WRAPPER Slow Doors registers always calls through.

## 1.32.0
- **Airlock** door type: a curved shell across the doorway (seen from above, an arc; **Arc** 10–180° sets how much it bulges, *Bulge the other way* the side). It opens by turning along its own curve into a pocket in the wall: a single door toward the end Open Direction picks, a double door splitting in the middle. Closed, it blocks along the curve. Walk-through and echoes as for other types.
- **Several macros per event**: the Macros section is now a list like Regions' Subscribed Events. Add a macro, tick the events it runs on; several can run on one event, started in list order without waiting for each other. Doors' existing macros carry over (read from the old one-per-event setting until the list is next changed).
- **Door Height for every door type** (with Penumbra): a door stops light only up to Door Height, and the wall above the doorway keeps stopping it, moving or open at rest, so light falls past the top of a swinging door. Off at Low Door Motion Quality.
- **Sample door images**: 22 in `assets/samples/`, two for every type, each sized for how that type uses its image (Garage 2048×192 for its overhead panels). README: *Door images* explains how each type maps the image.

## 1.31.0
- **Fix: a long blocker beside a door on a corner.** Ascend, Descend and Garage doors (and Iris) whose wall bends at the door's end threw a long sight blocker into the room beside the door near the end of opening (and the start of closing), which then popped off. The reveal's sides now never lean past a wall that meets the door's end and stop where they run into a wall. Checked against the reported scene (test/doors/corner.test.mjs).
- **Fix: door icon flickering with Perceptive.** Perceptive resets every door icon's colour each time vision is rebuilt, which a moving door does every frame, so the greyed icon of a locked-out moving door flickered. It is now darkened with a filter, which other modules leave alone (and other modules' own icon colours now show through).
- **Door Motion Quality** (client setting): Low, Medium, High (default, as before) and Highest. Sets how often a moving door's blocking moves (its picture moves every frame regardless), how often the lights it reaches are rebuilt, and light through moving doors (off at Low, coarser at Medium, finer Iris strips at Highest).
- Removed the *Light Through Moving Doors* setting (now part of Door Motion Quality) and *Soft Shadow Spread*: Bar Width now reaches thicker bars, down to 1-pixel gaps. Barred doors' bars come out a little thicker than before at the same Bar Width.
- **Door names**: every Slow Doors door gets a Name, its type and a number (*Slide door 01*), given when Slow Doors is ticked or, for older doors, when the GM opens the window. Type your own, or clear it for a new automatic one; an automatic name follows the door's type. `api.findDoor(name)` and `api.doorName(doorId)`.
- The wall window keeps its scroll position when it re-renders (clicking the door icon on the canvas, proximity, Loop) instead of jumping back to the top.
- Walk through tooltip: on by default for Revolving doors too (it always was).

## 1.30.2
- Panel kit 1.3: a tighter, more even wall window. Sections sit about a third as far apart, with shorter, slightly larger and indented titles. Every box, select and button is one height (22px, Foundry's too) with one gap between rows. One control column at 45% for Slow Doors' rows and Foundry's alike, with Foundry's tick boxes moved into it. Labels use Foundry's label colour with every word capitalised (the Slow Doors tick labels too). Help tooltips appear after 150 ms, and one-row sections no longer collapse.
- In the compact wall window, the footer (Loop and Update Wall) is pinned at the bottom and stays in view while the rest scrolls.
- The bar Reroll button now matches the kit's box height.

## 1.30.1
- The door test suites now ship with the module (`test/doors/`), with `test/run-all.mjs` to run everything and `test/doors/bench.mjs`, a big-scene benchmark. Nothing changes in play.

## 1.30.0
- Works with Perceptive's lock peeking: while someone peeks through a closed Curtain or Louvres, everyone sees the fabric pulled aside toward the peeker, or the slats at the peek tilted open (easing in and out over 0.3 s), at Perceptive's own peek position and width. Perceptive still does the seeing. Read through Perceptive's API (`compat/perceptive.js`); Perceptive added to the recommended modules.
- Corrected the README: Perceptive's keyhole walls only affect the peeking token, so a peekable door closes slowly like any other.

## 1.29.0
- Faster in big scenes, especially with Sci-fi, Blast, Curtains and Louvres doors:
  - While a door moves, lights and sounds are rebuilt only when one reaches the door (most in a big scene don't), and occlusion isn't asked for at all. The door's last frame still refreshes everything.
  - Doors with many moving pieces (12+ edges) move their blocking edges about 30 times a second; their pictures still move every frame. Fewer, so quicker, sight rebuilds.
  - Lighter background checks: pictures are kept in step about 3 times a second (was 6), and whether each is shown is checked 10 times a second (moving doors every frame).
- The console shows which version is running when the world loads.
- README: notes on using it with Perceptive.

## 1.28.1
- Wall window: the Bars group is dimmed on Revolving doors (their wings are solid), without listing every other type in its header; the Revolving group no longer repeats its own name.
- Removed the unused `DoorHeightAuto` string.
- `test/wall-config-more.test.mjs`: Door State following the door, Swing filled in when ticking Slow Doors, bar-randomness dimming, Destroyed, macro slots, blank Echo, seeds, Wings, Loop.

## 1.28.0
- The wall window's Slow Doors section is built on the panel kit shared with Penumbra (`kit/`, prefix `sd`): same look, same (?) tooltips and collapsing as Penumbra's light window. Sections you had closed stay closed.
- Sliders have a number box beside them: drag or type (typed values are kept in range). Door Height and Walk-through Echo left blank use their default, shown greyed in the box (Auto height; 1 for Curtains, 0 otherwise); 0 Door Height means Auto too. Closing Echo shows "Off" at 0.
- Solid bars, Solid fragments, Walk through and Proximity are rows like the rest, ticks in the value column.
- Slow Doors' fields aren't sent again by Update Wall (they save as you change them).

## 1.27.0
- New door type **Revolving**: 3 to 6 wings (Wings) in a drum whose curved walls bulge out from the wall's ends, always sealed so you never see straight through. A click turns it one wing; walking through pushes it round one wing the way you push (it doesn't carry tokens). The drum always blocks movement; locked, the wings do too.
- **Solid bars** (on by default) and **Solid fragments** (off by default): whether tokens can pass between the bars or the Blast / Sci-fi pieces. Solid fragments make a Sci-fi ring a cage. `api.setSolid(doorId, { bars, fragments })` switches them from a macro; a player's macro goes to the connected GM.
- Fixed: a swinging door in a concave corner made the shadow flicker out past the neighbouring wall. Moving door edges now tell Foundry where they cross other walls.

## 1.26.4
- The light-refresh cap from 1.26.3 now only applies to Penumbra builds that don't handle moving edges themselves. Penumbra 0.11+ announces it does (`api.handlesMovingEdges`), checked live every frame: then lights follow a moving door every frame again.
- Door Height and Light Through Moving Doors show when something reads `edge.heightBounds` (Penumbra today), not as a Penumbra mode. `heightBounds` is set exactly as before.

## 1.26.3
- With Penumbra active, lights follow a moving door about 12 times a second instead of every frame (vision stays every frame; the final position is exact). Penumbra rebuilds every light's soft shadows each time a door edge moves, which stalled the whole canvas while a door moved or was walked through.

## 1.26.2
- Louvres slide apart around a token walking through, as well as turning: the slats beside it move furthest, those at the ends hardly at all.

## 1.26.1
- Echoes: the first bounce is 40% bigger, and the rest shrink from it.
- No Closing Echo while the wall window's Loop is running the door.
- Animation Strength above 1 works: Louvres spin past a quarter turn, Curtains bunch tighter (half the width at 2; it was capped at 1).
- Louvres part around a token walking through: the slats against it turn edge-on, those further off less, each side its own way.
- Sci-fi pieces slam home together with a Closing Echo, and stay together while echoing (no stagger).

## 1.26.0
- Every door setting applies at once, mid-movement included (Animation Type, Strength, Bars, Double Door...), not just from the next swing.
- Bars and Fragments each have their own Randomness and Random Seed (in their own groups; the Random Layout group is gone). Existing doors keep their layouts.
- Two echoes, 0–6 each: Walk-through Echo and Closing Echo (replaces the Echo when closing checkbox; existing doors keep their setting). With a Closing Echo the door speeds up into the frame, so it slams and bounces instead of easing to a stop first.
- Animation Strength now sets how far Curtains gather and Louvres turn; it's dimmed for Iris, Garage, Blast and Sci-fi, which don't use it.
- Louvres part where a token walks through them, each side turning its own way.
- Reveal: no more pop at the end of Ascend, Descend and Garage doors (the funnel swings open smoothly over the last fifth); the Iris reveal is funnelled too, so it no longer shows through other rooms and side windows.
- Door images no longer vanish now and then behind the moving panel (Swing with a token selected, Curtains).
- Garage Door: the doorway strip fades out at the end instead of vanishing.
- Images stay current: Tile no longer flicks back to another image when you change animation settings; deleting a door removes its image at once; walls whose points another module moves (Monk's Wall Enhancement) are redrawn as they move.
- Doors on another level or scene jump to their end state instead of animating off-screen; macros still fire on time.
- Wall window: Door State follows the door while the window is open (proximity, Loop), so Update Wall doesn't undo it; proximity no longer redraws the window. Ticking Slow Doors gives a door with no animation Swing, and one with no image a plank door texture.

## 1.25.0
- Loop switch beside Update Wall: opens and closes the door over and over while you work on its look; untick to stop and put it back.

## 1.24.1
- Opening and Closing macros get `timing`: when things happen in the animation (its duration; for Blast doors each bash and the explosion), so any macro can line up with the door. Also `api.doorTiming(doorId, opening)`.

## 1.24.0
- Slow Doors now draws every door (Door image Auto): Swing, Swivel and Slide on the same leaves that block, Ascend and Descend copying Foundry's own animation. No more handover between Foundry's image and ours. Door image Foundry keeps Foundry's image; other modules' animation types are left to Foundry.
- Destroyed doors block nothing, open or shut, until Destroyed is unticked.
- Walk through never applies to secret doors.
- Proximity doors ignore tokens the GM has hidden.
- Echo when closing (option): a door that shuts rattles back past closed, Echo times.

## 1.23.0
- Pass-through for every door type but Blast: Walk through (checkbox) lets tokens through a closed door, which is pushed aside the way they walk and settles back. Swing doors swing away from the token (double doors like saloon doors); others open partway. Movement through it is no longer blocked (no need to set the wall's Movement to None). Nothing is saved.
- Echo (0–4): the door swings back past closed after a token passes, smaller and quicker each time. Default 1 for Curtains.
- Curtains: the fabric bulges around a token pushing through; double curtains part around it.

## 1.22.0
- Light through moving doors (with Penumbra 0.4.2+): Ascend, Descend, Garage and Iris doors let light through only where they're open as they move, so Penumbra's shadows sweep across the floor; the wall above an open doorway keeps blocking.
- Door Height (per door, Auto = 1.6 grid squares) and the world setting Light Through Moving Doors (Penumbra).
- Penumbra added to the recommended modules. API: `doorLightBlockers(doorId, openness)`.

## 1.21.0
- Slow Doors section reorganised: Slow Doors, Lock while moving and Destroyed on top; Door image and Reveal Distance; then groups for Bars, Fragments (Blast, Sci-fi), Random Layout, Proximity and Macros. Labels line up across groups.
- Settings that don't apply to the door's current Animation Type are dimmed (never hidden), following the Animation Type as you change it; each group's header names the types it is for.

## 1.20.0
- Door images (Slice and Tile) stay drawn while the door rests, open or closed: no jump when a door starts moving, and no grey ghost of Foundry's image when an Iris finishes opening.
- Garage Door image rolls up in panels onto the ceiling tracks; the raised door reaches about 40% further (11 ft).
- Iris image: blades swirl out from the middle into an overlapping ring overhead, faded while your token is underneath.
- Ascend, Descend and Garage reveals funnel out from the door's ends instead of reaching along the wall, so they no longer show through windows.
- API: `doorOpenness(doorId)` and `isDoorMoving(doorId)`, for macros that follow a door.

## 1.19.0
- Ascend, Descend and Garage doors reveal behind a straight line moving away from the doorway (no more arc).
- Open when near: proximity doors open for everyone when any token comes within Proximity Distance, and close when the last one leaves (GM's client does it).
- Macros: per-door slots for Opening, Opened, Closing, Closed, Pass-through, Proximity and Blast; drag a macro in or type its name. Runs once, on the computer of whoever caused it. `slowDoors.<event>` hooks for developers.

## 1.18.1
- Duplicate sections from other modules (Tagger) no longer pile up when Foundry redraws the wall window.

## 1.18.0
- Randomness and Random Seed (renamed from Bar Randomness / Bar Seed) now drive every random layout: bars, Blast debris and bashes, Sci-fi pieces.
- Spray: Inward / All directions for Blast and Sci-fi (Auto: Blast inward, Sci-fi all directions).
- Sci-fi pieces settle in a perfect ring by default; Randomness scatters them.

## 1.17.1
- Blast doors snap straight back when closed (walls and door image).
- Apply Wall Changes Immediately (client setting, on): every field in the wall window saves as you change it.

## 1.17.0
- Blast animation type: bashes, then the door explodes into fragments that fly out, shrink and fade.
- Sci-fi animation type: fragments drift out to the Blast Radius and stay; passable from halfway.
- Blast Radius slider. Destroyed checkbox (hides the door image, makes it a secret door).

## 1.16.1
- Door images follow double doors (each half shows the texture, the right half mirrored) and Flip Door Texture.
- Raised garage doors fade while one of your tokens is underneath.
- Module description, README and changelog.

## 1.16.0
- Door images for Curtains (strips bunch into pleats), Iris (halves cropped from the centre) and Garage Door (slides overhead into the garage, above tokens).

## 1.15.x
- Door image option (Auto / Foundry / Slice / Tile). Louvres draw the door texture on each slat.
- Slat pieces match Foundry's drawn door size and thin out as they turn.

## 1.14.0
- Louvres and Garage Door animation types. Warning when Lock while moving meets an animation over 10 seconds. Darker greyed icon.

## 1.13.0
- Door icons stay visible past open panels. Icons grey out while locked.

## 1.12.x
- Iris rebuilt as a circular opening with a sliding split. Fixed a brief flash of sight at the start of Iris/Ascend reveals.
- Bar Width spans the full visible range. Soft Shadow Spread capped at 5.

## 1.11.0
- Iris animation type. Curtain walk-through takes 500ms.

## 1.10.x
- Curtains part when a token walks through. Interrupted doors reverse from where they are, like the door image.

## 1.9.0 – 1.7.0
- Curtains (as an Animation Type), bars on curtains, centre-gathering double curtains.

## 1.6.x
- Compact wall configuration window; Slow Doors as its own section; Wall Height moved up.

## 1.5.0 – 1.1.0
- Ascend/Descend reveal. Bars with width, randomness and seed. Soft Shadow Spread.

## 1.0.x
- Shared conventions: module API, debug logging, libWrapper, ticker animation, language file, edge rebuild handling, Wall Height adapter, Scene Levels.
