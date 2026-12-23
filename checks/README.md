# Slow Doors' test scenes

Slow Doors ships a guided test as the Slow Doors Test Scenes compendium, with a panel that walks a GM through it. **Open test library** in the module's settings lists it. A release holds `index.js`, `panel/` and the compendium; the rest of this folder builds them.

- `scenes/`: the guided test in `test/scenes/`, as compendium source. Generated: change the macro instead.
- `panel/`: a copy of the checks panel from foundry-test. Generated too.
- `index.js`: starts the panel. Penumbra ships the panel too, and the newest copy in the world runs for both.

foundry-test's `guided-test` skill has the whole setup, in `references/shipping.md`.

## Compendium in a copy of the repo

Close Foundry and run `npm run checks`. That compiles `packs/check-scenes`, which git ignores. `tools/release.mjs` compiles its own for a release.

## Rebuild

After a change to the macro, or a new foundry-test, run `npm run checks -- --scenes`. It builds the scenes in a test Foundry of its own, so stop the shared one first (`npx foundry-test stop`).
