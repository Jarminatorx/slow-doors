// Wall window (1.44): Name for any wall, pinned at the top with Wall Coordinates
// and Levels; Heights right under Door Configuration with weighted sliders
// (Wall Top / Bottom, Door Top / Bottom) that save as you drag.
// Needs jsdom (npm i -D jsdom). Run from the module folder: node test/unit/wall-config-heights.test.mjs
import { JSDOM } from "jsdom";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const dom = new JSDOM(`<!doctype html><html><head></head><body></body></html>`, { url: "http://localhost/" });
Object.assign(globalThis, { window: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement,
  Event: dom.window.Event, AbortController: dom.window.AbortController, MutationObserver: dom.window.MutationObserver,
  localStorage: dom.window.localStorage, getComputedStyle: dom.window.getComputedStyle, innerWidth: 1200, innerHeight: 900 });
const lang = JSON.parse(readFileSync(new URL("../../lang/en.json", import.meta.url)));
const missing = new Set();
const lookup = k => { const v = k.split(".").reduce((o, p) => o?.[p], lang); if (typeof v !== "string") missing.add(k); return v ?? k; };
const hooks = {};
globalThis.Hooks = { once: (n, f) => (hooks[n] = f), on: (n, f) => (hooks[n] = f) };
const settings = { liveWallConfig: true, compactWallConfig: true };
const bounds = { top: 12, bottom: 0 };
globalThis.game = {
  user: { isGM: true },
  modules: new Map([["wall-profile", { active: true, api: {
    getWallBounds: () => ({ ...bounds }),
    wallBoundsUpdate: (bottom, top) => ({ "flags.wall-profile.bottom": Number.isFinite(bottom) ? bottom : null, "flags.wall-profile.top": Number.isFinite(top) ? top : null })
  } }]]),
  i18n: { localize: lookup, format: (k, d) => lookup(k).replace(/\{(\w+)\}/g, (_, x) => d[x]) },
  settings: { register() {}, get: (m, k) => settings[k] }
};
globalThis.CONST = { WALL_DOOR_TYPES: { NONE: 0, DOOR: 1, SECRET: 2 }, WALL_DOOR_STATES: { CLOSED: 0, OPEN: 1, LOCKED: 2 } };
globalThis.canvas = { scene: { grid: { units: "ft", distance: 5 } } };
globalThis.foundry = { applications: { instances: new Map() } };

const { installWallConfigUI, _test } = await import("../../wall-config.js");
const { kit } = await import("../../panel.js");
const tick = (ms = 0) => new Promise(r => setTimeout(r, ms));
const fire = (el, type = "change") => el.dispatchEvent(new Event(type, { bubbles: true }));
const writes = [];
const flags = { enabled: true, lockout: false, name: null, doorTop: null, doorBottom: null, doorHeight: 9, bars: 0, barRatio: 0.5 };
const wallDoc = { id: "w1", door: 1, ds: 0, animation: { type: "scifi", duration: 500 }, parent: { grid: { units: "ft", distance: 5 } },
  flags: {},
  update: async (d, o) => { writes.push([d, o]); } };
// The real doorBand rule, enough of it: clamp to the wall, Auto = floor .. floor + 8.
const doorBand = (doc, over = {}) => {
  const wb = over.wallBottom ?? bounds.bottom, wt = over.wallTop ?? bounds.top;
  const lo = Number.isFinite(wb) ? wb : -Infinity, floor = Number.isFinite(wb) ? wb : 0;
  const c = (v, a, b) => Math.min(Math.max(v, a), b);
  const bottom = c(over.doorBottom ?? flags.doorBottom ?? floor, lo, wt);
  const autoTop = c(bottom + 8, bottom, wt);
  return { wallBottom: wb, wallTop: wt, bottom, top: c(over.doorTop ?? flags.doorTop ?? autoTop, bottom, wt), autoBottom: floor, autoTop };
};
installWallConfigUI({ MODULE_ID: "slow-doors", isGloballyDisabled: () => false, doorFlags: () => flags,
  MAX_BARS: 12, MAX_REVEAL_DISTANCE: 60, MAX_BLAST_RADIUS: 10, MAX_PROXIMITY_DISTANCE: 30,
  DOOR_EVENTS: ["opening", "opened"], isProximityDoor: () => false, doorBand,
  autoDoorName: (doc, type = doc.animation.type) => `${type} door 01`,
  doorDisplayName: doc => flags.name,
  copyDoorSettings: doc => (copied = { from: "Sci-fi door 01", doc }), copiedDoorSettings: () => copied,
  pasteDoorSettings: async docs => { pastes.push(docs); return docs.length; }, selectedDoors: () => selected });
