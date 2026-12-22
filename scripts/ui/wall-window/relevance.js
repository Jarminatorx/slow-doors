import { typeOf } from "../../types/registry.js";
import { fieldOfFlag } from "../../host/flags.js";
import { kit } from "../panel.js";
import { controllerOf } from "./controller.js";

const { escapeAttr, refit } = kit;

export const defaultEcho = type => typeOf(type).passThrough.echo;

// Clicks are ignored for the whole animation; past this the door seems broken.
const LONG_LOCKOUT_MS = 10000;

export function watchLockoutLength(app, root, section, wallDoc) {
  const warning = section.querySelector(".sd-warning");
  const lockout = section.querySelector(".slow-door-lockout-chk");
  const durationInput = () => root.querySelector('[name="animation.duration"]');
  const update = () => {
    const raw = durationInput()?.value;
    const ms = Number(raw !== undefined && raw !== "" ? raw : wallDoc.animation?.duration) || 0;
    const show = !!lockout?.checked && ms > LONG_LOCKOUT_MS;
    if (show) {
      const seconds = Math.round(ms / 100) / 10;
      warning.innerHTML = `<i class="fa-solid fa-triangle-exclamation"></i>${escapeAttr(
        game.i18n.format("SLOWDOORS.WallConfig.LongLockout", { seconds }))}`;
    }
    if (warning.hidden === show) { warning.hidden = !show; refit(app); }
  };
  lockout?.addEventListener("change", update);
  // On the window, because Foundry may redraw the duration field.
  const signal = controllerOf(app).watch("lockout");
  const onDuration = ev => { if (ev.target?.name === "animation.duration") update(); };
  root.addEventListener("input", onDuration, { signal });
  root.addEventListener("change", onDuration, { signal });
  update();
}

// The kit dims by Animation Type (followSelect). What a row needs beyond its type is dimmed here, so call this after it.
export function watchRelevance(app, root, section) {
  const wallDoc = app.document;
  const field = key => section.querySelector(`[name="${fieldOfFlag(key)}"]`);
  const BARS = fieldOfFlag("bars");
  const shownType = () => root.querySelector('[name="animation.type"]')?.value ?? wallDoc.animation?.type ?? "";
  const barsOf = () => Number(field("bars")?.value) || 0;
  const update = () => {
    const type = shownType();
    const noBars = barsOf() < 2 || typeOf(type).slats;
    for (const key of ["barRandomness", "barSeed"]) field(key)?.closest(".sd-row")?.classList.toggle("sd-na", noBars);
    const echo = field("echo");
    if (echo) {
      echo.placeholder = String(defaultEcho(type));
      if (echo.value === "") { const s = echo.closest(".sd-slide")?.querySelector(".sd-slider"); if (s) s.value = echo.placeholder; }
    }
    const strength = root.querySelector('[name="animation.strength"]')?.closest(".form-group");
    strength?.classList.toggle("sd-na", !typeOf(type).strength);
  };
  const signal = controllerOf(app).watch("relevance");
  const onChange = ev => { const n = ev.target?.name; if (n === "animation.type" || n === BARS) update(); };
  root.addEventListener("change", onChange, { signal });
  root.addEventListener("input", onChange, { signal });
  update();
}
