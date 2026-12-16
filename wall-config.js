// wall-config.js — the Wall Config dialog: the Slow Doors section, the Loop
// switch, and an optional compact layout for the whole dialog.
//
// The look and its behaviour come from the panel kit (kit/kit.js, vendored and
// shared with Penumbra and Heightmaps; prefix "sd", see panel.js): section and
// row builders, linked slider + number boxes, (?) tooltips, collapsing
// (remembered per client), and the whole-sheet tightening (hints → tooltips,
// collapsible legends and headings, duplicate sections removed). Everything
// here is about walls and doors. Never edit kit/ here: change the kit's source
// and copy it into every module.
//
// The Slow Doors section is always compact. The rest of the dialog only when
// the client setting "compactWallConfig" is on (default).
//
// Slow Doors' fields are named after their flags (flags.slow-doors.<key>) and
// save themselves as they change (one write per change, sliders on release).
// A blank number box means the default, shown greyed as its placeholder
// (Door Height: Auto; Walk-through Echo: the type's own). The fields are
// detached from the sheet's form (form="sd-detached"), so Update Wall never
// submits them a second time with raw form values.
//
// Flag writes pass render: false: the section already shows the new value,
// and re-rendering the sheet on every write makes other modules' injected
// sections (Tagger) stack up. Other clients still get updateWall.

import * as wallProfile from "./compat/wall-profile.js";
import { kit } from "./panel.js";

const { escapeAttr, refit, helpIcon } = kit;
const ui = kit.ui;

/* ---------- Slow Doors' own pieces (the rest is the kit's CSS) ---------- */

const CSS = `
/* The kit lays sections out as flex: [hidden] (non-doors) needs restating. */
.sd-section[hidden] { display: none !important; }

/* Longer sliders (1.47.0): the label column just fits the longest label
   (Walk-through Echo and its (?)), in the wall window and its sections. */
.sd-section, .application.sd-compact { --sd-label-w: 11em; }

/* Lock while moving / Destroyed: one row of ticks. */
.sd-section .sd-toggles { display: flex; flex-wrap: wrap; gap: 0.15rem 1rem; align-items: center; }
.sd-section .sd-check { display: inline-flex; align-items: center; gap: 0.3rem; line-height: 1.2; cursor: pointer; white-space: nowrap; text-transform: capitalize; }
.sd-section .sd-check input { margin: 0; }
.sd-section .sd-body { display: flex; flex-direction: column; gap: 0.2rem; transition: opacity 120ms; }

/* Sub-groups, the legend's box, dimming and handing over: the kit's (1.5). */
.sd-section .sd-row > input[type="checkbox"] { justify-self: start; margin: 0; }

.sd-section .sd-warning { margin: 0; font-size: 0.9em; color: var(--color-level-warning, #ee9b3a); }
.sd-section .sd-warning i { margin-right: 0.3em; }
/* Macros: a list of entries, each a macro and the events it runs on (like Regions' Subscribed Events). */
.sd-section .sd-macro-list, .sd-section .sd-macro-add { grid-column: 1 / -1; }
.sd-section .sd-macro-list { display: flex; flex-direction: column; gap: 0.3rem; }
.sd-section .sd-macro-entry { display: flex; flex-direction: column; gap: 0.15rem; padding: 0.2rem 0.3rem; border: 1px solid var(--color-border-light-2, rgba(128,128,128,0.35)); border-radius: 3px; }
.sd-section .sd-macro-entry .sd-field { display: flex; align-items: center; gap: 0.3rem; }
.sd-section .sd-macro-entry .slow-door-macro { flex: 1; min-width: 0; height: var(--sd-ctl-h); }
.sd-section .sd-macro-remove { flex: 0 0 auto; width: auto; height: var(--sd-ctl-h); line-height: calc(var(--sd-ctl-h) - 2px); padding: 0 0.45rem; margin: 0; }
.sd-section .sd-macro-events { display: flex; flex-wrap: wrap; gap: 0.1rem 0.7rem; }
.sd-section .sd-macro-events .sd-check { font-size: 0.92em; }
.sd-section .sd-macro-add { justify-self: start; width: auto; height: var(--sd-ctl-h); line-height: calc(var(--sd-ctl-h) - 2px); padding: 0 0.6rem; margin: 0.15rem 0 0; }
.sd-section .sd-macro-empty { grid-column: 1 / -1; margin: 0; opacity: 0.6; font-style: italic; }
.sd-section .sd-field > .sd-reroll { flex: 0 0 auto; width: auto; height: var(--sd-ctl-h); line-height: calc(var(--sd-ctl-h) - 2px); padding: 0 0.5rem; margin: 0; }

/* Heights: door rows only on doors. */
.sd-section .sd-row[data-sd-door][hidden] { display: none; }
/* Name: one kit row, no frame (it sits in the kit's pinned block). */
.sd-name-block { padding: 0.15rem 0.6rem 0; border: none; }

/* Whole dialog (compact setting): extras for the wall sheet. */
.application.sd-compact .window-content fieldset:first-child { margin-top: 0.25rem; }
.application.sd-compact multi-checkbox { display: flex; flex-wrap: wrap; gap: 0.15rem 0.75rem; align-items: center; }
.application.sd-compact multi-checkbox label { display: inline-flex; align-items: center; gap: 0.2rem; line-height: 1.2; }
`;

function injectCSS() {
  if (document.getElementById("sd-wall-config-css")) return;
  const style = document.createElement("style");
  style.id = "sd-wall-config-css";
  style.textContent = CSS;
  document.head.append(style);
}

/* ---------- Slow Doors section ---------- */

// What a macro slot shows: the macro's name for a dropped macro (saved by
// id), or whatever name was typed.
function macroLabel(ref) {
  if (!ref) return "";
  try {
    const doc = ref.includes(".") && globalThis.fromUuidSync ? fromUuidSync(ref) : null;
    if (doc?.name) return doc.name;
  } catch { /* not resolvable here */ }
  return ref;
}

// One macro entry: the macro (dropped = its uuid, or a typed name), a remove
// button, and a tick box per event it runs on.
function macroEntryHtml(entry, events, t) {
  const ticks = events.map(ev => `
      <label class="sd-check" data-tooltip="${escapeAttr(t(`Event.${ev}Hint`))}">
        <input type="checkbox" class="sd-macro-event" data-event="${ev}" ${entry.events?.includes(ev) ? "checked" : ""}>${t(`Event.${ev}`)}
      </label>`).join("");
  return `
    <div class="sd-macro-entry">
      <div class="sd-field">
        <input type="text" class="slow-door-macro" data-ref="${escapeAttr(entry.macro ?? "")}"
               value="${escapeAttr(macroLabel(entry.macro))}" placeholder="${escapeAttr(t("MacroPlaceholder"))}">
        <button type="button" class="sd-macro-remove" data-tooltip="${escapeAttr(t("MacroRemove"))}" aria-label="${escapeAttr(t("MacroRemove"))}"><i class="fas fa-trash"></i></button>
      </div>
      <div class="sd-macro-events">${ticks}</div>
    </div>`;
}
// Animation Types that ignore Foundry's Animation Strength (their size
// comes from the doorway, Blast Radius or Reveal Distance instead).
const NO_STRENGTH_TYPES = ["iris", "garage", "blast", "scifi", "revolving", "airlock"];
// Every Animation Type that can be walked through (all but Blast).
const PASS_TYPES = "swing,swivel,slide,ascend,descend,curtains,louvres,iris,garage,scifi,revolving,airlock";
// Echoes: everything that can be walked through but a revolving door (it just turns).
const ECHO_TYPES = "swing,swivel,slide,ascend,descend,curtains,louvres,iris,garage,scifi,airlock";
const REVEAL_TYPES = "ascend,descend,garage,iris";
// Piece Scale: the types whose pieces change size as they open.
const SCALE_TYPES = "iris,scifi";
const FRAGMENT_TYPES = "blast,scifi";
// Bars: every type but Revolving (its wings are solid).
const BAR_TYPES = "swing,swivel,slide,ascend,descend,curtains,louvres,iris,garage,blast,scifi";

// Walk-through Echo when unset: 1 for Curtains, 0 for the rest.
const defaultEcho = type => (type === "curtains" ? 1 : 0);

// Flags whose field shows another scale than the flag holds (Bar ratio: % in
// the panel, 0–1 in the flag).
// Flags where a blank box means "unset": the default.
const LIVE_WRITE_MS = 120;   // a dragged Slow Doors slider saves at most this often (as HEIGHT_WRITE_MS)
const BLANK_IS_DEFAULT = { echo: () => true, pieceScale: () => true };

// "Blast, Sci-fi" from "blast,scifi", using each type's own label.
function typeNames(forTypes) {
  return forTypes.split(",").map(k => {
    const label = globalThis.CONFIG?.Wall?.animationTypes?.[k]?.label;
    return label ? game.i18n.localize(label) : k;
  }).join(", ");
}

