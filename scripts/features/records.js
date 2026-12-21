import { doors } from "../host/doors.js";
import { forgetFlags } from "../host/flags.js";

export const records = {
  id: "records",
  hooks: {
    // Ticker callbacks outlive the scene: every motion ends before the canvas it draws into goes away.
    canvasTearDown: () => doors.disposeAll(),
    canvasReady: () => doors.disposeAll(),
    updateWall: forgetFlags
  }
};
