// Foundry's Wall Palette shows the wall window for the selected walls, or for the next wall drawn. It saves the form's fields
// by their own names, and only those it saw change. The height rows have names of their own, so in the palette each one also
// fills in the field that holds its height.
import { fieldOfFlag } from "../../host/flags.js";
import { wallBoundsUpdate } from "../../host/heights.js";

const isPalette = app => typeof app.isSelect === "boolean";

const wallField = end => Object.keys(wallBoundsUpdate(0, 1)).find(name => name.endsWith(`.${end}`));
const storedName = key => ({ wallTop: wallField("top"), wallBottom: wallField("bottom") })[key] ?? fieldOfFlag(key);

function storedField(root, fieldset, name) {
  const found = root.querySelector(`[name="${name}"]`);
  if (found) return found;
  const made = fieldset.ownerDocument.createElement("input");
  Object.assign(made, { type: "number", step: "any", name, hidden: true });
  fieldset.append(made);
  return made;
}

/**
 * Keeps a palette's height rows and the fields it saves in step; does nothing in a wall's own window.
 * `rows` are the height rows' fields by key, `read(document, key)` a wall's height and `show(key, value)` puts it in its row.
 */
export function followPalette({ app, onRedraw }, fieldset, { rows, read, show }) {
  if (!isPalette(app)) return () => {};
  const edited = key => app._dirtyFields?.has(storedName(key));
  const passOn = key => {
    const stored = storedField(app.element, fieldset, storedName(key));
    stored.disabled = false;
    stored.value = rows[key].value;
    stored.dispatchEvent(new Event("change", { bubbles: true }));
  };
  for (const [key, field] of Object.entries(rows)) field.addEventListener("change", () => passOn(key));
  // Wall Profile's own row is locked whenever the window's marks are drawn, since this one stands in for it, and a form
  // leaves a locked field out: an edited one is unlocked again just before the palette reads the form.
  const root = app.element, closing = new AbortController();
  root.addEventListener("submit", () => {
    for (const key of Object.keys(rows)) if (edited(key)) storedField(root, fieldset, storedName(key)).disabled = false;
  }, { capture: true, signal: closing.signal });
  // The palette stays open as other walls are selected.
  const release = onRedraw(() => {
    for (const key of Object.keys(rows)) {
      if (edited(key)) passOn(key);
      else show(key, read(app.document, key));
    }
  });
  return () => { closing.abort(); release(); };
}
