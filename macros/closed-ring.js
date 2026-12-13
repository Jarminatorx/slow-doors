// Slow Doors macro: Closed ring.
// Put it in a Sci-fi door's Macros list and tick Opened and Closing. When the
// door's pieces have landed and its Closed Ring is on (tokens can't slip
// through the ring), everyone sees the ring: faint glowing lines join the
// landed pieces (an energy fence), a soft circle shimmers on the floor under
// them, or both. It goes away as the door starts to close.
// Run it by hand with the door selected to switch the look on or off.
// Needs Sequencer (no JB2A needed: it draws its own shapes).
// Suits Sci-fi doors with Closed Ring on (Slow Doors 1.47.33 or later).
// @name Closed ring
// @folder Effects
// @img icons/svg/aura.svg
// @events opened, closing, manual
// @needs Sequencer
const LOOK = "both";          // "fence", "shimmer" or "both"
const COLOR = 0x66ccff;
const FENCE_WIDTH = 4;        // pixels
const FENCE_ALPHA = 0.6;
const SHIMMER_ALPHA = 0.18;   // how strong the floor circle is at its brightest
const SHIMMER_MS = 1600;      // one shimmer, bright to faint and back
const FADE_MS = 400;

const MODULE = game.modules.get("slow-doors");
const api = MODULE?.api;
if (!api?.doorPieces || foundry.utils.isNewerVersion("1.47.33", MODULE.version)) {
  return ui.notifications.warn("Slow Doors 1.47.33 or later is needed for this macro.");
}
if (!globalThis.Sequence) return ui.notifications.warn("Closed ring needs the Sequencer module.");
const doorDoc = (typeof door !== "undefined" ? door : null) ?? canvas.walls.controlled[0]?.document;
if (!doorDoc) return ui.notifications.warn("Run this from a door's Opened or Closing event, or select a door first.");
const ev = typeof event === "string" ? event : null;
const NAME = `slow-doors-ring-${doorDoc.id}`;
const stop = () => Sequencer.EffectManager.endEffects({ name: NAME });
const running = () => Sequencer.EffectManager.getEffects({ name: NAME }).length > 0;

if (ev === "closing" || (!ev && running())) return stop();
if (ev && ev !== "opened") return;
if (doorDoc.getFlag("slow-doors", "fragmentRing") !== true) {
  if (!ev) ui.notifications.warn("This door's Closed Ring is off.");
  return;
}

// Where the landed pieces are, around the middle of the doorway.
const [ax, ay, bx, by] = doorDoc.c;
const middle = { x: (ax + bx) / 2, y: (ay + by) / 2 };
const segments = (api.doorPieces(doorDoc)?.pieces ?? []).map(p => p.segment).filter(s => s?.length === 4);
if (segments.length < 2) return ui.notifications.warn("Closed ring: this door has no landed pieces to join.");
const ends = segments.map(([x1, y1, x2, y2]) => [{ x: x1, y: y1 }, { x: x2, y: y2 }]);
const all = ends.flat();
const radius = all.reduce((sum, p) => sum + Math.hypot(p.x - middle.x, p.y - middle.y), 0) / all.length;
const angleOf = ([p, q]) => Math.atan2((p.y + q.y) / 2 - middle.y, (p.x + q.x) / 2 - middle.x);
ends.sort((s, t) => angleOf(s) - angleOf(t));

await stop();   // never two rings on one door
const seq = new Sequence();
if (LOOK !== "fence") {
  seq.effect().name(NAME).atLocation(middle).persist().belowTokens()
    .shape("circle", { radius, fillColor: COLOR, fillAlpha: 1, lineSize: 2, lineColor: COLOR })
    .opacity(SHIMMER_ALPHA).fadeIn(FADE_MS).fadeOut(FADE_MS)
    .loopProperty("alphaFilter", "alpha", { from: 0.35, to: 1, duration: SHIMMER_MS / 2, pingPong: true });
}
if (LOOK !== "shimmer") {
  // One thin band across each gap, from a piece's nearer end to the next piece's.
  for (let i = 0; i < ends.length; i++) {
    const a = ends[i], b = ends[(i + 1) % ends.length];
    let best = null;
    for (const p of a) for (const q of b) {
      const d = Math.hypot(q.x - p.x, q.y - p.y);
      if (!best || d < best.d) best = { p, q, d };
    }
    if (best.d < 1) continue;   // pieces already touch
    const nx = -(best.q.y - best.p.y) / best.d * FENCE_WIDTH / 2, ny = (best.q.x - best.p.x) / best.d * FENCE_WIDTH / 2;
    const at = ({ x, y }) => [x - middle.x, y - middle.y];   // points are relative to the effect's place
    const points = [at({ x: best.p.x + nx, y: best.p.y + ny }), at({ x: best.q.x + nx, y: best.q.y + ny }),
      at({ x: best.q.x - nx, y: best.q.y - ny }), at({ x: best.p.x - nx, y: best.p.y - ny })];
    seq.effect().name(NAME).atLocation(middle).persist()
      .shape("polygon", { points, fillColor: COLOR, fillAlpha: 1 })
      .opacity(FENCE_ALPHA).fadeIn(FADE_MS).fadeOut(FADE_MS)
      .loopProperty("alphaFilter", "alpha", { from: 0.6, to: 1, duration: 300 + Math.random() * 400, pingPong: true });
  }
}
await seq.play();
