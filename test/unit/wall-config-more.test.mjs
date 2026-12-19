// More of the wall panel, in jsdom (see wall-config.test.mjs): what that test
// doesn't reach — Door State sync, Swing default, bar-randomness dimming,
// Destroyed, macro slots, blank Echo, Wings, Loop.
// Needs jsdom (npm i -D jsdom). Run from the module folder: node test/unit/wall-config-more.test.mjs
import { JSDOM } from "jsdom";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const dom = new JSDOM(`<!doctype html><html><head></head><body></body></html>`, { url: "http://localhost/" });
Object.assign(globalThis, { window: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement,
  Event: dom.window.Event, AbortController: dom.window.AbortController, MutationObserver: dom.window.MutationObserver,
  localStorage: dom.window.localStorage });

const lang = JSON.parse(readFileSync(new URL("../../lang/en.json", import.meta.url)));
const lookup = k => k.split(".").reduce((o, p) => o?.[p], lang) ?? k;
const hooks = {};
globalThis.Hooks = { once: (n, f) => (hooks[n] = f), on: (n, f) => (hooks[n] = f) };
globalThis.game = {
  user: { isGM: true },
  modules: new Map(),
  i18n: { localize: lookup, format: (k, d) => lookup(k).replace(/\{(\w+)\}/g, (_, x) => d[x]) },
  settings: { register() {}, get: (m, k) => ({ liveWallConfig: true, compactWallConfig: true })[k] }
};
globalThis.CONST = { WALL_DOOR_TYPES: { NONE: 0, DOOR: 1, SECRET: 2 }, WALL_DOOR_STATES: { CLOSED: 0, OPEN: 1, LOCKED: 2 } };
globalThis.canvas = { scene: { grid: { units: "ft" } } };
globalThis.ui = { notifications: { warn() {} } };
globalThis.fromUuidSync = uuid => (uuid === "Macro.abc" ? { name: "Trap" } : null);
globalThis.foundry = { applications: { instances: new Map() } };

const { installWallConfigUI } = await import("../../wall-config.js");
const tick = (ms = 0) => new Promise(r => setTimeout(r, ms));
const fire = (el, type = "change") => el.dispatchEvent(new Event(type, { bubbles: true }));
const writes = [];
const flags = { enabled: false, lockout: true, destroyed: false, graphic: null, revealDistance: 10, bars: 0, barRatio: 0.5,
  blastRadius: 2, spray: null, barRandomness: 0, barSeed: 0, fragmentRandomness: 0, fragmentSeed: 0,
  proximityDistance: 5, macros: { opened: "Macro.abc" }, macroList: [{ macro: "Macro.abc", events: ["opened", "closed"] }], passThrough: null, echo: 2, closingEcho: 0, doorHeight: null,
  barsSolid: true, fragmentsSolid: false, wings: 4, doorTypeBefore: null };
const wallDoc = { id: "w1", door: 1, ds: 0, animation: { type: "", duration: 10 }, parent: { grid: { units: "ft" }, walls: { has: () => true } } };
wallDoc.update = async (d, o) => { writes.push([d, o]); if ("ds" in d) wallDoc.ds = d.ds; };
installWallConfigUI({ MODULE_ID: "slow-doors", isGloballyDisabled: () => false, doorFlags: () => flags,
  MAX_BARS: 12, MAX_REVEAL_DISTANCE: 60, MAX_BLAST_RADIUS: 10, MAX_PROXIMITY_DISTANCE: 30,
  DOOR_EVENTS: ["opening", "opened", "closing", "closed", "passThrough", "proximity", "blast"], isProximityDoor: () => false,
  MAX_DOOR_HEIGHT: 40, autoDoorHeight: () => 8, doorLightAvailable: () => false, MAX_ECHO: 6,
  isPassThroughDefault: () => false, MIN_WINGS: 3, MAX_WINGS: 6, DEFAULT_WINGS: 4 });
hooks.init();

const app = document.createElement("div");
app.className = "application";
app.innerHTML = `<div class="window-content"><form>
  <fieldset><legend>Door Configuration</legend>
    <div class="form-group"><label>Door</label><select name="door"><option value="0">None</option><option value="1" selected>Door</option><option value="2">Secret</option></select></div>
    <div class="form-group"><label>State</label><select name="ds"><option value="0" selected>Closed</option><option value="1">Open</option><option value="2">Locked</option></select></div>
  </fieldset>
  <fieldset><legend>Door Animation</legend>
    <div class="form-group"><label>Type</label><select name="animation.type"><option value="" selected>None</option><option value="swing">s</option><option value="louvres">l</option><option value="revolving">r</option></select></div>
    <div class="form-group"><label>Texture</label><input type="text" name="animation.texture" value="mine.webp"></div>
  </fieldset>
  <footer><button type="submit">Update Wall</button></footer></form></div>`;
document.body.append(app);
const sheet = { document: wallDoc, element: app, setPosition() {} };
foundry.applications.instances.set("x", sheet);
hooks.renderWallConfig(sheet, app);
await tick();
const sec = app.querySelector(".slow-doors-config-fieldset");
const F = key => sec.querySelector(`[name="flags.slow-doors.${key}"]`);
const dimmed = key => F(key).closest(".sd-row").classList.contains("sd-na");

// Ticking Slow Doors on a door with no Animation Type: Swing, and its own image kept.
F("enabled").checked = true; fire(F("enabled")); await tick();
const on = writes.filter(([d]) => "flags.slow-doors.enabled" in d).at(-1)[0];
assert.equal(on["animation.type"], "swing", "Swing filled in");
assert.equal(app.querySelector('[name="animation.type"]').value, "swing", "and shown on the form");
assert.ok(!("animation.texture" in on), "a door's own image is kept");
writes.length = 0;

