# Slow Doors

A Foundry VTT **V14** module. Foundry animates a door's image when it opens or closes, but the wall's blocking flips instantly: vision opens before the door has moved, and shuts before it has closed. Slow Doors makes the blocking follow the door, frame by frame, and adds door types Foundry doesn't have.

Everything is client-local: each client animates from the door state Foundry already syncs, and nothing is written to the database except the settings you change in the wall window.

## Using it

Open a wall's configuration window. At the top, and staying there while the rest scrolls, are the wall's **Name**, **Wall Coordinates** and **Levels**. Below Door Configuration comes **Heights**, then Door Animation, then the **Slow Doors** section.

**Name** (any wall): what the wall is called, shown in the window's title and in the Walls tab instead of its id. A Slow Doors door gets its type and a number (*Slide door 01*, *Garage Door 02*) when you tick Slow Doors; older doors get one when you open their window. You can type your own name, or clear the box for a new automatic one. An automatic name follows the door's type when it changes. On other walls, clearing the box removes the name. Macros and the API find walls by name (`api.findDoor`, `api.findWall`).

**Heights** (any wall): Wall Top and Wall Bottom, and on doors Door Top and Door Bottom. All four are sliders that are finer near the floor, each with a box where you can type any value. Steps are 0.1 ft under 2 ft, 0.5 ft under 20 ft, then 1 ft (on a 5 ft grid; scaled with the grid). Where nothing lower limits them they also reach below the floor, with 0 a fifth of the way along. They save as you drag, so a door running with Loop follows straight away.
- Wall Top and Wall Bottom are the wall's own bounds. The sliders reach 200 ft (40 grid squares) before their far end, which means no limit; blank means no limit too. They are saved through Wall Profile's API, and Wall Profile's own two boxes are hidden.
- Door Top and Door Bottom are the doorway's band, kept between the wall's bottom and top. The door's pieces stand within it, and the wall above and below it keeps blocking. See *Heights* below.
- Door Top's far right end (∞) means as tall as the wall, and Door Bottom's far left (-∞) as low as it. With the wall and the doorway all at ∞, the door acts like a plain door.
- Auto (shown greyed): Door Bottom is the wall's bottom, or 0 when it has none. Door Top is 1.6 grid squares above Door Bottom (8 ft on a 5 ft grid), no taller than the wall. A Door Height set before 1.44 still counts until you move a door slider.

