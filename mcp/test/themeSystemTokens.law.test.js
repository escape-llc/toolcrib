/**
 * LAWS.md X40 (`get_theme_system` omits the manifest's `themeSystem.tokens` entries).
 * #1308 step 8: `get_theme_system` omits `themeSystem.tokens` by default.
 *
 * Contract: owner ruling on issue #1308 (the response omits the per-variable token entries; the manifest file keeps
 * them; every other part of the response is unchanged). Law: the response is the manifest's `themeSystem` without
 * `tokens`, plus `zIndexScale`. Oracle: the manifest file the server reads.
 *
 * Only the call with no arguments is specified. Whether a caller can ask for the entries is not part of the ruling.
 */
import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { buildServer } from '../src/server.js';
import { buildFakeProject, cleanupFakeProject } from './fixtures.js';

const REAL_MANIFEST = new URL('../../ai-docs/component-manifest.json', import.meta.url);
let projectRoot;

afterEach(() => cleanupFakeProject(projectRoot));

/** Serves `change(manifest)` from a fake project and returns the file's text before and after one call. */
async function themeSystemOf(change) {
  const built = buildFakeProject();
  projectRoot = built.projectRoot;
  const file = path.join(built.vendoredRoot, 'ai-docs', 'component-manifest.json');
  const manifest = change(JSON.parse(fs.readFileSync(file, 'utf8')));
  const written = JSON.stringify(manifest);
  fs.writeFileSync(file, written);

  const { server } = buildServer({ root: built.vendoredRoot });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'test-client', version: '1.0.0' }, { capabilities: {} });
  await Promise.all([client.connect(clientTransport), server.connect(serverTransport)]);
  const result = await client.callTool({ name: 'get_theme_system', arguments: {} });
  await client.close();
  return { manifest, response: JSON.parse(result.content[0].text), written, after: fs.readFileSync(file, 'utf8') };
}

function withoutTokens(manifest) {
  const { tokens: _tokens, ...themeSystem } = manifest.themeSystem;
  return { themeSystem, zIndexScale: manifest.zIndexScale };
}

describe('get_theme_system omits the token entries', () => {
  it('the shipped manifest: everything but tokens, and the file keeps them', async () => {
    const real = JSON.parse(fs.readFileSync(REAL_MANIFEST, 'utf8'));
    expect(real.themeSystem.tokens.length).toBeGreaterThan(0);

    const { manifest, response, written, after } = await themeSystemOf(() => real);

    expect(response).not.toHaveProperty('themeSystem.tokens');
    expect(response).toEqual(withoutTokens(manifest));
    expect(after).toBe(written);
  });

  it('a manifest with no token entries is returned whole', async () => {
    const { manifest, response } = await themeSystemOf((m) => m);
    expect(response).toEqual({ themeSystem: manifest.themeSystem, zIndexScale: manifest.zIndexScale });
  });
});
