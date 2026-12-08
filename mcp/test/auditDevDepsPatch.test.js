import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { buildServer } from '../src/server.js';
import { loadTestSource } from '../src/lib/testSource.js';
import { buildFakeProject, cleanupFakeProject } from './fixtures.js';

// Issue #1200, ruling 3: computeDevDependenciesPatch strips a leading UTF-8
// BOM (EF BB BF) before parsing; the proposed content keeps the BOM if the
// original had one and uses the original's line ending (CRLF if the original
// contains \r\n, else LF), so the patch changes only the added lines. Invalid
// JSON throws an Error whose message starts `package.json is not valid JSON:`
// and get_test_dependencies_patch turns that into an isError result. `null`
// means only: no config, no declared peers, or every peer already present.
//
// Oracles: BOM = EF BB BF (Unicode 3.10 / UTF-8); unified-diff semantics
// checked by running the real `git apply` against the original bytes.

const BOM = Buffer.from([0xef, 0xbb, 0xbf]);
const PEERS = { vitest: '^4.0.0', '@testing-library/react': '^16.0.0' };

const cleanups = [];
afterEach(() => {
  while (cleanups.length) cleanups.pop()();
});

function withTests() {
  const built = buildFakeProject({ withTests: true });
  cleanups.push(() => cleanupFakeProject(built.projectRoot));
  return built;
}

/** Build package.json text; `eol` is applied to every line break. */
function pkgText(obj, eol = '\n', { trailingNewline = true } = {}) {
  const text = JSON.stringify(obj, null, 2).replace(/\n/g, eol);
  return trailingNewline ? text + eol : text;
}

/** Applies `patch` to `original` (a Buffer) with git apply; returns the new bytes. */
function applyWithGit(original, patch) {
  expect(typeof patch, 'patch must be a non-empty string').toBe('string');
  expect(patch.length).toBeGreaterThan(0);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'toolcrib-mcp-patch-'));
  cleanups.push(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir, 'package.json'), original);
  const patchFile = path.join(dir, 'p.patch');
  fs.writeFileSync(patchFile, patch);
  const minus = patch.split('\n').find((l) => l.startsWith('--- '));
  expect(minus, 'patch must have a --- header').toBeTruthy();
  const strip = /^--- a\//.test(minus) ? '-p1' : '-p0';
  const r = spawnSync('git', ['apply', strip, '--whitespace=nowarn', 'p.patch'], { cwd: dir, encoding: 'utf8' });
  expect(r.status, `git apply failed: ${r.stderr}`).toBe(0);
  return fs.readFileSync(path.join(dir, 'package.json'));
}

/** Body lines of the patch (after the first @@), without the trailing "" from the final newline. */
function hunkLines(patch) {
  const lines = patch.split('\n');
  const first = lines.findIndex((l) => l.startsWith('@@'));
  expect(first, 'patch must contain a hunk').toBeGreaterThanOrEqual(0);
  const body = lines.slice(first).filter((l) => !l.startsWith('@@'));
  if (body[body.length - 1] === '') body.pop();
  return body.filter((l) => !l.startsWith('\\'));
}

/**
 * The patch may only add lines, plus the unavoidable "append a comma to the
 * previous last property" rewrite: every '-' line must be matched by a '+'
 * line equal to it plus a trailing comma (before any \r).
 */
function expectOnlyAdditions(patch) {
  const body = hunkLines(patch);
  const plus = body.filter((l) => l.startsWith('+')).map((l) => l.slice(1));
  const minus = body.filter((l) => l.startsWith('-')).map((l) => l.slice(1));
  expect(plus.length, 'patch must add something').toBeGreaterThan(0);
  for (const m of minus) {
    const stripped = m.replace(/\r$/, '');
    const wanted = stripped + ',' + (m.endsWith('\r') ? '\r' : '');
    expect(plus, `removed line ${JSON.stringify(m)} must only gain a comma`).toContain(wanted);
  }
}

function parseResult(buf) {
  const hasBom = buf.subarray(0, 3).equals(BOM);
  return { hasBom, json: JSON.parse(buf.subarray(hasBom ? 3 : 0).toString('utf8')) };
}

