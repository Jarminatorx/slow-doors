const PIN_TOP = ".sd-pin-top"; // the kit's block of pinned rows
const HOST_SECTION = "[data-panel-section]";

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

// A redraw that keeps the form renders new Wall Coordinates and Levels while the pinned block holds the last render's, and
// the kit's pinTop would keep those.
export function pruneStalePin(root) {
  const block = root.querySelector(PIN_TOP);
  if (!block) return;
  const outside = el => !el.closest(PIN_TOP);
  for (const el of [...block.children]) {
    if (el.matches(HOST_SECTION)) continue;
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
export function topElements(root) {
  const name = root.querySelector(".sd-name-block")?.closest(HOST_SECTION);
  if (!name) return [];
  const others = [...root.querySelectorAll(`${PIN_TOP} > ${HOST_SECTION}`)].filter(el => el !== name);
  const doorFieldset = root.querySelector('select[name="door"]')?.closest("fieldset");
  const coords = findCoreFieldset(root, ['[name="c"]', '[name="c.0"]', '[name^="c."]', '[name="x0"]', 'input[id$="-coordinates"]'], /coordinat/i, /^(c(\.\d+)?|[xy][01])$/);
  const levels = findCoreFieldset(root, ['[name="levels"]', '[name^="levels."]', '[name="level"]'], /\blevels?\b/i, /^levels?(\.|$)/);
  return [name, ...others, coords, levels].filter(el => el && el !== doorFieldset && !el.contains(doorFieldset));
}
