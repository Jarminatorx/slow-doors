import { MODULE_ID } from "../../host/settings.js";
import { controllerOf } from "./controller.js";

function liveFieldValue(el) {
  if (el.type === "checkbox") return el.checked;
  if (el.type === "number" || el.type === "range") return el.value === "" ? null : Number(el.value);
  return el.value;
}

// Without a render, because each one stacks another copy of the sections other modules inject.
export function watchLiveChanges(app, root) {
  const signal = controllerOf(app).watch("live");
  root.addEventListener("change", async ev => {
    const el = ev.target;
    if (!el?.name || el.disabled || el.readOnly || el.closest?.(".sd-section")) return;
    const doc = app.document;
    if (!doc?.isOwner) return;
    try {
      await doc.update({ [el.name]: liveFieldValue(el) }, { render: false });
    } catch (err) {
      console.warn(`${MODULE_ID} | live update of ${el.name} failed (Update Wall will still save it):`, err);
    }
  }, { signal });
}
