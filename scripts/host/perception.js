import { unionBox } from "../core/segment.js";
import { doorEdgeCollections } from "./edges.js";
import { quality } from "./settings.js";

// Switches under test for refreshPerception and the frame path; they reset on reload. api.setRefreshOption(name, value)
// turns one off, to find which calls are needed.
export const refreshOptions = {
  perceptionInitialize: true,   // canvas.perception.initialize() — probably duplicates the initialize* flags
  visibilityCalls: true,        // canvas.visibility.refreshVisibility() + restrictVisibility() on start/end frames
  tokenVisionInit: true,        // per-token initializeVisionSource()
  tokenVisibilityFlags: true,   // per-token refreshVisibility render flag + applyRenderFlags()
  onEdgeChange: true,           // private WallDocument#_onEdgeChange on the real door
  // canvas.visibility.restrictVisibility() on every frame. Off: the door's tick runs before Foundry's render pass of the
  // same frame, and that pass hides tokens with the fresh polygons.
  tickRestrictVisibility: false
};

// The heavy, scene-wide recompute, for the start and the end of a movement. Every call beyond perception.update() is
// under test through refreshOptions.
export function refreshPerception(doorDoc = null) {
  if (refreshOptions.perceptionInitialize) canvas.perception.initialize();
  // Required: every source's polygon is run again against the changed edges.
  canvas.perception.update({
    initializeVision: true, refreshVision: true, refreshVisionSources: true,
    initializeLighting: true, refreshLighting: true, initializeLightSources: true, refreshLightSources: true,
    initializeSounds: true, refreshSounds: true,
    refreshOcclusion: true
  });
  // The queued flags apply now, so the start and the end state show at once.
  canvas.perception.applyRenderFlags?.();
  if (refreshOptions.visibilityCalls) {
    // CanvasVisibility is apart from PerceptionManager: refreshVisibility() updates vision and fog, restrictVisibility() shows and hides tokens.
    canvas.visibility?.refreshVisibility?.();
    canvas.visibility?.restrictVisibility?.();
  }
  if (refreshOptions.tokenVisionInit || refreshOptions.tokenVisibilityFlags) {
    for (const token of canvas.tokens.placeables) {
      if (refreshOptions.tokenVisionInit) token.initializeVisionSource?.();
      if (refreshOptions.tokenVisibilityFlags) {
        // The render-flag path token movement uses.
        token.renderFlags?.set?.({ refreshVisibility: true });
        token.applyRenderFlags?.();
      }
    }
  }
  if (doorDoc && refreshOptions.onEdgeChange) {
    // A placed edge has no Wall, so it never triggers WallDocument#_onEdgeChange. The real door's reaches that refresh
    // path. A private call, best effort.
    try { doorDoc._onEdgeChange?.(); } catch (err) { /* best-effort */ }
  }
}

// When the lights and the sounds were last rebuilt for a moving door, whichever door it was.
let lastLightFrame = 0, lastSoundFrame = -Infinity;

// One frame of a moving door: vision always, lights and sounds only when one reaches what the door moved on this frame
// or the last, and no oftener than the quality level allows. An edge leaving a light's reach must clear its shadow too.
// Occlusion does not depend on doors. The door's last frame refreshes everything.
export function movingDoorRefresh(door = null) {
  const now = performance.now();
  let wantLights = true, wantSounds = true;
  if (door) {
    const box = { light: placedBox(door, "light"), sound: placedBox(door, "sound") };
    const { caches } = door;
    const prev = caches.reach;
    caches.reach = box;
    wantLights = sourcesReach(lightSourcesNow(), unionBox(box.light, prev?.light));
    wantSounds = sourcesReach(soundSourcesNow(), unionBox(box.sound, prev?.sound));
  }
  const q = quality();
  const cap = q.lightMs;
  const lights = wantLights && (cap <= 0 || now - lastLightFrame >= cap);
  const soundCap = Number(q.soundMs) || 0;
  if (wantSounds && soundCap > 0) {
    if (now - lastSoundFrame >= soundCap) lastSoundFrame = now; else wantSounds = false;
  }
  if (lights) lastLightFrame = now;
  canvas.perception.update({
    initializeVision: true, refreshVision: true, refreshVisionSources: true,
    ...(lights ? { initializeLighting: true, refreshLighting: true, initializeLightSources: true, refreshLightSources: true } : {}),
    ...(wantSounds ? { initializeSounds: true, refreshSounds: true } : {})
  });
}

// The box around a door's own segment and the edges it has placed that block `sense`.
function placedBox(door, sense) {
  const doorDoc = door.doc;
  const NONE = CONST.EDGE_SENSE_TYPES.NONE;
  let box = null;
  const grow = (x, y) => {
    if (!box) box = { minX: x, minY: y, maxX: x, maxY: y };
    else { box.minX = Math.min(box.minX, x); box.minY = Math.min(box.minY, y); box.maxX = Math.max(box.maxX, x); box.maxY = Math.max(box.maxY, y); }
  };
  const [x1, y1, x2, y2] = doorDoc.c;
  grow(x1, y1); grow(x2, y2);                       // its own edge changes sense at the start and end
  const collection = doorEdgeCollections(doorDoc)[0];
  for (const id of door.edges) {
    const e = collection?.get?.(id);
    if (!e?.a || (e[sense] ?? NONE) === NONE) continue;
    grow(e.a.x, e.a.y); grow(e.b.x, e.b.y);
  }
  return box;
}

// The light and darkness sources on the canvas, or null when this Foundry does not expose them: then always refresh.
export function lightSourcesNow() {
  const fx = canvas.effects;
  if (!fx?.lightSources) return null;
  return [...(fx.lightSources.values?.() ?? fx.lightSources), ...(fx.darknessSources?.values?.() ?? fx.darknessSources ?? [])];
}

function soundSourcesNow() {
  const sounds = canvas.sounds?.placeables;
  if (!Array.isArray(sounds)) return null;
  return sounds.map(s => s.source).filter(Boolean);
}

// Whether any source's radius reaches the box. An unknown source or radius counts as reaching: a refresh too many
// beats a stale shadow.
export function sourcesReach(sources, box) {
  if (!sources) return true;
  if (!box) return false;
  for (const src of sources) {
    if (src?.active === false) continue;
    const d = src?.data ?? src;
    const x = Number(d?.x), y = Number(d?.y), r = Number(d?.radius ?? src?.radius);
    if (!Number.isFinite(x) || !Number.isFinite(y) || !(r >= 0)) return true;
    const dx = Math.max(box.minX - x, 0, x - box.maxX), dy = Math.max(box.minY - y, 0, y - box.maxY);
    if (dx * dx + dy * dy <= r * r) return true;
  }
  return false;
}

const MANY_EDGES = 12;

// A moving door's edges move at most as often as the quality level says, a door with many edges less often. Its
// picture still moves every frame.
export function edgesDue(door, now) {
  const q = quality();
  const ms = door.edges.length >= MANY_EDGES ? q.manyEdgeMs : q.edgeMs;
  if (!(ms > 0)) return true;
  if (now - (door.caches.edgeFrame ?? -Infinity) < ms) return false;
  door.caches.edgeFrame = now;
  return true;
}

// The refresh of a frame between a movement's first and last.
export function movingRefresh(door) {
  movingDoorRefresh(door);
  // Shows and hides tokens by the polygons already computed.
  if (refreshOptions.tickRestrictVisibility) canvas.visibility?.restrictVisibility?.();
}
