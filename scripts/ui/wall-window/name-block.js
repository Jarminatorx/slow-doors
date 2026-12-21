import { autoDoorName } from "../../host/door-names.js";
import { doorFlags, fieldOfFlag, writeFlags } from "../../host/flags.js";
import { kit } from "../panel.js";
import { doorSelect, enabledTick } from "./form-fields.js";
import { text } from "./text.js";

const { escapeAttr, ui } = kit;

// Any wall can have a name. A Slow Doors door always has one: a cleared box gives it a new automatic name.
export function buildNameBlock(app, wallDoc) {
  const f = doorFlags(wallDoc);
  const isSlowDoor = () => {
    const doorType = Number(doorSelect(app.element)?.value ?? wallDoc.door);
    const enabled = enabledTick(app.element);
    return doorType > 0 && (enabled ? enabled.checked : doorFlags(wallDoc).enabled);
  };
  const placeholderNow = () => (isSlowDoor() ? autoDoorName(wallDoc) : text("NamePlaceholder"));
  const block = document.createElement("div");
  block.className = "sd-section sd-name-block";
  block.dataset.sdKey = "sd:name";
  block.innerHTML = `<div class="sd-grid">${ui.row(text("Name"), text("NameHint"),
    `<input type="text" name="${fieldOfFlag("name")}" form="sd-detached" value="${escapeAttr(f.name ?? "")}" placeholder="${escapeAttr(f.enabled && wallDoc.door ? autoDoorName(wallDoc) : text("NamePlaceholder"))}">`)}</div>`;
  const box = block.querySelector("input");
  box.addEventListener("focus", () => { box.placeholder = placeholderNow(); });
  box.addEventListener("change", async () => {
    const typed = box.value.trim();
    const value = typed || (isSlowDoor() ? autoDoorName(wallDoc) || null : null);
    if (box.value !== (value ?? "")) box.value = value ?? "";
    await writeFlags(wallDoc, { name: value }, { render: false });
  });
  if (f.enabled && wallDoc.door && !f.name) {
    const auto = autoDoorName(wallDoc);
    if (auto) {
      box.value = auto;
      writeFlags(wallDoc, { name: auto }, { render: false });
    }
  }
  ui.finish(app, block, block);
  return block;
}
