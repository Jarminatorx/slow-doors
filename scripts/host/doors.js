import { deleteEdgeEverywhere } from "./edges.js";
import { dropImages } from "./images.js";
import { dropRoof } from "./roofs.js";

const freshCaches = () => ({
  seenState: undefined,   // the wall's `ds` when this client last saw it change
  seeThrough: undefined,  // its last see-through answer
  near: undefined,        // whether tokens were near at proximity check number `nearCheck`
  nearCheck: undefined,
  reach: undefined,       // { light, sound }: the boxes its edges covered on its last frame
  edgeFrame: undefined,   // when its edges last moved
  icon: null,             // { at, v }: the last answer of its icon's retest
  revealLimits: null,     // { key, value }
  roomWalls: null         // { key, value }
});

// A door on this client. What it has placed: `edges`, `pieces`, `images`, `roof`. What it remembers: `motion`, `peek`, `caches`.
class Door {
  #ledger;
  #edges = [];

  constructor(ledger, doc) {
    this.#ledger = ledger;
    this.id = doc.id;
    this.doc = doc;
    this.motion = null;   // { targetState, openness, duration, slam, graphic, cancel(reason), reapply() }: its running transition
    this.pieces = null;   // { info, laid, drawn }: what its panel last laid, for api.doorPieces; null with no panel
    this.images = null;
    this.roof = null;
    this.peek = null;     // { amount, target, at, size, side, ticking }
    this.caches = freshCaches();
  }

  // The ids of the edges placed for it, in the order laid. addEdge and clearPanel alone change them, with the index.
  get edges() { return this.#edges; }

  // `tag`: a reveal edge's tag. `band`: a piece's or lintel's own heights. `piece`: a door piece, which Wall Murals may draw.
  addEdge(id, tag = null, band = null, piece = false) {
    this.#edges.push(id);
    this.#ledger.placed.set(id, { door: this, tag, band, piece });
  }

  /** Takes the door's panel away. Answers whether it had edges. */
  clearPanel() {
    const { placed, release } = this.#ledger;
    const had = this.#edges.length > 0;
    for (const id of this.#edges) {
      release.edge(id);
      placed.delete(id);
    }
    this.#edges = [];
    this.pieces = null;
    return had;
  }

  /** Takes away everything the door has placed. Its motion, peek and caches stay. */
  strip() {
    const { release } = this.#ledger;
    this.clearPanel();
    if (this.images) release.images(this);
    if (this.roof) release.roof(this);
    this.images = null;
    this.roof = null;
  }
}

// The doors that are moving, read as a Map from door id to motion.
class Motions {
  #records;

  constructor(records) { this.#records = records; }

  get(id) { return this.#records.get(id)?.motion ?? undefined; }
  has(id) { return !!this.#records.get(id)?.motion; }
  get size() {
    let count = 0;
    for (const door of this.#records.values()) if (door.motion) count++;
    return count;
  }
  *entries() { for (const door of this.#records.values()) if (door.motion) yield [door.id, door.motion]; }
  *keys() { for (const door of this.#records.values()) if (door.motion) yield door.id; }
  *values() { for (const door of this.#records.values()) if (door.motion) yield door.motion; }
  forEach(fn, thisArg) { for (const [id, motion] of this.entries()) fn.call(thisArg, motion, id, this); }
  [Symbol.iterator]() { return this.entries(); }
}

// `release`: { edge(edgeId), images(door), roof(door) }, each taking its thing off the canvas.
export class Doors {
  #records = new Map();
  #ledger;

  constructor(release) {
    this.#ledger = { placed: new Map(), release };
    this.motions = new Motions(this.#records);
  }

  get(id) { return this.#records.get(id); }

  // Wall ids repeat across copied scenes, so a record follows the document it was last asked for with.
  ensure(doc) {
    let door = this.#records.get(doc.id);
    if (!door) this.#records.set(doc.id, door = new Door(this.#ledger, doc));
    else door.doc = doc;
    return door;
  }

  /** A placed edge's { door, tag, band, piece }, by id: a sweep may hold a copy of the edge. */
  edge(id) { return this.#ledger.placed.get(id); }

  get edgeCount() { return this.#ledger.placed.size; }

  [Symbol.iterator]() { return this.#records.values(); }

  /** The door is gone: its motion ends, then its edges, images and roof go, then its record. */
  dispose(id) {
    const door = this.#records.get(id);
    if (!door) return;
    door.motion?.cancel("cancelled");
    door.motion = null;
    door.strip();
    this.#records.delete(id);
  }

  disposeAll() {
    for (const id of [...this.#records.keys()]) this.dispose(id);
  }
}

// This client's doors. Nothing here is persisted.
export const doors = new Doors({ edge: deleteEdgeEverywhere, images: dropImages, roof: dropRoof });
