import { FLAG_SCHEMA } from "../../core/flag-schema.js";
import { flagOfField } from "../../host/flags.js";
import { kit } from "../panel.js";

const BLANK_IS_DEFAULT = new Set(["echo", "pieceScale"]);

const isWeighted = el => el.classList.contains("sd-wvalue");
const quoted = name => name.replace(/["\\]/g, "\\$&");

const within = (n, lo, hi) => Math.min(Number.isFinite(hi) ? hi : Infinity, Math.max(Number.isFinite(lo) ? lo : -Infinity, n));

// A weighted row shows its value times `scale`, and its range is on that scale.
function withinWeightedRange(el, value) {
  const range = JSON.parse(el.closest("[data-sd-weighted]")?.dataset.sdWeighted || "{}");
  const scale = Number(range.scale) || 1;
  return within(Number(value) * scale, Number(range.min), Number(range.max)) / scale;
}

const firstSet = (...values) => values.find(v => v !== undefined && v !== null && v !== "") ?? "";

// The kit's box takes any value, so its range is on the linked slider or in the box's data.
function withinBoxRange(section, el, value) {
  const slider = section.querySelector(`input[type="range"][data-sd-for="${quoted(el.name)}"]`);
  const lo = firstSet(el.min, el.dataset.sdMin, slider?.min);
  const hi = firstSet(el.max, el.dataset.sdMax, slider?.max);
  const step = el.step && el.step !== "any" ? el.step : el.dataset.sdStep ?? slider?.step;
  const n = within(value, lo === "" ? NaN : Number(lo), hi === "" ? NaN : Number(hi));
  return Number(step) === 1 ? Math.round(n) : n;
}

// Each answers the value the field must show instead of its own, or undefined.
function weightedInstead(el) {
  const value = kit.fieldValue(el) ?? null;
  if (value === null) return undefined;
  const kept = withinWeightedRange(el, value);
  return Math.abs(kept - value) > 1e-9 ? kept : undefined;
}

function boxInstead(section, el, key, session) {
  if (el.value === "" && BLANK_IS_DEFAULT.has(key)) return undefined;
  const typed = el.value === "" ? NaN : Number(el.value);
  const fallback = () => Number(session.opening(el.name) ?? FLAG_SCHEMA[key].default) || 0;
  const n = withinBoxRange(section, el, Number.isFinite(typed) ? typed : fallback());
  return String(n) === el.value ? undefined : n;
}

function instead(section, el, key, session) {
  if (el.tagName === "FILE-PICKER") return el.value === el.value.trim() ? undefined : el.value.trim();
  if (el.type !== "number") return undefined;
  return isWeighted(el) ? weightedInstead(el) : boxInstead(section, el, key, session);
}

/** A value off its row's limits is put right before the session hears it: the field's next change event carries the right one. */
export function cleanFields(section, session) {
  section.addEventListener("change", ev => {
    const el = ev.target, key = flagOfField(el.getAttribute("name"));
    const value = key === null ? undefined : instead(section, el, key, session);
    if (value === undefined) return;
    ev.stopPropagation();
    kit.setFieldValue(el, value);
  });
}