let copied = null; const pastes = []; let selected = [];
hooks.init();

const app = document.createElement("div");
app.className = "application";
const page = door => `<header class="window-header"><h1 class="window-title">Wall Configuration: w1</h1></header>
  <div class="window-content"><form>
  <fieldset><legend>Wall Restrictions</legend><div class="form-group"><label>Sight</label><select name="sight"><option>1</option></select></div></fieldset>
  <fieldset><legend>Door Configuration</legend>
    <div class="form-group"><label>Door</label><select name="door"><option value="0" ${door ? "" : "selected"}>None</option><option value="1" ${door ? "selected" : ""}>Door</option></select></div>
  </fieldset>
  <fieldset><legend>Heights</legend>
    <div class="form-group"><label>Wall top</label><input name="flags.wall-profile.top" type="number" value="12"></div>
    <div class="form-group"><label>Wall bottom</label><input name="flags.wall-profile.bottom" type="number" value="0"></div>
  </fieldset>
  <fieldset><legend>Door Animation</legend>
    <div class="form-group"><label>Type</label><select name="animation.type"><option value="scifi" selected>s</option></select></div>
  </fieldset>
  <fieldset><legend>Levels</legend><div class="form-group"><label>Levels</label><select name="levels" multiple><option>a</option></select></div></fieldset>
  <fieldset><legend>Wall Coordinates</legend>
    <div class="form-group"><label>A</label><input type="number" name="c.0" value="0"><input type="number" name="c.1" value="0"></div>
  </fieldset>
  <footer><button type="submit">Update Wall</button></footer></form></div>`;
app.innerHTML = page(true);
document.body.append(app);
const sheet = { document: wallDoc, element: app, setPosition() {}, title: "Wall Configuration: w1" };
foundry.applications.instances.set("s", sheet);
hooks.renderWallConfig(sheet, app); await tick();
assert.ok(app.querySelector('.sd-footer-switch[data-sd-switch="loop"]'), "Loop on the kit's footer switch");

// Pinned: Name, Wall Coordinates, Levels, first in the form.
const form = app.querySelector("form");
const pinned = form.firstElementChild;
assert.ok(pinned.classList.contains("sd-pin-top") && app.classList.contains("sd-pinned-top"), "the kit's pinned block first in the form");
const pinnedParts = [...pinned.children].map(el => el.classList.contains("sd-name-block") ? "Name" : el.querySelector("legend")?.textContent);
assert.deepEqual(pinnedParts, ["Name", "Wall Coordinates", "Levels"], `pinned in order (${pinnedParts.join(" | ")})`);
assert.ok(pinned.querySelector('[name="c.0"]') && pinned.querySelector('[name="levels"]'), "Foundry's own fields stay (still in the form)");

// 1.47.14: a redraw that keeps the form (a document update while the window is
// open; Wall Profile's Live Wall Points): the pinned block still holds the last render's
// Coordinates / Levels; the fresh ones are pinned, the stale ones dropped.
{
  const tmp = document.createElement("div"); tmp.innerHTML = page(true).replace('name="c.0" value="0"', 'name="c.0" value="77"');
  for (const el of [...form.children]) if (!el.classList.contains("sd-pin-top")) el.remove();
  form.append(...tmp.querySelector("form").children);
  hooks.renderWallConfig(sheet, app); await tick();
  const block = form.querySelector(".sd-pin-top");
  const parts = [...block.children].map(el => el.classList.contains("sd-name-block") ? "Name" : el.querySelector("legend")?.textContent);
  assert.deepEqual(parts, ["Name", "Wall Coordinates", "Levels"], `redraw: pinned once each (${parts.join(" | ")})`);
  assert.equal(form.querySelectorAll('[name="c.0"]').length, 1, "redraw: one Wall Coordinates");
  assert.equal(form.querySelectorAll('[name="levels"]').length, 1, "redraw: one Levels");
  assert.equal(block.querySelector('[name="c.0"]').value, "77", "redraw: the pinned Coordinates are the new ones");
  assert.equal(form.querySelectorAll(".sd-name-block").length, 1, "redraw: one Name block");
}

