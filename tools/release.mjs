// Builds the release zip from an allowlist, with its two compendiums compiled from their JSON, then checks the zip holds no
// automated tests, no package manifests and nothing from node_modules but the panel kit. Usage: node tools/release.mjs [out.zip]
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compilePack } from '@foundryvtt/foundryvtt-cli';
import { compileScenes } from '../checks/compile.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PANEL_KIT = 'node_modules/panel-kit';
const SHIPPED = [
  'module.json', 'LICENSE', 'README.md', 'CHANGELOG.md', 'scripts', 'styles', 'macros', 'lang', 'assets',
  'checks/index.js', 'checks/panel',
];
const PACKS = {
  'packs/macros': (dest) => compilePack(resolve(ROOT, 'packs/_source/macros'), dest),
  'packs/check-scenes': (dest) => compileScenes(dest),
};

// A kit linked from the sibling folder is its whole repo, so only what its package publishes ships.
function kitFiles() {
  const manifest = resolve(ROOT, PANEL_KIT, 'package.json');
  if (!existsSync(manifest)) throw new Error('Missing from the repo: the panel kit (run npm ci)');
  return [...JSON.parse(readFileSync(manifest, 'utf8')).files, 'LICENSE'].map((path) => `${PANEL_KIT}/${path}`);
}

export function forbidden(entry) {
  if (entry.startsWith('test/') || entry === 'package.json' || entry === 'package-lock.json') return true;
  if (entry.startsWith('checks/')) return !SHIPPED.some((path) => entry === path || entry.startsWith(`${path}/`));
  return entry.startsWith('node_modules/') && !entry.startsWith('node_modules/panel-kit/');
}

// Compiled afresh: a pack in the module folder is one Foundry may have open, and may have written to.
async function zipPacks(out) {
  const dir = mkdtempSync(join(tmpdir(), 'slow-doors-packs-'));
  mkdirSync(join(dir, 'packs'));
  for (const [path, compile] of Object.entries(PACKS)) await compile(join(dir, path));
  execFileSync('zip', ['-qr', out, ...Object.keys(PACKS)], { cwd: dir, stdio: 'inherit' });
  rmSync(dir, { recursive: true });
}

async function main() {
  const { id, version } = JSON.parse(readFileSync(resolve(ROOT, 'module.json'), 'utf8'));
  const out = resolve(process.argv[2] ?? resolve(ROOT, '..', `${id}-${version}.zip`));
  const shipped = [...SHIPPED, ...kitFiles()];
  const missing = shipped.filter((p) => !existsSync(resolve(ROOT, p)));
  if (missing.length) throw new Error(`Missing from the repo: ${missing.join(', ')}`);

  rmSync(out, { force: true });
  execFileSync('zip', ['-qr', out, ...shipped, '-x', '*.DS_Store'], { cwd: ROOT, stdio: 'inherit' });
  await zipPacks(out);

  const entries = execFileSync('unzip', ['-Z1', out], { encoding: 'utf8' }).split('\n').filter(Boolean);
  const bad = entries.filter(forbidden);
  if (bad.length) {
    rmSync(out);
    throw new Error(`The zip would ship files it must not, so it was removed:\n${bad.join('\n')}`);
  }
  console.log(`${out}: ${id} ${version}, ${entries.length} entries`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    await main();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
