import { beforeAll, describe, expect, it } from 'vitest';
import { animatedDoor, listDoor } from '../../support/animation.js';

let env, SD, wallDoc, reset;

beforeAll(async () => {
  ({ env, SD, wallDoc, reset } = await animatedDoor({ settings: { quality: 'high' } }));
  listDoor(wallDoc);
});

const settings = () => SD.settingsNow(wallDoc, [...wallDoc.c]);

describe('the settings a roof, a touch shell and a light blocker are given', () => {
  it("hold the door's own animation settings at rest", () => {
    reset({ animation: { type: 'airlock', duration: 800, strength: 0.5, direction: -1, double: true } });
    expect(settings()).toMatchObject({ strength: 0.5, direction: -1, isDoubleDoor: true, duration: 800, slam: undefined });
  });

  it("hold the running transition's duration while the door moves", () => {
    reset({ animation: { type: 'swing', duration: 1000 } });
    wallDoc.ds = 1;
    SD.animateDoorEdges(wallDoc, 1);
    wallDoc.animation.duration = 800;
    env.step(400);
    expect(settings()).toMatchObject({ duration: 1000, slam: false });
  });

  it("go back to the door's own duration once it has stopped", () => {
    SD.api.resetAllAnimations();
    expect(settings()).toMatchObject({ duration: 800, slam: undefined });
  });
});
