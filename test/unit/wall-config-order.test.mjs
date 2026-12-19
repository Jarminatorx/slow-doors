// Wall window (1.33): Door Animation right under Door Configuration, Slow Doors under it; the door's Name in the window title and the Walls tab.
// Needs jsdom (npm i -D jsdom). Run from the module folder: node test/unit/wall-config-order.test.mjs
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
  proximityDistance: 5, macros: {}, passThrough: null, echo: null, closingEcho: 0, doorHeight: null, name: "Garage Door 03",
  barsSolid: true, fragmentsSolid: false, wings: 4 };
const wallDoc = { id: "lxifFRPlsy84hHJI", door: 1, ds: 0, animation: { type: "ascend", duration: 500 }, parent: { grid: { units: "ft" } },
  update: async (d, o) => { writes.push([d, o]); } };
installWallConfigUI({ MODULE_ID: "slow-doors", isGloballyDisabled: () => false, doorFlags: () => flags,
  MAX_BARS: 12, MAX_REVEAL_DISTANCE: 60, MAX_BLAST_RADIUS: 10, MAX_PROXIMITY_DISTANCE: 30,
  DOOR_EVENTS: ["opening", "opened", "closing", "closed", "passThrough", "proximity", "blast"], isProximityDoor: () => false, MAX_DOOR_HEIGHT: 40, autoDoorHeight: () => 8,
  doorLightAvailable: () => true, MAX_ECHO: 6, isPassThroughDefault: () => true, MIN_WINGS: 3, MAX_WINGS: 6, DEFAULT_WINGS: 4,
  autoDoorName: (doc, type = doc.animation.type) => `${type} door 01`,
  doorDisplayName: doc => (doc?.door ? flags.name : null) });
hooks.init();
assert.ok(document.getElementById("kit-styles-sd"), "kit styles injected with the sd prefix");

const app = document.createElement("div");
app.className = "application";
app.innerHTML = `<header class="window-header"><h1 class="window-title">Wall Configuration: lxifFRPlsy84hHJI</h1></header>
  <div class="window-content"><form>
  <fieldset><legend>Door Configuration</legend>
    <div class="form-group"><label>Door</label><select name="door"><option value="0">None</option><option value="1" selected>Door</option></select></div>
  </fieldset>
  <fieldset><legend>Wall Restrictions</legend><div class="form-group"><label>Sight</label><select name="sight"><option>1</option></select></div></fieldset>
  <fieldset><legend>Something Else</legend><div class="form-group"><label>X</label><input name="x"></div></fieldset>
  <fieldset><legend>Door Animation</legend>
    <div class="form-group"><label>Type</label><select name="animation.type"><option value="garage" selected>g</option></select></div>
  </fieldset>
  <footer><button type="submit">Update Wall</button></footer></form></div>`;
document.body.append(app);
const sheet = { document: wallDoc, element: app, setPosition() {}, title: "Wall Configuration: lxifFRPlsy84hHJI" };
hooks.renderWallConfig(sheet, app); await tick();
const legends = [...app.querySelectorAll("form > fieldset")].map(f => f.querySelector("legend")?.textContent.trim() ?? f.className);
const iDoor = legends.indexOf("Door Configuration"), iAnim = legends.indexOf("Door Animation");
const iSd = [...app.querySelectorAll("form > fieldset")].findIndex(f => f.classList.contains("slow-doors-config-fieldset"));
const iHeight = legends.indexOf("Heights");
assert.equal(iHeight, iDoor + 1, `Heights right under Door Configuration (${legends.join(" | ")})`);
assert.equal(iAnim, iHeight + 1, `Door Animation under Heights (${legends.join(" | ")})`);
assert.equal(iSd, iAnim + 1, "Slow Doors right under Door Animation");
assert.equal(app.querySelector(".window-title").textContent, "Wall Configuration: Garage Door 03", "the Name replaces the id in the title");
// Foundry redraws Door Animation at the bottom: put back.
app.querySelector("form").insertBefore(app.querySelectorAll("form > fieldset")[iAnim], app.querySelector("form > footer"));
await tick();
const again = [...app.querySelectorAll("form > fieldset")].map(f => f.querySelector("legend")?.textContent.trim());
assert.equal(again.indexOf("Door Animation"), again.indexOf("Door Configuration") + 2, "kept under Heights after a redraw");
// Walls tab: the id becomes the name.
globalThis.canvas.scene.walls = new Map([["lxifFRPlsy84hHJI", wallDoc]]);
const tab = document.createElement("section");
tab.innerHTML = `<ol><li data-entry-id="lxifFRPlsy84hHJI"><span class="name">lxifFRPlsy84hHJI</span></li><li data-entry-id="other"><span>other</span></li></ol>`;
hooks.renderWallTab({ element: tab }, tab);
assert.equal(tab.querySelector(".name").textContent, "Garage Door 03", "Walls tab shows the name");
assert.equal(missing.size, 0, `missing strings: ${[...missing].join(", ")}`);
console.log("all passed");
