import { registerHeightsProvider } from "../host/heights.js";
import { identifyEdgesWith, revealEdgeInclusion } from "../host/sweep.js";
import { wrap } from "../host/wrap.js";
import { forgetNearbyWalls } from "../doors/door-shapes.js";
import { doorType } from "../doors/door-state.js";

export const revealIdentifyEdges = identifyEdgesWith(doc => doorType(doc).mural !== null);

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
