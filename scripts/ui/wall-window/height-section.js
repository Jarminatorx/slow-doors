import { DOOR_FULL } from "../../core/heights.js";
import { fieldOfFlag, readFlag } from "../../host/flags.js";
import { WALL_PROFILE_HEIGHTS, doorBand, getWallBounds, wallBoundsUpdate } from "../../host/heights.js";
import { MODULE_ID } from "../../host/settings.js";
import { kit } from "../panel.js";
import { showsDoor, showsSections, showsSlowDoorsOn } from "./door-facts.js";
import { followPalette } from "./palette.js";
import { DOOR, FIELDS, HEIGHT_FIELDS, heightSchema } from "./schema.js";
import { text, unitsOf } from "./text.js";

const { ui } = kit;

const WALL_SPAN_SQUARES = 40;      // the sliders reach this far above the floor; a typed value may go further
const CURVE_MID_SQUARES = 4;       // at most this far up at halfway, so low heights stay easy to set
const curveFor = (lo, hi, grid) => ({ mid: lo + Math.min((hi - lo) / 4, CURVE_MID_SQUARES * grid) });
const NEGATIVE_SHARE = 0.2;        // of a slider whose range runs below 0
const scaleFor = (lo, hi, grid) => (lo < 0 && hi > 0
  ? { zeroAt: NEGATIVE_SHARE, curve: { mid: Math.min(hi / 4, CURVE_MID_SQUARES * grid) } }
  : { curve: curveFor(lo, hi, grid) });
// Steps finer near 0: on a 5 ft grid 0.1 under 2 ft, 0.5 under 20 ft, then 1.
const heightSnap = grid => v => {
  const a = Math.abs(v), unit = grid / 5;
  const st = a < 2 * unit ? 0.1 * unit : a < 20 * unit ? 0.5 * unit : unit;
  return Math.round(Math.round(v / st) * st * 1e6) / 1e6;
};

const numberOrNull = v => (Number.isFinite(v) ? v : null);
const keyOf = name => Object.keys(HEIGHT_FIELDS).find(key => HEIGHT_FIELDS[key] === name);

// Wall Profile keeps a wall's two heights, the lower one always as its bottom.
const wallHeights = {
  read(doc, name) {
    const { top, bottom } = getWallBounds(doc);
    return numberOrNull(name === HEIGHT_FIELDS.wallTop ? top : bottom);
  },
  toUpdate(changes, doc) {
    const now = getWallBounds(doc);
    const { [HEIGHT_FIELDS.wallTop]: top = now.top, [HEIGHT_FIELDS.wallBottom]: bottom = now.bottom } = changes;
    const ends = [bottom ?? -Infinity, top ?? Infinity];
    return wallBoundsUpdate(Math.min(...ends), Math.max(...ends));
  }
};

const FULL_ENDS = new Map([[Infinity, DOOR_FULL], [-Infinity, -DOOR_FULL]]);
const doorHeights = {
  read(doc, name) {
    const value = readFlag(doc, keyOf(name));
    return FULL_ENDS.get(value) ?? value;
  },
  toUpdate: changes => Object.fromEntries(Object.entries(changes).map(([name, value]) => [fieldOfFlag(keyOf(name)), value]))
};

const LIMIT_NOTE = `<p class="sd-limit" hidden></p>`;
const roundHeight = v => Math.round(v * 1e6) / 1e6;
const isFull = v => v !== "" && Math.abs(Number(v)) >= DOOR_FULL;

// Set once as the window opens, so a slider moves only with its own number. Door rows share Wall Top's scale.
function rangesFor(opened, span) {
  const floor = Math.max(opened.wallBottom ?? 0, 0);
  const low = opened.wallBottom === null || opened.wallBottom < 0 ? -span : floor;
  return { above: [low, floor + span], wallBottom: [-span, floor + span] };
}

function heightRows(doc, session, { grid, span }) {
  const at = Object.fromEntries(Object.entries(HEIGHT_FIELDS).map(([key, name]) => [key, session.get(name) ?? null]));
  const ranges = rangesFor(at, span);
  const ends = {
    wallTop: { at: "max", value: null, label: "∞" },
    wallBottom: { at: "min", value: null, label: "-∞" },
    doorTop: { at: "max", value: DOOR_FULL, label: "∞" },
    doorBottom: { at: "min", value: -DOOR_FULL, label: "-∞" }
  };
  const control = key => {
    const [min, max] = ranges[key] ?? ranges.above;
    return ui.range(HEIGHT_FIELDS[key], at[key] ?? "", { min, max, step: grid >= 5 ? 0.1 : 0.01, unit: unitsOf(doc), ...scaleFor(min, max, grid), snap: heightSnap(grid), free: true, end: ends[key] });
  };
  const row = (labelKey, key, door = false) => ui.row(text(labelKey), text(`${labelKey}Hint`), control(key) + (door ? LIMIT_NOTE : ""),
    { attrs: { "data-sd-door": door, "data-sd-height-row": key } });
  return row("WallTop", "wallTop") + row("WallBottom", "wallBottom") + row("DoorTop", "doorTop", true) + row("DoorBottom", "doorBottom", true);
}

