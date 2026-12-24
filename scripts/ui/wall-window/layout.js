import { wallConfigSection } from "../../host/heights.js";
import { controllerOf } from "./controller.js";
import { doorSelect } from "./form-fields.js";

const PIN_TOP = ".sd-pin-top"; // the kit's block of pinned rows

// Hidden and disabled, so Update Wall never puts back a height the sliders replaced.
export function retireWallProfileSection(root, ours) {
  const theirs = wallConfigSection(root);
  if (!theirs || theirs === ours || theirs.contains(ours)) return;
  theirs.hidden = true;
  theirs.style.display = "none";
  for (const el of theirs.querySelectorAll("input, select")) el.disabled = true;
}

// Foundry's fieldset holding the fields `selectors` find, or else the one titled so. When it holds other fields too, only
// the field's own row counts.
function findCoreFieldset(root, selectors, titleTest, nameTest) {
  // After a redraw the pinned block may still hold the last render's copy.
  const fresh = list => list.find(el => !el.closest(PIN_TOP)) ?? list[0] ?? null;
  for (const sel of selectors) {
    const el = fresh([...root.querySelectorAll(sel)]);
    if (!el) continue;
    const fs = el.closest("fieldset");
    const own = fs && !fs.classList.contains("sd-section")
      && [...fs.querySelectorAll("[name]")].every(f => nameTest.test(f.getAttribute("name") ?? ""));
    return own ? fs : el.closest(".form-group") ?? null;
  }
  const titled = [...root.querySelectorAll("fieldset > legend")]
    .filter(legend => titleTest.test(legend.textContent ?? "") && !legend.parentElement.classList.contains("sd-section"))
    .map(legend => legend.parentElement);
  return fresh(titled);
}

// A module that adds a button to the window's first row (Monk's Wall Enhancement's pencil) finds the pinned copy first.
function keepAddedButtons(stale, field) {
  const has = button => [...field.parentElement.children].some(el => el.tagName === "BUTTON" && el.className === button.className);
  for (const button of stale.querySelectorAll(".form-fields > button")) if (!has(button)) field.after(button);
}

// A redraw that keeps the form renders new Wall Coordinates, Levels and Name while the pinned block holds the last
// render's, and the kit's pinTop would keep those.
export function pruneStalePin(root) {
  const block = root.querySelector(PIN_TOP);
  if (!block) return;
  const outside = el => !el.closest(PIN_TOP);
  for (const el of [...block.children]) {
    if (el.classList.contains("sd-name-block")) {
      if ([...root.querySelectorAll(".sd-name-block")].some(outside)) el.remove();
      continue;
    }
    // Foundry's Wall Coordinates box has an id and no name.
    const attribute = el.querySelector("[name]") ? "name" : "id";
    const keys = [...el.querySelectorAll(`[${attribute}]`)].map(f => f.getAttribute(attribute)).filter(Boolean);
    const fresh = keys.map(k => [...root.querySelectorAll(`[${attribute}="${k.replace(/["\\]/g, "\\$&")}"]`)].find(outside));
    if (!fresh.length || !fresh.every(Boolean)) continue;
    keepAddedButtons(el, fresh[0]);
    el.remove();
  }
}

// What the pinned block holds, in order.
export function topElements(root, nameBlock) {
  const doorFieldset = doorSelect(root)?.closest("fieldset");
  const coords = findCoreFieldset(root, ['[name="c"]', '[name="c.0"]', '[name^="c."]', '[name="x0"]', 'input[id$="-coordinates"]'], /coordinat/i, /^(c(\.\d+)?|[xy][01])$/);
  const levels = findCoreFieldset(root, ['[name="levels"]', '[name^="levels."]', '[name="level"]'], /\blevels?\b/i, /^levels?(\.|$)/);
  return [nameBlock, coords, levels].filter(el => el && el !== doorFieldset && !el.contains(doorFieldset));
}

function doorSections(root, section) {
  const doorFieldset = doorSelect(root)?.closest("fieldset");
  // Foundry draws the Animation Type inside Door Configuration and the other animation fields in Door Animation.
  const animationFieldset = [...root.querySelectorAll('[name^="animation."]')].map(field => field.closest("fieldset"))
    .find(fs => fs && fs !== section && !fs.contains(doorFieldset) && !doorFieldset?.contains(fs)) ?? null;
  return { doorFieldset, animationFieldset };
}

function putAfter(el, previous) {
  if (previous.nextElementSibling !== el) previous.after(el);
}

// Door Configuration, Heights, Door Animation, Slow Doors. Moves only what is out of place, so the observer below settles.
export function placeDoorSections(root, section) {
  const { doorFieldset, animationFieldset } = doorSections(root, section);
  if (!doorFieldset) return;
  // A player has Wall Profile's own section in place of ours.
  const own = root.querySelector("fieldset.sd-height");
  const theirs = own ? null : wallConfigSection(root);
  const height = own ?? (theirs && theirs !== doorFieldset && !theirs.contains(doorFieldset) && !doorFieldset.contains(theirs) ? theirs : null);
  // Ours moves first, so Door Animation stays put: Foundry's file picker rebuilds itself when it is moved.
  const ours = section?.isConnected ? section : null;
  if (animationFieldset && ours) putAfter(ours, animationFieldset);
  let after = doorFieldset;
  for (const el of [height, animationFieldset, ours].filter(Boolean)) {
    putAfter(el, after);
    after = el;
  }
}

// Foundry redraws Door Animation when it shows or hides it, which can put it back further down.
export function keepSectionPlaced(app, root, section) {
  const form = section?.parentElement;
  if (!form) return;
  const observer = new MutationObserver(() => {
    if (!section.isConnected) return observer.disconnect();
    placeDoorSections(root, section);
  });
  observer.observe(form, { childList: true });
  controllerOf(app).watch("placement").addEventListener("abort", () => observer.disconnect());
}
