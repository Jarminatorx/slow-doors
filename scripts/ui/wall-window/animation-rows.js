import { kit } from "../panel.js";
import { showsSections } from "./door-facts.js";
import { DURATION, STRENGTH } from "./schema.js";

const DURATION_RANGE = { min: 100, max: 5000, curve: { mid: 1000 }, step: 50, free: true };
const STRENGTH_RANGE = { min: 0, max: 2, step: 0.05 };

// Foundry's range picker fires `change` whenever its value is set, which would save at every step of a drag.
function plainNumber(picker) {
  const input = Object.assign(document.createElement("input"), { type: "number", name: picker.getAttribute("name"), id: picker.id, disabled: picker.disabled });
  input.setAttribute("value", picker.value ?? "");
  picker.replaceWith(input);
  return input;
}

function weigh(root, name, range) {
  const found = root.querySelector(`[name="${name}"]`);
  if (!found || kit.weightedOf(found)) return;
  const input = found.tagName === "RANGE-PICKER" ? plainNumber(found) : found;
  const { box, slider } = kit.weighted(input, range);
  box.disabled = slider.disabled = input.disabled;
  // The row's label points at this id.
  const { id } = input;
  input.removeAttribute("id");
  if (id) box.id = id;
}

/** Gives Foundry's Duration and Strength the kit's slider and box. Runs before the host puts the focus back in a redrawn window. */
export function weighAnimationRows(root) {
  if (!showsSections()) return;
  weigh(root, DURATION, DURATION_RANGE);
  weigh(root, STRENGTH, STRENGTH_RANGE);
}
