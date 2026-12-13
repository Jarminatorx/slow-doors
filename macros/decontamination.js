// Slow Doors macro: Decontamination.
// Put it in a door's Macros list and tick Pass-through. A token that walks
// through the door (a curtain, louvres, an airlock, a revolving door) glows
// for a few seconds, as if scanned or sprayed. Everyone sees the glow.
// Needs Token Magic FX. The mover owns their token, so no GM is needed.
// Suits Curtains (a shower curtain), Airlock and Revolving doors.
// @name Decontamination
// @folder Effects
// @img icons/svg/acid.svg
// @events passThrough
// @needs Token Magic FX
const COLOR = 0x66ff99;
const SECONDS = 3;
const FILTER_ID = "slowDoorsDecon";

const api = game.modules.get("slow-doors")?.api;
if (!api?.rattle) return ui.notifications.warn("Slow Doors 1.47.0 or later is needed for this macro.");
if (!globalThis.TokenMagic) return ui.notifications.warn("Decontamination needs the Token Magic FX module.");
// The token that walked through (Pass-through), or the selected token by hand.
const tokenObj = ((typeof token !== "undefined" && token) ? (token.object ?? token) : null) ?? canvas.tokens.controlled[0];
if (!tokenObj) return ui.notifications.warn("Run this from a door's Pass-through event, or select a token first.");

await TokenMagic.addFilters(tokenObj, [{
  filterType: "glow", filterId: FILTER_ID, outerStrength: 4, innerStrength: 0, color: COLOR, quality: 0.5, padding: 10,
  animated: { outerStrength: { active: true, loopDuration: 800, animType: "syncCosOscillation", val1: 1, val2: 5 } }
}]);
setTimeout(() => TokenMagic.deleteFilters(tokenObj, FILTER_ID), SECONDS * 1000);
