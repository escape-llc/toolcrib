import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { expect } from 'vitest';

/**
 * The #1344 alias gate (R2/R12): after the staged patches are applied, a file
 * in `<appDir>/src` that imports `#toolcrib` must resolve to the vendored
 * `<appDir>/toolcrib/index.ts`, two ways:
 *   1. Node's own package-imports resolution (createRequire from that file)
 *   2. `tsc --moduleResolution bundler` (`--listFiles` must name the file)
 * tsc comes from cli's own devDependency (typescript ^7.1.2), so the gate runs
 * the same on every CI job that installs cli/.
 */
const cliRequire = createRequire(import.meta.url);

function tscEntry() {
  const pkg = cliRequire.resolve('typescript/package.json');
  return path.join(path.dirname(pkg), 'bin', 'tsc');
}

const samePath = (a, b) => fs.realpathSync.native(a) === fs.realpathSync.native(b);

export function expectAliasResolves(appDir) {
  const vendored = path.join(appDir, 'toolcrib', 'index.ts');
  expect(fs.existsSync(vendored), `vendored ${vendored} exists after apply`).toBe(true);

  const probe = path.join(appDir, 'src', '__alias_probe.ts');
  fs.mkdirSync(path.dirname(probe), { recursive: true });
  fs.writeFileSync(probe, "import * as toolcrib from '#toolcrib';\nexport const probe = toolcrib;\n");

  // 1. Node package-imports resolution.
  const resolved = createRequire(probe).resolve('#toolcrib');
  expect(samePath(resolved, vendored), `node resolved #toolcrib to ${resolved}`).toBe(true);

  // 2. tsc, bundler resolution.
  const run = spawnSync(
    process.execPath,
    [
      tscEntry(),
      '--noEmit',
      '--moduleResolution', 'bundler',
      '--module', 'esnext',
      '--target', 'es2022',
      '--allowImportingTsExtensions',
      '--listFiles',
      probe,
    ],
    { cwd: appDir, encoding: 'utf-8' }
  );
  expect(run.status, `tsc exit (stdout: ${run.stdout} stderr: ${run.stderr})`).toBe(0);
  const listed = run.stdout.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const hit = listed.some((l) => {
    try {
      return samePath(l, vendored);
    } catch {
      return false;
    }
  });
  expect(hit, `tsc --listFiles names ${vendored}`).toBe(true);
}
