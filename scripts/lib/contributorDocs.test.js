// Tests for scripts/lib/contributorDocs.js and scripts/check-contributor-docs.js
// (issue #1263). Written from the issue's contract only:
//
//   checkContributorDocs({ root }) -> Array<{ file, line, rule, message }>
//   AGENTS_MAX_BYTES === 6144
//
// Rules: missing-doc, agents-too-large, broken-link. Oracle: the contract's
// rule list and its "not checked" list. Fixtures are built in temp dirs.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { AGENTS_MAX_BYTES, checkContributorDocs } from './contributorDocs.js';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

const tmpDirs = [];
afterEach(() => {
  while (tmpDirs.length) fs.rmSync(tmpDirs.pop(), { recursive: true, force: true });
});

/** Build a fixture tree. `files` maps relative path -> string content. */
function makeRoot(files = {}, { agents = '# Agents\n', contributing = '# Contributing\n' } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'contribdocs-'));
  tmpDirs.push(root);
  const all = { ...files };
  if (agents !== null) all['AGENTS.md'] = agents;
  if (contributing !== null) all['CONTRIBUTING.md'] = contributing;
  for (const [rel, content] of Object.entries(all)) {
    const abs = path.join(root, rel);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, content);
  }
  return root;
}

const run = (root) => checkContributorDocs({ root });
const rules = (errs) => errs.map((e) => e.rule);

describe('constants', () => {
  it('AGENTS_MAX_BYTES is 6144', () => {
    expect(AGENTS_MAX_BYTES).toBe(6144);
  });
});

describe('clean tree', () => {
  it('returns an empty array', () => {
    const root = makeRoot({
      'contributing/a.md': '# A\n[b](b.md) and [root](../AGENTS.md)\n',
      'contributing/b.md': '# B\n',
    });
    expect(run(root)).toEqual([]);
  });

  it('works with no contributing/ directory', () => {
    expect(run(makeRoot())).toEqual([]);
  });
});

describe('missing-doc', () => {
  it('flags a missing AGENTS.md at line 0', () => {
    const errs = run(makeRoot({}, { agents: null }));
    expect(errs).toHaveLength(1);
    expect(errs[0]).toMatchObject({ rule: 'missing-doc', line: 0 });
    expect(errs[0].file).toContain('AGENTS.md');
  });

  it('flags a missing CONTRIBUTING.md at line 0', () => {
    const errs = run(makeRoot({}, { contributing: null }));
    expect(errs).toHaveLength(1);
    expect(errs[0]).toMatchObject({ rule: 'missing-doc', line: 0 });
    expect(errs[0].file).toContain('CONTRIBUTING.md');
  });

  it('flags both when both are missing', () => {
    const errs = run(makeRoot({}, { agents: null, contributing: null }));
    expect(rules(errs)).toEqual(['missing-doc', 'missing-doc']);
  });
});

describe('agents-too-large', () => {
  it('passes at exactly 6144 bytes', () => {
    expect(run(makeRoot({}, { agents: 'a'.repeat(6144) }))).toEqual([]);
  });

  it('fails at 6145 bytes, line 0', () => {
    const errs = run(makeRoot({}, { agents: 'a'.repeat(6145) }));
    expect(errs).toHaveLength(1);
    expect(errs[0]).toMatchObject({ rule: 'agents-too-large', line: 0 });
    expect(errs[0].file).toContain('AGENTS.md');
  });

  it('counts bytes, not characters: 3073 two-byte chars is 6146 bytes', () => {
    const text = 'é'.repeat(3073); // 3073 chars, 6146 bytes
    expect(text.length).toBeLessThan(6144);
    expect(Buffer.byteLength(text, 'utf8')).toBe(6146);
    expect(rules(run(makeRoot({}, { agents: text })))).toEqual(['agents-too-large']);
  });

  it('passes multibyte content of exactly 6144 bytes', () => {
    const text = 'é'.repeat(3072);
    expect(Buffer.byteLength(text, 'utf8')).toBe(6144);
    expect(run(makeRoot({}, { agents: text }))).toEqual([]);
  });

  it('is not applied to CONTRIBUTING.md or contributing/*.md', () => {
    const big = 'a'.repeat(10000);
    const root = makeRoot({ 'contributing/big.md': big }, { contributing: big });
    expect(run(root)).toEqual([]);
  });
});

