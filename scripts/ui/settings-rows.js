import { MODULE_ID } from "../host/settings.js";
import { kit } from "./panel.js";

export function compactSettingsRows(app, element) {
  const root = element instanceof HTMLElement ? element : element?.[0] ?? app?.element;
  if (root) kit.settings.compact(root, { module: MODULE_ID });
}
