// wall-config.js — the Wall Config dialog: the Slow Doors section, the Loop
// switch, and an optional compact layout for the whole dialog.
//
// The look and its behaviour come from the panel kit (the panel-kit npm package,
// shared with Penumbra; prefix "sd", see panel.js): section and
// row builders, linked slider + number boxes, (?) tooltips, collapsing
// (remembered per client), and the whole-sheet tightening (hints → tooltips,
// collapsible legends and headings, duplicate sections removed). Everything
// here is about walls and doors. Change the kit in rune-goblin/panel-kit, tag
// it, and update the tag in package.json.
//
// The Slow Doors section is always compact. The rest of the dialog only when
// the client setting "compactWallConfig" is on (default).
//
// Slow Doors' fields are named after their flags (flags.slow-doors.<key>) and
// save themselves as they change (one write per change, sliders on release).
// A blank number box means the default, shown greyed as its placeholder
// (Door Height: Auto; Walk-through Echo: the type's own). The fields are
// detached from the sheet's form (form="sd-detached"), so Update Wall never
// submits them a second time with raw form values.
//
// Flag writes pass render: false: the section already shows the new value,
// and re-rendering the sheet on every write makes other modules' injected
// sections (Tagger) stack up. Other clients still get updateWall.

import { FLAG_SCHEMA } from "./scripts/core/flag-schema.js";
import { changedFlags, doorFlags, fieldOfFlag, readFlag, writeFlags } from "./scripts/host/flags.js";
import { MODULE_ID, isGloballyDisabled } from "./scripts/host/settings.js";
import { DEFAULT_TYPE, keysWhere, typeOf } from "./scripts/types/registry.js";
import { controllerOf } from "./scripts/ui/wall-window/controller.js";
import { keepSectionPlaced, placeDoorSections, pruneStalePin, retireWallProfileSection, topElements } from "./scripts/ui/wall-window/layout.js";
import { attachDoorMenu } from "./scripts/ui/wall-window/door-menu.js";
import { saveFieldsOnChange } from "./scripts/ui/wall-window/field-saving.js";
import { addLoopSwitch } from "./scripts/ui/wall-window/loop-switch.js";
import { macroListHtml, wireMacroList } from "./scripts/ui/wall-window/macro-list.js";
import { watchLiveChanges } from "./scripts/ui/wall-window/live-changes.js";
import { namesInWallTab, refreshWallTabs, showNameInTitle } from "./scripts/ui/wall-window/names.js";
import { defaultEcho, watchLockoutLength, watchRelevance } from "./scripts/ui/wall-window/relevance.js";
import { buildHeightSection, showDoorRows } from "./scripts/ui/wall-window/height-section.js";
import { buildNameBlock } from "./scripts/ui/wall-window/name-block.js";
import { pictureOf, showPicture } from "./scripts/ui/wall-window/picture-field.js";
import { turnOnNewDoor } from "./scripts/ui/wall-window/turn-on.js";
import { buildSection } from "./scripts/ui/wall-window/section.js";
import { text as t, unitsOf } from "./scripts/ui/wall-window/text.js";
import { kit } from "./scripts/ui/panel.js";
import { compactSettingsRows } from "./scripts/ui/settings-rows.js";

const { escapeAttr, refit, helpIcon } = kit;
const ui = kit.ui;

/* ---------- Scroll position ---------- */

// Foundry re-renders the window whenever its wall changes (clicking the door
// icon on the canvas, proximity, Loop...): the kit's keepScroll (one
// keeper per window, shared with Wall Murals) keeps it where the user left it.
const WALL_WINDOW_WIDTH = 560;   // the compact wall window's width (Foundry's light window is about this wide)

/* ---------- Hook ---------- */

