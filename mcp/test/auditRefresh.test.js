import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { buildServer } from '../src/server.js';
import { buildFakeProject, cleanupFakeProject } from './fixtures.js';

// Issue #1200, ruling 2: reload when `version` OR `testsVersion` differs
// (absent equals absent, differs from a string). A failed reload keeps the
// last good state and leaves the remembered lock unchanged, so the next call
// retries.

async function connect(root) {
  const { server } = buildServer({ root });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'test-client', version: '1.0.0' }, { capabilities: {} });
  await Promise.all([client.connect(clientTransport), server.connect(serverTransport)]);
  return client;
}

async function call(client, name, args = {}) {
  return client.callTool({ name, arguments: args });
}
async function info(client) {
  return JSON.parse((await call(client, 'get_install_info')).content[0].text);
}

function writeLock(vendoredRoot, lock) {
  fs.writeFileSync(path.join(vendoredRoot, '.toolcrib-lock.json'), JSON.stringify(lock));
}

function installTests(vendoredRoot, version, body = 'expect(1).toBe(1);') {
  const dir = path.join(vendoredRoot, '__tests__');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'Button.test.tsx'), `// ${version}\n${body}\n`);
  fs.writeFileSync(
    path.join(vendoredRoot, '.toolcrib-tests-config.json'),
    JSON.stringify({ version, requiresToolkitVersion: version, peerDependencies: { vitest: '^4.0.0' } })
  );
}

describe('refreshIfStale reacts to testsVersion (#1200)', () => {
  let projectRoot, vendoredRoot;
  const manifestPath = () => path.join(vendoredRoot, 'ai-docs', 'component-manifest.json');

  afterEach(() => cleanupFakeProject(projectRoot));

  describe('install without tests at start', () => {
    let client;
    beforeEach(async () => {
      ({ projectRoot, vendoredRoot } = buildFakeProject({ version: '0.12.0' }));
      client = await connect(vendoredRoot);
      // Witness the starting state so later assertions are not vacuous.
      expect((await info(client)).testsInstalled).toBe(false);
    });

    it('a testsVersion-only change (absent -> string, same version) makes the tests visible', async () => {
      installTests(vendoredRoot, '0.12.0');
      writeLock(vendoredRoot, { version: '0.12.0', testsVersion: '0.12.0' });

      expect((await info(client)).testsInstalled).toBe(true);
      const list = JSON.parse((await call(client, 'list_test_source')).content[0].text);
      expect(list.isInstalled).toBe(true);
      expect(list.files.map((f) => f.path)).toContain('Button.test.tsx');
      const file = await call(client, 'get_test_source', { path: 'Button.test.tsx' });
      expect(file.isError).toBeFalsy();
      expect(file.content[0].text).toContain('// 0.12.0');
      const deps = await call(client, 'get_test_dependencies_patch');
      expect(deps.isError).toBeFalsy();
      expect(deps.content[0].text).toContain('"vitest": "^4.0.0"');
    });

    it('a failed reload keeps the last good state and the next call retries', async () => {
      installTests(vendoredRoot, '0.12.0');
      const goodManifest = fs.readFileSync(manifestPath(), 'utf8');
      writeLock(vendoredRoot, { version: '0.12.0', testsVersion: '0.12.0' });
      fs.writeFileSync(manifestPath(), '{not valid json');

      // Reload fails (corrupt manifest): previous state retained.
      const failed = await info(client);
      expect(failed.testsInstalled).toBe(false);
      const cats = await call(client, 'list_categories');
      expect(JSON.parse(cats.content[0].text)).toEqual(['Containers', 'Overlays']);
      // Still failing on a second call: still the last good state.
      expect((await info(client)).testsInstalled).toBe(false);

      // Repair; with the lock unchanged on disk since the failure, the very
      // next call must retry (i.e. the failed lock was not remembered).
      fs.writeFileSync(manifestPath(), goodManifest);
      expect((await info(client)).testsInstalled).toBe(true);
    });

    it('a failed reload after a version change also retries on the next call', async () => {
      const goodManifest = fs.readFileSync(manifestPath(), 'utf8');
      writeLock(vendoredRoot, { version: '0.13.0' });
      fs.writeFileSync(manifestPath(), '{not valid json');
      expect((await info(client)).version).toBe('0.12.0');

      const manifest = JSON.parse(goodManifest);
      manifest.version = '0.13.0';
      fs.writeFileSync(manifestPath(), JSON.stringify(manifest));
      expect((await info(client)).version).toBe('0.13.0');
    });
  });

  describe('install with tests at start', () => {
    let client;
    beforeEach(async () => {
      ({ projectRoot, vendoredRoot } = buildFakeProject({ version: '0.12.0', withTests: true }));
      client = await connect(vendoredRoot);
      expect((await info(client)).testsInstalled).toBe(true);
      const first = await call(client, 'get_test_source', { path: 'Button.test.tsx' });
      expect(first.content[0].text).toContain("import { Button } from '#toolcrib'");
    });

    it('a testsVersion-only bump (same version) reloads the test source', async () => {
      installTests(vendoredRoot, '0.12.1', 'expect(2).toBe(2);');
      writeLock(vendoredRoot, { version: '0.12.0', testsVersion: '0.12.1' });
      const file = await call(client, 'get_test_source', { path: 'Button.test.tsx' });
      expect(file.isError).toBeFalsy();
      expect(file.content[0].text).toContain('expect(2).toBe(2);');
      expect(file.content[0].text).not.toContain("import { Button } from '#toolcrib'");
    });

    it('testsVersion removed (string -> absent, same version) reloads so the tests are no longer installed', async () => {
      fs.rmSync(path.join(vendoredRoot, '__tests__'), { recursive: true, force: true });
      fs.rmSync(path.join(vendoredRoot, '.toolcrib-tests-config.json'));
      writeLock(vendoredRoot, { version: '0.12.0' });
      expect((await info(client)).testsInstalled).toBe(false);
      const list = JSON.parse((await call(client, 'list_test_source')).content[0].text);
      expect(list.isInstalled).toBe(false);
    });

    it('both version and testsVersion changing in one write reloads both', async () => {
      installTests(vendoredRoot, '0.13.0', 'expect(3).toBe(3);');
      const manifest = JSON.parse(fs.readFileSync(manifestPath(), 'utf8'));
      manifest.version = '0.13.0';
      fs.writeFileSync(manifestPath(), JSON.stringify(manifest));
      writeLock(vendoredRoot, { version: '0.13.0', testsVersion: '0.13.0' });
      const i = await info(client);
      expect(i.version).toBe('0.13.0');
      expect(i.testsInstalled).toBe(true);
      const file = await call(client, 'get_test_source', { path: 'Button.test.tsx' });
      expect(file.content[0].text).toContain('expect(3).toBe(3);');
    });

  });
});
