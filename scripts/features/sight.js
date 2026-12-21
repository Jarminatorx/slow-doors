import { typeOf } from "../types/registry.js";
import { forgetNearbyWalls } from "../host/door-shapes.js";
import { doorAnimation } from "../host/door-state.js";
import { registerHeightsProvider } from "../host/heights.js";
import { identifyEdgesWith, revealEdgeInclusion } from "../host/sweep.js";
import { wrap } from "../host/wrap.js";

export const revealIdentifyEdges = identifyEdgesWith(doc => typeOf(doorAnimation(doc).animType).mural !== null);

export const sight = {
  id: "sight",
  init() {
    // MIXED: it answers "not included" without asking the next wrapper, and libWrapper unregisters a WRAPPER that does.
    wrap("foundry.canvas.geometry.ClockwiseSweepPolygon.prototype._testEdgeInclusion", revealEdgeInclusion, "MIXED", { perf_mode: "FAST" });
    wrap("foundry.canvas.geometry.ClockwiseSweepPolygon.prototype._identifyEdges", revealIdentifyEdges, "WRAPPER", { perf_mode: "FAST" });
  },
  hooks: {
    setup: registerHeightsProvider,
    createWall: forgetNearbyWalls,
    updateWall: forgetNearbyWalls,
    deleteWall: forgetNearbyWalls
  }
};
