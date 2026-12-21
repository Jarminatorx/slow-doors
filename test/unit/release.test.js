import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';
import { forbidden } from '../../tools/release.mjs';

describe('release zip', () => {
  it('refuses tests, package manifests and node_modules other than the panel kit', () => {
    expect(forbidden('test/unit/a.test.js')).toBe(true);
    expect(forbidden('package.json')).toBe(true);
    expect(forbidden('package-lock.json')).toBe(true);
    expect(forbidden('node_modules/pixi.js/dist/pixi.js')).toBe(true);
    expect(forbidden('node_modules/panel-kit/kit.js')).toBe(false);
    expect(forbidden('node_modules/panel-kit/package.json')).toBe(false);
    expect(forbidden('slow-doors.js')).toBe(false);
  });

  const dir = mkdtempSync(join(tmpdir(), 'slow-doors-release-'));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it('builds a zip with the module and the panel kit only', () => {
    const out = join(dir, 'slow-doors.zip');
    execFileSync(process.execPath, ['tools/release.mjs', out], { cwd: fileURLToPath(new URL('../..', import.meta.url)) });
    const entries = execFileSync('unzip', ['-Z1', out], { encoding: 'utf8' }).split('\n').filter(Boolean);
    expect(entries).toContain('module.json');
    expect(entries).toContain('LICENSE');
    expect(entries).toContain('slow-doors.js');
    expect(entries).toContain('scripts/core/segment.js');
    for (const file of readdirSync(new URL('../../scripts/host/', import.meta.url))) expect(entries).toContain(`scripts/host/${file}`);
    expect(entries.filter((e) => e.startsWith('compat/') && !e.endsWith('/'))).toEqual(['compat/perceptive.js']);
    expect(entries).toContain('scripts/types/registry.js');
    expect(entries).toContain('scripts/types/garage.js');
    expect(entries).toContain('packs/macros/CURRENT');
    expect(entries.some((e) => e.startsWith('packs/_source/'))).toBe(false);
    expect(entries).toContain('node_modules/panel-kit/kit.js');
    expect(entries.filter(forbidden)).toEqual([]);
  });
});
