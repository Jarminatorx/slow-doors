// The wall panel on the panel kit, in jsdom with Foundry stubbed out.
// Needs jsdom (npm i -D jsdom). Run from the module folder: node test/unit/wall-config.test.mjs
import { JSDOM } from "jsdom";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const dom = new JSDOM(`<!doctype html><html><head></head><body></body></html>`, { url: "http://localhost/" });
Object.assign(globalThis, { window: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement,
  Event: dom.window.Event, AbortController: dom.window.AbortController, MutationObserver: dom.window.MutationObserver,
  localStorage: dom.window.localStorage });

// The real strings: a missing key fails the test.
const lang = JSON.parse(readFileSync(new URL("../../lang/en.json", import.meta.url)));
const missing = new Set();
const lookup = k => { const v = k.split(".").reduce((o, p) => o?.[p], lang); if (typeof v !== "string") missing.add(k); return v ?? k; };
const hooks = {};
globalThis.Hooks = { once: (n, f) => (hooks[n] = f), on: (n, f) => (hooks[n] = f) };
const settings = { liveWallConfig: true, compactWallConfig: true };
globalThis.game = {
  user: { isGM: true },
  modules: new Map(),
  i18n: { localize: lookup, format: (k, d) => lookup(k).replace(/\{(\w+)\}/g, (_, x) => d[x]) },
  settings: { register() {}, get: (m, k) => settings[k] }
};
globalThis.CONST = { WALL_DOOR_TYPES: { NONE: 0, DOOR: 1, SECRET: 2 }, WALL_DOOR_STATES: { CLOSED: 0, OPEN: 1, LOCKED: 2 } };
globalThis.canvas = { scene: { grid: { units: "ft" } } };
globalThis.foundry = { applications: { instances: new Map() } };

const { installWallConfigUI } = await import("../../wall-config.js");
const tick = () => new Promise(r => setTimeout(r, 0));
const fire = (el, type = "change") => el.dispatchEvent(new Event(type, { bubbles: true }));
const writes = [];
const flags = { enabled: true, lockout: false, destroyed: false, graphic: null, revealDistance: 10, bars: 3, barRatio: 0.35,
  blastRadius: 2, spray: null, barRandomness: 0.25, barSeed: 42, fragmentRandomness: 0.5, fragmentSeed: 7,
  proximityDistance: 5, macros: {}, passThrough: null, echo: null, closingEcho: 0, doorHeight: null,
  barsSolid: true, fragmentsSolid: false, wings: 4 };
const wallDoc = { door: 1, ds: 0, animation: { type: "ascend", duration: 500 }, parent: { grid: { units: "ft" } },
  update: async (d, o) => { writes.push([d, o]); } };
installWallConfigUI({ MODULE_ID: "slow-doors", isGloballyDisabled: () => false, doorFlags: () => flags,
  MAX_BARS: 12, MAX_REVEAL_DISTANCE: 60, MAX_BLAST_RADIUS: 10, MAX_PROXIMITY_DISTANCE: 30,
  DOOR_EVENTS: ["opening", "opened", "closing", "closed", "passThrough", "proximity", "blast"], isProximityDoor: () => false, MAX_DOOR_HEIGHT: 40, autoDoorHeight: () => 8,
  doorLightAvailable: () => true, MAX_ECHO: 6, isPassThroughDefault: () => true, MIN_WINGS: 3, MAX_WINGS: 6, DEFAULT_WINGS: 4 });
hooks.init();
assert.ok(document.getElementById("kit-styles-sd"), "kit styles injected with the sd prefix");

const app = document.createElement("div");
app.className = "application";
app.innerHTML = `<div class="window-content"><form>
  <fieldset><legend>Door Configuration</legend>
    <div class="form-group"><label>Door</label><select name="door"><option value="0">None</option><option value="1" selected>Door</option></select><p class="hint">Door hint</p></div>
  </fieldset>
  <fieldset><legend>Door Animation</legend>
    <div class="form-group"><label>Type</label><select name="animation.type"><option value="ascend" selected>a</option><option value="blast">b</option><option value="curtains">c</option></select></div>
    <div class="form-group"><label>Strength</label><input type="number" name="animation.strength" value="1"></div>
    <div class="form-group"><label>Duration</label><input type="number" name="animation.duration" value="500"></div>
  </fieldset>
  <footer><button type="submit">Update Wall</button></footer></form></div>`;
