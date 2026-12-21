import { doorFlags, fieldOfFlag, readFlag, writeFlags } from "../../host/flags.js";
import { MODULE_ID } from "../../host/settings.js";
import { DEFAULT_TYPE, typeOf } from "../../types/registry.js";
import { kit } from "../panel.js";
import { attachDoorMenu } from "./door-menu.js";
import { saveFieldsOnChange } from "./field-saving.js";
import { macroListHtml, wireMacroList } from "./macro-list.js";
import { defaultEcho } from "./relevance.js";
import { controlsFor, group, row, toggle, typesWith } from "./rows.js";
import { text, unitsOf } from "./text.js";

const { escapeAttr, ui } = kit;

const REROLL_MAX = 9999; // the button draws 1 to this; a typed seed may be any whole number

function appearanceRows(f, units) {
  const { slider, percent, percentOrDefault, checkbox, select } = controlsFor(f);
  const ceiling = { types: typesWith(type => type.ceiling) };
  return `
        ${row("Graphic", select("graphic", [["", "GraphicDefault"], ["core", "GraphicCore"], ["slice", "GraphicSlice"], ["tile", "GraphicTile"]]))}
        ${row("RevealDistance", slider("revealDistance", 5, units), { types: typesWith(type => type.reveals) })}
        ${row("PieceScale", percent("pieceScale", { placeholder: text("Auto"), rest: 100 }), { types: typesWith(type => type.pieceScale) })}
        ${row("Ceiling", checkbox("ceiling"), ceiling)}
        ${row("CeilingHolds", checkbox("ceilingHolds"), ceiling)}
        ${row("RoofImage", `<file-picker name="${fieldOfFlag("roofImage")}" type="image" value="${escapeAttr(f.roofImage ?? "")}"></file-picker>`, ceiling)}
        ${row("RoofOverhead", checkbox("roofOverhead"), ceiling)}
        ${row("OverheadOpacity", percentOrDefault("overheadOpacity"), { types: typesWith(type => type.overhead) })}
`;
}

function barsGroup(f) {
  const { slider, percent, checkbox, randomRows } = controlsFor(f);
  return group("sd:bars", "SectionBars",
    row("Bars", slider("bars", 1))
    + row("BarRatio", percent("barRatio"))
    + randomRows("bar")
    + row("BarsSolid", checkbox("barsSolid")),
    { types: typesWith(type => type.bars), named: false });
}

function fragmentsGroup(f, units) {
  const { slider, percent, percentOrDefault, checkbox, select, randomRows } = controlsFor(f);
  const ring = { types: typesWith(type => type.ring) };
  return group("sd:fragments", "SectionFragments",
    row("BlastRadius", slider("blastRadius", 1, units))
    + row("Spray", select("spray", [["", "GraphicDefault"], ["inward", "SprayInward"], ["omni", "SprayOmni"], ["spiral", "SpraySpiral"]]))
    + randomRows("fragment")
    + row("FragmentDensity", percentOrDefault("fragmentDensity"))
    + row("FragmentLift", percent("fragmentLift"))
    + row("FragmentRing", checkbox("fragmentRing"), ring)
    + row("RingRoof", checkbox("ringRoof"), ring),
    { types: typesWith(type => type.fragments) });
}

function revolvingGroup(f) {
  return group("sd:revolving", "SectionRevolving", row("Wings", controlsFor(f).slider("wings", 1)),
    { types: typesWith(type => type.wings), named: false });
}

function airlockGroup(f) {
  const { slider, checkbox } = controlsFor(f);
  return group("sd:airlock", "SectionAirlock",
    row("AirlockArc", slider("airlockArc", 5, "°"))
    + row("AirlockFlip", checkbox("airlockFlip")),
    { types: typesWith(type => type.arc), named: false });
}

function proximityGroup(f, units, opensNear) {
  const { slider, checkbox } = controlsFor(f);
  return group("sd:near", "SectionProximity",
    row("Proximity", checkbox("proximity", opensNear))
    + row("ProximityDistance", slider("proximityDistance", 1, units))
    + row("UseElevation", checkbox("useElevation")));
}

const closingEchoUnit = value => (Number(value) > 0 ? "" : text("Off"));

