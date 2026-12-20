import { doorScene, Edge, installFoundry } from './foundry.js';
import { loadSlowDoors } from './slow-doors.js';

export const flush = () => new Promise((r) => setTimeout(r, 0));

// Lets the animations that ended in those steps resolve their promises.
export async function play(env, count, ms = 100) {
  for (let i = 0; i < count; i++) env.step(ms);
  await flush();
}

const SENSE = { move: 20, sight: 20, light: 20, sound: 20 };

// The standard door scene with libWrapper present, Slow Doors loaded and its
// init hook run. canvas.scene is the door's parent, as in Foundry. reset()
// cancels every animation and puts the door, its flags and its mesh back as
// loaded, shut, with the given animation and flags (and canvas.dimensions,
// when given).
export async function animatedDoor({ settings, modules, user, penumbra } = {}) {
  const env = installFoundry({ settings, modules, user });
  const scene = doorScene();
  scene.wallDoc.parent.levels = [];
  canvas.scene = scene.wallDoc.parent;
  const SD = await loadSlowDoors({ libWrapper: { isActive: () => true, register: () => true }, penumbra });
  env.run('init');
  const { wallDoc, mesh, flags } = scene;
  const meshKeys = new Set(Object.keys(mesh));
  const meshAsLoaded = { renderable: mesh.renderable, elevation: mesh.elevation, sort: mesh.sort, texture: mesh.texture };
  const scaleAsLoaded = { ...mesh.scale };
  const flagsAsLoaded = { ...flags };

  const reset = ({ animation = {}, flags: set = {}, dimensions } = {}) => {
    // resetAllAnimations alone keeps the door's last pieces for api.doorPieces.
    SD.forgetDoor(wallDoc.id);
    SD.api.resetAllAnimations();
    for (const k of Object.keys(flags)) delete flags[k];
    Object.assign(flags, flagsAsLoaded, set);
    Object.assign(wallDoc, { ds: 0, door: 1, flags: {} });
    wallDoc.animation = { type: 'louvres', duration: 1000, strength: 1, direction: 1, ...animation };
    Object.assign(wallDoc.object.edge, SENSE);
    for (const k of Object.keys(mesh)) if (!meshKeys.has(k)) delete mesh[k];
    Object.assign(mesh, meshAsLoaded, { scale: { ...scaleAsLoaded } });
    for (const c of [...canvas.primary.children]) if (c !== mesh) canvas.primary.removeChild(c);
    wallDoc.object.doorMeshes = [mesh];
    canvas.tokens.placeables = [];
    if (dimensions) canvas.dimensions = { ...dimensions };
  };
  return { env, SD, ...scene, reset };
}

export function listDoor(wallDoc) {
  canvas.walls = { placeables: [{ isDoor: true, id: wallDoc.id, document: wallDoc }], get: (id) => (id === wallDoc.id ? { document: wallDoc } : null) };
  canvas.scene.grid = { distance: 5 };
  canvas.dimensions = { size: 100, distance: 5, distancePixels: 20 };
}

// A door with no image on a 100px doorway, Slow Doors loaded without libWrapper
// and its init hook never run.
export async function bareDoor(type) {
  const env = installFoundry({ user: { id: 'me', isGM: true } });
  const flags = { enabled: true };
  const wallDoc = {
    id: 'door1', c: [0, 0, 100, 0], ds: 0, door: 1, dir: 0, threshold: {}, move: 20, sight: 20, light: 20, sound: 20,
    animation: { type, duration: 1000, strength: 1, direction: 1 }, getFlag: (_, k) => flags[k], flags: {},
  };
  wallDoc.object = { edge: new Edge({ x: 0, y: 0 }, { x: 100, y: 0 }, { id: 'door1', move: 20, sight: 20, light: 20, sound: 20 }) };
  wallDoc.parent = { walls: new Map([['door1', wallDoc]]), levels: [] };
  canvas.scene = wallDoc.parent;
  canvas.edges.level = { id: 'L1' };
  canvas.edges.set('door1', wallDoc.object.edge);
  const SD = await loadSlowDoors();
  return { env, SD, wallDoc };
}
