import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { installFoundry } from '../../support/foundry.js';
import { loadFlags, loadSlowDoors, host } from '../../support/slow-doors.js';

// 1.47.16 Per-frame cost: door flags kept for the frame (and dropped on updateWall),
// door icon answers kept while tokens stand still, no extra token hiding per frame.
let env, SD, doorFlags;

beforeAll(async () => {
  env = installFoundry({ user: { id: 'me', isGM: true } });
  SD = await loadSlowDoors();
  ({ doorFlags } = await loadFlags());
});

describe('door flags', () => {
  const flags = {};
  const doc = { id: 'd', door: 1, getFlag: (_, k) => flags[k] };

  beforeEach(() => {
    Object.assign(flags, { enabled: true, bars: 2 });
    canvas.app.ticker.lastTime = 100;
    env.run('updateWall', doc, {});
  });

  it('are read once per frame', () => {
    const a = doorFlags(doc);
    expect(doorFlags(doc)).toBe(a);
    expect(a.bars).toBe(2);
  });

  it('give the same answer within a frame', () => {
    doorFlags(doc);
    flags.bars = 4;
    expect(doorFlags(doc).bars).toBe(2);
  });

  it('drop the kept answer on updateWall', () => {
    doorFlags(doc);
    flags.bars = 4;
    env.run('updateWall', doc, {});
    expect(doorFlags(doc).bars).toBe(4);
  });

  it('are read again in a new frame', () => {
    doorFlags(doc);
    flags.bars = 5;
    canvas.app.ticker.lastTime = 117;
    expect(doorFlags(doc).bars).toBe(5);
  });

  it('are not kept with no ticker', () => {
    doorFlags(doc);
    canvas.app.ticker.lastTime = undefined;
    flags.bars = 6;
    expect(doorFlags(doc).bars).toBe(6);
    expect(doorFlags(doc)).not.toBe(doorFlags(doc));
  });
});

describe('door icon answers', () => {
  let tok;
  const refresh = (t) => env.run('refreshToken', t);

  beforeEach(() => {
    tok = { id: 't', x: 100, y: 100, document: { elevation: 0 } };
    refresh(tok);
    host.doors.ensure({ id: 'd' }).caches.icon = { at: 0, v: true };
  });

  it('stay while a token refreshes in place', () => {
    refresh(tok);
    refresh(tok);
    expect(host.doors.get('d').caches.icon).toEqual({ at: 0, v: true });
  });

  it('drop when a token moves', () => {
    tok.x = 150;
    refresh(tok);
    expect(host.doors.get('d').caches.icon).toBeNull();
  });

  it('drop when a token rises', () => {
    tok.document.elevation = 10;
    refresh(tok);
    expect(host.doors.get('d').caches.icon).toBeNull();
  });

  it('drop on an unknown refresh', () => {
    refresh(undefined);
    expect(host.doors.get('d').caches.icon).toBeNull();
  });
});

it('adds no extra token hiding each frame', () => {
  expect(host.refreshOptions.tickRestrictVisibility).toBe(false);
});
