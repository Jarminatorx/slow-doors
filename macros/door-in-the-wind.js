// Slow Doors macro: Door in the wind.
// Run it from the hotbar to start a wind: the doors named in DOORS (or the
// selected doors) rattle now and then, by random amounts, for everyone. Run it
// again to stop. Only closed doors rattle; open or moving ones wait.
// The wind blows from your computer, so it stops if you reload. Best run by
// the GM.
// Suits doors Slow Doors runs (not Blast or Revolving doors).
// @name Door in the wind
// @folder Sound and shake
// @img icons/svg/daze.svg
// @events manual
const DOORS = [];            // door names; empty: the selected doors
const EVERY = [2, 7];        // seconds between gusts (shortest, longest)
const STRENGTH = [0.05, 0.3];
const GUST_SOUND = "";       // a wind file to play on strong gusts; blank for none

const api = game.modules.get("slow-doors")?.api;
if (!api?.rattle) return ui.notifications.warn("Slow Doors 1.47.0 or later is needed for this macro.");

// One wind per computer, kept until it's stopped or the page reloads.
const wind = globalThis.slowDoorsWind;
if (wind) { clearTimeout(wind.timer); delete globalThis.slowDoorsWind; return ui.notifications.info("The wind drops."); }

const ids = DOORS.length
  ? DOORS.map(n => api.findDoor(n)?.id).filter(Boolean)
  : canvas.walls.controlled.filter(w => w.document.door).map(w => w.id);
if (!ids.length) return ui.notifications.warn("Select some doors first, or list their names in DOORS.");

const between = ([a, b]) => a + Math.random() * (b - a);
const state = (globalThis.slowDoorsWind = { timer: null });
const gust = () => {
  const strength = between(STRENGTH);
  for (const id of ids) if (Math.random() < 0.7) api.rattle(id, { times: 1 + Math.round(strength * 6), strength });
  if (GUST_SOUND && strength > (STRENGTH[0] + STRENGTH[1]) / 2) {
    foundry.audio.AudioHelper.play({ src: GUST_SOUND, volume: strength, autoplay: true, loop: false }, true);
  }
  state.timer = setTimeout(gust, between(EVERY) * 1000);
};
gust();
ui.notifications.info(`The wind rises around ${ids.length} door${ids.length > 1 ? "s" : ""}. Run the macro again to stop it.`);
