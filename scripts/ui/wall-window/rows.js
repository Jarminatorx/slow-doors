import { FLAG_SCHEMA } from "../../core/flag-schema.js";
import { keysWhere } from "../../types/registry.js";
import { fieldOfFlag } from "../../host/flags.js";
import { kit } from "../panel.js";
import { text } from "./text.js";

const { escapeAttr, helpIcon, ui } = kit;

export const typesWith = test => keysWhere(test).join(",");

const typeNames = types => types.split(",").map(key => {
  const label = CONFIG.Wall?.animationTypes?.[key]?.label;
  return label ? game.i18n.localize(label) : key;
}).join(", ");

// `types`: the Animation Types the row matters for. The kit dims it on other doors.
export function row(labelKey, control, { hint = `${labelKey}Hint`, types = "" } = {}) {
  const html = ui.row(text(labelKey), text(hint), control);
  return types ? html.replace("<div ", `<div data-sd-types="${types}" `) : html;
}

// `named: false` dims by type without listing the types in the title line.
export function group(key, titleKey, rows, { types = "", hint = "", named = true } = {}) {
  return ui.sub(key, text(titleKey), rows, { hint: hint ? text(hint) : "", note: types && named ? typeNames(types) : "", types });
}

export function toggle(cls, checked, labelKey, flag = null) {
  return `
      <label class="sd-check">
        <input type="checkbox" class="${cls}"${flag ? ` name="${fieldOfFlag(flag)}"` : ""} ${checked ? "checked" : ""}>${text(labelKey)}${helpIcon(text(`${labelKey}Hint`))}
      </label>`;
}

/** The controls that show a door's flags `f`, each in a field named after its flag. */
export function controlsFor(f) {
  const slider = (key, step, unit = "", opts = {}) => {
    const { min, max } = FLAG_SCHEMA[key];
    return ui.range(fieldOfFlag(key), f[key] ?? "", min, max, step, unit, opts);
  };
  // The kit's scale: the row shows 0-100 % and its named field keeps 0-1.
  const percent = (key, opts = {}) => {
    const { min, max } = FLAG_SCHEMA[key];
    return ui.range(fieldOfFlag(key), f[key] ?? "", Math.round(min * 100), Math.round(max * 100), 5, "%", { scale: 100, ...opts });
  };
  const percentOrDefault = key => percent(key, { placeholder: Math.round(FLAG_SCHEMA[key].default * 100) });
  const checkbox = (key, checked = f[key]) => `<input type="checkbox" name="${fieldOfFlag(key)}" ${checked ? "checked" : ""}>`;
  const select = (key, options) => ui.select(fieldOfFlag(key), f[key], options.map(([value, labelKey]) => [value, text(labelKey)]));
  const seed = key => `
          <div class="sd-field">
            <input type="number" name="${fieldOfFlag(key)}" step="any" data-sd-min="${FLAG_SCHEMA[key].min}" data-sd-step="1" value="${escapeAttr(f[key])}">
            <button type="button" class="sd-reroll" data-sd-seed="${key}" data-tooltip="${escapeAttr(text("BarReroll"))}" aria-label="${escapeAttr(text("BarReroll"))}"><i class="fas fa-dice"></i></button>
          </div>`;
  // `kind` is "bar" or "fragment": each has a random layout of its own.
  const randomRows = kind => {
    const word = kind === "bar" ? "Bar" : "Fragment";
    return row("BarRandomness", slider(`${kind}Randomness`, 0.05), { hint: `${word}RandomnessHint` })
      + row("BarSeed", seed(`${kind}Seed`), { hint: `${word}SeedHint` });
  };
  return { slider, percent, percentOrDefault, checkbox, select, randomRows };
}