// Order below: Door Configuration, Heights (ours), Door Animation, Slow Doors.
const order = [...form.children].filter(el => el.tagName === "FIELDSET")
  .map(f => f.classList.contains("slow-doors-config-fieldset") ? "Slow Doors" : f.classList.contains("sd-height") ? "Ours" : f.querySelector("legend")?.textContent.trim());
const iDoor = order.indexOf("Door Configuration");
assert.deepEqual(order.slice(iDoor, iDoor + 4), ["Door Configuration", "Ours", "Door Animation", "Slow Doors"], order.join(" | "));
// Wall Profile's own section: hidden, its boxes kept out of Update Wall.
const theirs = app.querySelector('input[name="flags.wall-profile.top"]').closest("fieldset");
assert.ok(theirs.hidden && [...theirs.querySelectorAll("input")].every(i => i.disabled), "Wall Profile's own boxes retired");
assert.equal(app.querySelectorAll(".slow-doors-config-fieldset [name=\"flags.slow-doors.name\"]").length, 0, "Name no longer in the Slow Doors section");

// Heights shown.
const H = app.querySelector("fieldset.sd-height");
const row = k => H.querySelector(`[data-sd-height-row="${k}"]`);
const field = k => row(k).querySelector(`[name="sd-height-${k}"]`);           // the saved value (hidden)
const box = k => row(k).querySelector(".sd-wbox");                             // what's shown beside the slider
const slider = k => row(k).querySelector(".sd-wslider");
assert.equal(field("wallTop").value, "12"); assert.equal(box("wallTop").value, "12"); assert.equal(field("wallBottom").value, "0");
assert.ok(field("wallTop").hidden && field("wallTop").getAttribute("form") === "sd-detached", "the named field is hidden and kept out of Update Wall");
assert.equal(field("doorTop").value, ""); assert.equal(box("doorTop").placeholder, "8", "door top Auto shows its value");
assert.ok(Math.abs(Number(slider("doorTop").value) - kit.weightedOf(field("doorTop")).position(8)) < 1e-9, "and the slider rests there");
assert.equal(box("doorBottom").placeholder, "0", "door bottom Auto: the wall's bottom");
assert.ok([...H.querySelectorAll("[data-sd-door]")].every(r => !r.hidden && !r.classList.contains("sd-na")), "door rows on a Slow Doors door");
assert.ok(!row("wallTop").classList.contains("sd-na") && !row("wallBottom").classList.contains("sd-na"), "wall rows live with Wall Profile");
assert.ok(!H.querySelector(".sd-slider"), "not the kit's linear sliders");

// Weighted (the kit's): Wall Top's slider reaches 200 ft before ∞, with 20 ft at halfway.
const wt = kit.weightedOf(field("wallTop"));
assert.ok(wt.valueAt(0.9999) >= 199.5, "the slider reaches 200 ft"); assert.equal(wt.valueAt(1), null, "then ∞");
assert.equal(wt.valueAt(0.5), 20, "halfway is 20 ft (fine near the floor)");
// 1.47.0: finer steps near the floor, and below it.
assert.equal(wt.valueAt(wt.position(0.33)), 0.3, "0.1 steps under 2 ft");
assert.equal(wt.valueAt(wt.position(7.3)), 7.5, "0.5 steps under 20 ft");
const wb = kit.weightedOf(field("wallBottom"));
assert.ok(wb.valueAt(0.1) < -1, `Wall Bottom reaches below the floor (${wb.valueAt(0.1)})`);
assert.ok(Math.abs(wb.position(0) - 0.2) < 1e-9, "0 a fifth of the way along");
assert.equal(wb.valueAt(0), null, "far left: -∞");

