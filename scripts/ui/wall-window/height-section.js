import { DOOR_FULL } from "../../core/heights.js";
import { doorFlags, writeFlags } from "../../host/flags.js";
import { doorBand, getWallBounds, wallBoundsUpdate } from "../../host/heights.js";
import { kit } from "../panel.js";
import { controllerOf } from "./controller.js";
import { text, unitsOf } from "./text.js";

const { ui } = kit;

const WALL_SPAN_SQUARES = 40;      // the sliders reach this far above the floor; a typed value may go further
const CURVE_MID_SQUARES = 4;       // at most this far up at halfway, so low heights stay easy to set
const HEIGHT_WRITE_MS = 120;       // while dragging, at most one save per this long
const HEIGHT_KEYS = ["wallTop", "wallBottom", "doorTop", "doorBottom"];
const curveFor = (lo, hi, grid) => ({ mid: lo + Math.min((hi - lo) / 4, CURVE_MID_SQUARES * grid) });
const NEGATIVE_SHARE = 0.2;        // of a slider whose range runs below 0
const scaleFor = (lo, hi, grid) => (lo < 0 && hi > 0
  ? { zeroAt: NEGATIVE_SHARE, curve: { mid: Math.min(hi / 4, CURVE_MID_SQUARES * grid) } }
  : { curve: curveFor(lo, hi, grid) });
// Steps finer near 0: on a 5 ft grid 0.1 under 2 ft, 0.5 under 20 ft, then 1.
const heightSnap = grid => v => {
  const a = Math.abs(v), unit = grid / 5;
  const st = a < 2 * unit ? 0.1 * unit : a < 20 * unit ? 0.5 * unit : unit;
  return Math.round(Math.round(v / st) * st * 1e6) / 1e6;
};