The window opens wider in the compact layout (560 px, like Foundry's light window; drag it narrower if you like), and its labels take a fixed column, so sliders start right after the longest label. It keeps its scroll position when the door is clicked on the canvas or changes elsewhere; only your own scrolling moves it.

The Slow Doors section (right-click a field to copy or paste its value; right-click the section's title to copy this door's settings, paste them here, or paste them onto every door selected on the canvas):

Settings that don't apply to the door's Animation Type are dimmed; each group's header names the types it is for.

| Setting | What it does |
|---|---|
| Slow Doors (the tick on the section's title) | Turns the module on or off for this door; it works with the section folded. With the world setting *Slow Doors for Every Door* on (the default), a door you've never ticked counts as on; untick it to leave that door to Foundry. A door with no Animation Type (or a wall you've just made a door in the window, with the tick on) gets Swing, and one with no image gets the module's plank door, so you see it work at once. |
| Overhead Opacity | Doors that draw something overhead (an Overhead roof, Sci-fi and Blast pieces above your token, an open Iris's blades, a raised Garage door): how much of it stays while one of your tokens is under it. 0% = gone (as Foundry's overhead tiles), 100% = solid; 25% by default. |
| Lock while moving | Ignores clicks on the door until it finishes moving. The door icon greys out meanwhile. A warning appears if the animation is longer than 10 seconds. |
| Destroyed | Hides the door's image, makes it a secret door (players lose its icon) and stops it blocking anything, open or shut. Untick to restore it and its old door type. |
| Door image | Slow Doors draws every door itself, so the picture always matches what blocks. **Auto / Slice**: the texture cut into the door's pieces (Swing, Swivel and Slide leaves look as Foundry draws them; Ascend and Descend copy Foundry's own animation). **Tile**: the whole texture on every piece. **Foundry**: Foundry's own image (for modules that change how doors look). Animation types from other modules are left to Foundry. |
| Reveal Distance | Ascend, Descend, Garage and Iris doors: how far the view beyond the door uncovers while it opens. |
| Piece Scale | Iris and Sci-fi: how big each piece is once the door is fully open, as a share of its closed size (10%–400%). Pieces grow or shrink as they move. 100% = no change. Sci-fi pieces grown past 100% float overhead like the Iris's blades: drawn above tokens, faded while your token is under them, and blocking nothing. Shrunk ones block at their new size and, with Penumbra, cast shadows that tall. Auto: Iris blades stretch to overlap in a ring and grow twice as thick; Sci-fi pieces keep their size. |
| Ceiling, Roof Image, Roof Overhead, Overhead Opacity | Airlock and Revolving: roofs the door's footprint (the pod, the drum) at Door Top. A token whose eye is above the roof, on its side of the wall or above the whole wall, sees the roof instead of what's under it, and can't look down through the doorway from that side. The roof stays while a token walks the door round. See *Heights*. Roof Image: a picture for the roof (a room seen from above), cut to its outline and running along the door; blank = plain grey. Roof Overhead: the roof also shows like an overhead tile, to everyone, at Door Top (above tokens lower than it), and fades while one of your tokens is under it. Ceiling Holds Tokens (1.47.40, off by default): tokens can't fly up through the roof from inside or drop through it from above; see *Ceilings that hold tokens*. |
| **Bars**: Bars, Bar Width, Randomness, Random Seed | Splits the door into bars: sight, light and sound pass the gaps, movement doesn't. On Louvres, the slat count. Bar Width runs from the thinnest bar that still shows to the widest that still leaves a 1-pixel gap (with Penumbra's soft shadows the narrowest gaps may blur shut: Loop the door to check). Randomness makes bar and gap widths uneven; Random Seed picks the layout (the dice rolls a new one). On Ascend, Descend and Garage doors, bars rise or sink with the door, seen under as they go. Bars drawn from a picture, and the 3D view through them, are Wall Murals' (its *3D bars* switch; since 1.47.28 Slow Doors has no Bars Image of its own). |
| **Bars**: Solid bars | Solid bars (on by default): tokens can't pass between the bars; off, they slip through a closed barred door. (Solid fragments was removed in 1.47.35: Foundry stops a token only where its centre's path crosses an edge, so small pieces rarely mattered. For a cage, Closed Ring.) Macros switch Solid bars and Closed Ring (see *Solid from a macro*). |
| **Revolving**: Wings | How many wings a revolving door has, 3 to 6. |
| **Airlock**: Arc, Bulge the other way | How much the airlock's curved shell bulges, seen from above (10° nearly flat, 180° a half circle, up to 300° a round pod wider than the doorway), and to which side of the wall. Walking through and Open when near go by the shell, not the doorway line. |
| **Fragments**: Blast Radius, Spray, Randomness, Random Seed, Height Scatter | Blast and Sci-fi doors: how far the pieces go, and where: Inward (Open Direction side), All directions, or Spiral (they swirl out round the doorway's middle and land along a spiral, turning the way Open Direction says) (Auto = Inward for Blast, All directions for Sci-fi). Randomness makes Blast wilder and scatters Sci-fi's ring; Random Seed picks the layout (and Blast's bashes), separately from the bars'. Height Scatter (0–200% of the doorway's height): the pieces lift off the floor as they fly, each by its own amount, while about a third stay down, and none goes through the wall's top. With Wall Profile (Advanced Vision on), tokens see under or over floating pieces from their eye level, and with Penumbra each piece casts its own shadow. A raised piece is drawn bigger, as seen from above (a third bigger per doorway height it's thrown: at Height Scatter 200% the highest are about two thirds bigger). A piece can only rise as far as the wall's top allows, but its picture grows by how high it was thrown, so pieces still look flung up in a low room while blocking and covering tokens at their real height. Every piece is drawn at its own height (its top, as an overhead tile at that elevation), above tokens lower than that (fading while one of your tokens is under it) and below tokens higher up, and it blocks within its own height, at any Piece Scale. |
| **Fragments**: Density, Closed Ring | Density (Blast, Sci-fi): how many pieces, 25%–400% of the usual number; more pieces, smaller gaps, more cost while moving. Closed Ring (Sci-fi, off by default): once the pieces land, tokens can't slip through the ring, gaps included (movement-only edges along the pieces and across the gaps, using the wall's own Movement even on a walk-through door); sight, light and sound still pass between the pieces (1.47.33). With heights, it stops a token whose feet are within the doorway's height (Door Bottom up to Door Top): a token flying at or above Door Top passes over it (1.47.39). Not while pieces float overhead (Piece Scale over 100%). Ring Roof (1.47.40, off by default): while the ring stands it has an invisible roof at its top, so a token can't fly up out of it or drop in; see *Ceilings that hold tokens*. |
| **Proximity**: Open when near, Proximity Distance, Use Elevation | The door opens by itself when any token comes within range and closes when the last one leaves; everyone sees it. Tokens the GM has hidden don't count. Needs a GM connected. Locked doors stay shut; opening or closing by hand isn't undone. On by default for Sci-fi. Use Elevation (on by default; with Wall Profile and Advanced Vision on): Proximity Distance is measured in 3D, from the token's height (its elevation up to its eye) to the doorway's band, and Walk through only reacts to tokens within that band. A token flying 40 ft up doesn't open an 8 ft Sci-fi door with a 10 ft Proximity Distance, or spin a Revolving door it passes over. |
| **Walk Through & Echoes**: Walk through, Walk-through Echo, Closing Echo | Tokens walk through the closed door, which is pushed aside the way they walk and settles back: swing doors swing away (double doors like saloon doors), curtains bulge around the token, louvres part where the token hits, others open partway. Walk-through Echo (0–6): swings back past closed, each smaller. Closing Echo (0–6, 0 = Off; never while Loop runs): a door that shuts speeds up into the frame and rattles the same way, the first bounce the biggest (swing doors swing through, others bounce). Nothing is saved; everyone sees it. Walk through is on by default for Curtains, Louvres, Sci-fi and Revolving; never Blast, locked or secret doors. |
| **Macros** | A list of macros, like Regions' Subscribed Events: **Add macro**, then drag one from the sidebar onto the slot (or type its name) and tick the events it runs on (Opening, Opened, Closing, Closed, Pass-through, Proximity, Blast, Locked). As many as you like, several on one event; they start in list order (none waits for the one before). The bin removes one. Doors set up before 1.32 keep their macros. |

**Loop** (beside Update Wall, GM): opens and closes the door over and over, half a second's pause each way, so you can watch it while changing its settings. It really opens and closes the door (everyone sees it); untick or close the window and it goes back to how it was.

## Door types

Foundry's own types (Swing, Swivel, Slide, Ascend, Descend) follow the door image. This module adds these to **Door Configuration → Animation Type**:

- **Curtains**: fabric that gathers to the side in pleats (Animation Strength sets how tightly: 1 = a fifth of the doorway, 2 = a tenth). Blocks sight and light, not movement or sound. A double door with reversed Open Direction gathers into the middle. Walk through a closed curtain and the fabric bulges around you, then sways back (Echo).
- **Louvres**: slats that turn on their own centres (Animation Strength 1 = a quarter turn; above 1 they spin further). Walk through and they part around you: the slats slide apart and turn, those against you edge-on, those further off less. Same senses as curtains; tokens walk through by default.
- **Iris**: a circular opening from the middle of the doorway; beyond the door you see only what is inside the circle. The door image splits into blades that swirl out from the middle, like a camera iris, into an overlapping ring overhead (faded while your token is underneath).
- **Garage Door**: the view under the door grows faster as it rises; tokens can duck under from 70% open. The door image rolls up in four panels that ride onto the ceiling tracks one after another and lie flat overhead, about 11 ft into the garage (Open Direction picks the inside). Faded while your token is underneath.
- **Blast**: bashes knock chunks out, then in the last half second the door explodes; fragments fly out, shrink and fade. Under 1 second: just the explosion. Closing snaps straight back.
- **Revolving**: the wall is the drum's width. Wings meet in the middle, and curved drum walls bulge out from the wall's ends on both sides, always sealed by a wing, so you never see straight through. A click turns it one wing (Open Direction picks the way; open and shut look the same). Walking through pushes it round one wing the way you push; it doesn't carry tokens. The drum always blocks movement; locked, the wings do too.
- **Airlock**: a curved shell across the doorway (an arc seen from above; Arc sets how much it bulges, *Bulge the other way* which side). It opens by turning along its own curve into a pocket in the wall: a single door toward the end Open Direction picks, a double door splitting in the middle, each half into its own end. Closed, it blocks along the curve. Walk through it and it opens partway and closes.
- **Sci-fi**: the door breaks into small pieces that glide out and settle in a perfect ring at the Blast Radius (Randomness scatters them), like machines moving aside; passable from halfway.

Ascend, Descend and Garage doors reveal the far room gradually, behind a line that moves away from the doorway; the Iris reveals inside its circle. The sides start at the door's ends and widen a little, so the reveal never shows through windows or gaps elsewhere in the wall, and in the last fifth of the animation they swing open smoothly to the full view. In each viewer's own view through the doorway the sides are left out and the far line spans the whole view, so a slanted line of sight isn't cut by a side. They never lean past a wall that meets the door's end, and stop where they run into a wall, so a door on a corner doesn't throw a blocker into the room beside it. Animation Strength doesn't apply to Iris, Garage, Blast, Sci-fi, Revolving or Airlock (dimmed in the wall window).

Doors on another level or scene don't animate on your screen: they go straight to where they end up (macros still fire on time). On your level, a moving door that none of your tokens can see, and that no light reaches, is skipped frame by frame; if it comes into view mid-move it jumps to where it should be. Ascend, Descend, Garage and Iris doors (whose reveal reaches far past the doorway) always animate, and so does everything for a GM with no token selected.

## Heights (with Wall Profile)

With the scene's Advanced Vision on, every door follows one model, using Wall Profile's rule (an edge blocks an eye at a height within its band) and Wall Profile's eye level, both read through its API. With Advanced Vision off the scene has no heights: an open doorway is open, and a door's pieces block at every height.

1. **A door is a hole in its wall.** The wall runs from Wall Bottom to Wall Top, the doorway from Door Bottom to Door Top. While the door isn't simply shut, the wall above and below the doorway keeps blocking, so a token can't see through a 0.5 ft opening, or a hatch 32 ft up.
2. **Every piece of the door stands within the doorway's band**: leaves, the Airlock's shell, curtain folds, louvre slats, bars, fragments and Revolving wings (fragments with Height Scatter, their own band). They don't borrow their wall's height.
3. **Through the opening.** A piece standing in the doorway itself (a shut or sliding leaf, louvre slats turning on their middles, an Iris's opening) counts as beyond it, from either side. To see a piece beyond the door's line, your line of sight passes through the doorway. Unless your eye is above the whole wall, that means under the wall above the doorway, so it reaches the piece no higher than Door Top. A token levitating in its room sees over an open leaf on its own side, not over one beyond the doorway. A token above the wall's top sees over everything.
4. **Roofs** (Ceiling, Airlock and Revolving) cover the footprint at Door Top. A token whose eye sees the roof's top (above it on its side of the wall, or above the whole wall) sees the roof, drawn, instead of what's under it. It can't look down through the doorway from that side, and its own token always draws above the roof.
5. **Seeing under.** The door's own wall when shut, and anything of the door's whose bottom is above the ground, seen by an eye within its height, is seen under out to where your line of sight under it meets the ground (Wall Profile's eye and its rule for walls, on the same ground: Wall Profile's `api.floorAt`). What's open beneath decides the bottom: the shut door's wall by Wall Bottom (so the end of a swing matches the shut door), pieces standing in the doorway's line (a shut or sliding leaf) are seen under with the wall (its Wall Bottom), pieces in the line that have risen off the doorway's floor (a rising Ascend or Garage door's bars) by their own bottom, the wall below a raised doorway by Wall Bottom, and pieces out of the line (a swung leaf, raised fragments) by their own bottom. The ground is the base of the level the token stands on (its own level, even while the GM views another), else 0. A door wall with Proximity or Reverse Proximity sight is skipped here for a viewer it lets through (core's threshold), as Wall Profile does.
6. **Looking down.** An eye above the doorway's top but below the wall's top looks down through the opening and sees the ground beyond, out to where that line of sight meets it: further the closer it is to Door Top, less the higher it rises (the way a rising door uncovers the room). It's the same rule as seeing under, for the wall above the doorway, whose bottom is Door Top.

The door's pieces stop Penumbra's light only within the doorway's band too, and the wall above and below keeps stopping it (*Light through moving doors*), also on the last frame of closing.

**Ceilings that hold tokens** (1.47.40): Foundry checks only sideways moves against walls, never a change of elevation. With Ring Roof (Sci-fi, Closed Ring) or Ceiling Holds Tokens (Airlock, Revolving, with Ceiling), a move whose path goes up through the ceiling inside its footprint, or down through it from above, stops there with a warning: from inside, where the token's head meets the ceiling (1.47.41: a 5 ft token under an 8 ft roof rises 3 ft; its height is its eye above its feet, from Wall Profile; unknown: just under the ceiling), so its feet stay within the ring's or the walls' height and their sides still hold it; from above, on the ceiling. A ring's ceiling is there only while the ring stands; a Ceiling's whenever the roof is. Everyone is held, the GM too, unless unconstrained movement is on in the token controls. Checked only when a token moves.

**Door icons** (Slow Doors' doors): shown when a spot just beside the door is in your tokens' line of sight, lit or not (1.47.39: a dark doorway's icon shows too), and, with heights, a sight line from a token's eye to the door at Door Top (or at eye level, for a door taller than the eye) clears every other wall's height on the way. So a door behind a 10 ft wall stays hidden from a token at 15 ft whose line of sight down to the door passes through that wall.

A token's eye is Wall Profile's (`api.eye`): its elevation plus most of its height. With Auto, Door Top is 8 ft (on a 5 ft grid), so a token at 5 ft elevation already has its eye above the doorway's top: it sees over an open leaf on its own side (rule 3), and looks down through the doorway (rule 5). Raise Door Top for a taller doorway.

## Light through moving doors (Penumbra)

Slow Doors registers the heights of the light-only edges it places with Wall Profile (role `light`), for any lighting module that reads them there (Penumbra 2.0.0 and later). Lights follow a moving door as often as *Door Motion Quality* allows (every frame at High and Highest).

With Penumbra's Soft Shadows on a light, Ascend, Descend, Garage and Iris doors let its light through only where the gap is while they move: under a rising door, over a sinking one, through the iris. The shadow edge sweeps across the floor, and the wall above the doorway (from Door Top up to the wall's top), and below it when Door Bottom is raised, keeps blocking once the door is open. Directional lights at a low altitude show it best.

This works through light-only Edges in the doorway with their own heights (absolute elevations, registered with Wall Profile). They never enter Foundry's own sweeps, so without Penumbra, or for lights it doesn't soften, doors light exactly as before. Needs libWrapper. Part of *Door Motion Quality*: off at Low, coarser at Medium, finer Iris strips at Highest.

Every other type (since 1.32), with Penumbra: its moving pieces stop light only between Door Bottom and Door Top, and the wall above (and below) the doorway keeps stopping light, moving or open at rest. With Height Scatter or Piece Scale, each Blast or Sci-fi piece stops light only within its own height. So light falls past the top of a swinging door, and Penumbra's shadows show the gap above it.

## Door images

Slow Doors draws every door from its **Door Texture** (Door Configuration), stretched along the door: the image's width runs the door's length, its height is the door's thickness, sized as Foundry sizes it. It is cut into the door's pieces (Slice) or put whole on each piece (Tile). Every type has its own image, put on automatically when you tick Slow Doors and whenever you change the Animation Type, as long as the door still shows one of the module's images; pick your own and it stays. Samples for every type are in `modules/slow-doors/assets/samples/` (browse to them from Door Texture; the first of each pair is the type's own):

| Type | Samples | Size | How the type uses the image |
|---|---|---|---|
| Swing, Swivel | `swing-oak-iron`, `swing-painted-panel` | 1024×96 | Whole image on the leaf; a double door shows it on each half, the right half mirrored. |
| Slide | `slide-shoji`, `slide-steel` | 1024×64, 1024×80 | As Swing. |
| Ascend, Descend | `ascend-portcullis` (with transparency), `descend-stone-slab` | 1024×96, 1024×128 | Foundry's own image, followed as it moves. |
| Curtains | `curtains-velvet`, `curtains-linen` | 1024×64 | Cut into pleats along the length; fold shading in the image adds to the real folds. |
| Louvres | `louvres-wood`, `louvres-steel` | 1024×96 | Cut into slats (the slat count varies, so no seams across the image); turned slats thin to 15%. |
| Iris | `iris-steel`, `iris-brass` | 1024×96 | Cut into blades that swirl into a ring overhead and thicken up to 2× (Piece Scale changes how big they get). |
| Garage Door | `garage-steel`, `garage-wood` | 2048×192 | In the doorway: the whole image as the door's top edge. Raised: each quarter of the image's **height** is one panel lying flat overhead, about 11 ft deep, so draw it as the door's face (four panels, top to bottom), squeezed sideways about 10×; hence the extra rows. |
| Blast | `blast-hazard`, `blast-vault` | 1024×128 | Cut into chunks and fragments. |
| Sci-fi | `scifi-cyan`, `scifi-amber` | 1024×96 | Cut into pieces that settle in a ring (Piece Scale grows or shrinks them). |
| Revolving | `revolving-glass`, `revolving-brass` (with transparency) | 1024×96 | The drum shows the whole image along its curve; each wing shows the image's right half. |
| Airlock | `airlock-hull`, `airlock-viewport` | 1024×128 | Cut along the curve; it slides along with the shell. |

Proportions: the module's plank door is 512×48 (about 10.7:1), and these keep about that, wider for heavy doors (8:1) and thinner for curtains (16:1). 1024 pixels along is sharp on a door a few squares long, zoomed in; Garage needs 2048×192 for its panels. Transparency (WebP/PNG alpha) shows through, as on the portcullis and glass.

## Settings

- **Slow Doors for Every Door** (world, on by default): every door is a Slow Doors door unless its own Slow Doors tick is turned off. Off: only doors whose tick is turned on, as before 1.47.2.
- **Temporarily Deactivate All Slow Doors** (world)
- **Door Motion Quality** (client, Medium): how much work moving doors make on this computer. Pictures move every frame at every level. Blocking is where sight, light and sound stop: each time it moves, your tokens' vision is rebuilt, which is most of a moving door's cost, so High (every frame) is noticeably slower in big scenes.

  | | Low | Medium (default) | High |
  |---|---|---|---|
  | Blocking, most doors | ~20/s | ~30/s | every frame |
  | Blocking, many-piece doors (12+ edges: Sci-fi, Blast, Curtains, Louvres…) | ~12/s | ~30/s | every frame |
  | Pieces on many-piece doors (curtain pleats, iris blades, Blast and Sci-fi pieces, automatic louvre slats, revolving drum, Airlock) | half | full | full |
  | Lights a moving door reaches | ~6/s | every frame | every frame |
  | Sounds a moving door reaches | when it stops | every frame | every frame |
  | Light through moving doors (Penumbra) | off | on | on, finer Iris |

- **Compact Wall Configuration** (client): tighter wall window with collapsible sections and hints as tooltips. Off = Foundry's layout; the Slow Doors section stays compact.
- **Apply Wall Changes Immediately** (client, on): every field in the wall window (Double Door, Flip Door Texture, Door State…) saves as you change it; Update Wall just closes the window.
- **Debug Logging** (client)

In Game Settings, Slow Doors' rows are one compact line each: the full description sits behind the (?), a short one after it.

## Compatibility

- **libWrapper** (required): Wall Profile needs it, and so do the click lock, the darkened icon, door icons staying visible past open panels, and the Iris/Ascend reveal.
- **Wall Profile** (required, 2.0.0 or later): holds the height of every wall and of every edge a door places, and answers every height question. Slow Doors calls its API from `scripts/host/heights.js`. It registers each piece, lintel and light copy with Wall Profile by edge id (`registerEdge`), and registers as the provider that looks under its own door walls (`registerProvider`). The wall window's Heights sliders save the wall's top and bottom through it, and Wall Profile's own two boxes are hidden. A door with Ceiling has no wall height, so it blocks at every elevation. Wall Profile conflicts with the Wall Height module, so a world that runs Wall Height cannot run Slow Doors.
- **Penumbra** (recommended): light through moving doors (above). Needs Penumbra 2.0.0 or later.
- Scene Levels: door panels go on the same Levels as their door.
- **Perceptive** (recommended, by Saibot393): lock peeking works with Slow Doors doors. Peek through a closed Curtain or Louvres and everyone sees it: the fabric pulled aside toward the peeker, or the slats at the peek tilted open, at Perceptive's own peek position and width. The seeing itself is Perceptive's (only the peeker sees through). Slow Doors turns Perceptive's door movement (mouse-wheel opening) off for its own doors and tells the GM, because the door picture would swing fully open while Perceptive's wall sits part-way. A door with Slow Doors unticked keeps it. Wheel-driven Slow Doors doors are planned. Perceptive resets door icons' colour each time vision is rebuilt; since 1.31 the darkened icon of a locked-out moving door uses a filter instead, so it no longer flickers.

## Install

```
Data/modules/slow-doors/
  module.json
  scripts/          (the module's source: slow-doors.js, core, types, host, features, ui)
  styles/           (the wall window's style sheet)
  node_modules/panel-kit/  (panel kit 2.0.0, from npm install: kit.js, preview.js, fx.js, README.md, INSTALL.md; don't edit here)
  macros/           (the ready-made macros as .js files, README.md, RECIPES.md)
  packs/macros/     (the Slow Doors Macros compendium)
  packs/check-scenes/  (the Slow Doors Test Scenes compendium)
  checks/           (the checks panel that opens with a test scene)
  lang/en.json
  assets/door.webp  (the default plank door)
  assets/samples/   (sample door images for every type: see Door images)
```

After changing `module.json`, return to Setup (not just reload) so Foundry rescans the module.

## Test scenes

The **Slow Doors Test Scenes** compendium holds ten scenes with 22 checks: every door type, sight, light, walking through, proximity, locks, events, ceilings and the wall window. Use them to see what a door does, or to find out whether it does so in your world.

1. Unpause the game.
2. In Slow Doors' settings, press **Open test library** and choose a test. Its scenes are imported if the world has none of them, and the checks panel opens on the first check.
3. View a scene of your own to close the panel.

Each check sets up its scene, says what you should see, and takes Pass or Fail, with a note if you write one. On the results page, **Copy results** puts the answers and notes on the clipboard for a bug report, and **Export results** saves them as a file. Viewing a test scene also opens the panel. Penumbra has test scenes too: with both modules on, the test library lists the tests of both.

## Development

Run `npm install` after cloning: Slow Doors loads the panel kit from `node_modules/panel-kit/`.

- `npm test` runs the unit tests in `test/unit` with Vitest. They import each part from its own file with Foundry stubbed (`test/support`); the wall-window tests run in Vitest's jsdom environment.
- `npm run bench` times door frames on a large scene (`test/unit/doors/frames.bench.js`).
- `npm run test:e2e` runs `test/e2e` against a headless Foundry v14 through `foundry-test`. It needs a licensed Foundry and the shared test world, built once per machine with `npx foundry-test create-world`. Set `TEST_WORLD` to use another world.
- `npx foundry-test guide test/scenes/doors-check-macro.js` builds ten check scenes in the test world and opens the join page. A panel sets up each of the 22 checks, says what you should see, and records Pass or Fail. `--report` prints the answers, and `--only <key>` builds one scene again. After a change to the macro, `npm run checks -- --scenes` builds the compendium from it (`checks/README.md`).
- `node tools/release.mjs` builds the release zip from the files listed under Install.

## Macros and hooks

Ready-made door macros (knock, pick the lock, bash it down, relock on close, auto-close, chain reaction, alarm and more) are in the **Slow Doors Macros** compendium. `macros/README.md` says what each one does and which event to tick; `macros/RECIPES.md` has patterns for writing your own.

A door macro runs once, on the computer of whoever caused the event (the clicking user; the GM for proximity; the moving user for pass-through), with these variables:

- `door`: the WallDocument, `wall`: the Wall on the canvas
- `event`: `opening`, `opened`, `closing`, `closed`, `passThrough`, `proximity`, `blast` or `locked` (someone clicked the door while it's locked; it stays shut) (a macro ticked for several events gets each one)
- `timing` (Opening and Closing): when things happen in the animation, in ms from its start: `duration`, and for a Blast door opening `bashes` (`[{ at, strength }]`, strength 0 to 1) and `blast` (when it explodes). Schedule with `setTimeout` to line anything up with the door. Also `api.doorTiming(doorId, opening)`.
- `token`: the TokenDocument, for pass-through
- `user`: the User who caused it

Players don't need permission to run a door's macros: a Script macro in a door's Macros list (which only a GM can edit) runs for the player who set it off even if they can't run it themselves (a GM's world macro, default ownership None). What it does still goes by that player's own permissions, which is why the ready-made macros send locking and unlocking to the GM (`api.setDoorState`).

Every client also fires `Hooks.callAll("slowDoors.<event>", door, { door, wall, event, token, user })`. A module that follows a door's edges listens for Wall Profile's `wallProfile.edgesChanged`, which fires once a tick while a door moves and once when it stops. (Since 1.47.29 Slow Doors writes no `edge.lightFilter`: light through glass is Wall Murals'.)

## Rattle

`api.rattle(doorId, { times, strength })` shakes a shut door in its frame for everyone on the scene, without opening it: the closing echo's rattle, small and quick. `times` is the number of bounces (1–6, default 2), `strength` how far it moves (0.05–1, default 0.25). Not for Blast or Revolving doors, or a door that's open or moving.

The **Slow Doors Macros** compendium has a ready macro, **Rattle locked door**: put it in a door's Macros list (drag it in, or import it first) and tick **Locked**. Then a player trying the locked door sees and hears it rattle.

## Solid from a macro

`api.setSolid(doorId, { bars, ring })` turns Solid bars and/or a Sci-fi door's Closed Ring (1.47.34) on or off (pass `true` / `false`; leave one out to keep it). Closed Ring is the cage: tokens can't slip out between the landed pieces, nor walk through the shut door. (`{ fragments }` is gone since 1.47.35, with Solid fragments.) Run by the GM it applies at once; run by a player it goes to the connected GM. A cage that opens on a successful check (here D&D 5e's Intelligence; change the roll for your system):

```js
const doorId = "PUT-THE-WALL-ID-HERE";
const actor = token?.actor ?? game.user.character;
if (!actor) return ui.notifications.warn("Select your token first.");
const roll = await new Roll("1d20 + @abilities.int.mod", actor.getRollData()).evaluate();
await roll.toMessage({ speaker: ChatMessage.getSpeaker({ actor }), flavor: "Intelligence check: the cage" });
if (roll.total >= 15) await game.modules.get("slow-doors").api.setSolid(doorId, { ring: false });
```

Set it back with `{ ring: true }`. `api.getSolid(doorId)` (2.1.0) answers both as they are now: `{ bars, ring }`.

## Door state from a macro

`api.setDoorState(doorId, state)` opens, closes or locks a door: `state` is `"open"`, `"closed"` or `"locked"` (closed also unlocks). A change the user may make anyway (the GM's; a player opening or closing an unlocked door) applies at once; anything else (a player locking or unlocking) goes to the connected GM, with a warning when no GM is connected. It returns a short message. Like `setSolid`, any player could call it from the console. Locking or unlocking a shut door doesn't move it or fire Closing / Closed.

`api.controlDoor(doorId, action)` (2.1.0) does the same by action: `"open"`, `"close"`, `"toggle"`, `"lock"` or `"unlock"`. A locked door doesn't toggle, and unlocking a door that isn't locked leaves it as it is.

## Copying door settings

Right-click the **Slow Doors** title in a door's window:
- **Copy this door's settings** copies every Slow Doors setting (bars, glass, Door Top / Bottom, Piece Scale, Ceiling, macros…). It also copies the door's own animation (type, image, duration, strength, direction, double, flip) and its door sound.
- **Paste settings from …** pastes them onto this door.
- **Paste to selected doors** pastes them onto every door selected on the Walls layer (select several, then open any door's window).

The door's name, Destroyed and the wall's own height aren't copied. A pasted door keeps a name you typed; an automatic name (or none) becomes the new type's next number. The copy lives on your computer only until you paste it. GM only. From a macro: `api.copyDoorSettings(door)`, `api.pasteDoorSettings(doors)` (default: the selected doors).

## Console API

`game.modules.get("slow-doors").api`: `findDoor(name, scene)` / `findWall(name, scene)` (a wall's WallDocument by its Name, this scene by default; any named wall), `resolveDoor({ door, name })` (the door given, else the one named, else the selected one; a macro passes its `scope`), `doorName(doorId)`, `wallState(doorId)`, `doorOpenness(doorId)` (0 closed .. 1 open, live while moving), `isDoorMoving(doorId)`, `doorTiming(doorId, opening)`, `doorLightBlockers(doorId, openness)`, `runDoorMacro(doorId, event)`, `rattle(doorId, { times, strength })`, `setSolid(doorId, { bars, ring })`, `getSolid(doorId)`, `setDoorState(doorId, state)`, `controlDoor(doorId, action)`, `syntheticEdges()`, `getWallBounds(wall)`, `canSeeThrough(x, y)`, `reapplyEdges()`, `resetAllAnimations()`.

`doorPieces(doorOrId)` (for Penumbra – Wall Murals): where a door's pieces are right now, `{ state: "closed" | "moving" | "open", open: 0..1, live, doorway: { bottom, top }, pieces: [{ segment: [ax, ay, bx, by], u: [u0, u1] | null, bottom?, top? }] }` for any door wall (`null` for a wall that isn't a door). `live: true` is what Slow Doors has laid down this moment (moving, or resting with a panel). `live: false` is the door at rest, worked out from its own animation settings by the same layout Slow Doors' edges follow; this covers doors Slow Doors doesn't run, which report their new state the moment they're clicked, as core's own edges do. `u` is the slice of the door's width a piece carries (0 = end a). It is mapped for Swing, Swivel, Slide, Ascend and Descend, and since 1.47.42 for Garage (one rising panel, as Ascend), Louvres (each slat), Curtains (each fold), Airlock (the shell's sections) and Sci-fi / Blast (each fragment, with its own `bottom` / `top` when Height Scatter lifts it); `null` (don't cast) for Iris and Revolving, and for Sci-fi pieces grown to float overhead (Piece Scale over 100%) or a door drawn with Foundry's own image. An open door's leaves are where they stand open. A slid-away leaf has an empty `u` range, because it's inside the wall. Ascend, Descend and Garage pieces carry their current `bottom` / `top` elevations (from Door Bottom), raised or sunk by the door's height when open. `doorway` is the hole in the wall, Door Bottom to Door Top (absolute, scene units; `top: Infinity` on a wall with no top when Door Top is ∞), for every door, moving or at rest, by the same height model as the door's edges (see *Heights*). A destroyed door is open with no pieces.

**Wall Profile.** `managesWall(wallId)`: `true` for every wall whose seeing under and looking down Slow Doors applies itself, in any state (its doors: closed, moving or open), else `false`. Wall Profile skips its own see-under on those walls and still draws its strips and hides tokens behind them. Slow Doors gives Wall Profile the same answer as a registered provider; `managesWall` stays for other callers.

**See-through and glass (Penumbra – Wall Murals).** Slow Doors has no see-through setting of its own (since 1.47.32): without Wall Murals, a door and its bars block as the wall says (bars are just bars). Every see-through door and every glass look is Wall Murals': a door whose mural lets light through (Murals' `api.tintsLight(wall)`) lets sight and light through Slow Doors' pieces, and Murals draws the view and the light through it (tint, Frost, Ripple, stained glass); `api.leavesGlassViewToMurals = true`. On a barred door, Murals says which parts are see-through (`api.glassParts(wall)`: "bars", the default, the bars too; "gaps", the bars stay solid). A mural that draws the door's sight from its picture (`api.drawsDoorSight`) makes the door never see-through in Slow Doors' own (flat) view: it blocks as a solid door, or by its classic bars. While Murals draws its sight for your token (`api.coversDoorSight`), all of that door's pieces, and its own wall edge while shut, leave that token's sight, and Murals' view decides what's seen through it; the moment it doesn't (no token selected, Murals off), the door blocks again. Nothing is ever seen that the door would hide without Murals. Checked again whenever the wall is updated and on Murals' `penumbraWallMurals.glassChanged` hook. Doors saved with the old See-through tick (flags `glass`, `glassBars`) keep the flags, unread.

## Installing

In Foundry VTT (v14), go to **Add-on Modules → Install Module**, paste this into **Manifest URL** and click **Install**:

```
https://github.com/Jarminatorx/slow-doors/releases/latest/download/module.json
```

## Licence

MIT. See [LICENSE](LICENSE).
