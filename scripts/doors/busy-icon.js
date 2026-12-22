import { doorFlags } from "../host/flags.js";

const BUSY_BRIGHTNESS = 0.25; // the look of a 0x404040 tint
let busyFilter;

function doorBusyFilter() {
  if (busyFilter) return busyFilter;
  busyFilter = new PIXI.ColorMatrixFilter();
  busyFilter.brightness(BUSY_BRIGHTNESS, false);
  return busyFilter;
}

// Greys the icon of a locked-out door while it moves. A filter, because Perceptive resets every icon's tint each time
// vision is rebuilt.
export function markDoorBusy(doorDoc, busy) {
  const icon = doorDoc.object?.doorControl?.icon;
  if (!icon) return;
  const want = !!(busy && doorFlags(doorDoc).lockout);
  const filter = doorBusyFilter();
  const list = icon.filters ?? [];
  const has = list.includes(filter);
  if (want && !has) icon.filters = [...list, filter];
  else if (!want && has) {
    const rest = list.filter(f => f !== filter);
    icon.filters = rest.length ? rest : null;
  }
}
