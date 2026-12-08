import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { buildServer } from '../src/server.js';
import { loadTestSource } from '../src/lib/testSource.js';
import { buildFakeProject, cleanupFakeProject } from './fixtures.js';

async function connect(root) {
  const { server } = buildServer({ root });
  const [ct, st] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 't', version: '1' }, { capabilities: {} });
  await Promise.all([client.connect(ct), server.connect(st)]);
  return client;
}
const textOf = (r) => r.content[0].text;
const call = async (client, name) => client.callTool({ name, arguments: {} });

let built;
afterEach(() => built && cleanupFakeProject(built.projectRoot));

describe('--root resolution', () => {
  it('accepts the vendored directory itself', () => {
    built = buildFakeProject();
    expect(() => buildServer({ root: built.vendoredRoot })).not.toThrow();
  });

  it('accepts the project root containing toolcrib/', async () => {
    built = buildFakeProject();
    const client = await connect(built.projectRoot);
    const info = JSON.parse(textOf(await call(client, 'get_install_info')));
    expect(path.resolve(info.vendoredRoot)).toBe(path.resolve(built.vendoredRoot));
  });

  it('ignores trailing slashes', () => {
    built = buildFakeProject();
    expect(() => buildServer({ root: built.projectRoot + path.sep })).not.toThrow();
    expect(() => buildServer({ root: built.vendoredRoot + '/' })).not.toThrow();
  });

  it('prefers the direct path when both have a lock file', async () => {
    built = buildFakeProject();
    fs.mkdirSync(path.join(built.vendoredRoot, 'toolcrib'));
    fs.writeFileSync(path.join(built.vendoredRoot, 'toolcrib', '.toolcrib-lock.json'), JSON.stringify({ version: '9.9.9' }));
    const client = await connect(built.vendoredRoot);
    const info = JSON.parse(textOf(await call(client, 'get_install_info')));
    expect(info.version).toBe('0.12.0');
  });

  it('names both checked paths when neither exists', () => {
    built = buildFakeProject();
    const bogus = path.join(built.projectRoot, 'nope');
    let msg = '';
    try {
      buildServer({ root: bogus });
    } catch (e) {
      msg = e.message;
    }
    expect(msg).toContain(path.join(bogus, '.toolcrib-lock.json'));
    expect(msg).toContain(path.join(bogus, 'toolcrib', '.toolcrib-lock.json'));
  });
});

describe('refreshIfStale testsVersion', () => {
  const lockPath = () => path.join(built.vendoredRoot, '.toolcrib-lock.json');

  it('picks up tests installed after startup (testsVersion-only change)', async () => {
    built = buildFakeProject();
    const client = await connect(built.vendoredRoot);
    expect(JSON.parse(textOf(await call(client, 'get_install_info'))).testsInstalled).toBe(false);

    const withTests = buildFakeProject({ withTests: true });
    fs.cpSync(path.join(withTests.vendoredRoot, '__tests__'), path.join(built.vendoredRoot, '__tests__'), { recursive: true });
    fs.copyFileSync(
      path.join(withTests.vendoredRoot, '.toolcrib-tests-config.json'),
      path.join(built.vendoredRoot, '.toolcrib-tests-config.json')
    );
    cleanupFakeProject(withTests.projectRoot);
    fs.writeFileSync(lockPath(), JSON.stringify({ version: '0.12.0', testsVersion: '0.12.0' }));

    expect(JSON.parse(textOf(await call(client, 'get_install_info'))).testsInstalled).toBe(true);
    const list = JSON.parse(textOf(await call(client, 'list_test_source')));
    expect(list.isInstalled).toBe(true);
  });

  it('reloads on a changed testsVersion string alone', async () => {
    built = buildFakeProject({ withTests: true });
    const client = await connect(built.vendoredRoot);
    await call(client, 'get_install_info');
    fs.writeFileSync(path.join(built.vendoredRoot, '__tests__', 'Extra.test.tsx'), 'x');
    fs.writeFileSync(lockPath(), JSON.stringify({ version: '0.12.0', testsVersion: '0.13.0' }));
    const list = JSON.parse(textOf(await call(client, 'list_test_source')));
    expect(list.files.map((f) => f.path)).toContain('Extra.test.tsx');
  });

  it('does not reload when neither version changes', async () => {
    built = buildFakeProject();
    const client = await connect(built.vendoredRoot);
    await call(client, 'get_install_info');
    fs.mkdirSync(path.join(built.vendoredRoot, '__tests__'));
    fs.writeFileSync(path.join(built.vendoredRoot, '__tests__', 'A.test.tsx'), 'x');
    expect(JSON.parse(textOf(await call(client, 'list_test_source'))).isInstalled).toBe(false);
  });

  it('keeps last good state and retries after a failed reload', async () => {
    built = buildFakeProject();
    const client = await connect(built.vendoredRoot);
    const manifestPath = path.join(built.vendoredRoot, 'ai-docs', 'component-manifest.json');
    const good = fs.readFileSync(manifestPath, 'utf8');
    fs.writeFileSync(manifestPath, '{broken');
    fs.writeFileSync(lockPath(), JSON.stringify({ version: '0.12.0', testsVersion: '0.12.0' }));
    const r1 = JSON.parse(textOf(await call(client, 'list_categories')));
    expect(r1.length).toBeGreaterThan(0);
    // Lock unchanged in memory, so repair + next call reloads.
    fs.writeFileSync(manifestPath, good);
    fs.mkdirSync(path.join(built.vendoredRoot, '__tests__'));
    fs.writeFileSync(path.join(built.vendoredRoot, '__tests__', 'A.test.tsx'), 'x');
    expect(JSON.parse(textOf(await call(client, 'get_install_info'))).testsInstalled).toBe(true);
  });
});

