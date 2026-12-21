export const doorSelect = root => root?.querySelector('select[name="door"]') ?? null;

export const enabledTick = root => root?.querySelector(".slow-door-enabled-chk") ?? null;

// Each field saves itself, so the sheet's own form must not submit it a second time.
export function detachFields(root) {
  for (const el of root.querySelectorAll("input, select")) el.setAttribute("form", "sd-detached");
}
