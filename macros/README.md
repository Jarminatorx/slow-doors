# Slow Doors macros

Ready-made macros for door events. Each one is also in the **Slow Doors Macros** compendium, in a folder per theme.

**To use one:** drag it from the compendium into a door's **Macros** list and tick the event shown below. A macro that points at the compendium keeps working when Slow Doors updates. To change its settings (the constants at the top), import it into your world first and use that copy. Each macro also runs from the hotbar with a door selected (on the Walls layer), which is handy for testing.

Slow Doors 2.1.0 or later. A copy imported from an older version keeps working. A door macro runs once, on the computer of whoever caused the event, and players can run any macro listed on a door whatever its ownership (from the hotbar, normal permissions apply). Each macro here makes sure that everything others should see or hear reaches them, and sends to the GM anything a player isn't allowed to change, so a GM must be connected for those.

| Macro | Tick | What it does | Needs |
|---|---|---|---|
| **Locked doors** | | | |
| Rattle locked door | Locked | The door shakes in its frame for everyone. | |
| Knock | Locked | Shudder and knock sound for everyone, and a whisper to the GM saying who knocked. | |
| Pick the lock | Locked | A check: success unlocks it, failure rattles. | a GM connected* |
| Bash it down | Locked | A Strength check: success bursts it open (a Blast door explodes), failure thuds and shakes. | a GM connected*; Sequencer for the shake |
| Jammed door | Locked | A Strength check for each shove: the door shudders, and gives way after a few good ones. | a GM connected* |
| Locked look | the hotbar | Locks the door and changes its image. Run it again to undo both. | the GM runs it |
| **Door logic** | | | |
| Auto-close | Opened | Closes the door again after a few seconds. | |
| Chain reaction | Opened, Closed | The named doors follow, one after another. | a GM, for locked ones* |
| Mind the door | Closing | Warns about tokens in the doorway, then says who got caught. | |
| Relock on close | Closed | Locks the door again once it's shut. | a GM connected* |
| Airlock cycle | Opening | The partner door closes, so both are never open together. | |
| Cage | Opened, or the hotbar | Locks or frees a Sci-fi door's Closed Ring, optionally after a check. | |
| Reveal secret door | the hotbar | A check for the selected token: on a success, the nearest secret door fades in as a normal door. | the GM runs it; Sequencer for the fade |
| **Sound and shake** | | | |
| Bash sounds | Opening (Blast doors) | A thud on each bash and a boom at the blast, timed to the door. | Sequencer for shakes |
| Alarm | Proximity or Opening | Alarm sound, a flashing light and a whisper to the GM, with a cooldown. | Sequencer + JB2A for the light |
| Door in the wind | the hotbar | Doors rattle in gusts until you run it again. | |
| **Effects** | | | |
| Blast aftermath | Blast | Flash, drifting smoke, debris and a screen shake. | Sequencer + JB2A |
| Glitching door | Opening, Closing | Sparks crackle across a Sci-fi doorway while it moves. | Sequencer + JB2A |
| Decontamination | Pass-through | The token that walks through glows for a moment. | Token Magic FX |
| Closed ring | Opened, Closing | A Sci-fi door's Closed Ring shows: glowing lines between the landed pieces and a shimmer on the floor. | Sequencer |
| **Tools** | | | |
| Door control | (called by other things) | Open, close, toggle, lock or unlock doors by name, from MATT, another macro or the hotbar. | a GM, for locks* |

\* A player's lock or unlock goes to the GM's computer through `api.setDoorState`. With no GM connected it doesn't happen, and Slow Doors says so.

Checks use D&D 5e roll data (`@abilities.dex.mod`…). Change `FORMULA` for your system.

Writing your own? See [RECIPES.md](RECIPES.md).

## Rebuilding the compendium

The `.js` files here are the only source: each starts with `// @name`, `@folder`, `@img`, `@events` (and optional `@needs`) lines. Close Foundry, then from the module folder:

```
npm install        # once
npm run macros
```

This writes `packs/_source/macros/*.json` and compiles `packs/macros`, which git ignores. `tools/release.mjs` compiles its own for a release. Add `-- --foundry "<Foundry's resources/app folder>"` to check that every icon exists. Tests: `npx vitest run test/unit/macros`.
