import { changedFlags, fieldOfFlag } from "../../host/flags.js";
import { MODULE_ID, isGloballyDisabled } from "../../host/settings.js";
import { kit } from "../panel.js";
import { compactSettingsRows } from "../settings-rows.js";
import { controllerOf } from "./controller.js";
import { doorSelect, enabledTick } from "./form-fields.js";
import { buildHeightSection, showDoorRows } from "./height-section.js";
import { keepSectionPlaced, placeDoorSections, pruneStalePin, retireWallProfileSection, topElements } from "./layout.js";
import { watchLiveChanges } from "./live-changes.js";
import { addLoopSwitch } from "./loop-switch.js";
import { buildNameBlock } from "./name-block.js";
import { namesInWallTab, refreshWallTabs, showNameInTitle } from "./names.js";
import { pictureOf, showPicture } from "./picture-field.js";
import { watchLockoutLength, watchRelevance } from "./relevance.js";
import { buildSection } from "./section.js";
import { turnOnNewDoor } from "./turn-on.js";

const WALL_WINDOW_WIDTH = 560; // about the width of Foundry's light window

const elementOf = (html, app) => (html instanceof HTMLElement ? html : html?.[0] ?? app?.element);

function windowsOf(doc) {
  return [...foundry.applications.instances.values()].filter(app => app.document === doc && app.element);
}

// Update Wall sends every field of the form, so a field left behind would put the old value back.
function followWall(root, doc, change) {
  const field = name => root.querySelector(`[name="${name}"]`);
  const state = field("ds");
  if (change.ds !== undefined && state) state.value = String(doc.ds);
  const { name } = changedFlags(change);
  const nameBox = field(fieldOfFlag("name"));
  if (name !== undefined && nameBox && document.activeElement !== nameBox) nameBox.value = name ?? "";
  const picker = field("animation.texture");
  const picture = change.animation?.texture;
  if (picture !== undefined && picker && pictureOf(picker) !== picture) showPicture(picker, picture);
}

function addSections(app, root, deps) {
  const select = doorSelect(root);
  const doorGroup = select?.closest(".form-group");
  if (!doorGroup) return {};
  root.querySelectorAll(".slow-doors-config-fieldset, .sd-name-block, fieldset.sd-height").forEach(el => el.remove());
  const wallDoc = app.document;
  const nameBlock = buildNameBlock(app, wallDoc, deps);
  const heightSection = buildHeightSection(app, wallDoc);
  const doorFieldset = select.closest("fieldset");
  if (doorFieldset) {
    doorFieldset.after(heightSection);
    doorFieldset.before(nameBlock);
  } else doorGroup.before(heightSection, nameBlock);
  // Built once the name block is in the window, where turning a door on fills it.
  const section = buildSection(app, wallDoc, deps);
  if (doorFieldset) doorFieldset.after(section); else doorGroup.before(section);
  followDoorType(app, root, select, { section, heightSection }, deps);
  return { section, nameBlock, heightSection };
}

function followDoorType(app, root, select, { section, heightSection }, deps) {
  const show = () => {
    section.hidden = Number(select.value) === CONST.WALL_DOOR_TYPES.NONE;
    showDoorRows(app.document, root, heightSection);
  };
  const signal = controllerOf(app).watch("doorType");
  select.addEventListener("change", () => { show(); kit.refit(app); }, { signal });
  select.addEventListener("change", () => turnOnNewDoor(app, app.document, section, deps), { signal });
  enabledTick(section).addEventListener("change", () => showDoorRows(app.document, root, heightSection));
  show();
}

function watchSection(app, root, section) {
  watchLockoutLength(app, root, section, app.document);
  kit.followSelect(root, section, '[name="animation.type"]');
  watchRelevance(app, root, section);
}

function putNameFirst(root, nameBlock) {
  kit.compact.pinTop(root, []);
  const host = nameBlock.parentElement;
  if (host && host.firstElementChild !== nameBlock) host.prepend(nameBlock);
}

function widenOnce(app) {
  const controller = controllerOf(app);
  if (controller.widened) return;
  controller.widened = true;
  if (Number(app.position?.width) >= WALL_WINDOW_WIDTH) return;
  try { app.setPosition({ width: WALL_WINDOW_WIDTH }); } catch { /* closing */ }
}

function compactWindow(app, root, nameBlock) {
  const content = root.querySelector(".window-content") ?? root;
  kit.compact.hintsToTooltips(content);
  kit.compact.makeDialogCollapsibles(app, content);
  kit.compact.pinFooter(root);
  widenOnce(app);
  kit.compact.pinTop(root, nameBlock ? topElements(root, nameBlock) : []);
}

function arrangeWindow(app, root, { section, nameBlock, heightSection }, compact) {
  pruneStalePin(root);
  kit.compact.removeDuplicateSections(root);
  if (heightSection) retireWallProfileSection(root, heightSection);
  placeDoorSections(root, section);
  if (nameBlock && !compact) putNameFirst(root, nameBlock);
  keepSectionPlaced(app, root, section);
  if (section) watchSection(app, root, section);
  root.classList.toggle("sd-compact", !!compact);
  if (compact) compactWindow(app, root, nameBlock);
  kit.refit(app);
  kit.keepScroll(app, root);
}

function drawWindow(app, root, deps) {
  const enabled = !isGloballyDisabled();
  showNameInTitle(app, root, deps.doorDisplayName);
  const parts = enabled && game.user.isGM ? addSections(app, root, deps) : {};
  if (game.settings.get(MODULE_ID, "liveWallConfig")) watchLiveChanges(app, root);
  if (enabled) addLoopSwitch(app, root);
  const compact = game.settings.get(MODULE_ID, "compactWallConfig");
  // After every module's render hook and before the browser paints, so the window never flashes at full size.
  queueMicrotask(() => arrangeWindow(app, root, parts, compact));
}

/** `deps` holds the functions of slow-doors.js that the window calls. */
export function installWallConfigUI(deps) {
  Hooks.once("init", () => kit.installStyles());
  Hooks.on("renderSettingsConfig", compactSettingsRows);
  Hooks.on("renderWallTab", (app, html) => namesInWallTab(elementOf(html, app), deps.doorDisplayName));
  Hooks.on("renderWallConfig", (app, html) => {
    const root = elementOf(html, app);
    if (root) drawWindow(app, root, deps);
  });
  Hooks.on("closeWallConfig", app => controllerOf(app).release());
  Hooks.on("updateWall", (doc, change) => {
    const { name, enabled } = changedFlags(change);
    if (name !== undefined || enabled !== undefined) refreshWallTabs();
    for (const app of windowsOf(doc)) {
      followWall(app.element, doc, change);
      if (name !== undefined) showNameInTitle(app, app.element, deps.doorDisplayName);
    }
  });
}