function passThroughGroup(f, type) {
  const { slider, checkbox } = controlsFor(f);
  const echoes = { types: typesWith(t => t.passThrough.echoes) };
  return group("sd:pass", "SectionPassThrough",
    row("PassThrough", checkbox("passThrough", f.passThrough ?? typeOf(type || DEFAULT_TYPE).passThrough.default), { types: typesWith(t => t.passThrough.allowed) })
    + row("Echo", slider("echo", 1, "", { placeholder: defaultEcho(type) }), echoes)
    + row("ClosingEcho", slider("closingEcho", 1, closingEchoUnit(f.closingEcho)), echoes));
}

function sectionHtml(wallDoc, opensNear) {
  const f = doorFlags(wallDoc);
  const units = unitsOf(wallDoc);
  // doorFlags answers off for a wall that is no door yet, and a tick showing that would save an explicit "off".
  const enabled = readFlag(wallDoc, "enabled") ?? game.settings.get(MODULE_ID, "allDoors") !== false;
  return `
    ${ui.legend(text("Legend"), { icon: "fas fa-hourglass-half", toggle: { name: fieldOfFlag("enabled"), checked: enabled, hint: text("EnabledHint") } })}
    <div class="sd-toggles">
      ${toggle("slow-door-lockout-chk", f.lockout, "Lockout", "lockout")}
      ${toggle("slow-door-destroyed-chk", f.destroyed, "Destroyed")}
    </div>
    <p class="sd-warning" hidden></p>
    <div class="sd-body">
      <div class="sd-grid">${appearanceRows(f, units)}
      </div>
      ${barsGroup(f)}
      ${fragmentsGroup(f, units)}
      ${revolvingGroup(f)}
      ${airlockGroup(f)}
      ${proximityGroup(f, units, opensNear)}
      ${passThroughGroup(f, wallDoc.animation?.type)}
      ${group("sd:macros", "SectionMacros", macroListHtml(f.macroList ?? []), { hint: "MacrosHint" })}
    </div>
  `;
}

function followClosingEcho(section) {
  const box = section.querySelector(`[name="${fieldOfFlag("closingEcho")}"]`);
  const unit = box.closest(".sd-slide").querySelector(".sd-unit");
  for (const event of ["input", "change"]) box.addEventListener(event, () => { unit.textContent = closingEchoUnit(box.value); });
}

// A destroyed door is a secret door, so players lose its icon. Its old type comes back with the tick's removal.
function wireDestroyed(app, wallDoc, section) {
  section.querySelector(".slow-door-destroyed-chk").addEventListener("change", async ev => {
    const { SECRET, DOOR } = CONST.WALL_DOOR_TYPES;
    const destroyed = ev.target.checked;
    const current = Number(wallDoc.door);
    const door = destroyed ? SECRET : Number(doorFlags(wallDoc).doorTypeBefore) || DOOR;
    const select = app.element?.querySelector('select[name="door"]');
    if (select) select.value = String(door);
    const changes = { destroyed, ...(destroyed && current !== SECRET ? { doorTypeBefore: current } : {}) };
    await writeFlags(wallDoc, changes, { render: false }, { door });
  });
}

function wireRerolls(section) {
  for (const button of section.querySelectorAll(".sd-reroll")) {
    const seed = section.querySelector(`[name="${fieldOfFlag(button.dataset.sdSeed)}"]`);
    button.addEventListener("click", () => kit.setFieldValue(seed, 1 + Math.floor(Math.random() * REROLL_MAX)));
  }
}

export function buildSection(app, wallDoc, deps) {
  const section = document.createElement("fieldset");
  section.className = "slow-doors-config-fieldset sd-section";
  section.dataset.sdKey = "sd:main";
  section.innerHTML = sectionHtml(wallDoc, deps.isProximityDoor(wallDoc));
  section.querySelector(":scope > legend > .sd-legend-toggle").classList.add("slow-door-enabled-chk");
  // Each field saves itself, so the sheet's own form must not submit it a second time.
  for (const el of section.querySelectorAll("input, select")) el.setAttribute("form", "sd-detached");
  followClosingEcho(section);
  saveFieldsOnChange(app, wallDoc, section, deps);
  wireDestroyed(app, wallDoc, section);
  wireMacroList(app, wallDoc, section);
  wireRerolls(section);
  attachDoorMenu(app, wallDoc, section, deps);
  ui.finish(app, section, section);
  return section;
}
