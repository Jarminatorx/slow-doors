// @vitest-environment jsdom
import { readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it, vi } from 'vitest';
import { installFoundry } from '../support/foundry.js';

const featureFiles = readdirSync(join(dirname(fileURLToPath(import.meta.url)), '../../scripts/features'), { recursive: true })
  .filter((name) => name.endsWith('.js')).map((name) => `features/${name}`);
const PARTS = ['id', 'registerSettings', 'init', 'hooks'];

it('imports every feature with no side effect, and each holds the four parts alone', async () => {
  installFoundry();
  const listen = vi.fn();
  Object.assign(Hooks, { on: listen, once: listen });
  const files = await Promise.all([...featureFiles, 'ui/wall-window/index.js'].map((name) => import(`../../scripts/${name}`)));
  const features = files.flatMap((file) => Object.values(file)).filter((value) => typeof value?.id === 'string');
  expect(listen).not.toHaveBeenCalled();
  expect(features.map(({ id }) => id).sort()).toEqual([
    'animation-types', 'api', 'ceilings', 'door-clicks', 'door-icon', 'door-images', 'first-peek', 'glass', 'overhead', 'pass-through',
    'peek', 'proximity', 'records', 'rest-panels', 'sight', 'transition', 'type-defaults', 'wall-window', 'walls-tab',
  ]);
  for (const feature of features) expect(PARTS).toEqual(expect.arrayContaining(Object.keys(feature)));
});
