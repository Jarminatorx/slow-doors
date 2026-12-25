import { readFlag, writeFlags } from "../../host/flags.js";
import { MODULE_ID } from "../../host/settings.js";
import { autoDoorName } from "../../doors/door-names.js";
import { kit } from "../panel.js";
import { showsDoor, showsSections, showsSlowDoorsOn } from "./door-facts.js";
import { DOOR, FIELDS, nameSchema, TYPE } from "./schema.js";
import { text } from "./text.js";

const { ui } = kit;

// Any wall can have a name. A Slow Doors door always has one: a cleared box gives it a new automatic name.
export const nameBlock = {
  ref: { module: MODULE_ID, id: "name" },
  window: "wall",
  place: "head",
  schema: nameSchema,
  when: showsSections,
  mount(target, { app, document: doc, session }) {
    const isSlowDoor = () => showsDoor(session) && showsSlowDoorsOn(session);
    const placeholderNow = () => (isSlowDoor() ? autoDoorName(doc) : text("NamePlaceholder"));
    const block = document.createElement("div");
    block.className = "sd-section sd-name-block";
    block.dataset.sdKey = "sd:name";
    block.innerHTML = ui.grid(ui.row(text("Name"), text("NameHint"), ui.text(FIELDS.name, session.get(FIELDS.name), { placeholder: placeholderNow() })));
    target.append(block);
    const box = block.querySelector("input");
    box.addEventListener("focus", () => { box.placeholder = placeholderNow(); });
    box.addEventListener("change", () => { box.value = box.value.trim() || (isSlowDoor() ? autoDoorName(doc) : ""); });
    const auto = isSlowDoor() && !readFlag(doc, "name") ? autoDoorName(doc) : "";
    if (auto) {
      box.value = auto;
      session.act(() => writeFlags(doc, { name: auto }, { render: false }), [FIELDS.name]);
    }
    ui.finish(app, block);
    return { destroy: session.subscribe(() => { box.placeholder = placeholderNow(); }, [DOOR, TYPE, FIELDS.enabled]) };
  }
};
