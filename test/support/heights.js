import { Container, doorScene, Edge, installFoundry } from './foundry.js';
import { host, loadSlowDoors } from './slow-doors.js';

import { api as wallProfileApi } from './wall-profile.js';

export { token, api as wallProfileApi } from './wall-profile.js';

// Gives a hand-made edge the band a door's panel would give it: on the door's record, and in Wall Profile's registry.
export function giveBand(doorDoc, edge, band) {
  host.doors.ensure(doorDoc).addEdge(edge.id, null, band);
  wallProfileApi.registerEdge(edge.id, { bottom: band.bottom, top: band.top, role: band.lintel ? 'lintel' : 'piece', wallId: doorDoc.id });
}

export const coords = [0, 0, 200, 0];
export const sense = { move: 20, sight: 20, light: 20, sound: 20 };

const leaf = (animType) => ({ animType, strength: 1, direction: 1, isDoubleDoor: false, duration: 1000 });
export const cfgs = {
  swing: leaf('swing'),
  ascend: leaf('ascend'),
  curtains: leaf('curtains'),
  louvres: leaf('louvres'),
  revolving: leaf('revolving'),
  scifi: { animType: 'scifi', direction: 1, duration: 1000 },
  blast: { animType: 'blast', direction: 1, duration: 1000 },
  airlock: { animType: 'airlock', direction: 1, duration: 1000, isDoubleDoor: false },
};

class Graphics extends Container {
  constructor() { super(); this.visible = true; }
  clear() { this.poly = null; }
  lineStyle() {}
  beginFill() {}
  endFill() {}
  drawPolygon(p) { this.poly = p; }
}

// The one-door scene the 1.44 height suites share: Wall Profile heights on,
// Penumbra reading height bounds (so the sweep wrappers
// run), quality High.
export async function loadHeights() {
  const env = installFoundry({
    settings: { quality: 'high' },
    modules: [['penumbra', { active: true, api: {} }]],
  });
  PIXI.Graphics = Graphics;
  const { wallDoc, flags } = doorScene();
  Object.defineProperty(canvas, 'scene', {
    get: () => { wallDoc.parent.levels ??= []; return wallDoc.parent; },
    configurable: true,
  });
  await loadSlowDoors({ penumbra: 'real' });
  env.run('init');
  canvas.walls = { placeables: [{ isDoor: true, id: 'door1', document: wallDoc }], get: (id) => (id === 'door1' ? { document: wallDoc } : null) };
  canvas.scene.grid = { distance: 5 };
  canvas.dimensions = { size: 100, distance: 5, distancePixels: 20 };

  return {
    env, wallDoc, flags,
    reset() {
      for (const k of Object.keys(flags)) delete flags[k];
      Object.assign(flags, { enabled: true, lockout: true });
      globalThis.WALL_BOUNDS = {};
      globalThis.WALL_HEIGHT_ON = true;
      wallDoc.ds = 0;
    },
    setWall(bottom, top) { globalThis.WALL_BOUNDS = { door1: { bottom, top } }; },
    animate(type) { wallDoc.animation = { type, duration: 1000, strength: 1, direction: 1 }; },
    shape(openness, type = wallDoc.animation.type) { return host.panelShape(host.doorView(wallDoc, { coords, animation: cfgs[type], bars: [] }), openness); },
    place(shape) { host.placeShape(host.doors.ensure(wallDoc), shape, { ...sense }); },
    edges(pred = () => true) { return [...canvas.edges.values()].filter(pred); },
  };
}