// Fill in Animation Type (Swing) and the door image when empty, on the form
// too (so Update Wall saves them, and Foundry shows the animation fields).
// Returns the document changes.
function applyDoorDefaults(app, wallDoc, texture) {
  const root = app.element;
  const field = name => root?.querySelector?.(`[name="${name}"]`);
  const changes = {};
  const typeEl = field("animation.type");
  const type = typeEl ? typeEl.value : wallDoc.animation?.type;
  if (!type) {
    changes["animation.type"] = "swing";
    if (typeEl) {
      typeEl.value = "swing";
      typeEl.dispatchEvent(new Event("change", { bubbles: true }));
    }
  }
  const textureEl = field("animation.texture");
  const current = textureEl ? (textureEl.value ?? textureEl.getAttribute?.("value")) : wallDoc.animation?.texture;
  // Empty, or still one of the module's own images (another type's): the
  // type's own. An image the user picked stays.
  const ownPrefix = texture ? texture.slice(0, texture.indexOf("/assets/") + 8) : null;
  const ours = !current || (ownPrefix && String(current).startsWith(ownPrefix));
  if (ours && texture && current !== texture) {
    changes["animation.texture"] = texture;
    if (textureEl) {
      textureEl.value = texture;
      textureEl.querySelector?.("input")?.setAttribute?.("value", texture);
      const inner = textureEl.querySelector?.("input");
      if (inner) inner.value = texture;
    }
  }
  return changes;
}

