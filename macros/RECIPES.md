# Writing door macros: recipes

Short patterns for your own Slow Doors macros. Every ready-made macro in this folder uses them; copy whichever is closest.

## What a door macro gets

It runs once, on the computer of whoever caused the event: the clicking user, the GM for Proximity, the moving user for Pass-through.

- `door` (WallDocument), `wall` (the Wall on the canvas), `event`, `user` (who caused it)
- `token`: the TokenDocument, on Pass-through
- `timing`: on Opening and Closing, `{ duration, bashes: [{ at, strength }], blast }`, in ms from the start
- `this`: the macro itself

Players can run any Script macro listed on a door, whatever the macro's ownership: Slow Doors runs it for them when core wouldn't. Run from the hotbar, a macro needs the usual permissions (Limited or better).

Don't declare your own `const` or `let` with any of those names (or Foundry's own `actor`, `token`, `speaker`, `character`, `scope`).

## Works from the event and from the hotbar

```js
const api = game.modules.get("slow-doors")?.api;
if (!api?.resolveDoor) return ui.notifications.warn("Slow Doors 2.1.0 or later is needed for this macro.");
const doorDoc = api.resolveDoor(scope);   // the event's door, else the selected one; add a name with { ...scope, name: "Gate 2" }
if (!doorDoc) return ui.notifications.warn("Run this from a door event, or select a door first.");
const ev = typeof event === "string" ? event : null;   // the browser has its own `event`: check the type
```

To test any event without clicking: `api.runDoorMacro(doorId, "opened")`.

## Line things up with the door

```js
const t = (typeof timing !== "undefined" && timing) ? timing : api.doorTiming(doorDoc.id, true);
setTimeout(() => { /* the door has finished moving */ }, t.duration);
for (const { at, strength } of t.bashes) setTimeout(() => { /* each bash of a Blast door */ }, at);
```

## Find doors and places

- `api.findDoor("Gate 2")`: a door on this scene by its Slow Doors Name.
- `api.doorName(doorDoc.id)`: the name, for chat.
- The middle of the doorway: `const [ax, ay, bx, by] = doorDoc.c; const middle = { x: (ax + bx) / 2, y: (ay + by) / 2 };`
- Where the door's pieces are now: `api.doorPieces(doorDoc).pieces`, each with `segment: [ax, ay, bx, by]`. On Opened they have landed (Closed ring draws on them).
- Sequencer across the doorway: `.atLocation({ x: ax, y: ay }).stretchTo({ x: bx, y: by })`.

## Make sure everyone sees or hears it

The macro runs on one computer, so pick something that reaches everyone:

| You want | Use |
|---|---|
| A sound | `foundry.audio.AudioHelper.play({ src, volume, autoplay: true, loop: false }, true)`. The `true` sends it to everyone. Foundry's own door sounds are in `CONFIG.Wall.doorSounds`. |
| The door to shake | `api.rattle(doorId, { times, strength })`. Not Blast or Revolving doors, nor an open or moving one. |
| Visual effects | Sequencer: `new Sequence().effect()…play()` plays for everyone. Check JB2A paths with `Sequencer.Database.entryExists(path)`. |
| Screen shake | Sequencer's `.canvasPan().shake({ duration, strength })` (Sequencer 3). |
| A glow or filter on a token or tile | Token Magic FX: `TokenMagic.addFilters(placeable, [params])`, and `TokenMagic.deleteFilters(placeable, filterId)` to remove it. It saves to the token, so only its owner or the GM can do it. On Pass-through that's the mover. |
| Words | `ChatMessage.create({ content })`, or `whisper: game.users.filter(u => u.isGM).map(u => u.id)` for the GM only. |

## Changing things a player can't

- Door states: `api.setDoorState(doorId, "open" | "closed" | "locked")`. A change the user may make (opening or closing an unlocked door) applies at once; anything else goes to the active GM, with a warning if none is connected. It returns a short message, "already …" when nothing changes. Locking or unlocking a shut door doesn't fire Closing or Closed.
- The same by action: `api.controlDoor(doorId, "open" | "close" | "toggle" | "lock" | "unlock")` (2.1.0). A locked door doesn't toggle, and unlocking an open door doesn't shut it.
- A Sci-fi door's Closed Ring: `api.setSolid(doorId, { ring: true })` (1.47.34 or later), sent to the GM the same way. `api.getSolid(doorId)` answers `{ bars, ring }` as they are now (2.1.0).
- Walls, lights and other people's tokens are GM-only and Slow Doors has no relay for them: do it when `game.user.isGM`, or whisper the GM.
- Write to the database once per event, never per frame.

## Follow a door as it moves (on your own screen)

`api.doorOpenness(doorId)` gives 0 to 1, live while it moves, and `api.isDoorMoving(doorId)` says whether it's still going. This only draws on the computer that runs it. For everyone to see it, the code has to run on every client, e.g. from a `Hooks.on("slowDoors.opening", …)` in a world script, since every client fires the `slowDoors.<event>` hooks:

```js
const tick = () => {
  const open = api.doorOpenness(doorDoc.id);
  // draw something from `open`, e.g. sprite.angle = open * 360
  if (!api.isDoorMoving(doorDoc.id)) canvas.app.ticker.remove(tick);
};
canvas.app.ticker.add(tick);
```

## Let other modules do the heavy lifting

- **Monk's Active Tile Triggers (MATT):** pressure plates, levers and trap doors. A tile's **Run Macro** action can call *Door control* with arguments `"Trap door" "open"`. Let MATT move or teleport the tokens that fall through, and Slow Doors animate the trap door (Descend works well).
- **Sequencer + JB2A:** anything with particles, flashes, smoke or sparks.
- **Token Magic FX:** glows, distortions and shimmer on tokens and tiles (a forcefield tile in front of a Sci-fi door).
- Calling a macro from a macro: `game.macros.getName("Door control").execute({ doors: ["Gate 2"], action: "open" })`. The keys become the called macro's variables.

## Ideas

- **Floor gear or counterweight:** a tile that turns as the door opens (needs the frame-by-frame recipe on every client).
- **Torch flare:** lights near the door gutter when it opens (a GM-side light change, once per event).
- **Draughts:** an Opening macro that briefly sways a curtain door elsewhere with `api.rattle`.
- **Door chimes:** Proximity opens play a different sound per door name.
- **Secret door reveal:** Opened turns the door's Name into a chat announcement for the finder only.
