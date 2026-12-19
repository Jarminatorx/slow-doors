// Wall window: the Name row, and the scroll position surviving re-renders (1.31).
// Needs jsdom (npm i -D jsdom). Run from the module folder: node test/unit/wall-config-names.test.mjs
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
  proximityDistance: 5, macros: {}, passThrough: null, echo: null, closingEcho: 0, doorHeight: null, name: null,
  barsSolid: true, fragmentsSolid: false, wings: 4 };
const wallDoc = { door: 1, ds: 0, animation: { type: "ascend", duration: 500 }, parent: { grid: { units: "ft" } },
  update: async (d, o) => { writes.push([d, o]); } };
installWallConfigUI({ MODULE_ID: "slow-doors", isGloballyDisabled: () => false, doorFlags: () => flags,
  MAX_BARS: 12, MAX_REVEAL_DISTANCE: 60, MAX_BLAST_RADIUS: 10, MAX_PROXIMITY_DISTANCE: 30,
  DOOR_EVENTS: ["opening", "opened", "closing", "closed", "passThrough", "proximity", "blast"], isProximityDoor: () => false, MAX_DOOR_HEIGHT: 40, autoDoorHeight: () => 8,
  doorLightAvailable: () => true, MAX_ECHO: 6, isPassThroughDefault: () => true, MIN_WINGS: 3, MAX_WINGS: 6, DEFAULT_WINGS: 4,
  autoDoorName: (doc, type = doc.animation.type) => `${type} door 01` });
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
foundry.applications.instances.set("s", sheet);
// A pre-1.31 Slow Doors door has no name: opening its window names it.
hooks.renderWallConfig(sheet, app); await tick();
const box = () => app.querySelector('[name="flags.slow-doors.name"]');
assert.ok(box(), "a Name row");
assert.equal(box().value, "ascend door 01");
assert.ok(writes.some(([d, o]) => d["flags.slow-doors.name"] === "ascend door 01" && o?.render === false), "and saves it without re-rendering");
flags.name = "ascend door 01";
// Typed name saved; cleared box gets an automatic one again.
writes.length = 0;
box().value = "  Vault  "; fire(box()); await tick();
assert.ok(writes.some(([d]) => d["flags.slow-doors.name"] === "Vault"), "typed name saved, trimmed");
box().value = ""; fire(box()); await tick();
assert.equal(box().value, "ascend door 01", "cleared: automatic name back");
// A rename from elsewhere (type change) shows in the open window.
hooks.updateWall(wallDoc, { flags: { "slow-doors": { name: "blast door 01" } } });
assert.equal(box().value, "blast door 01", "rename shows in the open window");

// Scroll: jsdom has no layout, so give the scroller a scrollTop to keep.
const wc = app.querySelector(".window-content");
let top = 0; Object.defineProperty(wc, "scrollTop", { get: () => top, set: v => { top = v; }, configurable: true });
// jsdom has no layout: a window taller inside than out, so it can scroll (the kit's keepScroll skips elements that can't).
Object.defineProperty(wc, "scrollHeight", { get: () => 2000, configurable: true });
Object.defineProperty(wc, "clientHeight", { get: () => 500, configurable: true });
const userScroll = v => { wc.dispatchEvent(new Event("wheel", { bubbles: true })); top = v; wc.dispatchEvent(new Event("scroll")); };
userScroll(240);
// Clicking the door on the canvas re-renders the window: Foundry rebuilds the content at the top.
await new Promise(r => setTimeout(r, 1000));   // the user stopped scrolling
top = 0; wc.dispatchEvent(new Event("scroll"));   // 1.47.0: a reset that isn't the user's isn't remembered
hooks.renderWallConfig(sheet, app); await tick(); await new Promise(r => setTimeout(r, 80));
assert.equal(top, 240, "scroll position kept across a re-render");
userScroll(90); await new Promise(r => setTimeout(r, 1000)); top = 0;
hooks.renderWallConfig(sheet, app); await tick(); await new Promise(r => setTimeout(r, 80));
assert.equal(top, 90, "the user's own scrolling is what's remembered");
// 1.47.3: an unrequested jump (no re-render at all) is put straight back.
top = 0; wc.dispatchEvent(new Event("scroll"));
assert.equal(top, 90, "a scroll nobody asked for is undone at once");
assert.equal(missing.size, 0, `missing strings: ${[...missing].join(", ")}`);
console.log("all passed");
