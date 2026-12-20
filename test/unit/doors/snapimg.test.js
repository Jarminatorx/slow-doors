import { beforeAll, describe, expect, it } from 'vitest';
import { installFoundry } from '../../support/foundry.js';
import { loadSlowDoors } from '../../support/slow-doors.js';

describe('blast door image', () => {
  const mesh = { alpha: 0, position: { y: -50 } };
  let blast;

  beforeAll(async () => {
    const env = installFoundry();
    CONFIG.Wall.animationTypes.ascend.animate = (open) => [
      { parent: mesh, attribute: 'alpha', to: open ? 0 : 1 },
      { parent: mesh.position, attribute: 'y', to: open ? -50 : 0 },
    ];
    const { BLAST } = await loadSlowDoors();
    env.run('init');
    blast = CONFIG.Wall.animationTypes[BLAST];
  });

  it('animates opening like ascend', () => {
    expect(blast.animate.call(mesh, true)).toHaveLength(2);
  });

  it('applies the closing targets at once and animates nothing', () => {
    expect(blast.animate.call(mesh, false)).toEqual([]);
    expect(mesh.alpha).toBe(1);
    expect(mesh.position.y).toBe(0);
  });
});
