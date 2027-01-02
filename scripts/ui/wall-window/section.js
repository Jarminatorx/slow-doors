import { DEFAULT_TYPE, typeOf } from "../../types/registry.js";
import { fieldOfFlag, readDoorFlags, readFlag, writeFlags } from "../../host/flags.js";
import { MODULE_ID } from "../../host/settings.js";
import { isProximityDoor } from "../../doors/door-state.js";
import { kit } from "../panel.js";
import { attachDoorMenu } from "./door-menu.js";
import { showsDoor, showsSections, showsSlowDoorsOn } from "./door-facts.js";
import { cleanFields } from "./field-cleaning.js";
import { addLoopSwitch } from "./loop-switch.js";
import { macroListHtml, wireMacroList } from "./macro-list.js";
import { followPreviews } from "./previews.js";
import { barsUnit, defaultEcho, walksByDefault, watchLockoutLength, watchRelevance } from "./relevance.js";
import { controlsFor, group, row, toggle, typesWith } from "./rows.js";
import { DOOR, doorSchema, FIELDS } from "./schema.js";
import { text, unitsOf } from "./text.js";
import { fillNewDoors } from "./turn-on.js";

const { ui } = kit;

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
        ${row("RoofImage", ui.file(fieldOfFlag("roofImage"), f.roofImage), ceiling)}
        ${row("RoofOverhead", checkbox("roofOverhead"), ceiling)}
        ${row("OverheadOpacity", percentOrDefault("overheadOpacity"), { types: typesWith(type => type.overhead) })}
`;
}

function barsGroup(f, type) {
  const { slider, percent, checkbox, randomRows } = controlsFor(f);
  return group("sd:bars", "SectionBars",
    row("Bars", slider("bars", 1, barsUnit(type, f.bars)))
    + row("BarRatio", percent("barRatio"))
    + randomRows("bar")
    + row("BarsSolid", checkbox("barsSolid")),
    { types: typesWith(type => type.barsGroup), named: false });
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
    + row("ProximityDistance", slider("proximityDistance", 1, units)));
}

const closingEchoUnit = value => (Number(value) > 0 ? "" : text("Off"));

function passThroughGroup(f, type) {
  const { slider, checkbox } = controlsFor(f);
  const echoes = { types: typesWith(t => t.passThrough.echoes) };
  const walksOrEchoes = typesWith(t => t.passThrough.allowed || t.passThrough.echoes);
  return group("sd:pass", "SectionPassThrough",
    row("PassThrough", checkbox("passThrough", f.passThrough ?? walksByDefault(type)), { types: typesWith(t => t.passThrough.allowed) })
    + row("Echo", slider("echo", 1, "", { placeholder: defaultEcho(type) }), echoes)
    + row("ClosingEcho", slider("closingEcho", 1, closingEchoUnit(f.closingEcho)), echoes),
    { types: walksOrEchoes, named: false });
}

function sectionHtml(wallDoc, enabled) {
  const f = readDoorFlags(wallDoc);
  const units = unitsOf(wallDoc);
  return `
    ${ui.legend(text("Legend"), { toggle: { name: fieldOfFlag("enabled"), checked: enabled, hint: text("EnabledHint") } })}
    <div class="sd-toggles">
      ${toggle("slow-door-lockout-chk", f.lockout, "Lockout", "lockout")}
      ${toggle("slow-door-destroyed-chk", f.destroyed, "Destroyed")}
    </div>
    <p class="sd-warning" hidden></p>
    <div class="sd-body">
      <div class="sd-grid">${appearanceRows(f, units)}
      </div>
      ${barsGroup(f, wallDoc.animation?.type)}
      ${fragmentsGroup(f, units)}
      ${revolvingGroup(f)}
      ${airlockGroup(f)}
      ${proximityGroup(f, units, isProximityDoor(wallDoc))}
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
function wireDestroyed({ document: doc, session }, section) {
  const tick = section.querySelector(".slow-door-destroyed-chk");
  tick.addEventListener("change", () => session.act(() => {
    const { SECRET, DOOR: PLAIN } = CONST.WALL_DOOR_TYPES;
    const destroyed = tick.checked, current = Number(doc.door);
    const door = destroyed ? SECRET : Number(readFlag(doc, "doorTypeBefore")) || PLAIN;
    return writeFlags(doc, { destroyed, ...(destroyed && current !== SECRET && { doorTypeBefore: current }) }, { render: false }, { door });
  }, [DOOR, FIELDS.destroyed, FIELDS.doorTypeBefore]));
  return session.subscribe(() => { tick.checked = !!session.get(FIELDS.destroyed); }, [FIELDS.destroyed]);
}

function wireRerolls(section) {
  for (const button of section.querySelectorAll(".sd-reroll")) {
    const seed = section.querySelector(`[name="${fieldOfFlag(button.dataset.sdSeed)}"]`);
    button.addEventListener("click", () => kit.setFieldValue(seed, 1 + Math.floor(Math.random() * REROLL_MAX)));
  }
}

function showOnDoors(host, section) {
  const show = () => { section.hidden = !showsDoor(host.session); };
  show();
  return host.session.subscribe(() => { show(); host.fit(); }, [DOOR]);
}

export const doorSection = {
  ref: { module: MODULE_ID, id: "door" },
  window: "wall",
  place: "door",
  schema: doorSchema,
  when: showsSections,
  mount(target, host) {
    const { app, document: doc, session } = host;
    const section = document.createElement("fieldset");
    section.className = "slow-doors-config-fieldset sd-section";
    section.dataset.sdKey = "sd:main";
    section.innerHTML = sectionHtml(doc, showsSlowDoorsOn(session));
    section.querySelector(":scope > legend > .sd-legend-toggle").classList.add("slow-door-enabled-chk");
    target.append(section);
    followClosingEcho(section);
    cleanFields(section, session);
    wireRerolls(section);
    attachDoorMenu(host, section);
    ui.finish(app, section);
    const releases = [
      showOnDoors(host, section), wireDestroyed(host, section), wireMacroList(host, section), fillNewDoors(host), followPreviews(host),
      watchLockoutLength(host, section), watchRelevance(host, section), addLoopSwitch(host)
    ];
    return { destroy() { for (const release of releases) release(); } };
  }
};