describe('computeDevDependenciesPatch — line endings and BOM (#1200)', () => {
  const orig = { name: 'my-app', dependencies: { react: '^19.0.0' } };

  function patchFor(original) {
    const built = withTests();
    const ts = loadTestSource(built.vendoredRoot);
    expect(ts.isInstalled).toBe(true);
    expect(ts.getPeerDependencies()).toEqual(PEERS);
    return ts.computeDevDependenciesPatch(original);
  }

  it('LF original: applies cleanly, adds both peers, every patch line is LF-only, nothing else changes', () => {
    const original = pkgText(orig, '\n');
    const patch = patchFor(original);
    expect(patch).not.toContain('\r');
    expectOnlyAdditions(patch);
    const out = applyWithGit(Buffer.from(original), patch);
    const { hasBom, json } = parseResult(out);
    expect(hasBom).toBe(false);
    expect(json).toEqual({ ...orig, devDependencies: PEERS });
    expect(out.includes(0x0d)).toBe(false);
  });

  it('CRLF original: applies cleanly and every line of the result and patch body is CRLF', () => {
    const original = pkgText(orig, '\r\n');
    const patch = patchFor(original);
    expectOnlyAdditions(patch);
    const out = applyWithGit(Buffer.from(original), patch);
    const text = out.toString('utf8');
    expect(parseResult(out).json).toEqual({ ...orig, devDependencies: PEERS });
    // No bare LF anywhere: every \n is preceded by \r.
    expect(/(^|[^\r])\n/.test(text)).toBe(false);
    for (const l of hunkLines(patch)) expect(l.endsWith('\r'), `line ${JSON.stringify(l)}`).toBe(true);
  });

  it('BOM + LF original: BOM bytes are preserved, patch never touches the first line', () => {
    const original = Buffer.concat([BOM, Buffer.from(pkgText(orig, '\n'))]);
    const patch = patchFor(original.toString('utf8'));
    expectOnlyAdditions(patch);
    expect(patch).not.toMatch(/^-.*﻿/m);
    const out = applyWithGit(original, patch);
    expect(out.subarray(0, 3).equals(BOM)).toBe(true);
    expect(out.subarray(3, 6).equals(BOM)).toBe(false); // not doubled
    expect(parseResult(out).json).toEqual({ ...orig, devDependencies: PEERS });
  });

  it('BOM + CRLF original (the Windows PowerShell shape): BOM and CRLF both preserved', () => {
    const original = Buffer.concat([BOM, Buffer.from(pkgText(orig, '\r\n'))]);
    const patch = patchFor(original.toString('utf8'));
    expectOnlyAdditions(patch);
    const out = applyWithGit(original, patch);
    expect(out.subarray(0, 3).equals(BOM)).toBe(true);
    expect(/(^|[^\r])\n/.test(out.subarray(3).toString('utf8'))).toBe(false);
    expect(parseResult(out).json).toEqual({ ...orig, devDependencies: PEERS });
  });

  it('a BOM-only difference between two otherwise identical files produces the same added lines', () => {
    const plain = pkgText(orig, '\n');
    const withBom = '﻿' + plain;
    const a = hunkLines(patchFor(plain)).filter((l) => l.startsWith('+'));
    const b = hunkLines(patchFor(withBom)).filter((l) => l.startsWith('+'));
    expect(a.length).toBeGreaterThan(0);
    expect(b).toEqual(a);
  });

  it('mixed line endings: any \\r\\n makes the added lines CRLF, and the patch still applies cleanly', () => {
    // First line LF, everything the hunk can touch is CRLF.
    const original =
      '{\n' +
      '  "name": "my-app",\r\n' +
      '  "version": "1.0.0",\r\n' +
      '  "dependencies": {\r\n' +
      '    "react": "^19.0.0"\r\n' +
      '  }\r\n' +
      '}\r\n';
    const patch = patchFor(original);
    const added = hunkLines(patch).filter((l) => l.startsWith('+'));
    expect(added.length).toBeGreaterThan(0);
    for (const l of added) expect(l.endsWith('\r'), `added ${JSON.stringify(l)}`).toBe(true);
    const out = applyWithGit(Buffer.from(original), patch);
    expect(parseResult(out).json).toEqual({ ...orig, version: '1.0.0', devDependencies: PEERS });
  });

  it('LF-only original with no trailing newline still applies cleanly', () => {
    const original = pkgText(orig, '\n', { trailingNewline: false });
    const patch = patchFor(original);
    const out = applyWithGit(Buffer.from(original), patch);
    expect(parseResult(out).json).toEqual({ ...orig, devDependencies: PEERS });
  });

  it('an existing devDependencies block gets only the missing peer added; present one untouched (CRLF)', () => {
    const o = { name: 'my-app', devDependencies: { vitest: '^3.0.0' } };
    const original = pkgText(o, '\r\n');
    const patch = patchFor(original);
    expectOnlyAdditions(patch);
    const out = applyWithGit(Buffer.from(original), patch);
    expect(parseResult(out).json).toEqual({
      name: 'my-app',
      devDependencies: { vitest: '^3.0.0', '@testing-library/react': '^16.0.0' },
    });
  });

  it('an indent of tabs or four spaces in the original does not stop the patch applying cleanly', () => {
    for (const indent of ['\t', '    ']) {
      const original = JSON.stringify(orig, null, indent) + '\n';
      const patch = patchFor(original);
      const out = applyWithGit(Buffer.from(original), patch);
      expect(parseResult(out).json).toEqual({ ...orig, devDependencies: PEERS });
    }
  });
});