document.body.append(app);
const sheet = { document: wallDoc, element: app, setPosition() {} };
hooks.renderWallConfig(sheet, app);
await tick();

const sec = app.querySelector(".slow-doors-config-fieldset");
const F = key => sec.querySelector(`[name="flags.slow-doors.${key}"]`);
assert.ok(sec, "section built");
assert.ok(sec.previousElementSibling.querySelector("legend").textContent.includes("Door Animation"), "after Door Animation");
assert.ok(app.classList.contains("sd-compact"));
assert.ok(sec.querySelector(":scope > legend .sd-chev"), "legend collapsible (kit)");
assert.equal(sec.querySelectorAll(".sd-sub > .sd-sub-head .sd-chev").length, 7, "every sub-group collapsible (Airlock 1.32; no See-through group since 1.47.32)");
assert.ok(app.querySelector('.sd-footer-row .sd-footer-switch[data-sd-switch="loop"]'), "Loop switch beside Update Wall");
assert.deepEqual([...missing], [], "every string exists in lang/en.json");

// Our fields are kept out of the sheet's own submit.
assert.ok([...sec.querySelectorAll("input,select")].every(e => e.getAttribute("form") === "sd-detached"));
assert.ok(![...app.querySelector("form").elements].some(e => e.name && e.closest(".sd-section")), "not submitted by Update Wall");

// What's shown.
const boxOf = key => F(key).closest(".sd-wslide").querySelector(".sd-wbox");
const typeIn = (key, v) => { boxOf(key).value = v; fire(boxOf(key)); };
assert.equal(F("barRatio").value, "0.35", "bar ratio: the field keeps the share (kit 1.5's scale)");
assert.equal(boxOf("barRatio").value, "35", "bar ratio shown in %");
assert.equal(F("doorHeight"), null, "the single Door Height row is gone (1.44: Door Top / Bottom under Heights)");
assert.equal(F("pieceScale").value, "", "Piece Scale blank = Auto");
assert.equal(boxOf("pieceScale").placeholder, "Auto", "Piece Scale blank shows Auto");
assert.equal(F("pieceScale").closest(".sd-wslide").querySelector(".sd-wslider").value, String((100 - 10) / (400 - 10)), "Auto rests the slider at 100%");
assert.ok(F("fragmentLift") && F("ceiling"), "Height Scatter and Ceiling rows");
assert.equal(F("echo").placeholder, "0", "walk-through echo default (not curtains)");
assert.equal(F("closingEcho").closest(".sd-slide").querySelector(".sd-unit").textContent, "Off");
assert.equal(F("barsSolid").checked, true);
assert.equal(F("passThrough").checked, true, "walk through: the type's default");

// Relevance for an Ascend door.
const rowOf = key => F(key).closest(".sd-row");
assert.ok(!rowOf("revealDistance").classList.contains("sd-na"));
assert.ok(rowOf("pieceScale").classList.contains("sd-na"), "Piece Scale dimmed on an Ascend door");
assert.ok(sec.querySelector('[data-sd-key="sd:fragments"]').classList.contains("sd-na"));
assert.ok(sec.querySelector('[data-sd-key="sd:revolving"]').classList.contains("sd-na"));
assert.ok(![...sec.querySelectorAll(".sd-slider, .sd-wslider")].some(s => s.classList.contains("sd-na")), "kit's slider attribute doesn't clash");
assert.ok(!app.querySelector('[name="animation.strength"]').closest(".form-group").classList.contains("sd-na"));

// Slider: dragging moves the box only; releasing writes once (the share).
const slider = F("barRatio").closest(".sd-wslide").querySelector(".sd-wslider");
slider.value = String((50 - 5) / (95 - 5)); fire(slider, "input");
assert.equal(boxOf("barRatio").value, "50"); assert.equal(F("barRatio").value, "0.5"); assert.equal(writes.length, 0);
fire(slider); await tick();
assert.deepEqual(writes.pop(), [{ "flags.slow-doors.barRatio": 0.5 }, { render: false }]);
// 1.47.39: while dragging, the value is saved as it goes (at most every 120 ms); release saves again.
slider.value = String((75 - 5) / (95 - 5)); fire(slider, "input"); await tick();
assert.equal(writes.length, 1, "a dragged slider saves before release");
assert.deepEqual(writes.pop(), [{ "flags.slow-doors.barRatio": 0.75 }, { render: false }]);
slider.value = String((60 - 5) / (95 - 5)); fire(slider, "input"); await tick();
assert.equal(writes.length, 0, "the next drag step waits for the 120 ms gap");
await new Promise(r => setTimeout(r, 140));
assert.deepEqual(writes.pop()?.[0], { "flags.slow-doors.barRatio": 0.6 }, "then saves the latest value");
fire(slider); await tick(); writes.length = 0;