// Blank means no limit on a wall row and Auto on a door row, whose value then shows greyed in the box.
export function buildHeightSection(app, wallDoc) {
  const units = unitsOf(wallDoc);
  const grid = Number(wallDoc.parent?.grid?.distance ?? canvas.scene?.grid?.distance) || 5;
  const isFull = v => v !== "" && v !== null && v !== undefined && Math.abs(Number(v)) >= DOOR_FULL;
  const step = grid >= 5 ? 0.1 : 0.01;
  const tidy = heightSnap(grid);
  const span = WALL_SPAN_SQUARES * grid;
  const bounds = getWallBounds(wallDoc);
  const f = doorFlags(wallDoc);
  const fin = v => (Number.isFinite(v) ? v : "");
  const fieldName = key => `sd-height-${key}`;
  const floor0 = Number.isFinite(bounds.bottom) ? bounds.bottom : 0;
  const low0 = Number.isFinite(bounds.bottom) ? bounds.bottom : -span;
  const ceil0 = Number.isFinite(bounds.top) ? bounds.top : floor0 + span;
  const first = {
    wallTop: [low0, floor0 + span, { end: { at: "max", value: null, label: "∞" } }],
    wallBottom: [-span, Number.isFinite(bounds.top) ? bounds.top : span, { end: { at: "min", value: null, label: "-∞" } }],
    doorTop: [low0, ceil0, { end: { at: "max", value: DOOR_FULL, label: "∞" } }],
    doorBottom: [low0, ceil0, { end: { at: "min", value: -DOOR_FULL, label: "-∞" } }]
  };
  const flagValue = v => (v === Infinity ? DOOR_FULL : v === -Infinity ? -DOOR_FULL : v ?? "");
  const values = { wallTop: fin(bounds.top), wallBottom: fin(bounds.bottom), doorTop: flagValue(f.doorTop), doorBottom: flagValue(f.doorBottom) };
  const control = key => {
    const [lo, hi, extra] = first[key];
    return ui.range(fieldName(key), values[key], lo, hi, step, units, { ...scaleFor(lo, hi, grid), snap: heightSnap(grid), ...extra });
  };
  const row = (labelKey, key, door = false) => ui.row(text(labelKey), text(`${labelKey}Hint`), control(key))
    .replace("<div ", `<div ${door ? "data-sd-door " : ""}data-sd-height-row="${key}" `);
  const fieldset = document.createElement("fieldset");
  fieldset.className = "sd-section sd-height";
  fieldset.dataset.sdKey = "sd:height";
  fieldset.innerHTML = `
    <legend><i class="fas fa-arrows-up-down sd-icon"></i>${text("HeightLegend")}</legend>
    <div class="sd-grid">
      ${row("WallTop", "wallTop")}
      ${row("WallBottom", "wallBottom")}
      ${row("DoorTop", "doorTop", true)}
      ${row("DoorBottom", "doorBottom", true)}
    </div>`;
  for (const el of fieldset.querySelectorAll("input")) el.setAttribute("form", "sd-detached");
  ui.finish(app, fieldset, fieldset);
  const field = key => fieldset.querySelector(`[name="${fieldName(key)}"]`);
  const handle = key => kit.weightedOf(field(key));
  const num = key => { const v = field(key)?.value; return v === "" || v === undefined ? null : Number(v); };
  const wallNow = () => {
    const b = num("wallBottom"), tp = num("wallTop");
    return { bottom: Number.isFinite(b) ? b : -Infinity, top: Number.isFinite(tp) ? tp : Infinity };
  };
  const bandNow = () => {
    const w = wallNow();
    const over = { wallBottom: w.bottom, wallTop: w.top, doorBottom: num("doorBottom"), doorTop: num("doorTop") };
    return doorBand(wallDoc, over);
  };
  // Shows a set door value as it applies within the wall. Only a change of the door row itself saves it.
  const sync = () => {
    const w = wallNow(), band = bandNow();
    const floor = Number.isFinite(w.bottom) ? w.bottom : 0;
    const low = Number.isFinite(w.bottom) ? w.bottom : -span;
    const ceiling = Number.isFinite(w.top) ? w.top : floor + span;
    handle("wallTop")?.setRange(low, floor + span);
    handle("wallBottom")?.setRange(-span, Number.isFinite(w.top) ? w.top : span);
    handle("doorBottom")?.setRange(low, ceiling);
    handle("doorTop")?.setRange(band.bottom, ceiling);
    for (const [key, auto, now] of [["doorBottom", band.autoBottom, band.bottom], ["doorTop", band.autoTop, band.top]]) {
      const h = handle(key), el = field(key);
      if (!h || !el) continue;
      const busy = document.activeElement === h.box || document.activeElement === h.slider;
      if (el.value === "") {
        h.box.placeholder = Number.isFinite(auto) ? String(tidy(auto)) : "";
        const p = Number.isFinite(auto) ? h.position(auto) : null;
        if (p !== null && !busy) h.slider.value = String(p);
      } else if (!isFull(el.value) && Number(el.value) !== now && !busy) {
        el.value = String(tidy(now));
        h.refresh();
      }
    }
  };
  const pending = new Set();
  let timer = null, lastWrite = 0;
  const write = async () => {
    if (timer) { clearTimeout(timer); timer = null; }
    lastWrite = performance.now();
    const keys = [...pending]; pending.clear();
    if (!keys.length) return;
    let bounds = {};
    if (keys.some(k => k.startsWith("wall"))) {
      const w = wallNow();
      bounds = wallBoundsUpdate(Math.min(w.bottom, w.top), Math.max(w.bottom, w.top));
    }
    const changes = {};
    for (const key of keys.filter(k => k.startsWith("door"))) {
      const v = num(key);
      changes[key] = Number.isFinite(v) ? v : null;
      const old = doorFlags(wallDoc).doorHeight;
      if (old !== null && old !== undefined) changes.doorHeight = null; // the one height that preceded Door Top and Bottom
    }
    try { await writeFlags(wallDoc, changes, { render: false }, bounds); }
    catch (err) { console.warn("slow-doors | height update failed:", err); }
  };
  const save = (key, now = false) => {
    pending.add(key);
    if (now) return write();
    if (timer) return;
    timer = setTimeout(write, Math.max(0, HEIGHT_WRITE_MS - (performance.now() - lastWrite)));
  };
  for (const key of HEIGHT_KEYS) {
    const el = field(key);
    // Kept from the sheet, which would save the field.
    el?.addEventListener("input", ev => { ev.stopPropagation(); sync(); save(key); });
    el?.addEventListener("change", ev => {
      ev.stopPropagation();
      sync();
      if (key.startsWith("door") && el.value !== "" && !isFull(el.value)) {
        const band = bandNow(), now = key === "doorTop" ? band.top : band.bottom;
        if (Number(el.value) !== now) { el.value = String(tidy(now)); kit.weightedOf(el)?.refresh(); }
      }
      save(key, true);
    });
  }
  controllerOf(app).syncDoorRows = root => {
    const select = root?.querySelector?.('select[name="door"]');
    const isDoor = Number(select?.value ?? wallDoc.door) > 0;
    const enabled = root?.querySelector?.(".slow-door-enabled-chk");
    const on = enabled ? enabled.checked : !!doorFlags(wallDoc).enabled;
    for (const el of fieldset.querySelectorAll("[data-sd-door]")) { el.hidden = !isDoor; el.classList.toggle("sd-na", !on); }
  };
  sync();
  return fieldset;
}
