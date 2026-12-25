import { doorFlags, fieldOfFlag, writeFlags } from "../../host/flags.js";
import { autoDoorName } from "../../doors/door-names.js";
import { kit } from "../panel.js";
import { showsDoor, showsSlowDoorsOn } from "./form-fields.js";
import { text } from "./text.js";

const { ui } = kit;

// Any wall can have a name. A Slow Doors door always has one: a cleared box gives it a new automatic name.
export function buildNameBlock(app, wallDoc) {
  const f = doorFlags(wallDoc);
  const isSlowDoor = () => showsDoor(app.element, wallDoc) && showsSlowDoorsOn(app.element, wallDoc);
  const placeholderNow = () => (isSlowDoor() ? autoDoorName(wallDoc) : text("NamePlaceholder"));
  const block = document.createElement("div");
  block.className = "sd-section sd-name-block";
  block.dataset.sdKey = "sd:name";
  block.innerHTML = ui.grid(ui.row(text("Name"), text("NameHint"), ui.text(fieldOfFlag("name"), f.name,
    { placeholder: f.enabled && wallDoc.door ? autoDoorName(wallDoc) : text("NamePlaceholder"), attrs: { form: "sd-detached" } })));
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
  ui.finish(app, block);
  return block;
}