// Typing out of range clamps, one write.
F("bars").value = "99"; fire(F("bars")); await tick();
assert.equal(F("bars").value, "12"); assert.equal(writes.length, 1);
assert.deepEqual(writes.pop()[0], { "flags.slow-doors.bars": 12 });

// Piece Scale: % in the box, a share in the flag; cleared = Auto (null).
typeIn("pieceScale", "250"); await tick();
assert.deepEqual(writes.pop()[0], { "flags.slow-doors.pieceScale": 2.5 });
typeIn("pieceScale", ""); await tick();
assert.deepEqual(writes.pop()[0], { "flags.slow-doors.pieceScale": null });
typeIn("pieceScale", "900"); await tick();
assert.deepEqual(writes.pop()[0], { "flags.slow-doors.pieceScale": 4 }, "kept within 10-400 %"); assert.equal(boxOf("pieceScale").value, "400");
typeIn("fragmentLift", "150"); await tick();
assert.deepEqual(writes.pop()[0], { "flags.slow-doors.fragmentLift": 1.5 });
typeIn("overheadOpacity", "60"); await tick();
assert.deepEqual(writes.pop()[0], { "flags.slow-doors.overheadOpacity": 0.6 }, "Overhead Opacity: % shown, share saved");
// 1.47.32: no See-through group at all (see-through is Wall Murals').
assert.ok(["glass", "glassBars", "glassColor", "glassStrength", "glassFrost"].every(k => !F(k)), "no See-through, See-through Parts, Tint, Strength or Frost rows");
assert.equal(app.querySelector('[data-sd-key="sd:glass"]'), null, "no See-through group");
F("ceiling").checked = true; fire(F("ceiling")); await tick();
assert.deepEqual(writes.pop()[0], { "flags.slow-doors.ceiling": true });

// Closing Echo: "Off" goes when above 0.
F("closingEcho").value = "2"; fire(F("closingEcho"), "input"); fire(F("closingEcho")); await tick();
assert.equal(F("closingEcho").closest(".sd-slide").querySelector(".sd-unit").textContent, "");
assert.deepEqual(writes.pop()[0], { "flags.slow-doors.closingEcho": 2 });

// Selects: "" = null. Checkboxes write booleans.
F("graphic").value = "tile"; fire(F("graphic"));
F("graphic").value = ""; fire(F("graphic"));
F("fragmentRing").checked = true; fire(F("fragmentRing"));
await tick();
assert.deepEqual(writes.splice(0).map(w => w[0]), [
  { "flags.slow-doors.graphic": "tile" }, { "flags.slow-doors.graphic": null }, { "flags.slow-doors.fragmentRing": true }]);
assert.equal(F("fragmentsSolid"), null, "no Solid fragments row (1.47.35)");

// Enabled: off dims; on again also fills in door defaults when empty.
F("enabled").checked = false; fire(F("enabled")); await tick();
assert.ok(sec.classList.contains("sd-off")); assert.deepEqual(writes.pop()[0], { "flags.slow-doors.enabled": false });
F("enabled").checked = true; fire(F("enabled")); await tick();
assert.deepEqual(writes.pop()[0], { "flags.slow-doors.enabled": true, "animation.texture": "modules/slow-doors/assets/door.webp" });

// Each reroll writes its own seed.
for (const key of ["barSeed", "fragmentSeed"]) {
  sec.querySelector(`.sd-reroll[data-sd-seed="${key}"]`).click(); await tick();
  const w = writes.pop()[0]; const v = w[`flags.slow-doors.${key}`];
  assert.ok(Number.isInteger(v) && v >= 1 && v <= 9999, key);
}

// Animation Type change: relevance and the echo default follow.
const at = app.querySelector('[name="animation.type"]');
at.value = "blast"; fire(at); await tick();
assert.ok(!sec.querySelector('[data-sd-key="sd:fragments"]').classList.contains("sd-na"));
assert.ok(rowOf("revealDistance").classList.contains("sd-na"));
assert.ok(app.querySelector('[name="animation.strength"]').closest(".form-group").classList.contains("sd-na"), "core strength dimmed");
at.value = "curtains"; fire(at); await tick();
assert.equal(F("echo").placeholder, "1", "curtains echo default");
writes.length = 0;   // the core fields' live writes

