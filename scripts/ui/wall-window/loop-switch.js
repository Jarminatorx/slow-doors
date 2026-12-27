import { durationMs } from "../../core/swing-timing.js";
import { MODULE_ID } from "../../host/settings.js";
import { showsDoor } from "./door-facts.js";
import { DOOR } from "./schema.js";

const LOOP_PAUSE_MS = 500;
const LOOP_REBUILD_MS = 400;

// Opens and closes the door itself, for everyone and with its sounds, and puts it back as it was at the end.
async function runLoop({ document: doc, session }, loop) {
  const { OPEN, CLOSED, LOCKED } = CONST.WALL_DOOR_STATES;
  if (doc.ds === LOCKED) {
    ui.notifications.warn(game.i18n.localize("SLOWDOORS.WallConfig.LoopLocked"));
    return;
  }
  const original = doc.ds;
  const exists = () => !!doc.parent?.walls?.has?.(doc.id);
  const wait = ms => new Promise(resolve => {
    if (loop.signal.aborted) return resolve();
    const t = setTimeout(resolve, ms);
    loop.signal.addEventListener("abort", () => { clearTimeout(t); resolve(); }, { once: true });
  });
  let next = doc.ds === OPEN ? CLOSED : OPEN;
  // A change of the door's animation rebuilds its picture, and Foundry throws when the door opens or closes while the
  // picture is gone. Each step waits for the last change to settle and the picture to return, at most 2 s.
  let rebuiltAt = -Infinity;
  const release = session.subscribe(() => { rebuiltAt = performance.now(); }, ["animation."]);
  const meshesReady = () => {
    const meshes = doc.object?.doorMeshes;
    return !meshes || [...(meshes.values?.() ?? meshes)].every(mesh => mesh && !mesh.destroyed);
  };
  const settled = async () => {
    for (let i = 0; i < 20 && !loop.signal.aborted; i++) {
      if (performance.now() - rebuiltAt >= LOOP_REBUILD_MS && meshesReady()) return;
      await wait(100);
    }
  };
  try {
    while (!loop.signal.aborted && exists() && doc.ds !== LOCKED) {
      await settled();
      if (loop.signal.aborted || !exists()) break;
      await doc.update({ ds: next }, { render: false, slowDoorsLoop: true });
      await wait(durationMs(doc.animation?.duration) + LOOP_PAUSE_MS);
      next = next === OPEN ? CLOSED : OPEN;
    }
  } catch (err) {
    console.warn(`${MODULE_ID} | loop stopped:`, err);
  } finally {
    release();
    if (exists() && doc.ds !== original && doc.ds !== LOCKED) {
      await doc.update({ ds: original }, { render: false, slowDoorsLoop: true });
    }
  }
}

/** The Loop switch beside Update Wall, on doors. */
export function addLoopSwitch(host) {
  const { session, signal } = host;
  let loop = null, lastEnd = null, isTicked = false, removeSwitch = null;
  const stop = () => loop?.abort();
  // A loop that stops still has to put the door back, and the next one must read the door's state after that.
  const start = () => {
    stop();
    const own = loop = new AbortController(), before = lastEnd;
    lastEnd = (async () => {
      await before;
      if (!own.signal.aborted) await runLoop(host, own);
      if (loop !== own) return;
      loop = null;
      if (isTicked && removeSwitch) showSwitch();
    })();
  };
  const showSwitch = () => {
    isTicked = false;
    removeSwitch = host.footerSwitch({
      key: "loop", label: game.i18n.localize("SLOWDOORS.WallConfig.Loop"), hint: game.i18n.localize("SLOWDOORS.WallConfig.LoopHint"), checked: false,
      onChange(on) {
        isTicked = on;
        if (on) start(); else stop();
      }
    });
  };
  const hideSwitch = () => {
    stop();
    removeSwitch?.();
    removeSwitch = null;
  };
  const follow = () => {
    if (!showsDoor(session)) hideSwitch();
    else if (!removeSwitch) showSwitch();
  };
  follow();
  signal.addEventListener("abort", stop);
  const release = session.subscribe(follow, [DOOR]);
  return () => { release(); hideSwitch(); };
}
