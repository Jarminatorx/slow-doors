import { fieldOfFlag } from "../../host/flags.js";
import { copiedDoorSettings, copyDoorSettings, pasteDoorSettings, selectedDoors } from "../../doors/copied-door.js";
import { kit } from "../panel.js";

// Copy and paste of one field, or from the section's title of the whole door, onto this door or every selected one.
export function attachDoorMenu({ app, document: wallDoc, session }, fieldset) {
  const m = key => game.i18n.localize(`SLOWDOORS.Menu.${key}`);
  const f = (key, data) => game.i18n.format(`SLOWDOORS.Menu.${key}`, data);
  const shownValue = el => (el.type === "checkbox" ? el.checked : el.value);
  kit.menu.attach(fieldset, {
    enabled: () => !!game.user?.isGM,
    fields: () => [...fieldset.querySelectorAll(`[name^="${fieldOfFlag("")}"]`)],
    fieldItems: el => [
      kit.menu.copyItem(el, shownValue(el), m("CopyValue")),
      kit.menu.pasteItem(el, { some: v => f("PasteValue", { value: v }), none: m("PasteNone") },
        v => (typeof v === "boolean" ? (v ? "✓" : "✗") : String(v === "" ? "-" : v)))
    ],
    sectionItems: () => {
      const copied = copiedDoorSettings();
      const selected = selectedDoors();
      return [
        { info: true, label: m("DoorSettings") },
        { label: m("CopyDoor"), icon: "fa-solid fa-copy",
          action: () => { copyDoorSettings(wallDoc); ui.notifications.info(f("Copied", { name: copiedDoorSettings()?.from ?? "" })); } },
        { label: copied ? f("PasteDoor", { name: copied.from }) : m("PasteDoorNone"), icon: "fa-solid fa-paste", disabled: !copied,
          action: async () => { await session.act(() => pasteDoorSettings([wallDoc])); app.render?.(); } },
        { label: f("PasteSelected", { count: selected.length }), icon: "fa-solid fa-clone", disabled: !copied || !selected.length,
          action: async () => {
            let count = 0;
            await session.act(async () => { count = await pasteDoorSettings(selected); });
            ui.notifications.info(f("Pasted", { count }));
            if (selected.includes(wallDoc)) app.render?.();
          } }
      ];
    }
  });
}
