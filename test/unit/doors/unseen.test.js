import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { installFoundry } from '../../support/foundry.js';
import { host, loadSlowDoors } from '../../support/slow-doors.js';


beforeAll(async () => {
  installFoundry({ user: { id: 'me', isGM: true } });
  await loadSlowDoors();
});

const rect = (x, y, w, h) => ({
  points: [x, y, x + w, y, x + w, y + h, x, y + h],
  bounds: { x, y, width: w, height: h },
  contains: (px, py) => px >= x && px <= x + w && py >= y && py <= y + h,
});
const door = (type) => ({ c: [1000, 1000, 1100, 1000], animation: { type } });

describe('a moving door nobody here can see (1.34)', () => {
  let token;

  beforeEach(() => {
    token = { active: true, los: rect(0, 0, 500, 500) };
    canvas.visibility = { tokenVision: true };
    canvas.effects = { visionSources: new Map([['t', token]]), lightSources: new Map() };
  });

  it("is skipped when far from the token's view with no lights", () => {
    expect(host.doorUnseen(door('swing'))).toBe(true);
  });

  it('is animated when the view reaches the swept area', () => {
    token.los = rect(0, 0, 1050, 1050);
    expect(host.doorUnseen(door('swing'))).toBe(false);
  });

  it('is animated when a light reaches it (its shadow may show in view)', () => {
    canvas.effects.lightSources.set('l', { active: true, data: { x: 1200, y: 1000, radius: 300 } });
    expect(host.doorUnseen(door('swing'))).toBe(false);
  });

  it('never skips reveal doors', () => {
    expect(host.doorUnseen(door('garage'))).toBe(false);
  });

  it('is animated without token vision', () => {
    canvas.visibility.tokenVision = false;
    expect(host.doorUnseen(door('swing'))).toBe(false);
  });

  it('is animated for a GM with no token', () => {
    canvas.effects.visionSources.clear();
    expect(host.doorUnseen(door('swing'))).toBe(false);
  });
});