// Bar randomness: dimmed below 2 bars and on Louvres.
assert.ok(dimmed("barRandomness") && dimmed("barSeed"), "no bars: randomness dimmed");
F("bars").value = "5"; fire(F("bars"), "input"); fire(F("bars")); await tick();
assert.ok(!dimmed("barRandomness"), "5 bars: live");
const at = app.querySelector('[name="animation.type"]');
at.value = "louvres"; fire(at); await tick();
assert.ok(dimmed("barRandomness"), "louvres: slats, so dimmed");
at.value = "revolving"; fire(at); await tick();
assert.ok(!sec.querySelector('[data-sd-key="sd:revolving"]').classList.contains("sd-na"), "revolving group live");
assert.ok(F("echo").closest(".sd-row").classList.contains("sd-na"), "no echoes on a revolving door");
assert.ok(sec.querySelector('[data-sd-key="sd:bars"]').classList.contains("sd-na"), "no bars on a revolving door");
assert.ok(!sec.querySelector('[data-sd-key="sd:bars"] .sd-sub-note'), "Bars doesn't list eleven types");
writes.length = 0;

// Wings: a number.
F("wings").value = "6"; fire(F("wings")); await tick();
assert.deepEqual(writes.pop()[0], { "flags.slow-doors.wings": 6 });

// Walk-through Echo: blank = the type's default (null).
F("echo").value = ""; fire(F("echo")); await tick();
assert.deepEqual(writes.pop()[0], { "flags.slow-doors.echo": null });

// Seeds: typed out of range and untidy, cleaned to one write.
F("barSeed").value = "12345.6"; fire(F("barSeed")); await tick();
assert.equal(F("barSeed").value, "9999"); assert.equal(writes.length, 1);
assert.deepEqual(writes.pop()[0], { "flags.slow-doors.barSeed": 9999 });

// Macros (1.32): a list of entries, each a macro and the events it runs on.
const entries = () => [...sec.querySelectorAll(".sd-macro-entry")];
const slot = i => entries()[i].querySelector(".slow-door-macro");
const ticked = i => [...entries()[i].querySelectorAll(".sd-macro-event:checked")].map(b => b.dataset.event);
assert.equal(entries().length, 1, "one entry");
assert.equal(slot(0).value, "Trap", "a dropped macro shows its name");
assert.deepEqual(ticked(0), ["opened", "closed"], "its events ticked");
fire(slot(0)); await tick();
assert.equal(writes.length, 0, "unchanged label: nothing saved");
slot(0).value = "Creak"; fire(slot(0)); await tick();
assert.deepEqual(writes.pop()[0], { "flags.slow-doors.macroList": [{ macro: "Creak", events: ["opened", "closed"] }], "flags.slow-doors.macros": null },
  "a typed name saves the whole list (and retires the old per-event flag)");
// Add a second macro, tick two events on it.
sec.querySelector(".sd-macro-add").click(); await tick();
assert.equal(entries().length, 2, "added an entry");
assert.deepEqual(writes.pop()[0]["flags.slow-doors.macroList"][1], { macro: "", events: [] }, "the new entry is saved");
for (const ev of ["opening", "opened"]) { const b = entries()[1].querySelector(`.sd-macro-event[data-event="${ev}"]`); b.checked = true; fire(b); await tick(); }
slot(1).value = "Torch flare"; fire(slot(1)); await tick();
assert.deepEqual(writes.pop()[0]["flags.slow-doors.macroList"], [{ macro: "Creak", events: ["opened", "closed"] }, { macro: "Torch flare", events: ["opening", "opened"] }],
  "two macros, both on Opened");
assert.ok(entries().every(e => [...e.querySelectorAll("input")].every(i => i.getAttribute("form") === "sd-detached")), "kept out of the sheet's own submit");
// Remove the first.
entries()[0].querySelector(".sd-macro-remove").click(); await tick();
assert.deepEqual(writes.pop()[0]["flags.slow-doors.macroList"], [{ macro: "Torch flare", events: ["opening", "opened"] }], "removed");
assert.ok(sec.querySelector(".sd-macro-empty").hidden, "no 'no macros' note while one is listed");
writes.length = 0;

// Destroyed: secret door, old type remembered; the form's Door Type follows.
const destroyed = sec.querySelector(".slow-door-destroyed-chk");
destroyed.checked = true; fire(destroyed); await tick();
assert.deepEqual(writes.pop()[0], { door: 2, "flags.slow-doors.destroyed": true, "flags.slow-doors.doorTypeBefore": 1 });
assert.equal(app.querySelector('select[name="door"]').value, "2");

// Door State follows the door while the window is open.
wallDoc.ds = 1; hooks.updateWall(wallDoc, { ds: 1 });
assert.equal(app.querySelector('[name="ds"]').value, "1", "Door State follows");
wallDoc.ds = 0; app.querySelector('[name="ds"]').value = "0";

// Loop: opens, waits, closes; unticked, back as it was.
writes.length = 0;
const box = app.querySelector('.sd-footer-switch[data-sd-switch="loop"] input');
box.checked = true; fire(box);
await tick(1150);
const seen = writes.filter(([d]) => "ds" in d).map(([d]) => d.ds);
assert.deepEqual(seen.slice(0, 2), [1, 0], `loop opens then closes (${seen})`);
box.checked = false; fire(box); await tick(50);
assert.equal(wallDoc.ds, 0, "unticked: back as it was");

console.log("wall-config-more: all ok");
