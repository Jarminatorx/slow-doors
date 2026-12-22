import { doorFlags } from "../host/flags.js";

const BUSY_BRIGHTNESS = 0.25; // the look of a 0x404040 tint
let busyFilter;

function doorBusyFilter() {
  if (busyFilter !== undefined) return busyFilter;
  const Filter = globalThis.PIXI?.ColorMatrixFilter ?? globalThis.PIXI?.filters?.ColorMatrixFilter;
  busyFilter = null;
  if (Filter) {
    try { busyFilter = new Filter(); busyFilter.brightness(BUSY_BRIGHTNESS, false); } catch { busyFilter = null; }
  }
  return busyFilter;
}

// Greys the icon of a locked-out door while it moves. A filter, because Perceptive resets every icon's tint each time
// vision is rebuilt.
export function markDoorBusy(doorDoc, busy) {
  const icon = doorDoc.object?.doorControl?.icon;
  if (!icon) return;
  const want = !!(busy && doorFlags(doorDoc).lockout);
  const filter = doorBusyFilter();
  if (!filter) { // no filters available: fall back to the tint
    const tint = want ? 0x404040 : 0xffffff;
    if (icon.tint !== tint) icon.tint = tint;
    return;
  }
  const list = icon.filters ?? [];
  const has = list.includes(filter);
  if (want && !has) icon.filters = [...list, filter];
  else if (!want && has) {
    const rest = list.filter(f => f !== filter);
    icon.filters = rest.length ? rest : null;
  }
}