// Dragging Wall Top: the box follows, saves a few times a second, then once on release.
writes.length = 0;
slider("wallTop").value = "0.3"; fire(slider("wallTop"), "input");
const dragged = Number(field("wallTop").value);
assert.ok(dragged > 0 && dragged < 12 && box("wallTop").value === String(dragged), `dragged to ${dragged}`);
slider("wallTop").value = "0.31"; fire(slider("wallTop"), "input");
slider("wallTop").value = "0.32"; fire(slider("wallTop"), "input");
await tick(5);
assert.equal(writes.length, 1, "one save for a quick drag");
assert.deepEqual(Object.keys(writes[0][0]).sort(), ["flags.wall-profile.bottom", "flags.wall-profile.top"], "saved through Wall Profile's api");
assert.equal(writes[0][1].render, false);
fire(slider("wallTop")); await tick();
assert.equal(writes.at(-1)[0]["flags.wall-profile.top"], Number(field("wallTop").value), "release saves the final value");
// Door Top follows the lower wall: Auto shows within it.
assert.ok(Number(box("doorTop").placeholder) <= Number(field("wallTop").value) + 1e-9, `door top Auto within the wall (${box("doorTop").placeholder} <= ${field("wallTop").value})`);
// Far right end = no limit.
writes.length = 0;
slider("wallTop").value = "1"; fire(slider("wallTop"), "input"); fire(slider("wallTop")); await tick();
assert.equal(field("wallTop").value, ""); assert.equal(box("wallTop").value, "∞", "far end shows ∞");
assert.equal(writes.at(-1)[0]["flags.wall-profile.top"], null, "far end: no limit (null)");
box("wallTop").value = "10"; fire(box("wallTop")); await tick();
assert.equal(field("wallTop").value, "10", "typed in the box");
writes.length = 0;
box("doorTop").value = "14"; fire(box("doorTop")); await tick();
assert.deepEqual(writes.at(-1)[0], { "flags.slow-doors.doorTop": 10, "flags.slow-doors.doorHeight": null }, "typed past the wall's top: saved clamped to it; the old Door Height retires");
assert.equal(field("doorTop").value, "10"); assert.equal(box("doorTop").value, "10", "and shown as saved");
flags.doorTop = 10; flags.doorHeight = null;
// Door Bottom slider: within the wall.
slider("doorBottom").value = "1"; fire(slider("doorBottom"), "input"); fire(slider("doorBottom")); await tick();
assert.equal(Number(field("doorBottom").value), 10, "door bottom slider ends at the wall's top");
assert.equal(kit.weightedOf(field("doorTop")).valueAt(0), 10, "Door Top's range starts at Door Bottom");
// Slow Doors off: door rows dimmed.
const enabled = app.querySelector(".slow-door-enabled-chk");
assert.ok(enabled.closest("legend") && enabled.closest("fieldset.slow-doors-config-fieldset"), "1.47.0: Enabled sits on the section's title");
enabled.dispatchEvent(new Event("click", { bubbles: true }));
assert.ok(!enabled.closest("fieldset").classList.contains("sd-collapsed"), "clicking it doesn't fold the section");
enabled.checked = false; fire(enabled); await tick();
assert.ok([...H.querySelectorAll("[data-sd-door]")].every(r => r.classList.contains("sd-na")), "dimmed while Slow Doors is off");
enabled.checked = true; fire(enabled); await tick();

// Right-click the Slow Doors title: copy, paste here, paste to the selected doors.
const sdLegend = app.querySelector(".slow-doors-config-fieldset > legend");
const menuOn = async el => { el.dispatchEvent(new window.MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 10, clientY: 10 })); await tick(); return document.querySelector(".sd-field-menu"); };
const button = (menu, text) => [...menu.querySelectorAll("button")].find(b => b.textContent.includes(text));
let menu = await menuOn(sdLegend);
assert.ok(menu, "a menu on the Slow Doors title");
assert.ok(button(menu, "Paste settings (nothing copied yet)").disabled, "nothing to paste yet");
button(menu, "Copy this door's settings").click(); await tick();
assert.equal(copied?.doc, wallDoc, "copied this door");
sheet.render = () => { sheet.rendered = (sheet.rendered ?? 0) + 1; };
menu = await menuOn(sdLegend);
assert.ok(button(menu, "Paste to selected doors (0)").disabled, "no doors selected");
button(menu, "Paste settings from Sci-fi door 01").click(); await tick();
assert.deepEqual(pastes.pop(), [wallDoc], "pasted onto this door");
assert.equal(sheet.rendered, 1, "and the window redrawn to show it");
selected = [{ id: "x" }, { id: "y" }];
menu = await menuOn(sdLegend);
button(menu, "Paste to selected doors (2)").click(); await tick();
assert.equal(pastes.pop().length, 2, "pasted onto the selected doors");
// A field's own menu: copy and paste one value.
const barsBox = app.querySelector('.slow-doors-config-fieldset [name="flags.slow-doors.bars"]');
menu = await menuOn(barsBox.closest(".sd-row"));
assert.ok(button(menu, "Copy value"), "a field's menu");
document.querySelectorAll(".sd-field-menu").forEach(m => m.remove());

