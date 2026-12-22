import { doorFlags } from "../../host/flags.js";

export const doorSelect = root => root?.querySelector('select[name="door"]') ?? null;

export const enabledTick = root => root?.querySelector(".slow-door-enabled-chk") ?? null;

// As the window shows them now, ahead of the saved wall.
export const showsDoor = (root, wallDoc) => Number(doorSelect(root)?.value ?? wallDoc.door) > 0;

export function showsSlowDoorsOn(root, wallDoc) {
  const tick = enabledTick(root);
  return tick ? tick.checked : !!doorFlags(wallDoc).enabled;
}

// Each field saves itself, so the sheet's own form must not submit it a second time.
export function detachFields(root) {
  for (const el of root.querySelectorAll("input, select")) el.setAttribute("form", "sd-detached");
}
