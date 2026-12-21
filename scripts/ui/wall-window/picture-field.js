export const pictureOf = picker => picker.value ?? picker.getAttribute?.("value");

// Foundry's file picker shows its inner box, which keeps its own value.
export function showPicture(picker, path) {
  picker.value = path;
  const inner = picker.querySelector?.("input");
  if (!inner) return;
  inner.setAttribute("value", path);
  inner.value = path;
}
