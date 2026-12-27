import { FLAG_SCHEMA } from "../../core/flag-schema.js";
import { keysWhere } from "../../types/registry.js";
import { fieldOfFlag } from "../../host/flags.js";
import { kit } from "../panel.js";
import { text } from "./text.js";

const { escapeAttr, escapeHtml, helpIcon, ui } = kit;

export const typesWith = test => keysWhere(test).join(",");

const typeNames = types => types.split(",").map(key => {
  const label = CONFIG.Wall?.animationTypes?.[key]?.label;
  return label ? game.i18n.localize(label) : key;
}).join(", ");

// `types`: the Animation Types the row matters for. It is hidden on other doors.
export function row(labelKey, control, { hint = `${labelKey}Hint`, types = "" } = {}) {
  return ui.row(text(labelKey), text(hint), control, { types });
}

// `named: false` hides by type without listing the types in the title line.
export function group(key, titleKey, rows, { types = "", hint = "", named = true } = {}) {
  return ui.sub(key, text(titleKey), rows, { hint: hint ? text(hint) : "", note: types && named ? typeNames(types) : "", types });
}

export function toggle(cls, checked, labelKey, flag = null) {
  return `
      <label class="sd-check">
        <input type="checkbox" class="${cls}"${flag ? ` name="${fieldOfFlag(flag)}"` : ""} ${checked ? "checked" : ""}>${escapeHtml(text(labelKey))}${helpIcon(text(`${labelKey}Hint`))}
      </label>`;
}

/** The controls that show a door's flags `f`, each in a field named after its flag. */
export function controlsFor(f) {
  const slider = (key, step, unit = "", opts = {}) => {
    const { min, max } = FLAG_SCHEMA[key];
    return ui.range(fieldOfFlag(key), f[key] ?? "", { min, max, step, unit, ...opts });
  };
  // The kit's scale: the row shows 0-100 % and its named field keeps 0-1.
  const percent = (key, opts = {}) => {
    const { min, max } = FLAG_SCHEMA[key];
    return ui.range(fieldOfFlag(key), f[key] ?? "", { min: Math.round(min * 100), max: Math.round(max * 100), step: 5, unit: "%", scale: 100, ...opts });
  };
  const percentOrDefault = key => percent(key, { placeholder: Math.round(FLAG_SCHEMA[key].default * 100) });
  const checkbox = (key, checked = f[key]) => ui.checkbox(fieldOfFlag(key), checked);
  const select = (key, options) => ui.select(fieldOfFlag(key), f[key], options.map(([value, labelKey]) => [value, text(labelKey)]));
  const seed = key => ui.number(fieldOfFlag(key), f[key], { min: FLAG_SCHEMA[key].min, step: 1,
    after: ui.button("", { icon: "fas fa-dice", hint: text("BarReroll"), cls: "sd-reroll", attrs: { "data-sd-seed": key } }) });
  // `kind` is "bar" or "fragment": each has a random layout of its own.
  const randomRows = kind => {
    const word = kind === "bar" ? "Bar" : "Fragment";
    // Slats are always even.
    const types = kind === "bar" ? typesWith(type => type.barsGroup && !type.slats) : "";
    return row("BarRandomness", slider(`${kind}Randomness`, 0.05), { hint: `${word}RandomnessHint`, types })
      + row("BarSeed", seed(`${kind}Seed`), { hint: `${word}SeedHint`, types });
  };
  return { slider, percent, percentOrDefault, checkbox, select, randomRows };
}