// Sub-group collapse remembered under its old key; core hint → (?) tooltip.
sec.querySelector('[data-sd-key="sd:bars"] .sd-sub-head').click();
assert.ok(sec.querySelector('[data-sd-key="sd:bars"]').classList.contains("sd-collapsed"));
assert.equal(JSON.parse(localStorage.getItem("slow-doors.wallConfig.collapsed"))["sd:bars"], true);
assert.ok(app.querySelector(".form-group > label .sd-help[data-tooltip]"));

// Long lockout warning.
F("lockout").checked = true; app.querySelector('[name="animation.duration"]').value = "15000"; fire(F("lockout")); await tick();
assert.equal(sec.querySelector(".sd-warning").hidden, false);
writes.length = 0;

// Door type None hides the section and the Loop switch; re-render doesn't stack.
const door = app.querySelector('select[name="door"]');
door.value = "0"; fire(door);
assert.equal(sec.hidden, true); assert.equal(app.querySelector('.sd-footer-switch[data-sd-switch="loop"]').hidden, true);
hooks.renderWallConfig(sheet, app); await tick();
assert.equal(app.querySelectorAll(".slow-doors-config-fieldset").length, 1);
assert.equal(app.querySelectorAll(".sd-name-block").length, 1, "one Name block");
assert.equal(app.querySelectorAll("fieldset.sd-height").length, 1, "one Heights section");
assert.ok([...app.querySelectorAll("fieldset.sd-height [data-sd-door]")].every(r => r.hidden), "plain wall: no door rows");
assert.equal(app.querySelector("fieldset.sd-height").hidden, false, "Heights stays for any wall");
assert.ok(["wallTop", "wallBottom"].every(k => app.querySelector(`fieldset.sd-height [data-sd-height-row="${k}"]`).classList.contains("sd-na")), "no Wall Profile: the wall rows dimmed");
assert.equal(app.querySelectorAll(".sd-footer-switch").length, 1);

// 1.47.32: with Murals' glass on the door, still no See-through group (Murals decides).
{
  game.modules.set("penumbra-wall-murals", { active: true, api: { tintsLight: () => true } });
  hooks.renderWallConfig(sheet, app); await tick();
  assert.equal(app.querySelector('.sd-sub[data-sd-key="sd:glass"]'), null, "no See-through group with a mural either");
  game.modules.delete("penumbra-wall-murals");
  hooks.renderWallConfig(sheet, app); await tick();
}
// Kit 1.5 / 1.6 (1.47.19).
{
  const s2 = app.querySelector(".slow-doors-config-fieldset");
  const box = s2.querySelector(":scope > legend > .sd-legend-toggle");
  assert.ok(box && box.classList.contains("slow-door-enabled-chk") && box.name === "flags.slow-doors.enabled", "the kit's legend box, keeping its old class and name");
  assert.ok(s2.querySelector('[data-sd-key="sd:fragments"] > .sd-sub-head > .sd-sub-note')?.textContent, "Fragments names its types in the kit's sub-note");
  assert.equal(typeof hooks.renderSettingsConfig, "function", "Game Settings compacted (kit.settings.compact)");
  const lang = JSON.parse(readFileSync(new URL("../../lang/en.json", import.meta.url), "utf8")).SLOWDOORS.Settings;
  assert.ok(["GlobalDisable", "AllDoors", "Quality", "Debug", "CompactWallConfig", "LiveWallConfig"].every(k => lang[k].Short), "a short description for each setting");
}
// Picture bars removed (1.47.28: they're Wall Murals' now): no Bars Image row, even with the old setting's value left on.
{
  settings.imageBars = true;
  hooks.renderWallConfig(sheet, app); await tick();
  assert.equal(app.querySelector('[name="flags.slow-doors.barsImage"]'), null, "no Bars Image row");
  assert.equal(app.querySelector('[name="flags.slow-doors.imageBars"]'), null, "no Bars from Image tick");
  // A file picker still saves as text (it was checked on Bars Image before).
  const pick = app.querySelector('file-picker[name="flags.slow-doors.roofImage"]');
  assert.ok(pick, "the Roof Image picker is there");
  pick.value = " my/roof.webp "; fire(pick); await tick();
  assert.deepEqual(writes.pop()[0], { "flags.slow-doors.roofImage": "my/roof.webp" }, "a file picker saved as text");
  settings.imageBars = false;
}
console.log("wall-config: all ok");
