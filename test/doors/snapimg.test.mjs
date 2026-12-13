// the blast door image: closing applies the targets at once, opening animates normally
const attrs = open => [{ parent: mesh, attribute: "alpha", to: open ? 0 : 1 }, { parent: mesh.position, attribute: "y", to: open ? -50 : 0 }];
const mesh = { alpha: 0, position: { y: -50 } };
globalThis.CONFIG = { Wall: { animationTypes: { ascend: { animate(open) { return attrs(open); } }, slide: {}, swivel: {} } } };
const types = CONFIG.Wall.animationTypes, BLAST = "blast";
types[BLAST] = { ...types.ascend };
const ascendAnimate = types.ascend.animate;
types[BLAST].animate = function (open, ...rest) { const attributes = ascendAnimate.call(this, open, ...rest); if (open || !Array.isArray(attributes)) return attributes; for (const a of attributes) { try { if (a?.parent && a.attribute) a.parent[a.attribute] = a.to; } catch {} } return []; };
const opening = types[BLAST].animate.call(mesh, true), closing = types[BLAST].animate.call(mesh, false);
console.log(opening.length === 2 && closing.length === 0 && mesh.alpha === 1 && mesh.position.y === 0 ? "all passed" : "FAILED");