/** Keeps the door rows' Auto values and limit notes in step with the wall as the fields show it. */
function followWall(doc, fieldset, { grid, fit }) {
  const tidy = heightSnap(grid);
  const field = key => fieldset.querySelector(`[name="${HEIGHT_FIELDS[key]}"]`);
  const handle = key => kit.weightedOf(field(key));
  const num = key => { const { value } = field(key); return value === "" ? null : Number(value); };
  const bandNow = () => doorBand(doc, {
    wallBottom: num("wallBottom") ?? -Infinity, wallTop: num("wallTop") ?? Infinity, doorBottom: num("doorBottom"), doorTop: num("doorTop")
  });
  const isLimited = (key, now) => {
    const { value } = field(key);
    return value !== "" && !isFull(value) && Math.abs(Number(value) - now) > 1e-6;
  };
  const noteLimit = (key, now) => {
    const note = field(key).closest("[data-sd-height-row]").querySelector(".sd-limit"), limited = isLimited(key, now);
    if (limited) note.textContent = game.i18n.format("SLOWDOORS.WallConfig.LimitedTo", { height: `${roundHeight(now)} ${unitsOf(doc)}`.trim() });
    if (note.hidden !== limited) return;
    note.hidden = !limited;
    fit();
  };
  const sync = () => {
    const band = bandNow();
    for (const [key, auto, now] of [["doorBottom", band.autoBottom, band.bottom], ["doorTop", band.autoTop, band.top]]) {
      if (field(key).value === "") handle(key).setDefault(Number.isFinite(auto) ? tidy(auto) : null);
      noteLimit(key, now);
    }
  };
  // An edit of a door row itself saves the height that applies. One that the wall limits later keeps its number.
  const holdToWall = key => {
    const now = bandNow()[key === "doorTop" ? "top" : "bottom"];
    if (!isLimited(key, now)) return;
    field(key).value = String(roundHeight(now));
    handle(key).refresh();
  };
  // An edit previews on the wall itself, where one end past the other would overwrite the other's number.
  const stopAtOtherEnd = key => {
    const bottom = num("wallBottom"), top = num("wallTop");
    if (bottom === null || top === null || bottom <= top) return;
    field(key).value = String(key === "wallTop" ? bottom : top);
    handle(key).refresh();
  };
  for (const key of ["wallTop", "wallBottom"]) field(key).addEventListener("input", () => stopAtOtherEnd(key));
  for (const key of Object.keys(HEIGHT_FIELDS)) {
    field(key).addEventListener("input", sync);
    field(key).addEventListener("change", () => {
      if (key === "doorTop" || key === "doorBottom") holdToWall(key);
      sync();
    });
  }
  sync();
  return {
    rows: Object.fromEntries(Object.keys(HEIGHT_FIELDS).map(key => [key, field(key)])),
    read: (wall, key) => (key.startsWith("wall") ? wallHeights : doorHeights).read(wall, HEIGHT_FIELDS[key]),
    show(key, value) {
      field(key).value = value ?? "";
      handle(key).refresh();
      sync();
    }
  };
}

// The door rows show on doors, dimmed while Slow Doors is off for the door.
function showDoorRows(session, fieldset) {
  const isDoor = showsDoor(session), isOn = showsSlowDoorsOn(session);
  for (const el of fieldset.querySelectorAll("[data-sd-door]")) { el.hidden = !isDoor; kit.dim(el, "slow-doors-off", !isOn); }
}

// Blank means no limit on a wall row and Auto on a door row, whose value then shows greyed in the box.
export const heightSection = {
  ref: { module: MODULE_ID, id: "heights" },
  window: "wall",
  place: "heights",
  standsInFor: [WALL_PROFILE_HEIGHTS],
  schema: heightSchema,
  stores: { wallHeights, doorHeights },
  when: showsSections,
  mount(target, host) {
    const { app, document: doc, session } = host;
    const grid = Number(doc.parent?.grid?.distance ?? canvas.scene?.grid?.distance) || 5;
    const scale = { grid, span: WALL_SPAN_SQUARES * grid };
    const fieldset = ui.section("sd:height", text("HeightLegend"), ui.grid(heightRows(doc, session, scale)), { cls: "sd-height" });
    target.append(fieldset);
    ui.finish(app, fieldset);
    const heights = followWall(doc, fieldset, { grid, fit: () => host.fit() });
    showDoorRows(session, fieldset);
    const releases = [
      followPalette({ app, onRedraw: listener => host.onRedraw(listener) }, fieldset, heights),
      session.subscribe(() => { showDoorRows(session, fieldset); host.fit(); }, [DOOR, FIELDS.enabled]),
      // The one height that preceded Door Top and Bottom goes with their first edit, and comes back with them on close.
      session.subscribe(changes => {
        if (changes.some(({ phase, origin }) => phase === "change" && origin === "user")) session.set(FIELDS.doorHeight, null);
      }, [HEIGHT_FIELDS.doorTop, HEIGHT_FIELDS.doorBottom])
    ];
    return { destroy() { for (const release of releases) release(); } };
  }
};