// A plain wall: Name and Heights, no door rows, no Slow Doors section shown.
writes.length = 0;
wallDoc.door = 0; flags.enabled = false;
app.innerHTML = page(false);
hooks.renderWallConfig(sheet, app); await tick();
const nameBox = app.querySelector('[name="flags.slow-doors.name"]');
assert.ok(nameBox && nameBox.closest(".sd-pin-top"), "plain wall: Name pinned at the top");
assert.equal(nameBox.placeholder, lookup("SLOWDOORS.WallConfig.NamePlaceholder"));
assert.equal(writes.length, 0, "no automatic name for a plain wall");
nameBox.value = " North Wall "; fire(nameBox); await tick();
assert.deepEqual(writes.at(-1), [{ "flags.slow-doors.name": "North Wall" }, { render: false }], "plain wall named");
flags.name = "North Wall";
hooks.updateWall(wallDoc, { flags: { "slow-doors": { name: "North Wall" } } });
assert.equal(app.querySelector(".window-title").textContent, "Wall Configuration: North Wall", "its name in the title");
nameBox.value = ""; fire(nameBox); await tick();
assert.deepEqual(writes.at(-1)[0], { "flags.slow-doors.name": null }, "cleared: no name");
assert.ok([...app.querySelectorAll("fieldset.sd-height [data-sd-door]")].every(r => r.hidden), "no door rows on a plain wall");
assert.equal(missing.size, 0, `missing strings: ${[...missing].join(", ")}`);
// Not compact: nothing pinned, Name still first.
// 1.47.3: a door never ticked shows the world's "Slow Doors for Every Door".
{
  wallDoc.getFlag = (m, k) => (k === "enabled" ? undefined : flags[k]);
  const was = flags.enabled; flags.enabled = false;   // doorFlags says off (not a door yet, say)
  settings.allDoors = true;
  hooks.renderWallConfig(sheet, app); await tick();
  assert.ok(app.querySelector(".slow-door-enabled-chk").checked, "never ticked, Every Door on: shown ticked, so saving doesn't turn it off");
  assert.ok(!app.querySelector(".slow-doors-config-fieldset").classList.contains("sd-off"), "1.47.5: not dimmed while the tick shows on");
  // Picking a door type in the window: comes on as if ticked (Animation Type, name), tick not written.
  {
    const sel = app.querySelector('select[name="door"]');
    const typeSel = app.querySelector('select[name="animation.type"]');
    const opt = typeSel.ownerDocument.createElement("option"); opt.value = ""; typeSel.prepend(opt);
    const sw = typeSel.ownerDocument.createElement("option"); sw.value = "swing"; typeSel.append(sw); typeSel.value = "";
    const doorWas = sel.value; sel.value = "1";   // None -> Door, not saved yet
    writes.length = 0;
    sel.dispatchEvent(new sel.ownerDocument.defaultView.Event("change", { bubbles: true })); await tick();
    assert.equal(writes.length, 1, "one write (windows drawn earlier don't answer)");
    const w = writes.at(-1)?.[0] ?? {}; assert.equal(w["animation.type"], "swing", "door type picked: Animation Type set");
    assert.ok(!("flags.slow-doors.enabled" in w), "the tick itself isn't written");
    assert.equal(typeSel.value, "swing", "form shows it");
    opt.remove(); sw.remove(); typeSel.value = "scifi"; sel.value = doorWas;
  }
  settings.allDoors = false;
  hooks.renderWallConfig(sheet, app); await tick();
  assert.ok(!app.querySelector(".slow-door-enabled-chk").checked, "Every Door off: unticked");
  wallDoc.getFlag = (m, k) => (k === "enabled" ? true : flags[k]);
  hooks.renderWallConfig(sheet, app); await tick();
  assert.ok(app.querySelector(".slow-door-enabled-chk").checked, "its own tick wins");
  delete wallDoc.getFlag; flags.enabled = was; delete settings.allDoors;
}
settings.compactWallConfig = false;
hooks.renderWallConfig(sheet, app); await tick();
assert.ok(!app.querySelector(".sd-pin-top"), "not compact: no pinned block");
assert.ok(app.querySelector("form").firstElementChild.classList.contains("sd-name-block"), "not compact: Name first");
console.log("all passed");
