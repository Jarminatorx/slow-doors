import { DEFAULT_TYPE, typeOf } from "../../types/registry.js";
import { kit } from "../panel.js";
import { text } from "./text.js";
import { DURATION, FIELDS, STRENGTH, TYPE } from "./schema.js";

export const defaultEcho = type => typeOf(type).passThrough.echo;
export const walksByDefault = type => !!typeOf(type || DEFAULT_TYPE).passThrough.default;

// Clicks are ignored for the whole animation; past this the door seems broken.
const LONG_LOCKOUT_MS = 10000;

export function watchLockoutLength(host, section) {
  const { session } = host;
  const warning = section.querySelector(".sd-warning");
  const update = () => {
    const ms = Number(session.get(DURATION)) || 0;
    const show = (session.get(FIELDS.lockout) ?? true) && ms > LONG_LOCKOUT_MS;
    if (show) {
      const seconds = Math.round(ms / 100) / 10;
      warning.innerHTML = `<i class="fa-solid fa-triangle-exclamation"></i>${kit.escapeAttr(
        game.i18n.format("SLOWDOORS.WallConfig.LongLockout", { seconds }))}`;
    }
    if (warning.hidden === show) { warning.hidden = !show; host.fit(); }
  };
  update();
  return session.subscribe(update, [FIELDS.lockout, DURATION]);
}

/** What stands beside the Bars number: a door of slats picks their number at 0. */
export const barsUnit = (type, bars) => (typeOf(type || DEFAULT_TYPE).slats && !(Number(bars) > 0) ? text("Auto") : "");

/** A row that cannot apply to the door's type is hidden. One that waits for more bars is dimmed. */
export function watchRelevance(host, section) {
  const { session } = host;
  const field = key => section.querySelector(`[name="${FIELDS[key]}"]`);
  const strength = host.field(STRENGTH);
  let showStrength = () => {}, shownType;
  const update = () => {
    const type = session.get(TYPE) ?? "";
    const tooFew = (Number(session.get(FIELDS.bars)) || 0) < 2;
    for (const key of ["barRandomness", "barSeed"]) kit.dim(field(key).closest(".sd-row"), "bars", tooFew);
    field("bars").closest(".sd-slide").querySelector(".sd-unit").textContent = barsUnit(type, session.get(FIELDS.bars));
    if (type === shownType) return;
    shownType = type;
    for (const el of section.querySelectorAll("[data-sd-types]")) el.hidden = !el.dataset.sdTypes.split(",").includes(type);
    const echo = field("echo");
    echo.placeholder = String(defaultEcho(type));
    if (echo.value === "") echo.closest(".sd-slide").querySelector(".sd-slider").value = echo.placeholder;
    const walks = field("passThrough");
    walks.defaultChecked = walksByDefault(type);
    walks.checked = session.get(FIELDS.passThrough) ?? walks.defaultChecked;
    showStrength();
    showStrength = typeOf(type).strength ? () => {} : strength.hide("slow-doors.type");
    host.fit();
  };
  update();
  return session.subscribe(update, [TYPE, FIELDS.bars]);
}