describe('broken-link', () => {
  it('flags a missing target with its 1-based line', () => {
    const root = makeRoot({}, { agents: '# Agents\n\ntext\n[gone](nope.md)\n' });
    const errs = run(root);
    expect(errs).toHaveLength(1);
    expect(errs[0]).toMatchObject({ rule: 'broken-link', line: 4 });
    expect(errs[0].file).toContain('AGENTS.md');
  });

  it('line is 1 for a link on the first line', () => {
    const errs = run(makeRoot({}, { agents: '[x](nope.md)\n' }));
    expect(errs[0]).toMatchObject({ rule: 'broken-link', line: 1 });
  });

  it('accepts an existing target', () => {
    const root = makeRoot({ 'contributing/a.md': '# A\n' }, { agents: '[a](contributing/a.md)\n' });
    expect(run(root)).toEqual([]);
  });

  it('accepts an existing directory target', () => {
    const root = makeRoot({ 'contributing/a.md': '# A\n' }, { agents: '[d](contributing)\n' });
    expect(run(root)).toEqual([]);
  });

  it('handles a link with a title', () => {
    const root = makeRoot(
      { 'contributing/a.md': '# A\n' },
      { agents: '[ok](contributing/a.md "Title")\n[bad](missing.md "Title")\n' },
    );
    const errs = run(root);
    expect(errs).toHaveLength(1);
    expect(errs[0]).toMatchObject({ rule: 'broken-link', line: 2 });
  });

  it('reports every broken link, including several on one line', () => {
    const root = makeRoot({}, { agents: '[a](x.md) [b](y.md)\n[c](z.md)\n' });
    const errs = run(root);
    expect(rules(errs)).toEqual(['broken-link', 'broken-link', 'broken-link']);
    expect(errs.map((e) => e.line).sort()).toEqual([1, 1, 2]);
  });

  it('resolves against the containing file directory (contributing/x.md -> ../AGENTS.md)', () => {
    const root = makeRoot({ 'contributing/x.md': '[up](../AGENTS.md)\n[sib](y.md)\n', 'contributing/y.md': '' });
    expect(run(root)).toEqual([]);
  });

  it('a root-relative style target from a nested file is resolved from that file, not the root', () => {
    // contributing/x.md linking "contributing/y.md" resolves to contributing/contributing/y.md
    const root = makeRoot({ 'contributing/x.md': '[bad](contributing/y.md)\n', 'contributing/y.md': '' });
    const errs = run(root);
    expect(errs).toHaveLength(1);
    expect(errs[0]).toMatchObject({ rule: 'broken-link', line: 1 });
    expect(errs[0].file).toContain('x.md');
  });

  it('checks links in CONTRIBUTING.md and contributing/*.md', () => {
    const root = makeRoot({ 'contributing/a.md': '[bad](nope.md)\n' }, { contributing: '[bad](nope2.md)\n' });
    const files = run(root).map((e) => e.file);
    expect(files.some((f) => f.includes('CONTRIBUTING.md'))).toBe(true);
    expect(files.some((f) => f.includes('a.md'))).toBe(true);
  });

  it('strips a #fragment before checking existence, without validating the anchor', () => {
    const root = makeRoot({ 'contributing/a.md': '# A\n' }, {
      agents: '[ok](contributing/a.md#no-such-heading)\n[bad](missing.md#frag)\n',
    });
    const errs = run(root);
    expect(errs).toHaveLength(1);
    expect(errs[0].line).toBe(2);
  });

  it('strips a ?query before checking existence', () => {
    const root = makeRoot({ 'contributing/a.md': '# A\n' }, {
      agents: '[ok](contributing/a.md?x=1)\n[bad](missing.md?x=1)\n',
    });
    const errs = run(root);
    expect(errs).toHaveLength(1);
    expect(errs[0].line).toBe(2);
  });

  it('strips fragment and query together', () => {
    const root = makeRoot({ 'contributing/a.md': '# A\n' }, { agents: '[ok](contributing/a.md?x=1#h)\n' });
    expect(run(root)).toEqual([]);
  });
});

