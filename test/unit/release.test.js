import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';
import { forbidden } from '../../tools/release.mjs';

// Foundry puts a sheet with no `layer` of its own in the modules layer, where every rule of the kit's unlayered style outranks it.
it('loads its own style sheet outside the CSS layers', () => {
  const { styles } = JSON.parse(readFileSync(new URL('../../module.json', import.meta.url), 'utf8'));
  expect(styles).toContainEqual({ src: 'styles/wall-window.css', layer: null });
});

describe('release zip', () => {
  it('refuses tests, package manifests and node_modules other than the panel kit', () => {
    expect(forbidden('test/unit/a.test.js')).toBe(true);
    expect(forbidden('package.json')).toBe(true);
    expect(forbidden('package-lock.json')).toBe(true);
    expect(forbidden('node_modules/pixi.js/dist/pixi.js')).toBe(true);
    expect(forbidden('node_modules/panel-kit/components/index.js')).toBe(false);
    expect(forbidden('scripts/slow-doors.js')).toBe(false);
    expect(forbidden('checks/build.mjs')).toBe(true);
    expect(forbidden('checks/scenes/slow-doors-doors.json')).toBe(true);
    expect(forbidden('checks/panel/scripts/panel.js')).toBe(false);
  });

  const dir = mkdtempSync(join(tmpdir(), 'slow-doors-release-'));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it('builds a zip with the module, its test scenes and the panel kit only', () => {
    const out = join(dir, 'slow-doors.zip');
    execFileSync(process.execPath, ['tools/release.mjs', out], { cwd: fileURLToPath(new URL('../..', import.meta.url)) });
    const entries = execFileSync('unzip', ['-Z1', out], { encoding: 'utf8' }).split('\n').filter(Boolean);
    expect(entries).toContain('module.json');
    expect(entries).toContain('LICENSE');
    expect(entries).toContain('scripts/slow-doors.js');
    expect(entries).toContain('scripts/core/segment.js');
    for (const layer of ['host', 'doors']) {
      for (const file of readdirSync(new URL(`../../scripts/${layer}/`, import.meta.url))) expect(entries).toContain(`scripts/${layer}/${file}`);
    }
    expect(entries).toContain('scripts/features/peek/perceptive.js');
    const { styles, esmodules, languages, packs } = JSON.parse(readFileSync(new URL('../../module.json', import.meta.url), 'utf8'));
    expect(styles.length).toBeGreaterThan(0);
    const named = [...esmodules, ...styles.map((s) => s.src), ...languages.map((l) => l.path), ...packs.map((p) => `${p.path}/CURRENT`)];
    for (const path of named) expect(entries).toContain(path);
    expect(entries).toContain('scripts/types/registry.js');
    expect(entries).toContain('scripts/types/garage.js');
    expect(entries.some((e) => e.startsWith('packs/_source/'))).toBe(false);
    for (const path of ['components/index.js', 'host/index.js', 'session/index.js', 'lib/settings.js', 'foundry/operators.js']) expect(entries).toContain(`node_modules/panel-kit/${path}`);
    expect(entries.filter(forbidden)).toEqual([]);
  });
});
