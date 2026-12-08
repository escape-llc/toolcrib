import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { buildServer } from '../src/server.js';
import { buildFakeProject, cleanupFakeProject } from './fixtures.js';

// Issue #1200, ruling 1: --root accepts the vendored directory itself OR the
// project root that contains `toolcrib/`. Direct path wins when both exist.
// Trailing slashes are ignored. If neither exists the startup error names
// both paths it checked.

async function connect(root) {
  const { server } = buildServer({ root });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'test-client', version: '1.0.0' }, { capabilities: {} });
  await Promise.all([client.connect(clientTransport), server.connect(serverTransport)]);
  return client;
}

async function installInfo(client) {
  const result = await client.callTool({ name: 'get_install_info', arguments: {} });
  return JSON.parse(result.content[0].text);
}

function sameDir(a, b) {
  return path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase();
}

describe('buildServer --root resolution (#1200)', () => {
  const cleanups = [];
  afterEach(() => {
    while (cleanups.length) cleanups.pop()();
  });
  function project(opts) {
    const built = buildFakeProject(opts);
    cleanups.push(() => cleanupFakeProject(built.projectRoot));
    return built;
  }

  it('accepts the vendored directory itself', async () => {
    const { vendoredRoot } = project();
    const info = await installInfo(await connect(vendoredRoot));
    expect(info.version).toBe('0.12.0');
    expect(sameDir(info.vendoredRoot, vendoredRoot)).toBe(true);
  });

  it('accepts the project root that contains toolcrib/ and resolves to the vendored directory', async () => {
    const { projectRoot, vendoredRoot } = project({ version: '0.12.0' });
    const client = await connect(projectRoot);
    const info = await installInfo(client);
    expect(info.version).toBe('0.12.0');
    expect(sameDir(info.vendoredRoot, vendoredRoot)).toBe(true);
    const cats = await client.callTool({ name: 'list_categories', arguments: {} });
    expect(JSON.parse(cats.content[0].text)).toEqual(['Containers', 'Overlays']);
  });

  it('ignores a trailing slash on either form (forward and OS separator)', async () => {
    const { projectRoot, vendoredRoot } = project();
    for (const root of [
      projectRoot + '/',
      projectRoot + path.sep,
      vendoredRoot + '/',
      vendoredRoot + path.sep,
      projectRoot + '//',
    ]) {
      const info = await installInfo(await connect(root));
      expect(info.version, `root ${root}`).toBe('0.12.0');
      expect(sameDir(info.vendoredRoot, vendoredRoot), `root ${root}`).toBe(true);
    }
  });

  it('prefers the direct path when both <root>/.toolcrib-lock.json and <root>/toolcrib/.toolcrib-lock.json exist', async () => {
    const { projectRoot, vendoredRoot } = project({ version: '0.12.0' });
    // Make projectRoot itself a (different-versioned) vendored install.
    fs.cpSync(path.join(vendoredRoot, 'ai-docs'), path.join(projectRoot, 'ai-docs'), { recursive: true });
    fs.writeFileSync(path.join(projectRoot, '.toolcrib-lock.json'), JSON.stringify({ version: '9.9.9' }));
    const info = await installInfo(await connect(projectRoot));
    expect(info.version).toBe('9.9.9');
    expect(sameDir(info.vendoredRoot, projectRoot)).toBe(true);
    // And the nested one is still reachable by naming it directly.
    const nested = await installInfo(await connect(vendoredRoot));
    expect(nested.version).toBe('0.12.0');
  });

  it('throws naming both checked paths when neither location holds a lock file', () => {
    const empty = fs.mkdtempSync(path.join(os.tmpdir(), 'toolcrib-mcp-noroot-'));
    cleanups.push(() => fs.rmSync(empty, { recursive: true, force: true }));
    let message = '';
    try {
      buildServer({ root: empty });
    } catch (e) {
      message = String(e.message);
    }
    expect(message, 'buildServer should have thrown').not.toBe('');
    expect(message).toMatch(/could not find a vendored toolcrib install/);
    expect(message).toContain(empty);
    expect(message).toContain(path.join(empty, 'toolcrib'));
  });

  it('names both paths even when --root was given with a trailing slash (slash trimmed, not doubled)', () => {
    const empty = fs.mkdtempSync(path.join(os.tmpdir(), 'toolcrib-mcp-noroot-'));
    cleanups.push(() => fs.rmSync(empty, { recursive: true, force: true }));
    let message = '';
    try {
      buildServer({ root: empty + '/' });
    } catch (e) {
      message = String(e.message);
    }
    expect(message).toContain(path.join(empty, 'toolcrib'));
    expect(message).not.toMatch(/[\\/]{2}toolcrib/);
  });

  it('does not accept a project root whose toolcrib/ has no lock file', () => {
    const { projectRoot, vendoredRoot } = project();
    fs.rmSync(path.join(vendoredRoot, '.toolcrib-lock.json'));
    expect(() => buildServer({ root: projectRoot })).toThrow(/could not find a vendored toolcrib install/);
  });
});