describe('not checked', () => {
  it('ignores links inside backtick fenced code blocks', () => {
    const root = makeRoot({}, { agents: '```\n[x](nope.md)\n```\n' });
    expect(run(root)).toEqual([]);
  });

  it('ignores links inside tilde fenced code blocks', () => {
    const root = makeRoot({}, { agents: '~~~\n[x](nope.md)\n~~~\n' });
    expect(run(root)).toEqual([]);
  });

  it('ignores links in a fence with an info string', () => {
    const root = makeRoot({}, { agents: '```md\n[x](nope.md)\n```\n' });
    expect(run(root)).toEqual([]);
  });

  it('resumes checking, with correct line numbers, after a fence closes', () => {
    const root = makeRoot({}, { agents: '```\n[x](nope.md)\n```\n[y](nope2.md)\n' });
    const errs = run(root);
    expect(errs).toHaveLength(1);
    expect(errs[0]).toMatchObject({ rule: 'broken-link', line: 4 });
  });

  it('ignores links inside inline-code spans', () => {
    const root = makeRoot({}, { agents: 'Write `[x](nope.md)` like this.\n' });
    expect(run(root)).toEqual([]);
  });

  it('still checks a real link on the same line as an inline-code span', () => {
    const root = makeRoot({}, { agents: '`[x](nope.md)` and [y](nope2.md)\n' });
    const errs = run(root);
    expect(errs).toHaveLength(1);
    expect(errs[0].line).toBe(1);
  });

  it('ignores #anchor-only targets', () => {
    expect(run(makeRoot({}, { agents: '[a](#some-heading)\n' }))).toEqual([]);
  });

  it('ignores https: targets', () => {
    expect(run(makeRoot({}, { agents: '[a](https://example.com/nope.md)\n' }))).toEqual([]);
  });

  it('ignores http: and mailto: targets', () => {
    const root = makeRoot({}, { agents: '[a](http://example.com/x)\n[m](mailto:a@b.c)\n' });
    expect(run(root)).toEqual([]);
  });

  it('ignores targets starting with //', () => {
    expect(run(makeRoot({}, { agents: '[a](//example.com/x.md)\n' }))).toEqual([]);
  });

  it('ignores a non-.md file under contributing/', () => {
    const root = makeRoot({ 'contributing/notes.txt': '[x](nope.md)\n' });
    expect(run(root)).toEqual([]);
  });

  it('ignores .md files outside AGENTS.md, CONTRIBUTING.md and contributing/', () => {
    const root = makeRoot({ 'README.md': '[x](nope.md)\n', 'docs/other.md': '[x](nope.md)\n' });
    expect(run(root)).toEqual([]);
  });
});

describe('error shape', () => {
  it('every error has file, line, rule and message', () => {
    const errs = run(makeRoot({}, { agents: '[x](nope.md)\n' }));
    expect(errs).toHaveLength(1);
    expect(typeof errs[0].file).toBe('string');
    expect(Number.isInteger(errs[0].line)).toBe(true);
    expect(typeof errs[0].rule).toBe('string');
    expect(typeof errs[0].message).toBe('string');
    expect(errs[0].message.length).toBeGreaterThan(0);
  });

  it('does not throw or exit on a broken tree', () => {
    expect(() => run(makeRoot({}, { agents: null, contributing: null }))).not.toThrow();
  });
});

describe('real repo', () => {
  it('has no contributor-doc errors', () => {
    expect(checkContributorDocs({ root: REPO_ROOT })).toEqual([]);
  });
});

describe('CLI scripts/check-contributor-docs.js', () => {
  const script = path.join(REPO_ROOT, 'scripts', 'check-contributor-docs.js');

  it('exits 0 and prints ok against the real repo', () => {
    const r = spawnSync(process.execPath, [script], { cwd: REPO_ROOT, encoding: 'utf8' });
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('check-contributor-docs: ok');
  });

  // The CLI "runs against the repo root"; whether that is derived from cwd or
  // from the script location is not in the contract. To cover both, run a copy
  // of the script (and its lib) placed inside a fixture's scripts/ dir, with the
  // fixture as cwd.
  function failingRun() {
    const root = makeRoot({ 'contributing/a.md': '[bad](nope.md)\n' }, { agents: 'x\n[gone](gone.md)\n' });
    fs.mkdirSync(path.join(root, 'scripts', 'lib'), { recursive: true });
    fs.copyFileSync(script, path.join(root, 'scripts', 'check-contributor-docs.js'));
    fs.copyFileSync(
      path.join(REPO_ROOT, 'scripts', 'lib', 'contributorDocs.js'),
      path.join(root, 'scripts', 'lib', 'contributorDocs.js'),
    );
    // Nearest package.json decides module type for the copied .js files.
    fs.copyFileSync(path.join(REPO_ROOT, 'scripts', 'package.json'), path.join(root, 'scripts', 'package.json'));
    return spawnSync(process.execPath, [path.join(root, 'scripts', 'check-contributor-docs.js')], {
      cwd: root,
      encoding: 'utf8',
    });
  }

  it('exits 1 with the failure header and one formatted line per error on a broken tree', () => {
    const r = failingRun();
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('Contributor docs check failed:');
    const lines = r.stderr.split(/\r?\n/).filter((l) => l.startsWith('  '));
    expect(lines).toHaveLength(2);
    expect(lines.some((l) => /^ {2}AGENTS\.md:2 \[broken-link\] .+/.test(l))).toBe(true);
    expect(lines.some((l) => /^ {2}contributing[\\/]a\.md:1 \[broken-link\] .+/.test(l))).toBe(true);
    expect(r.stdout).not.toContain('check-contributor-docs: ok');
  });
});