function buildSection(app, wallDoc, deps) {
  const { MODULE_ID, doorFlags, MAX_BARS, MAX_REVEAL_DISTANCE, MAX_BLAST_RADIUS, MAX_PROXIMITY_DISTANCE, DOOR_EVENTS, isProximityDoor,
    doorLightAvailable = () => false, MAX_ECHO = 6, MIN_PIECE_SCALE = 0.1, MAX_PIECE_SCALE = 4, MAX_FRAGMENT_LIFT = 2, MIN_FRAGMENT_DENSITY = 0.25, MAX_FRAGMENT_DENSITY = 4,
    isPassThroughDefault = () => false, MIN_WINGS = 3, MAX_WINGS = 6, DEFAULT_WINGS = 4, autoDoorName = () => "",
    MIN_AIRLOCK_ARC = 10, MAX_AIRLOCK_ARC = 180, typeTexture = null } = deps;
  const DEFAULT_DOOR_TEXTURE = `modules/${MODULE_ID}/assets/door.webp`;
  const f = doorFlags(wallDoc);
  // The Slow Doors tick (1.47.3): the door's own setting, else the world's
  // "Slow Doors for Every Door". Not doorFlags' answer, which is off for a
  // wall that isn't a door yet: picking Door Type "Door" in this window and
  // saving then wrote an explicit "off" for a brand-new door.
  const ownEnabled = wallDoc.getFlag?.(MODULE_ID, "enabled");
  let enabledShown = ownEnabled === true || ownEnabled === false ? ownEnabled : f.enabled;
  if (ownEnabled !== true && ownEnabled !== false) { try { enabledShown = game.settings.get(MODULE_ID, "allDoors") !== false; } catch { /* not registered */ } }
  const t = key => game.i18n.localize(`SLOWDOORS.WallConfig.${key}`);
  const units = wallDoc.parent?.grid?.units || canvas.scene?.grid?.units || "";
  const FLAGS = `flags.${MODULE_ID}.`;
  const name = key => `${FLAGS}${key}`;
  const shown = key => f[key];

  // One kit row: label (?) | control. `types` (Animation Types the row
  // matters for) lets watchRelevance dim it on other doors; `needs` names
  // something else it needs ("light": Penumbra reading door heights).
  const row = (labelKey, control, { hint = `${labelKey}Hint`, types = "", needs = "" } = {}) => {
    const attrs = `${types ? `data-sd-types="${types}" ` : ""}${needs ? `data-sd-needs="${needs}" ` : ""}`;
    const html = ui.row(t(labelKey), hint ? t(hint) : "", control);
    return attrs ? html.replace("<div ", `<div ${attrs}`) : html;
  };
  const slider = (key, min, max, step, unit = "", opts = {}) => ui.range(name(key), shown(key), min, max, step, unit, opts);
  // A 0-1 flag shown as 0-100 % (kit 1.5's scale): its named field keeps 0-1.
  const percent = (key, min, max, dflt, opts = {}) => ui.range(name(key), f[key] ?? "", min, max, 5, "%",
    { scale: 100, ...(dflt === undefined ? {} : { placeholder: Math.round(dflt * 100) }), ...opts });
  const checkbox = (key, checked) => `<input type="checkbox" name="${name(key)}" ${checked ? "checked" : ""}>`;
  // A collapsible sub-group (the kit's ui.sub); `types` also names those
  // types in its title line. `named: false` dims by type without listing them.
  const group = (key, titleKey, rows, { types = "", hint = "", named = true } = {}) =>
    ui.sub(key, t(titleKey), rows, { hint: hint ? t(hint) : "", note: types && named ? typeNames(types) : "", types });
  // Randomness and seed rows for one random layout ("bar" or "fragment").
  const randomRows = kind => {
    const word = kind === "bar" ? "Bar" : "Fragment";
    return row("BarRandomness", slider(`${kind}Randomness`, 0, 1, 0.05), { hint: `${word}RandomnessHint` })
      + row("BarSeed", `
          <div class="sd-field">
            <input type="number" name="${name(`${kind}Seed`)}" step="any" data-sd-min="0" data-sd-max="9999" data-sd-step="1" value="${escapeAttr(f[`${kind}Seed`])}">
            <button type="button" class="sd-reroll" data-sd-seed="${kind}Seed" data-tooltip="${escapeAttr(t("BarReroll"))}" aria-label="${escapeAttr(t("BarReroll"))}"><i class="fas fa-dice"></i></button>
          </div>`, { hint: `${word}SeedHint` });
  };
  const toggle = (cls, key, checked, labelKey) => `
      <label class="sd-check">
        <input type="checkbox" class="${cls}"${key ? ` name="${name(key)}"` : ""} ${checked ? "checked" : ""}>${t(labelKey)}${helpIcon(t(`${labelKey}Hint`))}
      </label>`;

  const fieldset = document.createElement("fieldset");
  fieldset.className = "slow-doors-config-fieldset sd-section";
  fieldset.dataset.sdKey = "sd:main";
  fieldset._sdDoorLight = !!doorLightAvailable();
  fieldset.innerHTML = `
    ${ui.legend(t("Legend"), { icon: "fas fa-hourglass-half", toggle: { name: name("enabled"), checked: enabledShown, hint: t("EnabledHint") } })}
    <div class="sd-toggles">
      ${toggle("slow-door-lockout-chk", "lockout", f.lockout, "Lockout")}
      ${toggle("slow-door-destroyed-chk", null, f.destroyed, "Destroyed")}
    </div>
    <p class="sd-warning" hidden></p>
    <div class="sd-body">
      <div class="sd-grid">
        ${row("Graphic", ui.select(name("graphic"), f.graphic, [["", t("GraphicDefault")], ["core", t("GraphicCore")], ["slice", t("GraphicSlice")], ["tile", t("GraphicTile")]]))}
        ${row("RevealDistance", slider("revealDistance", 0, MAX_REVEAL_DISTANCE, 5, units), { types: REVEAL_TYPES })}
        ${row("PieceScale", percent("pieceScale", Math.round(MIN_PIECE_SCALE * 100), Math.round(MAX_PIECE_SCALE * 100), undefined, { placeholder: t("Auto"), rest: 100 }), { types: SCALE_TYPES })}
        ${row("Ceiling", checkbox("ceiling", f.ceiling), { types: "airlock,revolving" })}
        ${row("CeilingHolds", checkbox("ceilingHolds", f.ceilingHolds), { types: "airlock,revolving" })}
        ${row("RoofImage", `<file-picker name="${name("roofImage")}" type="image" value="${escapeAttr(f.roofImage ?? "")}"></file-picker>`, { types: "airlock,revolving" })}
        ${row("RoofOverhead", checkbox("roofOverhead", f.roofOverhead), { types: "airlock,revolving" })}
        ${row("OverheadOpacity", percent("overheadOpacity", 0, 100, 0.25), { types: "airlock,revolving,iris,garage,scifi,blast" })}

      </div>
      ${group("sd:bars", "SectionBars",
        row("Bars", slider("bars", 0, MAX_BARS, 1))
        + row("BarRatio", percent("barRatio", 5, 95))
        + randomRows("bar")
        + row("BarsSolid", checkbox("barsSolid", f.barsSolid)),
        { types: BAR_TYPES, named: false })}
      ${group("sd:fragments", "SectionFragments",
        row("BlastRadius", slider("blastRadius", 0, MAX_BLAST_RADIUS, 1, units))
        + row("Spray", ui.select(name("spray"), f.spray, [["", t("GraphicDefault")], ["inward", t("SprayInward")], ["omni", t("SprayOmni")], ["spiral", t("SpraySpiral")]]))
        + randomRows("fragment")
        + row("FragmentDensity", percent("fragmentDensity", Math.round(MIN_FRAGMENT_DENSITY * 100), Math.round(MAX_FRAGMENT_DENSITY * 100), 1))
        + row("FragmentLift", percent("fragmentLift", 0, Math.round(MAX_FRAGMENT_LIFT * 100)))
        + row("FragmentRing", checkbox("fragmentRing", f.fragmentRing), { types: "scifi" })
        + row("RingRoof", checkbox("ringRoof", f.ringRoof), { types: "scifi" }),
        { types: FRAGMENT_TYPES })}
      ${group("sd:revolving", "SectionRevolving",
        row("Wings", slider("wings", MIN_WINGS, MAX_WINGS, 1)),
        { types: "revolving", named: false })}
      ${group("sd:airlock", "SectionAirlock",
        row("AirlockArc", slider("airlockArc", MIN_AIRLOCK_ARC, MAX_AIRLOCK_ARC, 5, "°"))
        + row("AirlockFlip", checkbox("airlockFlip", f.airlockFlip)),
        { types: "airlock", named: false })}
      ${group("sd:near", "SectionProximity",
        row("Proximity", checkbox("proximity", isProximityDoor(wallDoc)))
        + row("ProximityDistance", slider("proximityDistance", 0, MAX_PROXIMITY_DISTANCE, 1, units))
        + row("UseElevation", checkbox("useElevation", f.useElevation !== false)))}
      ${group("sd:pass", "SectionPassThrough",
        row("PassThrough", checkbox("passThrough", f.passThrough ?? isPassThroughDefault(wallDoc)), { types: PASS_TYPES })
        + row("Echo", ui.range(name("echo"), f.echo ?? "", 0, MAX_ECHO, 1, "", { placeholder: defaultEcho(wallDoc.animation?.type) }), { types: ECHO_TYPES })
        + row("ClosingEcho", slider("closingEcho", 0, MAX_ECHO, 1, f.closingEcho > 0 ? "" : t("Off")), { types: ECHO_TYPES }))}
      ${group("sd:macros", "SectionMacros", `
          <div class="sd-macro-list">${(f.macroList ?? []).map(e => macroEntryHtml(e, DOOR_EVENTS, t)).join("")}</div>
          <p class="sd-macro-empty"${(f.macroList ?? []).length ? " hidden" : ""}>${t("MacroNone")}</p>
          <button type="button" class="sd-macro-add"><i class="fas fa-plus"></i> ${t("MacroAdd")}</button>`, { hint: "MacrosHint" })}
    </div>
  `;

  fieldset.querySelector(":scope > legend > .sd-legend-toggle")?.classList.add("slow-door-enabled-chk");
  // Our fields save themselves: keep them out of the sheet's own submit.
  for (const el of fieldset.querySelectorAll("input, select")) el.setAttribute("form", "sd-detached");
  const setDoorFlag = (key, value) =>
    wallDoc.update({ [`flags.${MODULE_ID}.${key}`]: value }, { render: false });
  const $ = sel => fieldset.querySelector(sel);
  const fieldOf = key => $(`[name="${name(key)}"]`);
  const nameBox = () => app.element?.querySelector?.(`[name="${name("name")}"]`) ?? null;

  // Closing Echo: "Off" beside the box at 0.
  const closingUnit = fieldOf("closingEcho")?.closest(".sd-slide")?.querySelector(".sd-unit");
  const syncClosing = () => { if (closingUnit) closingUnit.textContent = Number(fieldOf("closingEcho")?.value) > 0 ? "" : t("Off"); };
  fieldset.addEventListener("input", ev => { if (ev.target === fieldOf("closingEcho")) syncClosing(); });

  // Something to see straight away when Slow Doors comes on for a door: a
  // door with no animation gets Swing, and one with no image gets the door
  // type's own image (the plank door for Swing); and a name, if it has none
  // yet. Fills the form too; returns the document changes.
  const turnOnDefaults = () => {
    const typeNow = app.element?.querySelector?.('[name="animation.type"]')?.value || wallDoc.animation?.type || "swing";
    const defaults = applyDoorDefaults(app, wallDoc, typeTexture ? typeTexture(typeNow) : DEFAULT_DOOR_TEXTURE);
    if (!doorFlags(wallDoc).name) {
      const type = defaults["animation.type"] ?? app.element?.querySelector?.('[name="animation.type"]')?.value ?? wallDoc.animation?.type;
      const auto = autoDoorName(wallDoc, type || "swing");
      if (auto) {
        defaults[`${FLAGS}name`] = auto;
        const box = nameBox();
        if (box) { box.value = auto; box.placeholder = auto; }
      }
    }
    return defaults;
  };
  // A wall becoming a door in this window (1.47.5): with the tick on (the
  // world's Slow Doors for Every Door, no setting of its own) it comes on
  // as if ticked: undimmed, with an Animation Type and image. The tick
  // itself still isn't written, so the door keeps following the world.
  fieldset._sdDoorTypeChanged = async root => {
    const select = root?.querySelector?.('select[name="door"]');
    const chk = fieldset.querySelector(".slow-door-enabled-chk");
    if (!fieldset.isConnected || !(Number(select?.value) > 0) || !chk?.checked) return;   // a section from an earlier draw: not ours to answer
    const own = wallDoc.getFlag?.(MODULE_ID, "enabled");
    if (own === true || own === false) return;
    const defaults = turnOnDefaults();
    if (Object.keys(defaults).length) await wallDoc.update(defaults, { render: false });
  };

  // Every named field: one flag write per change (sliders: on release, via
  // their linked number box). Numbers are clamped to the field's range; a
  // blank box (where blank means the default) writes null.
  const boxRange = el => {
    const sl = el.name ? fieldset.querySelector(`input[type="range"][data-sd-for="${el.name.replace(/["\\]/g, "\\$&")}"]`) : null;
    const pick = (a, d, s) => (el[a] ?? "") !== "" ? el[a] : (el.dataset?.[d] ?? (sl ? sl[s] : "") ?? "");
    return { lo: pick("min", "sdMin", "min"), hi: pick("max", "sdMax", "max"),
      step: (el.step && el.step !== "any") ? el.step : (el.dataset?.sdStep ?? sl?.step ?? "") };
  };
  // While a slider is dragged (1.47.39; Jarminator: the door only changed on
  // release): its value is saved as it goes, at most one write per
  // LIVE_WRITE_MS per field, as the Heights rows do. The release's change
  // event below still saves (and tidies) the final value. The box is read when
  // the write runs, so it holds whatever the kit put there last.
  const liveTimers = new Map(), liveLast = new Map();
  const liveNumber = el => {
    const key = el.name.slice(FLAGS.length);
    if (el.value === "") return undefined;
    if (el.classList.contains("sd-wvalue")) {
      const v = kit.fieldValue(el);
      if (v === null || v === undefined || !Number.isFinite(Number(v))) return undefined;
      let cfg = {};
      try { cfg = JSON.parse(el.closest("[data-sd-weighted]")?.dataset.sdWeighted || "{}"); } catch { /* no range */ }
      const k = Number(cfg.scale) || 1, lo = Number(cfg.min), hi = Number(cfg.max);
      return Math.min(Number.isFinite(hi) ? hi : Infinity, Math.max(Number.isFinite(lo) ? lo : -Infinity, Number(v) * k)) / k;
    }
    let n = Number(el.value);
    if (!Number.isFinite(n)) return undefined;
    const keep = BLANK_IS_DEFAULT[key];
    if (keep && !keep(n)) return undefined;
    const { lo, hi, step } = boxRange(el);
    if (lo !== "") n = Math.max(n, Number(lo));
    if (hi !== "") n = Math.min(n, Number(hi));
    if (Number(step) === 1) n = Math.round(n);
    return n;
  };
  fieldset.addEventListener("input", ev => {
    let el = ev.target;
    if (el?.type === "range" && !el.name && el.dataset?.sdFor) el = fieldset.querySelector(`[name="${el.dataset.sdFor.replace(/["\\]/g, "\\$&")}"]`);
    const field = el?.getAttribute?.("name");
    if (!field?.startsWith(FLAGS) || !(el.type === "number" || el.type === "range" || el.classList.contains("sd-wvalue"))) return;
    if (liveTimers.has(field)) return;
    const wait = Math.max(0, LIVE_WRITE_MS - (performance.now() - (liveLast.get(field) ?? 0)));
    liveTimers.set(field, setTimeout(() => {
      liveTimers.delete(field);
      if (!el.isConnected) return;
      const value = liveNumber(el);
      if (value === undefined) return;
      const key = field.slice(FLAGS.length);
      if (wallDoc.getFlag?.(MODULE_ID, key) === value) return;
      liveLast.set(field, performance.now());
      setDoorFlag(key, value).catch(err => console.warn("slow-doors | live save failed:", err));
    }, wait));
  });
  fieldset.addEventListener("change", async ev => {
    const el = ev.target;
    const field = el?.getAttribute?.("name");
    if (!field?.startsWith(FLAGS)) return;
    if (liveTimers.has(field)) { clearTimeout(liveTimers.get(field)); liveTimers.delete(field); }
    const key = field.slice(FLAGS.length);
    let value;
    const numeric = el.type === "number" || el.type === "range";
    if (!numeric) value = kit.fieldValue(el);   // ticks, selects, text, file pickers, colours (kit 1.5)
    else if (el.classList.contains("sd-wvalue")) {
      // A percent row's own field (kit 1.5's scale): it already holds 0-1.
      // Blank = the default (null). Kept within the row's shown range.
      value = kit.fieldValue(el) ?? null;
      if (value !== null) {
        let cfg = {};
        try { cfg = JSON.parse(el.closest("[data-sd-weighted]")?.dataset.sdWeighted || "{}"); } catch { /* no range */ }
        const k = Number(cfg.scale) || 1, lo = Number(cfg.min), hi = Number(cfg.max);
        const v = Math.min(Number.isFinite(hi) ? hi : Infinity, Math.max(Number.isFinite(lo) ? lo : -Infinity, value * k)) / k;
        if (Math.abs(v - value) > 1e-9) { kit.setFieldValue(el, v); return; }   // its change event saves the kept value
      }
    }
    else {
      const keep = BLANK_IS_DEFAULT[key];
      let n = Number(el.value);
      if (keep && (el.value === "" || !keep(n))) {
        if (el.value !== "") { kit.setFieldValue(el, ""); return; }   // shows the default; its change event saves null
        value = null;
      } else {
        if (el.value === "" || !Number.isFinite(n)) n = Number(shown(key)) || 0;
        // Kit 1.10: the box takes any value (step="any", no min / max), so its
        // range is on the linked slider or the box's data-sd-min / max / step.
        const { lo, hi, step } = boxRange(el);
        if (lo !== "") n = Math.max(n, Number(lo));
        if (hi !== "") n = Math.min(n, Number(hi));
        if (Number(step) === 1) n = Math.round(n);
        // Out of range or untidy: show the clean value (the slider follows); its change event saves it.
        if (String(n) !== el.value) { kit.setFieldValue(el, n); return; }
        value = n;
      }
    }
    if (key === "closingEcho") syncClosing();
    if (key === "enabled") {
      const defaults = value ? turnOnDefaults() : {};
      await wallDoc.update({ [field]: value, ...defaults }, { render: false });
      return;
    }
    await setDoorFlag(key, value);
  });

  // Destroyed: hide the door image and make it a secret door (players lose the
  // icon); remember the old door type so unticking puts it back. The form's
  // own door type select is updated too, so a later Update Wall agrees.
  $(".slow-door-destroyed-chk")?.addEventListener("change", async ev => {
    const SECRET = CONST.WALL_DOOR_TYPES?.SECRET ?? 2, DOOR = CONST.WALL_DOOR_TYPES?.DOOR ?? 1;
    const destroyed = !!ev.target.checked;
    const current = Number(wallDoc.door);
    const doorType = destroyed ? SECRET : (Number(doorFlags(wallDoc).doorTypeBefore) || DOOR);
    const select = app.element?.querySelector?.('select[name="door"]');
    if (select) select.value = String(doorType);
    await wallDoc.update({
      door: doorType,
      [`flags.${MODULE_ID}.destroyed`]: destroyed,
      ...(destroyed && current !== SECRET ? { [`flags.${MODULE_ID}.doorTypeBefore`]: current } : {})
    }, { render: false });
  });
  // Macros: the whole list is saved whenever any entry changes (drop a macro
  // from the sidebar onto a slot = saved by id; or type a name). Saving the
  // list also retires the pre-1.32 one-macro-per-event flag.
  const list = $(".sd-macro-list");
  const saveMacros = async () => {
    const entries = [...list.querySelectorAll(".sd-macro-entry")].map(el => ({
      macro: el.querySelector(".slow-door-macro")?.dataset.ref ?? "",
      events: [...el.querySelectorAll(".sd-macro-event:checked")].map(b => b.dataset.event)
    }));
    const empty = $(".sd-macro-empty");
    if (empty) empty.hidden = entries.length > 0;
    await wallDoc.update({ [`${FLAGS}macroList`]: entries, [`${FLAGS}macros`]: null }, { render: false });
  };
  const wireEntry = el => {
    for (const box of el.querySelectorAll("input")) box.setAttribute("form", "sd-detached");
    const input = el.querySelector(".slow-door-macro");
    const setRef = ref => { input.dataset.ref = ref ?? ""; };
    input.addEventListener("dragover", ev => ev.preventDefault());
    input.addEventListener("drop", async ev => {
      let data = null;
      try { data = JSON.parse(ev.dataTransfer?.getData("text/plain") ?? ""); } catch { /* not a Foundry drag */ }
      if (data?.type !== "Macro" || !data.uuid) return;
      ev.preventDefault();
      input.value = macroLabel(data.uuid);
      setRef(data.uuid);
      await saveMacros();
    });
    input.addEventListener("change", async () => {
      const typed = input.value.trim();
      // Unchanged label of a dropped macro: keep its id.
      if (typed && typed === macroLabel(input.dataset.ref)) return;
      setRef(typed);
      await saveMacros();
    });
    for (const box of el.querySelectorAll(".sd-macro-event")) box.addEventListener("change", () => saveMacros());
    el.querySelector(".sd-macro-remove")?.addEventListener("click", async () => {
      el.remove();
      refit(app);
      await saveMacros();
    });
  };
  if (list) {
    for (const el of list.querySelectorAll(".sd-macro-entry")) wireEntry(el);
    $(".sd-macro-add")?.addEventListener("click", async () => {
      list.insertAdjacentHTML("beforeend", macroEntryHtml({ macro: "", events: [] }, DOOR_EVENTS, t));
      const el = list.lastElementChild;
      wireEntry(el);
      refit(app);
      el.querySelector(".slow-door-macro")?.focus?.();
      await saveMacros();
    });
  }
  // Reroll: a new seed, saved through the seed field itself.
  for (const button of fieldset.querySelectorAll(".sd-reroll")) {
    button.addEventListener("click", () => {
      const seedInput = fieldOf(button.dataset.sdSeed);
      if (seedInput) kit.setFieldValue(seedInput, 1 + Math.floor(Math.random() * 9999));
    });
  }

  // Right-click: copy / paste one field, or (on the section's title) the
  // whole door's settings, onto this door or every selected door.
  attachDoorMenu(app, wallDoc, fieldset, deps);

  // Collapsing (the section and its sub-groups), the legend's box dimming the body, sliders: the kit.
  ui.finish(app, fieldset, fieldset);
  return fieldset;
}