describe('computeDevDependenciesPatch — invalid JSON throws (#1200)', () => {
  function ts() {
    const built = withTests();
    return loadTestSource(built.vendoredRoot);
  }

  for (const [label, content] of [
    ['garbage text', 'not json'],
    ['empty string', ''],
    ['whitespace only', '  \r\n'],
    ['BOM only', '﻿'],
    ['BOM followed by garbage', '﻿not json'],
    ['truncated object', '{ "name": "x", '],
    ['a trailing comma', '{ "name": "x", }'],
  ]) {
    it(`throws "package.json is not valid JSON:" for ${label}`, () => {
      const source = ts();
      let error;
      try {
        source.computeDevDependenciesPatch(content);
      } catch (e) {
        error = e;
      }
      expect(error, 'expected a throw, not a return').toBeInstanceOf(Error);
      expect(error.message.startsWith('package.json is not valid JSON:')).toBe(true);
    });
  }

  it('JSON that parses to a non-object does not silently report "all present"', () => {
    // Flagged as a contract gap: the ruling does not say what `[]`/`"x"`/`null` do.
    // Encoded minimal expectation: not a null return (null means "nothing to propose").
    const source = ts();
    let result;
    let threw = false;
    try {
      result = source.computeDevDependenciesPatch('[]');
    } catch {
      threw = true;
    }
    expect(threw || result !== null, 'must not claim nothing to propose for an array').toBe(true);
  });
});

describe('computeDevDependenciesPatch — null still means only the three benign cases (#1200)', () => {
  it('no test suite installed -> null, even for invalid JSON content', () => {
    const built = buildFakeProject();
    cleanups.push(() => cleanupFakeProject(built.projectRoot));
    const ts = loadTestSource(built.vendoredRoot);
    expect(ts.isInstalled).toBe(false);
    expect(ts.computeDevDependenciesPatch('{}')).toBe(null);
  });

  it('no declared peer dependencies -> null', () => {
    const built = withTests();
    fs.writeFileSync(
      path.join(built.vendoredRoot, '.toolcrib-tests-config.json'),
      JSON.stringify({ version: '0.12.0', requiresToolkitVersion: '0.12.0', peerDependencies: {} })
    );
    const ts = loadTestSource(built.vendoredRoot);
    expect(ts.computeDevDependenciesPatch(pkgText({ name: 'x' }))).toBe(null);
  });

  it('every peer already present (in devDependencies) -> null, with BOM and CRLF too', () => {
    const built = withTests();
    const ts = loadTestSource(built.vendoredRoot);
    expect(ts.getPeerDependencies()).toEqual(PEERS);
    const content = '﻿' + pkgText({ name: 'x', devDependencies: { vitest: '^3.0.0', '@testing-library/react': '^15.0.0' } }, '\r\n');
    expect(ts.computeDevDependenciesPatch(content)).toBe(null);
  });
});

describe('get_test_dependencies_patch tool (#1200)', () => {
  async function toolFor(vendoredRoot) {
    const { server } = buildServer({ root: vendoredRoot });
    const [ct, st] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: 'test-client', version: '1.0.0' }, { capabilities: {} });
    await Promise.all([client.connect(ct), server.connect(st)]);
    return () => client.callTool({ name: 'get_test_dependencies_patch', arguments: {} });
  }

  it('returns an isError result starting with the invalid-JSON message, never "already present"', async () => {
    for (const bad of ['not json', '', '﻿', '{ "name": ']) {
      const built = withTests();
      fs.writeFileSync(path.join(built.projectRoot, 'package.json'), bad);
      const result = await (await toolFor(built.vendoredRoot))();
      expect(result.isError, `content ${JSON.stringify(bad)}`).toBe(true);
      const text = result.content[0].text;
      expect(text).toContain('package.json is not valid JSON:');
      expect(text).not.toContain('already present');
    }
  });

  it('a BOM + CRLF package.json (as PowerShell writes it) yields a patch that applies cleanly with git apply and keeps both', async () => {
    const built = withTests();
    const original = Buffer.concat([BOM, Buffer.from(pkgText({ name: 'fake', dependencies: { react: '^19.0.0' } }, '\r\n'))]);
    fs.writeFileSync(path.join(built.projectRoot, 'package.json'), original);
    const result = await (await toolFor(built.vendoredRoot))();
    expect(result.isError).toBeFalsy();
    const text = result.content[0].text;
    expect(text).not.toContain('already present');
    // The tool may wrap the patch in prose: extract from the first header.
    const start = text.indexOf('--- ');
    expect(start, 'tool text must contain a unified diff').toBeGreaterThanOrEqual(0);
    let patch = text.slice(start);
    if (!patch.endsWith('\n')) patch += '\n';
    const out = applyWithGit(original, patch);
    expect(out.subarray(0, 3).equals(BOM)).toBe(true);
    expect(parseResult(out).json).toEqual({
      name: 'fake',
      dependencies: { react: '^19.0.0' },
      devDependencies: PEERS,
    });
    expect(/(^|[^\r])\n/.test(out.subarray(3).toString('utf8'))).toBe(false);
  });

  it('a BOM package.json that already has every peer reports nothing to propose (not an error)', async () => {
    const built = withTests();
    fs.writeFileSync(
      path.join(built.projectRoot, 'package.json'),
      '﻿' + pkgText({ name: 'x', devDependencies: { vitest: '^3.0.0', '@testing-library/react': '^15.0.0' } }, '\r\n')
    );
    const result = await (await toolFor(built.vendoredRoot))();
    expect(result.isError).toBeFalsy();
    expect(result.content[0].text).toContain('already present');
  });
});
