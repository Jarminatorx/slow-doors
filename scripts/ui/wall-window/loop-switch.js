import { kit } from "../panel.js";
import { controllerOf } from "./controller.js";
import { doorSelect } from "./form-fields.js";

const LOOP_PAUSE_MS = 500;
const LOOP_REBUILD_MS = 400;

// Opens and closes the door itself, for everyone and with its sounds, and puts it back as it was at the end.
async function runLoop(app, box) {
  const controller = controllerOf(app);
  const doc = app.document;
  const { OPEN, CLOSED, LOCKED } = CONST.WALL_DOOR_STATES;
  if (doc.ds === LOCKED) {
    // The kit's `ui` has no notifications, so this warning has never shown; Foundry's `ui` would show it.
    kit.ui.notifications?.warn(game.i18n.localize("SLOWDOORS.WallConfig.LoopLocked"));
    box.checked = false;
    return;
  }
  controller.stopLoop();
  const loop = controller.loop = { on: true, abort: new AbortController() };
  const original = doc.ds;
  const exists = () => !!doc.parent?.walls?.has?.(doc.id);
  const wait = ms => new Promise(resolve => {
    const t = setTimeout(resolve, ms);
    loop.abort.signal.addEventListener("abort", () => { clearTimeout(t); resolve(); }, { once: true });
  });
  let next = doc.ds === OPEN ? CLOSED : OPEN;
  // A change of the door's animation rebuilds its picture, and Foundry throws when the door opens or closes while the
  // picture is gone. Each step waits for the last change to settle and the picture to return, at most 2 s.
  const root = app.element;
  const onAnimChange = ev => { if (ev.target?.name?.startsWith?.("animation.")) controller.rebuiltAt = performance.now(); };
  root?.addEventListener?.("change", onAnimChange, { signal: loop.abort.signal });
  const meshesReady = () => {
    const m = doc.object?.doorMeshes;
    if (!m) return true;
    const list = m ? [...(m.values?.() ?? m)] : [];
    return list.every(x => x && !x.destroyed);
  };
  const settled = async () => {
    for (let i = 0; i < 20 && loop.on; i++) {
      const recent = performance.now() - controller.rebuiltAt < LOOP_REBUILD_MS;
      if (!recent && meshesReady()) return;
      await wait(100);
    }
  };
  try {
    while (loop.on && exists() && doc.ds !== LOCKED) {
      await settled();
      if (!loop.on || !exists()) break;
      await doc.update({ ds: next }, { render: false, slowDoorsLoop: true });
      const ms = Number(doc.animation?.duration) || 1500;
      await wait(ms + LOOP_PAUSE_MS);
      next = next === OPEN ? CLOSED : OPEN;
    }
  } catch (err) {
    console.warn("slow-doors | loop stopped:", err);
  } finally {
    if (controller.loop === loop) controller.loop = null;
    if (box.isConnected) box.checked = false;
    if (exists() && doc.ds !== original && doc.ds !== LOCKED) {
      try { await doc.update({ ds: original }, { render: false, slowDoorsLoop: true }); } catch { /* window or scene gone */ }
    }
  }
}

export function addLoopSwitch(app, root) {
  if (!game.user.isGM) return;
  const controller = controllerOf(app);
  const sw = kit.footerSwitch(root, { key: "loop", label: game.i18n.localize("SLOWDOORS.WallConfig.Loop"),
    hint: game.i18n.localize("SLOWDOORS.WallConfig.LoopHint"), checked: !!controller.loop?.on,
    onChange: on => (on ? runLoop(app, sw.box) : controller.stopLoop()) });
  if (!sw) return;
  const select = doorSelect(root);
  const NONE = CONST.WALL_DOOR_TYPES?.NONE ?? 0;
  const sync = () => {
    const isDoor = Number(select?.value ?? app.document.door) !== NONE;
    sw.label.hidden = !isDoor;
    if (!isDoor && sw.box.checked) { sw.box.checked = false; controller.stopLoop(); }
  };
  select?.addEventListener("change", sync, { signal: controller.watch("loopSwitch") });
  sync();
}
