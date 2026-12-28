import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { testProblems } from '../../checks/panel/scripts/steps.js';

const path = (url) => fileURLToPath(new URL(url, import.meta.url));
const PANEL = path('../../checks/panel/');
const MODULE = path('../../node_modules/foundry-test/module/');
const SCENES = path('../../checks/scenes/');

describe('checks/, the guided test Slow Doors ships', () => {
  // A test run takes the newest foundry-test, and the panel here may be an older release.
  const versionIn = (dir) => readFileSync(dir + 'scripts/version.js', 'utf8');
  it.skipIf(versionIn(PANEL) !== versionIn(MODULE))("holds foundry-test's panel unchanged: npm run checks -- --scenes copies it", () => {
    const files = readdirSync(PANEL, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => `${f.parentPath.slice(PANEL.length)}/${f.name}`);
    expect(files.length).toBeGreaterThan(5);
    for (const file of files) expect(readFileSync(PANEL + file, 'utf8'), file).toBe(readFileSync(MODULE + file, 'utf8'));
  });

  it('turns Slow Doors on for every door, whatever the world has set', () => {
    const scenes = readdirSync(SCENES).map((f) => JSON.parse(readFileSync(SCENES + f, 'utf8')).flags?.['guided-test']?.checks).filter(Boolean);
    const settings = scenes.map(({ baseline }) => Object.fromEntries(baseline.filter((a) => a.do === 'setting').map((a) => [a.key, a.value])));
    expect(settings).toEqual(Array(10).fill({ 'slow-doors.globalDisable': false, 'slow-doors.allDoors': true }));
  });

  it('says for every check what to expect, what passes and what fails', () => {
    const checks = readdirSync(SCENES).map((f) => JSON.parse(readFileSync(SCENES + f, 'utf8')).flags?.['guided-test']?.checks).filter(Boolean);
    expect(checks.map((c) => c.test)).toEqual(Array(10).fill('Slow Doors – Doors'));
    expect(testProblems(checks)).toEqual([]);
  });
});
