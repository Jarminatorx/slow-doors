import { typeOf } from "../types/registry.js";
import { doorAnimation } from "./door-state.js";
import { lightSourcesNow, sourcesReach } from "./perception.js";

// Whether a moving door can skip this frame on this client: none of its vision sources sees the area the door sweeps, and
// no light there could carry the door's shadow into view. A type that reveals reaches far beyond its doorway and never skips.
export function doorUnseen(doorDoc) {
  try {
    if (!canvas.visibility?.tokenVision) return false;
    if (typeOf(doorAnimation(doorDoc).animType).reveals) return false;
    const sources = [...(canvas.effects?.visionSources?.values?.() ?? canvas.effects?.visionSources ?? [])].filter(v => v?.active !== false);
    if (!sources.length) return false;
    // The swept area: the door's box grown by its length (a swinging leaf, a revolving drum, an airlock pod).
    const [x1, y1, x2, y2] = doorDoc.c;
    const r = Math.hypot(x2 - x1, y2 - y1);
    const box = { minX: Math.min(x1, x2) - r, minY: Math.min(y1, y2) - r, maxX: Math.max(x1, x2) + r, maxY: Math.max(y1, y2) + r };
    if (sourcesReach(lightSourcesNow(), box)) return false;
    for (const src of sources) {
      const poly = src.los ?? src.shape;
      if (!poly?.points) return false;                       // can't tell: animate
      const b = poly.bounds;
      if (b && (b.x > box.maxX || b.y > box.maxY || b.x + b.width < box.minX || b.y + b.height < box.minY)) continue;
      const pts = poly.points;
      for (let i = 0; i < pts.length; i += 2) {
        if (pts[i] >= box.minX && pts[i] <= box.maxX && pts[i + 1] >= box.minY && pts[i + 1] <= box.maxY) return false;
      }
      const probes = [[(box.minX + box.maxX) / 2, (box.minY + box.maxY) / 2], [box.minX, box.minY], [box.maxX, box.minY], [box.minX, box.maxY], [box.maxX, box.maxY]];
      if (typeof poly.contains === "function" && probes.some(([x, y]) => poly.contains(x, y))) return false;
    }
    return true;
  } catch { return false; }
}