/* ---------- Right-click menu: copy and paste ---------- */

function attachDoorMenu(app, wallDoc, fieldset, deps) {
  const { MODULE_ID, copyDoorSettings, pasteDoorSettings, copiedDoorSettings = () => null, selectedDoors = () => [] } = deps;
  const m = key => game.i18n.localize(`SLOWDOORS.Menu.${key}`);
  const f = (key, data) => game.i18n.format(`SLOWDOORS.Menu.${key}`, data);
  const shownValue = el => (el.type === "checkbox" ? el.checked : el.value);
  kit.menu.attach(fieldset, {
    enabled: () => !!game.user?.isGM,
    fields: () => [...fieldset.querySelectorAll(`[name^="flags.${MODULE_ID}."]`)],
    fieldItems: el => [
      kit.menu.copyItem(el, shownValue(el), m("CopyValue")),
      kit.menu.pasteItem(el, { some: v => f("PasteValue", { value: v }), none: m("PasteNone") },
        v => (typeof v === "boolean" ? (v ? "✓" : "✗") : String(v === "" ? "-" : v)))
    ],
    sectionItems: () => {
      const copied = copiedDoorSettings?.();
      const selected = selectedDoors();
      return [
        { info: true, label: m("DoorSettings") },
        { label: m("CopyDoor"), icon: "fa-solid fa-copy", disabled: !copyDoorSettings,
          action: () => { copyDoorSettings(wallDoc); globalThis.ui?.notifications?.info?.(f("Copied", { name: copiedDoorSettings?.()?.from ?? "" })); } },
        { label: copied ? f("PasteDoor", { name: copied.from }) : m("PasteDoorNone"), icon: "fa-solid fa-paste", disabled: !copied || !pasteDoorSettings,
          action: async () => { await pasteDoorSettings([wallDoc]); app.render?.(); } },
        { label: f("PasteSelected", { count: selected.length }), icon: "fa-solid fa-clone", disabled: !copied || !selected.length || !pasteDoorSettings,
          action: async () => {
            const n = await pasteDoorSettings(selected);
            globalThis.ui?.notifications?.info?.(f("Pasted", { count: n }));
            if (selected.includes(wallDoc)) app.render?.();
          } }
      ];
    }
  });
}

