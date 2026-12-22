import { vi } from 'vitest';

const EDGE_OPTIONS = ['id', 'object', 'direction', 'type', 'light', 'darkness', 'move', 'sight', 'sound', 'threshold', 'priority'];

// As Foundry's Edge: the constructor takes the named options alone, so a copy loses any tag set on the edge.
export class Edge {
  constructor(a, b, options = {}) {
    for (const key of EDGE_OPTIONS) if (options[key] !== undefined) this[key] = options[key];
    this.a = a;
    this.b = b;
  }

  applyThreshold(type, origin, externalRadius = 0) {
    const d = this.threshold?.[type];
    const sense = this[type];
    if (!d || sense < 30) return false;
    const [ax, ay, bx, by] = [this.a.x, this.a.y, this.b.x, this.b.y];
    const len2 = (bx - ax) ** 2 + (by - ay) ** 2 || 1;
    const t = Math.min(Math.max(((origin.x - ax) * (bx - ax) + (origin.y - ay) * (by - ay)) / len2, 0), 1);
    const distance = Math.hypot(ax + (bx - ax) * t - origin.x, ay + (by - ay) * t - origin.y);
    return sense === 30 ? Math.max(distance - externalRadius, 0) < d : distance + externalRadius > d;
  }

  static identifyEdgeIntersections() {}

  recordIntersections() {}

  removeIntersections() {}
}

export class ColorMatrixFilter {
  brightness(amount) { this.amount = amount; }
}

export class Container {
  constructor() { this.children = []; this.parent = null; this.destroyed = false; }
  addChild(c) { c.parent?.removeChild?.(c); this.children.push(c); c.parent = this; return c; }
  removeChild(c) { this.children = this.children.filter((x) => x !== c); c.parent = null; }
  destroy() { this.destroyed = true; for (const c of this.children) c.destroyed = true; }
}

export class Graphics extends Container {
  constructor() { super(); this.visible = true; }
  clear() { this.poly = null; }
  lineStyle() {}
  beginFill() {}
  endFill() {}
  drawPolygon(p) { this.poly = p; }
}

export class Sprite extends Container {
  constructor(t) {
    super();
    this.texture = t; this.visible = true; this.scale = { x: 1, y: 1 }; this.anchor = { set() {} };
    this.position = { set: (x, y) => { this.x = x; this.y = y; } };
  }
}

export class Texture {
  constructor(base, frame) { this.baseTexture = base; this.frame = frame; }
  updateUvs() { this.uvs = (this.uvs ?? 0) + 1; }
  destroy() { this.gone = true; }
}

export class Point { constructor(x, y) { this.x = x; this.y = y; } }

export class Rectangle { constructor(x, y, w, h) { Object.assign(this, { x, y, width: w, height: h }); } }

const SENSE = { move: 20, sight: 20, light: 20, sound: 20 };

// Returns handles on the stubs: the hooks Slow Doors registered, the names it
// fired, the ticker functions it added, and a manual clock (step advances it
// and runs the tickers).
export function installFoundry({ settings = {}, modules = [], user = { id: 'me', isGM: false } } = {}) {
  const hooks = {};
  const fired = [];
  const tickers = new Set();
  const clock = { now: 0 };
  vi.spyOn(performance, 'now').mockImplementation(() => clock.now);

  globalThis.PIXI = { Point, Rectangle, Container, Graphics, Sprite, Texture, ColorMatrixFilter, UPDATE_PRIORITY: { HIGH: 25 } };
  globalThis.CONST = {
    EDGE_SENSE_TYPES: { NONE: 0, LIMITED: 10, NORMAL: 20, PROXIMITY: 30, DISTANCE: 40 },
    WALL_DOOR_STATES: { CLOSED: 0, OPEN: 1, LOCKED: 2 },
    WALL_DOOR_TYPES: { NONE: 0, DOOR: 1, SECRET: 2 },
  };
  globalThis.CONFIG = { Wall: { animationTypes: { slide: {}, ascend: {}, swivel: {} } } };
  globalThis.foundry = {
    canvas: { groups: { PrimaryCanvasGroup: { SORT_LAYERS: { TOKENS: 700, WEATHER: 1000 } } } },
    utils: { deepClone: structuredClone },
  };
  globalThis.Hooks = {
    on: (n, f) => (hooks[n] ??= []).push(f),
    once: (n, f) => (hooks[n] ??= []).push(f),
    callAll: vi.fn((n) => { fired.push(n); }),
  };
  globalThis.game = {
    settings: { settings: new Map(), get: (_, k) => settings[k] ?? false, register() {} },
    modules: new Map([['slow-doors', {}], ...modules]),
    user,
    i18n: { localize: (k) => k, format: (k) => k },
  };
  globalThis.canvas = {
    ready: true,
    edges: new Map(),
    primary: new Container(),
    scene: { levels: [] },
    dimensions: { size: 100 },
    app: { ticker: { add: (f) => tickers.add(f), remove: (f) => tickers.delete(f), addOnce() {} } },
    perception: { update() {}, initialize() {}, applyRenderFlags() {} },
    tokens: { placeables: [], controlled: [] },
    visibility: { tokenVision: true, testVisibility: () => true },
    walls: { placeables: [], get: () => null },
  };

  const run = (name, ...args) => { for (const f of hooks[name] ?? []) f(...args); };
  const step = (ms) => { clock.now += ms; for (const f of [...tickers]) f({ deltaMS: ms }); };
  return { hooks, fired, tickers, clock, run, step };
}

// A door from (0,0) to (200,0) with one image mesh in canvas.primary, its
// Edge in canvas.edges, and flags read from `flags`.
export function doorScene({ id = 'door1', c = [0, 0, 200, 0], animation = {}, flags = {} } = {}) {
  const doorFlags = { enabled: true, lockout: true, ...flags };
  const mesh = new Container();
  mesh.texture = { baseTexture: { valid: true }, frame: { x: 0, y: 0, width: 400, height: 300 } };
  mesh.scale = { x: 0.5, y: 0.1 }; mesh.renderable = true; mesh.elevation = 0; mesh.sort = 5;
  canvas.primary.addChild(mesh);
  const wallDoc = {
    id, c, ds: 0, door: 1, dir: 0, threshold: {}, ...SENSE,
    animation: { type: 'louvres', duration: 1000, strength: 1, direction: 1, ...animation },
    getFlag: (_, k) => doorFlags[k], flags: {},
  };
  wallDoc.object = {
    document: wallDoc,
    edge: new Edge({ x: c[0], y: c[1] }, { x: c[2], y: c[3] }, { id, ...SENSE }),
    doorControl: { icon: { tint: 0xffffff } },
    doorMeshes: [mesh],
  };
  wallDoc.parent = { walls: new Map([[id, wallDoc]]) };
  canvas.edges.set(id, wallDoc.object.edge);
  return { wallDoc, mesh, flags: doorFlags };
}
