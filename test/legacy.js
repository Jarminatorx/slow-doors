// Runs the hand-rolled suites as vitest tests. A suite passes when it exits 0 and its last line
// (Slow Doors' own log lines aside) says "all passed" or "all ok": some suites print FAIL lines
// without setting an exit code. New tests are vitest files; move a suite over when you next
// change it, and it drops out of this list.
import { execFile } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { test } from 'vitest';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

export function suitesIn(dir) {
  return readdirSync(new URL(dir, `file://${ROOT}`)).filter((f) => f.endsWith('.test.mjs')).sort().map((f) => `${dir}/${f}`);
}

// Prefixed so vitest doesn't read the child's stack lines as its own and try to source-map them.
function failure(message, output) {
  const lines = output.trim().split('\n').slice(-40).map((line) => `│ ${line}`).join('\n');
  const error = new Error(`${message}\n${lines}`);
  error.stack = error.message;
  return error;
}

export function runLegacy(files) {
  for (const file of files) {
    test.concurrent(file.replace(/^test\//, ''), () => new Promise((resolve, reject) => {
      execFile(process.execPath, [file], { cwd: ROOT, maxBuffer: 64 << 20 }, (error, stdout, stderr) => {
        if (error) return reject(failure(`exit ${error.code ?? error.signal}`, `${stdout}${stderr}`));
        const last = stdout.trim().split('\n').filter((l) => !/^Slow Doors/.test(l)).pop() ?? '';
        if (!/all passed|all ok/.test(last)) return reject(failure(`last line was "${last}"`, stdout));
        resolve();
      });
    }), 180_000);
  }
}