/* ---------- Name (any wall, pinned at the top) ---------- */

// Any wall can have a Name (1.44): shown in the window title and the Walls
// tab, found by api.findDoor / api.findWall. A Slow Doors door gets an
// automatic one ("Slide door 01") when it has none; clearing the box gives it
// a new automatic one. Other walls: cleared = no name.
function buildNameBlock(app, wallDoc, deps) {
  const { MODULE_ID, doorFlags, autoDoorName = () => "" } = deps;
  const t = key => game.i18n.localize(`SLOWDOORS.WallConfig.${key}`);
  const field = `flags.${MODULE_ID}.name`;
  const f = doorFlags(wallDoc);
  const isSlowDoor = () => {
    const doorType = Number(app.element?.querySelector?.('select[name="door"]')?.value ?? wallDoc.door);
    const enabled = app.element?.querySelector?.(".slow-door-enabled-chk");
    return doorType > 0 && (enabled ? enabled.checked : doorFlags(wallDoc).enabled);
  };
  const placeholderNow = () => (isSlowDoor() ? autoDoorName(wallDoc) : t("NamePlaceholder"));
  const block = document.createElement("div");
  block.className = "sd-section sd-name-block";
  block.dataset.sdKey = "sd:name";
  block.innerHTML = `<div class="sd-grid">${ui.row(t("Name"), t("NameHint"),
    `<input type="text" name="${field}" form="sd-detached" value="${escapeAttr(f.name ?? "")}" placeholder="${escapeAttr(f.enabled && wallDoc.door ? autoDoorName(wallDoc) : t("NamePlaceholder"))}">`)}</div>`;
  const box = block.querySelector("input");
  box.addEventListener("focus", () => { box.placeholder = placeholderNow(); });
  box.addEventListener("change", async () => {
    const typed = box.value.trim();
    const value = typed || (isSlowDoor() ? autoDoorName(wallDoc) || null : null);
    if (box.value !== (value ?? "")) box.value = value ?? "";
    await wallDoc.update({ [field]: value }, { render: false });
  });
  // A Slow Doors door from before names existed gets one when its window opens.
  if (f.enabled && wallDoc.door && !f.name) {
    const auto = autoDoorName(wallDoc);
    if (auto) {
      box.value = auto;
      wallDoc.update({ [field]: auto }, { render: false });
    }
  }
  ui.finish(app, block, block);
  return block;
}

/* ---------- Heights (the wall's, and the doorway's own top and bottom) ---------- */

// Wall Top / Wall Bottom (any wall) and, on doors, Door Top / Door Bottom,
// right under Door Configuration (1.44). All four are the kit's weighted
// sliders (finer near the low end: halfway = a quarter of the range; the box
// takes any value) and they save as you drag (at most one write per
// HEIGHT_WRITE_MS, then one on release), so a looping door follows at once.
// Wall heights are written through Wall Profile's api (compat/wall-profile.js),
// and its own two boxes are hidden and kept out of Update Wall; without it
// the wall rows are dimmed and save nothing. Door Top and Bottom are kept within the
// wall's (Slow Doors reads them that way too: doorBand). Blank = no limit
// (wall: the slider's end) or Auto (door: its value greyed in the box, the
// slider resting there). The saved value is each row's hidden named field.
const WALL_SPAN_SQUARES = 40;      // the sliders reach this far above the floor (200 ft on a 5 ft grid; typed values may go further)
const CURVE_MID_SQUARES = 4;       // at most this far up at halfway (20 ft), so low heights stay easy to set
const HEIGHT_WRITE_MS = 120;       // while dragging, at most one save per this long
const HEIGHT_KEYS = ["wallTop", "wallBottom", "doorTop", "doorBottom"];
// Finer near the low end: halfway is a quarter of the way up the range, or
// CURVE_MID_SQUARES above its bottom when that's lower (long ranges).
const curveFor = (lo, hi, grid) => ({ mid: lo + Math.min((hi - lo) / 4, CURVE_MID_SQUARES * grid) });
// 1.47.0: below the floor too. A range that runs below 0 puts 0 a fifth of the
// way along (the kit's zeroAt), the same weighting above it, gentler below.
const NEGATIVE_SHARE = 0.2;
const scaleFor = (lo, hi, grid) => (lo < 0 && hi > 0
  ? { zeroAt: NEGATIVE_SHARE, curve: { mid: Math.min(hi / 4, CURVE_MID_SQUARES * grid) } }
  : { curve: curveFor(lo, hi, grid) });
// Steps finer near 0 (1.47.0: 0.5 was the smallest step, too coarse for low
// heights): on a 5 ft grid 0.1 under 2 ft, 0.5 under 20 ft, then 1.
const heightSnap = grid => v => {
  const a = Math.abs(v), unit = grid / 5;
  const st = a < 2 * unit ? 0.1 * unit : a < 20 * unit ? 0.5 * unit : unit;
  return Math.round(Math.round(v / st) * st * 1e6) / 1e6;
};

function buildHeightSection(app, wallDoc, deps) {
  const { MODULE_ID, doorFlags, doorBand = null, DOOR_FULL = 99999 } = deps;
  const t = key => game.i18n.localize(`SLOWDOORS.WallConfig.${key}`);
  const units = wallDoc.parent?.grid?.units || canvas.scene?.grid?.units || "";
  const grid = Number(wallDoc.parent?.grid?.distance ?? canvas.scene?.grid?.distance) || 5;
  // Door Top / Bottom at the slider's far end: as tall / as low as the wall (1.44.7).
  const isFull = v => v !== "" && v !== null && v !== undefined && Math.abs(Number(v)) >= DOOR_FULL;
  const step = grid >= 5 ? 0.1 : 0.01;
  const tidy = heightSnap(grid);
  const span = WALL_SPAN_SQUARES * grid;
  const bounds = wallProfile.getWallBounds(wallDoc);
  const f = doorFlags(wallDoc);
  const fin = v => (Number.isFinite(v) ? v : "");
  const fieldName = key => `sd-height-${key}`;
  // First ranges (sync() keeps them up to date).
  const floor0 = Number.isFinite(bounds.bottom) ? bounds.bottom : 0;
  const low0 = Number.isFinite(bounds.bottom) ? bounds.bottom : -span;   // no bottom: the sliders reach below the floor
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
  const row = (labelKey, key, door = false) => ui.row(t(labelKey), t(`${labelKey}Hint`), control(key))
    .replace("<div ", `<div ${door ? "data-sd-door " : ""}data-sd-height-row="${key}" `);
  const fieldset = document.createElement("fieldset");
  fieldset.className = "sd-section sd-height";
  fieldset.dataset.sdKey = "sd:height";
  fieldset.innerHTML = `
    <legend><i class="fas fa-arrows-up-down sd-icon"></i>${t("HeightLegend")}</legend>
    <div class="sd-grid">
      ${row("WallTop", "wallTop")}
      ${row("WallBottom", "wallBottom")}
      ${row("DoorTop", "doorTop", true)}
      ${row("DoorBottom", "doorBottom", true)}
    </div>`;
  for (const el of fieldset.querySelectorAll("input")) el.setAttribute("form", "sd-detached");
  for (const key of ["wallTop", "wallBottom"]) fieldset.querySelector(`[data-sd-height-row="${key}"]`)?.classList.toggle("sd-na", !wallProfile.isActive());
  ui.finish(app, fieldset, fieldset);   // wires the weighted rows
  const field = key => fieldset.querySelector(`[name="${fieldName(key)}"]`);
  const handle = key => kit.weightedOf(field(key));
  const num = key => { const v = field(key)?.value; return v === "" || v === undefined ? null : Number(v); };
  // What the fields say right now (blank wall = no limit).
  const wallNow = () => {
    const b = num("wallBottom"), tp = num("wallTop");
    return { bottom: Number.isFinite(b) ? b : -Infinity, top: Number.isFinite(tp) ? tp : Infinity };
  };
  const bandNow = () => {
    const w = wallNow();
    const over = { wallBottom: w.bottom, wallTop: w.top, doorBottom: num("doorBottom"), doorTop: num("doorTop") };
    if (doorBand) return doorBand(wallDoc, over);
    const floor = Number.isFinite(w.bottom) ? w.bottom : 0;
    const bottom = over.doorBottom ?? floor;
    const autoTop = Math.min(floor + 1.6 * grid, w.top);
    return { wallBottom: w.bottom, wallTop: w.top, bottom, top: over.doorTop ?? autoTop, autoBottom: floor, autoTop };
  };
  // Live ranges, the door's Auto values, and set door values kept within the
  // wall (shown as they apply; saved only when the door row itself changes).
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
        if (p !== null && !busy) h.slider.value = String(p);   // Auto: the slider rests at its value
      } else if (!isFull(el.value) && Number(el.value) !== now && !busy) {
        el.value = String(tidy(now));
        h.refresh();
      }
    }
  };
  // Saving: wall bounds through the adapter, door values as flags.
  const pending = new Set();
  let timer = null, lastWrite = 0;
  const write = async () => {
    if (timer) { clearTimeout(timer); timer = null; }
    lastWrite = performance.now();
    const keys = [...pending]; pending.clear();
    if (!keys.length) return;
    const data = {};
    if (keys.some(k => k.startsWith("wall"))) {
      const w = wallNow();
      Object.assign(data, wallProfile.wallBoundsData(Math.min(w.bottom, w.top), Math.max(w.bottom, w.top)));
    }
    for (const key of keys.filter(k => k.startsWith("door"))) {
      const v = num(key);
      data[`flags.${MODULE_ID}.${key}`] = Number.isFinite(v) ? v : null;
      const old = doorFlags(wallDoc).doorHeight;
      if (old !== null && old !== undefined) data[`flags.${MODULE_ID}.doorHeight`] = null; // the old single height retires
    }
    if (!Object.keys(data).length) return;
    try { await wallDoc.update(data, { render: false }); }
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
    // The kit sets the field with input while dragging and change on release
    // or a typed value. Neither reaches the sheet (it would save the field).
    el?.addEventListener("input", ev => { ev.stopPropagation(); sync(); save(key); });
    el?.addEventListener("change", ev => {
      ev.stopPropagation();
      sync();
      // A typed door value outside the wall: saved as it applies.
      if (key.startsWith("door") && el.value !== "" && !isFull(el.value)) {
        const band = bandNow(), now = key === "doorTop" ? band.top : band.bottom;
        if (Number(el.value) !== now) { el.value = String(tidy(now)); kit.weightedOf(el)?.refresh(); }
      }
      save(key, true);
    });
  }
  // Door rows: on doors only; dimmed while Slow Doors is off for it.
  fieldset._sdSyncDoor = root => {
    const select = root?.querySelector?.('select[name="door"]');
    const isDoor = Number(select?.value ?? wallDoc.door) > 0;
    const enabled = root?.querySelector?.(".slow-door-enabled-chk");
    const on = enabled ? enabled.checked : !!doorFlags(wallDoc).enabled;
    for (const el of fieldset.querySelectorAll("[data-sd-door]")) { el.hidden = !isDoor; el.classList.toggle("sd-na", !on); }
  };
  fieldset._sdSync = sync;
  sync();
  return fieldset;
}