export function installWallConfigUI(deps) {
  Hooks.once("init", () => kit.installStyles());

  Hooks.on("closeWallConfig", app => controllerOf(app).release());
  Hooks.on("renderWallTab", (app, html) => namesInWallTab(html instanceof HTMLElement ? html : html?.[0] ?? app.element, deps.doorDisplayName));

  // A door opened or closed while its window is open (proximity, the loop, a
  // click on the canvas): the window's Door State follows, so Update Wall
  // doesn't put the old state back.
  // Its Slow Doors name follows too (a type change renames an automatic name).
  Hooks.on("updateWall", (doc, change) => {
    const { name: newName, enabled: newEnabled } = changedFlags(change);
    const newTexture = change.animation?.texture;
    if (newName !== undefined || newEnabled !== undefined) refreshWallTabs();
    if (change.ds === undefined && newName === undefined && newTexture === undefined) return;
    for (const app of foundry.applications?.instances?.values?.() ?? []) {
      if (app.document !== doc) continue;
      const el = app.element?.querySelector?.('[name="ds"]');
      if (change.ds !== undefined && el && String(el.value) !== String(doc.ds)) el.value = String(doc.ds);
      const box = app.element?.querySelector?.(`[name="${fieldOfFlag("name")}"]`);
      if (newName !== undefined && box && document.activeElement !== box) box.value = newName ?? "";
      if (newName !== undefined && app.element) showNameInTitle(app, app.element, deps.doorDisplayName);
      const picker = app.element?.querySelector?.('[name="animation.texture"]');
      if (newTexture !== undefined && picker && pictureOf(picker) !== newTexture) showPicture(picker, newTexture);
    }
  });

  Hooks.on("renderSettingsConfig", compactSettingsRows);

  Hooks.on("renderWallConfig", (app, html) => {
    const root = html instanceof HTMLElement ? html : html?.[0] ?? html?.element;
    if (!root) return;
    const controller = controllerOf(app);
    showNameInTitle(app, root, deps.doorDisplayName);

    // Slow Doors section — GM only, since its controls write flags.
    let section = null, nameBlock = null, heightSection = null;
    if (game.user.isGM && !isGloballyDisabled()) {
      const select = root.querySelector('select[name="door"]');
      const doorGroup = select?.closest(".form-group");
      if (doorGroup) {
        root.querySelectorAll(".slow-doors-config-fieldset, .sd-name-block, fieldset.sd-height").forEach(el => el.remove());
        // Name (any wall) and Heights (any wall; door top and bottom on doors).
        nameBlock = buildNameBlock(app, app.document, deps);
        heightSection = buildHeightSection(app, app.document);
        const doorFs = select.closest("fieldset");
        (doorFs ?? doorGroup).insertAdjacentElement(doorFs ? "afterend" : "beforebegin", heightSection);
        (doorFs ?? doorGroup).insertAdjacentElement("beforebegin", nameBlock);
        section = buildSection(app, app.document, deps);
        // Its own section, right after Door Configuration (or, if the door
        // fields aren't in a fieldset, just before the door type row).
        const doorFieldset = select.closest("fieldset");
        if (doorFieldset) doorFieldset.insertAdjacentElement("afterend", section);
        else doorGroup.insertAdjacentElement("beforebegin", section);
        // Only meaningful on doors; follow the door type live.
        const NONE = CONST.WALL_DOOR_TYPES?.NONE ?? 0;
        const sync = () => { section.hidden = Number(select.value) === NONE; showDoorRows(app.document, root, heightSection); refit(app); };
        const signal = controller.watch("doorType");
        select.addEventListener("change", sync, { signal });
        select.addEventListener("change", () => turnOnNewDoor(app, app.document, section, deps), { signal });
        section.hidden = Number(select.value) === NONE;
        section.querySelector(".slow-door-enabled-chk")?.addEventListener("change", () => showDoorRows(app.document, root, heightSection));
        showDoorRows(app.document, root, heightSection);
      }
    }

    if (game.settings.get(MODULE_ID, "liveWallConfig")) watchLiveChanges(app, root);
    if (!isGloballyDisabled()) addLoopSwitch(app, root);

    // Whole dialog: after every other render hook (ours and anyone else's) but
    // before the browser paints, so the dialog never flashes at full size.
    const compact = game.settings.get(MODULE_ID, "compactWallConfig");
    queueMicrotask(() => {
      pruneStalePin(root);
      kit.compact.removeDuplicateSections(root);
      if (heightSection) retireWallProfileSection(root, heightSection);
      placeDoorSections(root, section);
      // Name first in the form (pinned with Coordinates and Levels in the compact layout).
      if (nameBlock && !compact) {
        kit.compact.pinTop(root, []);
        const host = nameBlock.parentElement;
        if (host && host.firstElementChild !== nameBlock) host.prepend(nameBlock);
      }
      keepSectionPlaced(app, root, section);
      if (section) {
        watchLockoutLength(app, root, section, app.document);
        kit.followSelect(root, section, '[name="animation.type"]');
        watchRelevance(app, root, section);
      }
      root.classList.toggle("sd-compact", !!compact);
      if (compact) {
        const content = root.querySelector(".window-content") ?? root;
        kit.compact.hintsToTooltips(content);
        kit.compact.makeDialogCollapsibles(app, content);
        kit.compact.pinFooter(root);   // Loop and Update Wall always in view
        // Wider, like Foundry's light window, so sliders get room.
        // Once per window: a width the user drags to stays theirs.
        if (!controller.widened) {
          controller.widened = true;
          const w = Number(app.position?.width);
          if (!(w >= WALL_WINDOW_WIDTH)) { try { app.setPosition({ width: WALL_WINDOW_WIDTH }); } catch { /* closing */ } }
        }
        kit.compact.pinTop(root, nameBlock ? topElements(root, nameBlock) : []);   // Name, Wall Coordinates, Levels stay at the top
      }
      refit(app);
      kit.keepScroll(app, root);
    });
  });
}
