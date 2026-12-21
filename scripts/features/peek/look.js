import * as perceptive from "./perceptive.js";
import { typeOf } from "../../types/registry.js";
import { drawRestImages, wantsDoorImages } from "../../host/door-pictures.js";
import { doorAnimation, isOpen } from "../../host/door-state.js";
import { doors } from "../../host/doors.js";
import { run } from "../../host/movement.js";

const PEEK_MS = 300;

// Which side of the door the first peeking token is on (+1 / -1).
function peekSide(doorDoc, tokenIds) {
  const [x1, y1, x2, y2] = doorDoc.c;
  for (const id of tokenIds ?? []) {
    const t = canvas.tokens?.get?.(id) ?? doorDoc.parent?.tokens?.get?.(id)?.object;
    const c = t?.center;
    if (!c) continue;
    return Math.sign((x2 - x1) * (c.y - y1) - (y2 - y1) * (c.x - x1)) || 1;
  }
  return 1;
}

// Reads a door's peek and eases its look toward it. Pictures only: the seeing is Perceptive's.
export function updatePeek(doorDoc, { instant = false } = {}) {
  if (!canvas.ready || !doorDoc?.door) return;
  const p = perceptive.peek(doorDoc);
  const type = doorAnimation(doorDoc).animType;
  const wanted = !!p && !isOpen(doorDoc) && typeOf(type).peek && wantsDoorImages(doorDoc);
  const door = doors.ensure(doorDoc);
  let look = door.peek;
  if (!wanted && !look) return;
  look ??= { amount: 0, target: 0, at: 0.5, size: 0.1, side: 1, ticking: false };
  if (p) Object.assign(look, { at: p.at, size: p.size, side: peekSide(doorDoc, p.tokenIds) });
  look.target = wanted ? 1 : 0;
  door.peek = look;
  if (instant) {
    look.amount = look.target;
    if (!look.amount) door.peek = null;
    if (!doors.motions.has(doorDoc.id)) drawRestImages(doorDoc);
    return;
  }
  if (look.ticking) return;
  look.ticking = true;
  run(door, {
    picture: true,
    alive: () => door.peek === look,
    // By frame length toward a target that a new peek, or its end, may flip on the way.
    motion(_, frameMs) {
      const step = frameMs / PEEK_MS;
      look.amount = look.target > look.amount ? Math.min(look.amount + step, 1) : Math.max(look.amount - step, 0);
      return { openness: look.amount, done: look.amount === look.target };
    },
    onEnd(reason) {
      look.ticking = false;
      if (reason !== "complete" || look.amount !== 0) return;
      door.peek = null;
      if (!door.motion) drawRestImages(doorDoc);
    }
  });
}
