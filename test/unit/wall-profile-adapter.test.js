import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (url) => readFileSync(new URL(url, import.meta.url), 'utf8');
// Wall Profile's checkout beside this one; CI has none until the adapter comes from its tagged release.
const published = new URL('../../../wall-profile/client/wall-profile-adapter.js', import.meta.url);

describe('the vendored Wall Profile adapter', () => {
  it.skipIf(!existsSync(published))('is the file Wall Profile publishes, unchanged', () => {
    expect(read('../../compat/wall-profile-adapter.js')).toBe(readFileSync(published, 'utf8'));
  });

  it('is the only file that reaches for Wall Profile\'s api', () => {
    for (const file of ['slow-doors.js', 'wall-config.js', 'compat/wall-profile.js']) {
      expect(read(`../../${file}`)).not.toMatch(/["'`]wall-profile["'`]/);
    }
  });

  it('is required, with libWrapper, from Wall Profile 0.8.0', () => {
    const { requires } = JSON.parse(read('../../module.json')).relationships;
    expect(requires.map((r) => r.id)).toEqual(['lib-wrapper', 'wall-profile']);
    expect(requires[1].compatibility.minimum).toBe('0.8.0');
  });
});
