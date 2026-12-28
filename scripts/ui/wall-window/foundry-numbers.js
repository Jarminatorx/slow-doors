import { blank } from "../../../node_modules/panel-kit/lib/numbers.js";
import { kit } from "../panel.js";
import { showsSections } from "./door-facts.js";
import { DURATION } from "./schema.js";

const NUMBERS = 'input[type="number"][name], range-picker[name]';

// For a field that Foundry gives no maximum, and a slider still suits.
const RANGES = { [DURATION]: { min: 100, max: 5000, curve: { mid: 1000 }, step: 50, free: true } };

// Foundry refuses 0 in a field that must be positive.
const LEAST_POSITIVE = 0.1;

/** The schema's own number field behind a control. A module's control has none: it is named for a flag, or for nothing the document stores. */
function foundryField(doc, control) {
  const field = doc.schema?.getField(control.getAttribute("name"));
  return field instanceof foundry.data.fields.NumberField ? field : null;
}

const numberAt = (control, key) => (blank(control.getAttribute(key)) ? undefined : Number(control.getAttribute(key)));

function rangeOf(control) {
  const [min, max, step] = ["min", "max", "step"].map(key => numberAt(control, key));
  const isBounded = Number.isFinite(min) && Number.isFinite(max);
  return isBounded ? { min, max, ...(Number.isFinite(step) && { step }) } : null;
}

// Foundry's range picker fires `change` whenever its value is set, which would save at every step of a drag.
function plainNumber(picker) {
  const input = Object.assign(document.createElement("input"), { type: "number", name: picker.getAttribute("name"), id: picker.id, disabled: picker.disabled });
  input.setAttribute("value", picker.value ?? "");
  picker.replaceWith(input);
  return input;
}

function giveSlider(control, range) {
  const input = control.tagName === "RANGE-PICKER" ? plainNumber(control) : control;
  const { box, slider } = kit.weighted(input, range);
  box.disabled = slider.disabled = input.disabled;
  // The row's label points at this id.
  const { id } = input;
  input.removeAttribute("id");
  if (id) box.id = id;
}

function giveDrag(app, input, field) {
  const step = numberAt(input, "step"), min = field.positive ? LEAST_POSITIVE : numberAt(input, "min"), max = numberAt(input, "max");
  input.dataset.sdStep = Number.isFinite(step) ? step : 1;
  if (Number.isFinite(min)) input.dataset.sdMin = min;
  if (Number.isFinite(max)) input.dataset.sdMax = max;
  input.step = "any";
  kit.ui.finish(app, input.parentElement);
}

/**
 * Gives every number of Foundry's own in the window the kit's sideways drag, and a slider where the field has two ends.
 * Runs before the host puts the focus back in a redrawn window.
 */
export function dressFoundryNumbers(app, root) {
  if (!showsSections()) return;
  for (const control of root.querySelectorAll(NUMBERS)) {
    const field = foundryField(app.document, control);
    if (!field || kit.weightedOf(control) || control.dataset.sdStep) continue;
    const range = RANGES[control.getAttribute("name")] ?? rangeOf(control);
    if (range) giveSlider(control, range); else giveDrag(app, control, field);
  }
}
