import { DOOR_EVENTS } from "../../core/flag-schema.js";
import { readDoorFlags } from "../../host/flags.js";
import { kit } from "../panel.js";
import { FIELDS } from "./schema.js";
import { text } from "./text.js";

const { escapeAttr } = kit;

// A dropped macro is saved by its id and shown by its name; a typed name is saved as typed.
function macroLabel(ref) {
  if (!ref) return "";
  try {
    const doc = ref.includes(".") ? fromUuidSync(ref) : null;
    if (doc?.name) return doc.name;
  } catch { /* not resolvable here */ }
  return ref;
}

function macroEntryHtml(entry) {
  const ticks = DOOR_EVENTS.map(ev => `
      <label class="sd-check" data-tooltip="${escapeAttr(text(`Event.${ev}Hint`))}">
        <input type="checkbox" class="sd-macro-event" data-event="${ev}" ${entry.events?.includes(ev) ? "checked" : ""}>${text(`Event.${ev}`)}
      </label>`).join("");
  return `
    <div class="sd-macro-entry">
      <div class="sd-field">
        <input type="text" class="slow-door-macro" data-ref="${escapeAttr(entry.macro ?? "")}"
               value="${escapeAttr(macroLabel(entry.macro))}" placeholder="${escapeAttr(text("MacroPlaceholder"))}">
        <button type="button" class="sd-macro-remove" data-tooltip="${escapeAttr(text("MacroRemove"))}" aria-label="${escapeAttr(text("MacroRemove"))}"><i class="fas fa-trash"></i></button>
      </div>
      <div class="sd-macro-events">${ticks}</div>
    </div>`;
}

export function macroListHtml(entries) {
  return `
          <div class="sd-macro-list">${entries.map(macroEntryHtml).join("")}</div>
          <p class="sd-macro-empty"${entries.length ? " hidden" : ""}>${text("MacroNone")}</p>
          <button type="button" class="sd-macro-add"><i class="fas fa-plus"></i> ${text("MacroAdd")}</button>`;
}

function droppedMacro(ev) {
  try {
    const data = JSON.parse(ev.dataTransfer?.getData("text/plain") ?? "");
    return data?.type === "Macro" && data.uuid ? data.uuid : null;
  } catch { return null; }
}

const entryOf = el => ({
  macro: el.querySelector(".slow-door-macro").dataset.ref,
  events: [...el.querySelectorAll(".sd-macro-event:checked")].map(box => box.dataset.event)
});

export function wireMacroList(host, section) {
  const { document: doc, session } = host;
  const list = section.querySelector(".sd-macro-list");
  const noteEmpty = () => { section.querySelector(".sd-macro-empty").hidden = !!list.firstElementChild; };
  const save = () => {
    noteEmpty();
    // `macros` is the form that preceded the list.
    session.setMany({ [FIELDS.macroList]: [...list.querySelectorAll(".sd-macro-entry")].map(entryOf), [FIELDS.macros]: null });
  };
  const wireEntry = el => {
    const input = el.querySelector(".slow-door-macro");
    input.addEventListener("dragover", ev => ev.preventDefault());
    input.addEventListener("drop", ev => {
      const uuid = droppedMacro(ev);
      if (!uuid) return;
      ev.preventDefault();
      input.value = macroLabel(uuid);
      input.dataset.ref = uuid;
      save();
    });
    input.addEventListener("change", () => {
      const typed = input.value.trim();
      // The label of a dropped macro, unchanged: its id stays.
      if (typed && typed === macroLabel(input.dataset.ref)) return;
      input.dataset.ref = typed;
      save();
    });
    for (const box of el.querySelectorAll(".sd-macro-event")) box.addEventListener("change", () => save());
    el.querySelector(".sd-macro-remove").addEventListener("click", () => {
      el.remove();
      host.fit();
      save();
    });
  };
  for (const el of list.children) wireEntry(el);
  section.querySelector(".sd-macro-add").addEventListener("click", () => {
    list.insertAdjacentHTML("beforeend", macroEntryHtml({ macro: "", events: [] }));
    const el = list.lastElementChild;
    wireEntry(el);
    host.fit();
    el.querySelector(".slow-door-macro").focus();
    save();
  });
  return session.subscribe(changes => {
    if (changes.every(({ origin }) => origin === "user")) return;
    list.innerHTML = readDoorFlags(doc).macroList.map(macroEntryHtml).join("");
    for (const el of list.children) wireEntry(el);
    noteEmpty();
    host.fit();
  }, [FIELDS.macroList, FIELDS.macros]);
}
