// @vitest-environment node
/**
 * Issue #1303: the vendored source must load in a Vite app that renders on the
 * server through the dev module runner (`ssrLoadModule`), where an aliased
 * `import.meta.env` read throws "Dynamic access of import.meta.env is not
 * supported". This runs that real transform and runner, not a stand-in.
 *
 * The expected values are safeProps' documented order (`import.meta.env.DEV`
 * first, then `process.env.NODE_ENV`), which must not change: each case sets
 * NODE_ENV to the opposite of Vite's DEV before calling, so falling back to it
 * gives the wrong answer.
 */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
// Imported, not the global: the lint rule against `process` protects vendored
// source, and this file only runs in Node.
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { createServer, transformWithOxc, type ViteDevServer } from 'vite';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));

let server: ViteDevServer | undefined;

afterEach(async () => {
  vi.unstubAllEnvs();
  await server?.close();
  server = undefined;
});

/** Loads safeProps through a dev server whose own NODE_ENV decides Vite's DEV. */
async function loadThroughModuleRunner(serverNodeEnv: 'development' | 'production') {
  vi.stubEnv('NODE_ENV', serverNodeEnv);
  server = await createServer({
    root: ROOT,
    configFile: false,
    appType: 'custom',
    logLevel: 'silent',
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  return (await server.ssrLoadModule('/src/theme/safeProps.ts')) as { isDevBuild: () => boolean };
}

describe('isDevBuild under Vite SSR through the dev module runner (#1303)', () => {
  it('answers from Vite DEV=true, not from NODE_ENV', async () => {
    const { isDevBuild } = await loadThroughModuleRunner('development');
    vi.stubEnv('NODE_ENV', 'production');
    expect(isDevBuild()).toBe(true);
  }, 60_000);

  it('answers from Vite DEV=false, not from NODE_ENV', async () => {
    const { isDevBuild } = await loadThroughModuleRunner('production');
    vi.stubEnv('NODE_ENV', 'development');
    expect(isDevBuild()).toBe(false);
  }, 60_000);
});

// A guard, not a reproduction: the same source with no Vite at all (plain Node,
// where `import.meta.env` is undefined) must keep loading and following NODE_ENV.
describe('isDevBuild outside Vite, in plain Node (#1303)', () => {
  it.each([
    ['production', 'false'],
    ['development', 'true'],
  ])('NODE_ENV=%s answers %s', async (nodeEnv, want) => {
    const source = readFileSync(`${ROOT}src/theme/safeProps.ts`, 'utf8');
    const { code } = await transformWithOxc(source, 'safeProps.ts');
    const out = execFileSync(process.execPath, ['--input-type=module'], {
      cwd: ROOT,
      input: `${code}\nprocess.stdout.write(String(isDevBuild()));`,
      env: { ...process.env, NODE_ENV: nodeEnv },
      encoding: 'utf8',
    });
    expect(out).toBe(want);
  }, 60_000);
});