describe('computeDevDependenciesPatch BOM / EOL / invalid JSON', () => {
  const make = () => {
    built = buildFakeProject({ withTests: true });
    return loadTestSource(built.vendoredRoot);
  };

  it('keeps BOM and CRLF so only added lines change', () => {
    const ts = make();
    const orig = '﻿' + JSON.stringify({ name: 'a' }, null, 2).replace(/\n/g, '\r\n') + '\r\n';
    const patch = ts.computeDevDependenciesPatch(orig);
    const lines = patch.split('\n').slice(4);
    const removed = lines.filter((l) => l.startsWith('-'));
    // Only the closing-brace-adjacent line may change (comma added); nothing else removed.
    expect(removed.length).toBeLessThanOrEqual(1);
    expect(patch).toContain('+    "vitest": "^4.0.0"');
    expect(patch).toContain('\r');
  });

  it('uses LF when original is LF, no BOM added', () => {
    const ts = make();
    const patch = ts.computeDevDependenciesPatch(JSON.stringify({ name: 'a' }, null, 2) + '\n');
    expect(patch).not.toContain('\r');
    expect(patch).not.toContain('﻿');
  });

  it('handles a BOM-prefixed package.json without reporting invalid JSON', () => {
    const ts = make();
    expect(() => ts.computeDevDependenciesPatch('﻿{"name":"a"}\n')).not.toThrow();
  });

  it('throws on invalid JSON', () => {
    const ts = make();
    expect(() => ts.computeDevDependenciesPatch('{oops')).toThrow(/^package\.json is not valid JSON:/);
  });

  it('get_test_dependencies_patch returns isError for invalid package.json', async () => {
    built = buildFakeProject({ withTests: true });
    fs.writeFileSync(path.join(built.projectRoot, 'package.json'), '{oops');
    const client = await connect(built.vendoredRoot);
    const r = await call(client, 'get_test_dependencies_patch');
    expect(r.isError).toBe(true);
    expect(textOf(r)).toMatch(/^package\.json is not valid JSON:/);
    expect(textOf(r)).not.toMatch(/already present/);
  });

  it('get_test_dependencies_patch works on a BOM+CRLF package.json', async () => {
    built = buildFakeProject({ withTests: true });
    fs.writeFileSync(path.join(built.projectRoot, 'package.json'), '﻿{\r\n  "name": "a"\r\n}\r\n');
    const client = await connect(built.vendoredRoot);
    const r = await call(client, 'get_test_dependencies_patch');
    expect(r.isError).toBeFalsy();
    expect(textOf(r)).toContain('+    "vitest": "^4.0.0"');
  });
});