// Wall Profile's own section (its two plain boxes): hidden, and its boxes left
// out of Update Wall, so it never puts back a height the sliders replaced.
function retireWallProfileSection(root, ours) {
  const theirs = wallProfile.configSection(root);
  if (!theirs || theirs === ours || theirs.contains(ours)) return;
  theirs.hidden = true;
  theirs.style.display = "none";
  for (const el of theirs.querySelectorAll("input, select")) el.disabled = true;
}

/* ---------- Pinned at the top ---------- */

// Name, Wall Coordinates and Levels sit at the top and stay there while the
// rest scrolls (1.44; the kit's compact.pinTop since kit 1.4). Foundry's
// fieldsets are found by their fields (coordinates: c / c.0..; levels:
// levels), or by their titles. A fieldset counts only when every field in it
// is one of these (else just the field's own row is pinned).
function findCoreFieldset(root, selectors, titleTest, nameTest) {
  // Prefer a match outside the pinned block: after a redraw the block may
  // still hold the last render's copy (1.47.14).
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

const PIN_TOP = ".sd-pin-top";   // the kit's compact.pinTop block (prefix sd)

// A redraw that keeps the form (a normal document update while the window is
// open, e.g. Wall Profile's Live Wall Points) renders new Wall
// Coordinates, Levels and Name, but the pinned block still holds the last
// render's copies, and pinTop would keep them. Drop every pinned element that
// now has a fresh copy outside the block: the Name block by its class, others
// when each of their named fields also exists outside it.
function pruneStalePin(root) {
  const block = root.querySelector(PIN_TOP);
  if (!block) return;
  const outside = el => !el.closest(PIN_TOP);
  for (const el of [...block.children]) {
    if (el.classList.contains("sd-name-block")) {
      if ([...root.querySelectorAll(".sd-name-block")].some(outside)) el.remove();
      continue;
    }
    const names = [...el.querySelectorAll("[name]")].map(f => f.getAttribute("name")).filter(Boolean);
    if (names.length && names.every(n => [...root.querySelectorAll(`[name="${n.replace(/["\\]/g, "\\$&")}"]`)].some(outside))) el.remove();
  }
}

// [Name, Wall Coordinates, Levels]: what the pinned block holds, in order.
function topElements(root, nameBlock) {
  const doorFieldset = root.querySelector('select[name="door"]')?.closest("fieldset");
  const coords = findCoreFieldset(root, ['[name="c"]', '[name="c.0"]', '[name^="c."]', '[name="x0"]'], /coordinat/i, /^(c(\.\d+)?|[xy][01])$/);
  const levels = findCoreFieldset(root, ['[name="levels"]', '[name^="levels."]', '[name="level"]'], /\blevels?\b/i, /^levels?(\.|$)/);
  return [nameBlock, coords, levels].filter(el => el && el !== doorFieldset && !el.contains(doorFieldset));
}

/* ---------- Long lockout warning ---------- */

// With Lock while moving on, clicks are ignored for the whole animation; past
// this it starts to feel like the door is broken.
const LONG_LOCKOUT_MS = 10000;

function watchLockoutLength(app, root, section, wallDoc) {
  const warning = section.querySelector(".sd-warning");
  const lockout = section.querySelector(".slow-door-lockout-chk");
  const durationInput = () => root.querySelector('[name="animation.duration"]');
  const update = () => {
    const raw = durationInput()?.value;
    const ms = Number(raw !== undefined && raw !== "" ? raw : wallDoc.animation?.duration) || 0;
    const show = !!lockout?.checked && ms > LONG_LOCKOUT_MS;
    if (show) {
      const seconds = Math.round(ms / 100) / 10;
      warning.innerHTML = `<i class="fa-solid fa-triangle-exclamation"></i>${escapeAttr(
        game.i18n.format("SLOWDOORS.WallConfig.LongLockout", { seconds }))}`;
    }
    if (warning.hidden === show) { warning.hidden = !show; refit(app); }
  };
  lockout?.addEventListener("change", update);
  // The duration field may be redrawn by Foundry; listen on the window instead,
  // replacing the previous render's listeners rather than stacking them.
  root._sdLockoutWatch?.abort();
  const watch = root._sdLockoutWatch = new AbortController();
  const onDuration = ev => { if (ev.target?.name === "animation.duration") update(); };
  root.addEventListener("input", onDuration, { signal: watch.signal });
  root.addEventListener("change", onDuration, { signal: watch.signal });
  update();
}

/* ---------- What applies to this door ---------- */

// Dim (never hide) the rows and groups that don't apply to the door's
// current Animation Type, following the form as it changes. Bar randomness
// only matters with bars (not slats); Animation Strength not on every type.
// Walk-through Echo's default (its placeholder) follows the type too.
function watchRelevance(root, section, wallDoc, MODULE_ID) {
  const field = key => section.querySelector(`[name="flags.${MODULE_ID}.${key}"]`);
  const BARS = `flags.${MODULE_ID}.bars`;
  const typeOf = () => root.querySelector('[name="animation.type"]')?.value ?? wallDoc.animation?.type ?? "";
  const barsOf = () => Number(field("bars")?.value) || 0;
  const update = () => {
    const type = typeOf();
    // Dimming by the Animation Type is the kit's (followSelect, called just
    // before this, so this listener has the last word): only what else a row
    // needs is ours ("light": Penumbra reading door heights).
    if (!section._sdDoorLight) for (const el of section.querySelectorAll('[data-sd-needs="light"]')) el.classList.add("sd-na");
    // Bar randomness only matters with 2+ bars (louvres turn bars into slats).
    const noBars = barsOf() < 2 || type === "louvres";
    for (const key of ["barRandomness", "barSeed"]) field(key)?.closest(".sd-row")?.classList.toggle("sd-na", noBars);
    // Walk-through Echo left blank: show this type's default.
    const echo = field("echo");
    if (echo) {
      echo.placeholder = String(defaultEcho(type));
      if (echo.value === "") { const s = echo.closest(".sd-slide")?.querySelector(".sd-slider"); if (s) s.value = echo.placeholder; }
    }
    // Foundry's Animation Strength: these types don't use it.
    const strength = root.querySelector('[name="animation.strength"]')?.closest(".form-group");
    strength?.classList.toggle("sd-na", NO_STRENGTH_TYPES.includes(type));
  };
  root._sdRelevanceWatch?.abort();
  const watch = root._sdRelevanceWatch = new AbortController();
  const onChange = ev => { const n = ev.target?.name; if (n === "animation.type" || n === BARS) update(); };
  root.addEventListener("change", onChange, { signal: watch.signal });
  root.addEventListener("input", onChange, { signal: watch.signal });
  update();
}

/* ---------- Live wall changes ---------- */

// Every change to a field in the wall window saves straight away (like the
// Slow Doors controls), so Double Door, Flip Door Texture, Door State and
// the rest take effect without Update Wall. render: false, so the window
// isn't rebuilt (other modules' sections don't stack up); Foundry's own
// show/hide of dependent fields still runs from the form itself.
function liveFieldValue(el) {
  if (el.type === "checkbox") return el.checked;
  if (el.type === "number" || el.type === "range") return el.value === "" ? null : Number(el.value);
  return el.value;
}

function watchLiveChanges(app, root) {
  root._sdLiveWatch?.abort();
  const watch = root._sdLiveWatch = new AbortController();
  root.addEventListener("change", async ev => {
    const el = ev.target;
    if (!el?.name || el.disabled || el.readOnly || el.closest?.(".sd-section")) return;
    const doc = app.document;
    if (!doc?.isOwner) return;
    try {
      await doc.update({ [el.name]: liveFieldValue(el) }, { render: false });
    } catch (err) {
      console.warn(`slow-doors | live update of ${el.name} failed (Update Wall will still save it):`, err);
    }
  }, { signal: watch.signal });
}

/* ---------- Section order ---------- */

// Runs after every render hook, so sections other modules inject are in place.
//   [pinned: Name, Wall Coordinates, Levels], ..., Door Configuration,
//   Heights, Door Animation, Slow Doors, (the rest)
// Heights (ours, 1.44) right under Door Configuration, Door Animation
// under that (Foundry draws it further down), Slow Doors under that.
function doorSections(root, section) {
  const doorFieldset = root.querySelector('select[name="door"]')?.closest("fieldset");
  const anim = root.querySelector('[name^="animation."]')?.closest("fieldset");
  const animationFieldset = anim && anim !== section && anim !== doorFieldset && !anim.contains(doorFieldset) && !doorFieldset?.contains(anim) ? anim : null;
  return { doorFieldset, animationFieldset };
}

// Heights under Door Configuration, Door Animation under that, Slow
// Doors under that. Only moves what is out of place, so calling it again
// changes nothing.
function placeDoorSections(root, section) {
  const { doorFieldset, animationFieldset } = doorSections(root, section);
  if (!doorFieldset) return;
  // Ours, or (no GM controls) Wall Profile's own section.
  const own = root.querySelector("fieldset.sd-height");
  const theirs = own ? null : wallProfile.configSection(root);
  const height = own ?? (theirs && theirs !== doorFieldset && !theirs.contains(doorFieldset) && !doorFieldset.contains(theirs) ? theirs : null);
  let after = doorFieldset;
  for (const el of [height, animationFieldset, section?.isConnected ? section : null]) {
    if (!el) continue;
    if (after.nextElementSibling !== el) after.after(el);
    after = el;
  }
}

function arrangeSections(root, section) {
  placeDoorSections(root, section);
}

// Foundry shows and hides Door Animation (Animation Type = None) by redrawing
// that part of the window, which can put it back further down, or below us.
// Watch the form and put things back whenever that happens.
function keepSectionPlaced(root, section) {
  const form = section?.parentElement;
  if (!form || section._sdObserver) return;
  const observer = new MutationObserver(() => {
    if (!section.isConnected) return observer.disconnect();
    placeDoorSections(root, section); // idempotent: only moves when out of place, so it settles
  });
  observer.observe(form, { childList: true });
  section._sdObserver = observer;
}

/* ---------- Loop (preview while building a door's look) ---------- */

// A Loop switch beside Update Wall: opens the door, waits for its animation
// and half a second, closes it, waits again, and so on until unticked or the
// window closes; then the door goes back to the state it started in. It
// really opens and closes the door (everyone sees it, sounds and all), so
// changes made meanwhile show on the next swing. GM only; not for locked doors.
const LOOP_PAUSE_MS = 500;
const LOOP_REBUILD_MS = 400; // after a change to the door's animation, before the next loop step

function stopLoop(app) {
  const loop = app?._sdLoop;
  if (!loop) return;
  loop.on = false;
  loop.abort.abort();
}

async function runLoop(app, box) {
  const doc = app.document;
  const { OPEN, CLOSED, LOCKED } = CONST.WALL_DOOR_STATES;
  if (doc.ds === LOCKED) {
    ui.notifications?.warn(game.i18n.localize("SLOWDOORS.WallConfig.LoopLocked"));
    box.checked = false;
    return;
  }
  stopLoop(app);
  const loop = app._sdLoop = { on: true, abort: new AbortController() };
  const original = doc.ds;
  const exists = () => !!doc.parent?.walls?.has?.(doc.id);
  const wait = ms => new Promise(resolve => {
    const t = setTimeout(resolve, ms);
    loop.abort.signal.addEventListener("abort", () => { clearTimeout(t); resolve(); }, { once: true });
  });
  let next = doc.ds === OPEN ? CLOSED : OPEN;
  // Changing the door's animation (type, texture, double...) rebuilds its
  // picture; a loop step that opens or closes it meanwhile starts Foundry's
  // own door animation on a picture that's gone (TypeError in Foundry). So
  // each step waits until the last such change has settled and the door's
  // picture is back (at most 2 s, for doors that have none).
  const root = app.element;
  const onAnimChange = ev => { if (ev.target?.name?.startsWith?.("animation.")) app._sdRebuildAt = performance.now(); };
  root?.addEventListener?.("change", onAnimChange, { signal: loop.abort.signal });
  const meshesReady = () => {
    const m = doc.object?.doorMeshes;
    if (!m) return true; // no picture to wait for
    const list = m ? [...(m.values?.() ?? m)] : [];
    return list.every(x => x && !x.destroyed);
  };
  const settled = async () => {
    for (let i = 0; i < 20 && loop.on; i++) {
      const recent = performance.now() - (app._sdRebuildAt ?? -Infinity) < LOOP_REBUILD_MS;
      if (!recent && meshesReady()) return;
      await wait(100);
    }
  };
  try {
    while (loop.on && exists() && doc.ds !== LOCKED) {
      await settled();
      if (!loop.on || !exists()) break;
      await doc.update({ ds: next }, { render: false, slowDoorsLoop: true });
      const ms = Number(doc.animation?.duration) || 1500;
      await wait(ms + LOOP_PAUSE_MS);
      next = next === OPEN ? CLOSED : OPEN;
    }
  } catch (err) {
    console.warn("slow-doors | loop stopped:", err);
  } finally {
    if (app._sdLoop === loop) app._sdLoop = null;
    if (box.isConnected) box.checked = false;
    if (exists() && doc.ds !== original && doc.ds !== LOCKED) {
      try { await doc.update({ ds: original }, { render: false, slowDoorsLoop: true }); } catch { /* window or scene gone */ }
    }
  }
}

function addLoopSwitch(app, root) {
  if (!game.user.isGM) return;
  const sw = kit.footerSwitch(root, { key: "loop", label: game.i18n.localize("SLOWDOORS.WallConfig.Loop"),
    hint: game.i18n.localize("SLOWDOORS.WallConfig.LoopHint"), checked: !!app._sdLoop?.on,
    onChange: on => (on ? runLoop(app, sw.box) : stopLoop(app)) });
  if (!sw) return;
  // Only on doors; follow the door type live.
  const select = root.querySelector('select[name="door"]');
  const NONE = CONST.WALL_DOOR_TYPES?.NONE ?? 0;
  const sync = () => {
    const isDoor = Number(select?.value ?? app.document.door) !== NONE;
    sw.label.hidden = !isDoor;
    if (!isDoor && sw.box.checked) { sw.box.checked = false; stopLoop(app); }
  };
  if (select && !select._sdLoopSync) { select._sdLoopSync = true; select.addEventListener("change", sync); }
  sync();
}


/* ---------- Scroll position ---------- */

// Foundry re-renders the window whenever its wall changes (clicking the door
// icon on the canvas, proximity, Loop...): the kit's keepScroll (1.5, one
// keeper per window, shared with Wall Murals) keeps it where the user left it.
const WALL_WINDOW_WIDTH = 560;   // the compact wall window's width (Foundry's light window is about this wide)

/* ---------- Door names on screen ---------- */

// The wall window's title shows the door's Name where Foundry shows its id
// ("Wall Configuration: Slide door 01").
function showNameInTitle(app, root, displayName) {
  const name = displayName?.(app.document);
  const el = root.querySelector?.(".window-header .window-title");
  if (!el) return;
  const base = (typeof app.title === "string" && app.title) || el.dataset.sdBaseTitle || el.textContent;
  el.dataset.sdBaseTitle = base;
  const id = app.document?.id;
  const text = !name ? base : (id && base.includes(id) ? base.replace(id, name) : `${base}: ${name}`);
  if (el.textContent !== text) el.textContent = text;
}

// Walls tab, as a fallback to the label wrapper: wherever an entry shows its
// wall's id, show the door's Name instead.
function namesInWallTab(root, displayName) {
  const walls = globalThis.canvas?.scene?.walls;
  if (!root?.querySelectorAll || !walls) return;
  for (const entry of root.querySelectorAll("[data-entry-id], [data-document-id]")) {
    const id = entry.dataset.entryId ?? entry.dataset.documentId;
    const name = displayName?.(walls.get?.(id));
    if (!name) continue;
    const walker = document.createTreeWalker(entry, 4 /* NodeFilter.SHOW_TEXT */);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (node.nodeValue.includes(id)) node.nodeValue = node.nodeValue.replace(id, name);
    }
    if (entry.title?.includes?.(id)) entry.title = entry.title.replace(id, name);
  }
}

