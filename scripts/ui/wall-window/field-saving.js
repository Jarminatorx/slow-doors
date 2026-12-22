import { doorFlags, flagOfField, storedFlags, writeFlags } from "../../host/flags.js";
import { MODULE_ID } from "../../host/settings.js";
import { kit } from "../panel.js";
import { turnOnDefaults } from "./turn-on.js";

const LIVE_WRITE_MS = 120; // a dragged slider saves at most this often
const BLANK_IS_DEFAULT = new Set(["echo", "pieceScale"]);

const isNumberBox = el => el.type === "number" || el.type === "range";
const isWeighted = el => el.classList.contains("sd-wvalue");
const quoted = name => name.replace(/["\\]/g, "\\$&");

const within = (n, lo, hi) => Math.min(Number.isFinite(hi) ? hi : Infinity, Math.max(Number.isFinite(lo) ? lo : -Infinity, n));

// A weighted row shows its value times `scale`, and its range is on that scale.
function withinWeightedRange(el, value) {
  let range = {};
  try { range = JSON.parse(el.closest("[data-sd-weighted]")?.dataset.sdWeighted || "{}"); } catch { /* no range */ }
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

// The number a dragged field holds now, or undefined when it holds none.
function draggedNumber(section, el) {
  if (el.value === "") return undefined;
  if (isWeighted(el)) {
    const value = kit.fieldValue(el);
    return value !== null && Number.isFinite(Number(value)) ? withinWeightedRange(el, value) : undefined;
  }
  const n = Number(el.value);
  return Number.isFinite(n) ? withinBoxRange(section, el, n) : undefined;
}

// Each answers { value } to save, or { shown } when the field must first show another value, whose own change event saves it.
function weightedValue(el) {
  const value = kit.fieldValue(el) ?? null;
  if (value === null) return { value };
  const kept = withinWeightedRange(el, value);
  return Math.abs(kept - value) > 1e-9 ? { shown: kept } : { value };
}

function boxValue(section, el, fallback) {
  if (el.value === "" && BLANK_IS_DEFAULT.has(flagOfField(el.name))) return { value: null };
  const typed = el.value === "" ? NaN : Number(el.value);
  const n = withinBoxRange(section, el, Number.isFinite(typed) ? typed : Number(fallback) || 0);
  return String(n) === el.value ? { value: n } : { shown: n };
}

function changedValue(section, el, fallback) {
  if (!isNumberBox(el)) return { value: kit.fieldValue(el) };
  return isWeighted(el) ? weightedValue(el) : boxValue(section, el, fallback);
}

/**
 * Each field saves itself, without a render: the section shows the value already, and a render stacks another copy of the
 * sections other modules inject.
 */
export function saveFieldsOnChange(app, wallDoc, section) {
  const flagsShown = doorFlags(wallDoc);
  const timers = new Map(), lastWrites = new Map();
  const write = (changes, fields) => writeFlags(wallDoc, changes, { render: false }, fields);

  const saveDragged = (el, key) => {
    timers.delete(key);
    if (!el.isConnected) return;
    const value = draggedNumber(section, el);
    if (value === undefined || storedFlags(wallDoc)[key] === value) return;
    lastWrites.set(key, performance.now());
    write({ [key]: value }).catch(err => console.warn(`${MODULE_ID} | live save failed:`, err));
  };

  section.addEventListener("input", ev => {
    const slider = ev.target.type === "range" && !ev.target.name && ev.target.dataset.sdFor;
    const el = slider ? section.querySelector(`[name="${quoted(slider)}"]`) : ev.target;
    const key = flagOfField(el?.getAttribute("name"));
    if (key === null || !(isNumberBox(el) || isWeighted(el)) || timers.has(key)) return;
    const wait = Math.max(0, LIVE_WRITE_MS - (performance.now() - (lastWrites.get(key) ?? 0)));
    timers.set(key, setTimeout(saveDragged, wait, el, key));
  });

  section.addEventListener("change", async ev => {
    const el = ev.target;
    const key = flagOfField(el.getAttribute("name"));
    if (key === null) return;
    clearTimeout(timers.get(key));
    timers.delete(key);
    const { value, shown } = changedValue(section, el, flagsShown[key]);
    if (shown !== undefined) return kit.setFieldValue(el, shown);
    const { fields, changes } = key === "enabled" && value ? turnOnDefaults(app, wallDoc) : {};
    await write({ [key]: value, ...changes }, fields);
  });
}