// After a rename, redraw any open Walls tab so it shows the new name.
function refreshWallTabs() {
  for (const app of foundry.applications?.instances?.values?.() ?? []) {
    if (app?.constructor?.name === "WallTab" && app.rendered) app.render();
  }
}

/* ---------- Hook ---------- */

export function installWallConfigUI(deps) {
  const { MODULE_ID, isGloballyDisabled } = deps;

  Hooks.once("init", () => {
    kit.installStyles();
    game.settings.register(MODULE_ID, "liveWallConfig", {
      name: "SLOWDOORS.Settings.LiveWallConfig.Name",
      hint: "SLOWDOORS.Settings.LiveWallConfig.Hint",
      scope: "client",
      config: true,
      type: Boolean,
      default: true
    });
    game.settings.register(MODULE_ID, "compactWallConfig", {
      name: "SLOWDOORS.Settings.CompactWallConfig.Name",
      hint: "SLOWDOORS.Settings.CompactWallConfig.Hint",
      scope: "client",
      config: true,
      type: Boolean,
      default: true
    });
  });

  Hooks.on("closeWallConfig", app => stopLoop(app));
  Hooks.on("renderWallTab", (app, html) => namesInWallTab(html instanceof HTMLElement ? html : html?.[0] ?? app.element, deps.doorDisplayName));

  // A door opened or closed while its window is open (proximity, the loop, a
  // click on the canvas): the window's Door State follows, so Update Wall
  // doesn't put the old state back.
  // Its Slow Doors name follows too (a type change renames an automatic name).
  Hooks.on("updateWall", (doc, change) => {
    const newName = change.flags?.[MODULE_ID]?.name;
    const newTexture = change.animation?.texture;
    if (newName !== undefined || change.flags?.[MODULE_ID]?.enabled !== undefined) refreshWallTabs();
    if (change.ds === undefined && newName === undefined && newTexture === undefined) return;
    for (const app of foundry.applications?.instances?.values?.() ?? []) {
      if (app.document !== doc) continue;
      const el = app.element?.querySelector?.('[name="ds"]');
      if (change.ds !== undefined && el && String(el.value) !== String(doc.ds)) el.value = String(doc.ds);
      const box = app.element?.querySelector?.(`[name="flags.${MODULE_ID}.name"]`);
      if (newName !== undefined && box && document.activeElement !== box) box.value = newName ?? "";
      if (newName !== undefined && app.element) showNameInTitle(app, app.element, deps.doorDisplayName);
      const picker = app.element?.querySelector?.('[name="animation.texture"]');
      if (newTexture !== undefined && picker && (picker.value ?? picker.getAttribute?.("value")) !== newTexture) {
        picker.value = newTexture;
        picker.querySelector?.("input")?.setAttribute?.("value", newTexture);
        const inner = picker.querySelector?.("input");
        if (inner) inner.value = newTexture;
      }
    }
  });

  // Game Settings: Slow Doors' rows as compact lines (kit 1.6).
  Hooks.on("renderSettingsConfig", (app, element) => {
    const root = element instanceof HTMLElement ? element : element?.[0] ?? app?.element;
    if (root) kit.settings.compact(root, { module: MODULE_ID });
  });

  Hooks.on("renderWallConfig", (app, html) => {
    const root = html instanceof HTMLElement ? html : html?.[0] ?? html?.element;
    if (!root) return;
    injectCSS();
    showNameInTitle(app, root, deps.doorDisplayName);

    // Slow Doors section — GM only, since its controls write flags.
    let section = null, nameBlock = null, heightSection = null;
    if (game.user.isGM && !isGloballyDisabled()) {
      const select = root.querySelector('select[name="door"]');
      const doorGroup = select?.closest(".form-group");
      if (doorGroup) {
        root.querySelectorAll(".slow-doors-config-fieldset, .sd-name-block, fieldset.sd-height").forEach(el => el.remove());
        // Name (any wall) and Heights (any wall; door top and bottom on doors).
        nameBlock = buildNameBlock(app, app.document, deps);
        heightSection = buildHeightSection(app, app.document, deps);
        const doorFs = select.closest("fieldset");
        (doorFs ?? doorGroup).insertAdjacentElement(doorFs ? "afterend" : "beforebegin", heightSection);
        (doorFs ?? doorGroup).insertAdjacentElement("beforebegin", nameBlock);
        section = buildSection(app, app.document, deps);
        // Its own section, right after Door Configuration (or, if the door
        // fields aren't in a fieldset, just before the door type row).
        const doorFieldset = select.closest("fieldset");
        if (doorFieldset) doorFieldset.insertAdjacentElement("afterend", section);
        else doorGroup.insertAdjacentElement("beforebegin", section);
        // Only meaningful on doors; follow the door type live.
        const NONE = CONST.WALL_DOOR_TYPES?.NONE ?? 0;
        const sync = () => { section.hidden = Number(select.value) === NONE; heightSection._sdSyncDoor(root); refit(app); };
        select.addEventListener("change", sync);
        select.addEventListener("change", () => section._sdDoorTypeChanged?.(root));
        section.hidden = Number(select.value) === NONE;
        section.querySelector(".slow-door-enabled-chk")?.addEventListener("change", () => heightSection._sdSyncDoor(root));
        heightSection._sdSyncDoor(root);
      }
    }

    if (game.settings.get(MODULE_ID, "liveWallConfig")) watchLiveChanges(app, root);
    if (!isGloballyDisabled()) addLoopSwitch(app, root);

    // Whole dialog: after every other render hook (ours and anyone else's) but
    // before the browser paints, so the dialog never flashes at full size.
    const compact = game.settings.get(MODULE_ID, "compactWallConfig");
    queueMicrotask(() => {
      pruneStalePin(root);
      kit.compact.removeDuplicateSections(root);
      if (heightSection) retireWallProfileSection(root, heightSection);
      arrangeSections(root, section);
      // Name first in the form (pinned with Coordinates and Levels in the compact layout).
      if (nameBlock && !compact) {
        kit.compact.pinTop(root, []);
        const host = nameBlock.parentElement;
        if (host && host.firstElementChild !== nameBlock) host.prepend(nameBlock);
      }
      keepSectionPlaced(root, section);
      if (section) {
        watchLockoutLength(app, root, section, app.document);
        kit.followSelect(root, section, '[name="animation.type"]');
        watchRelevance(root, section, app.document, MODULE_ID);
      }
      root.classList.toggle("sd-compact", !!compact);
      if (compact) {
        const content = root.querySelector(".window-content") ?? root;
        kit.compact.hintsToTooltips(content);
        kit.compact.makeDialogCollapsibles(app, content);
        kit.compact.pinFooter(root);   // Loop and Update Wall always in view
        // Wider, like Foundry's light window, so sliders get room (1.47.0).
        // Once per window: a width the user drags to stays theirs.
        if (!app._sdWidened) {
          app._sdWidened = true;
          const w = Number(app.position?.width);
          if (!(w >= WALL_WINDOW_WIDTH)) { try { app.setPosition({ width: WALL_WINDOW_WIDTH }); } catch { /* closing */ } }
        }
        kit.compact.pinTop(root, nameBlock ? topElements(root, nameBlock) : []);   // Name, Wall Coordinates, Levels stay at the top
      }
      refit(app);
      kit.keepScroll(app, root);
    });
  });
}

/** For tests. */
export const _test = { buildSection, watchRelevance, watchLockoutLength, buildHeightSection, buildNameBlock, topElements, pruneStalePin };
