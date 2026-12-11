// Tests for scripts/lib/designRefs.js (issue #1258). Written from the issue's
// contract (sections B, C, C2, C3, E, F) and the fixed module API only:
//
//   checkDesignDocs({ root, files }) -> Array<{ file, line, rule, message }>
//
// Oracle: the scheme table (B), the numbering rules (C), the temporal denylist
// (C2) and the kit register rules (E). Fixtures are built in a temp dir per
// test; each negative test asserts the exact rule(s), so a fixture mistake
// shows up as an unexpected extra rule, not a silent pass.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { checkDesignDocs } from './designRefs.js';

const tmpDirs = [];
afterEach(() => {
  while (tmpDirs.length) fs.rmSync(tmpDirs.pop(), { recursive: true, force: true });
});

// ---------- fixture builders ----------

const SECTIONS = [
  ['S', 'Scope'],
  ['P', 'Parts'],
  ['F', 'Flow'],
  ['L', 'Laws'],
  ['K', 'Kits'],
  ['D', 'Decisions'],
  ['Q', 'Questions'],
];

/** A valid design doc; `body` lands as the line right under "## S. Scope". */
function validDoc(body = 'Plain scope text.', { omit = [] } = {}) {
  const out = ['# DD-0001 Theme engine', ''];
  for (const [id, title] of SECTIONS) {
    if (omit.includes(id)) continue;
    out.push(`## ${id}. ${title}`, '');
    out.push(id === 'S' ? body : id === 'Q' ? '' : `Text for ${title}.`);
    out.push('');
  }
  return out.join('\n');
}

const MANIFEST = {
  themeSystem: { colorSpace: 'HSV', cssVariables: ['--ai-color-bg', '--ai-color-primary'] },
  components: [
    { name: 'Card', category: 'Containers' },
    { name: 'Button', category: 'Form Controls' },
  ],
  eventBus: { channels: [{ name: 'theme:changed', payload: '{}' }, { name: 'toast:show', payload: '{}' }] },
};

const LAWS = [
  '# Laws',
  '',
  '| ID | Subject | Law | Source | Coverage |',
  '|---|---|---|---|---|',
  '| T27 | `slice.ts` | sparse | CSS | example |',
  '| R1 | names | rename | owner | law |',
  '',
].join('\n');

const KITS = [
  '# Kits',
  '',
  '| Slug | Purpose | When | Implementation | Owner |',
  '|---|---|---|---|---|',
  '| frozen-oracle | snapshot | any rename | `file:src/theme/scale.ts#resolveSize` | `dd:1` |',
  '| old-kit | retired, use frozen-oracle | never | `file:src/theme/scale.ts#helper` | `dd:1` |',
  '',
].join('\n');

const AGENTS = ['# Contributing', '', '## Testing', '', 'text', '', '### Sub heading', ''].join('\n');

const SCALE_TS = [
  '// ghostSymbol is mentioned only in this comment',
  'export function resolveSize() { return 1; }',
  'const helper = 2;',
  'export interface Foo { a: number }',
  'export type Bar = string;',
  'export class Baz {}',
  'export enum Mode { A }',
  'export const arrow = () => 3;',
  'function inner() {}',
  '',
].join('\n');

/**
 * Builds a repo in a temp dir. `overrides` maps relative path -> content, or
 * null to remove the default. `tracked` (optional) replaces the tracked list.
 */
function makeRepo(overrides = {}, { tracked } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'designrefs-'));
  tmpDirs.push(root);
  const content = {
    'contributing/LAWS.md': LAWS,
    'contributing/KITS.md': KITS,
    'AGENTS.md': AGENTS,
    'ai-docs/component-manifest.json': JSON.stringify(MANIFEST),
    'src/theme/scale.ts': SCALE_TS,
    'design/README.md': '# Design\n\nThis README was previously different and is now free-form. 2026-12-10\n\n## Whatever\n',
    'design/DD-0001-theme-engine.md': validDoc(),
    ...overrides,
  };
  const files = [];
  for (const [rel, text] of Object.entries(content)) {
    if (text === null) continue;
    const abs = path.join(root, ...rel.split('/'));
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, text, 'utf-8');
    files.push(rel);
  }
  return { root, files: tracked ?? files };
}

function run(overrides, opts) {
  const { root, files } = makeRepo(overrides, opts);
  return checkDesignDocs({ root, files });
}

/** Runs with `body` as the scope text of DD-0001. */
function runBody(body) {
  return run({ 'design/DD-0001-theme-engine.md': validDoc(body) });
}

const rules = (errs) => errs.map((e) => e.rule);

// ---------- baseline / non-vacuity ----------

describe('baseline', () => {
  it('a fully valid fixture returns no errors', () => {
    expect(run({})).toEqual([]);
  });

  it('accepts files as a Set as well as an array', () => {
    const { root, files } = makeRepo({});
    expect(checkDesignDocs({ root, files: new Set(files) })).toEqual([]);
  });

  it('every error has file, 1-based line, rule and message', () => {
    const errs = runBody('`unknown:thing`');
    expect(errs.length).toBeGreaterThan(0);
    for (const e of errs) {
      expect(typeof e.file).toBe('string');
      expect(Number.isInteger(e.line) && e.line >= 1).toBe(true);
      expect(typeof e.rule).toBe('string');
      expect(typeof e.message).toBe('string');
    }
  });

  it('a root with no design folder and no registers returns no errors', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'designrefs-'));
    tmpDirs.push(root);
    expect(checkDesignDocs({ root, files: [] })).toEqual([]);
  });
});

// ---------- B: reference schemes ----------

describe('reference syntax', () => {
  it('only inline-code spans are references: prose that looks like one is ignored', () => {
    expect(runBody('See file:src/nope.ts and law:T999 and dd:42 in prose.')).toEqual([]);
  });

  it('references inside a fenced code block are ignored', () => {
    expect(runBody('```\n`law:T999` file:src/nope.ts\n```')).toEqual([]);
  });

  it('a span that is not a scheme reference is left alone', () => {
    expect(runBody('Run `npm run lint` and edit `src/theme/scale.ts` or `Record<string, number>`.')).toEqual([]);
  });

  it('an unknown scheme is reported as unknown-scheme', () => {
    const errs = runBody('`bogus:thing`');
    expect(rules(errs)).toEqual(['unknown-scheme']);
  });
});

describe('law:', () => {
  it('resolves an ID in the first column of LAWS.md', () => {
    expect(runBody('`law:T27` and `law:R1`')).toEqual([]);
  });
  it('fails on an ID that has no row', () => {
    expect(rules(runBody('`law:T99`'))).toEqual(['unresolved-ref']);
  });
  it('does not resolve against an ID mentioned outside the first column', () => {
    // "slice.ts" is in column 2, "sparse" in column 3 of the T27 row
    expect(rules(runBody('`law:sparse`'))).toEqual(['unresolved-ref']);
  });
});

describe('file:', () => {
  it('resolves a tracked file', () => {
    expect(runBody('`file:src/theme/scale.ts`')).toEqual([]);
  });
  it('fails on a path that is not tracked', () => {
    expect(rules(runBody('`file:src/theme/missing.ts`'))).toEqual(['unresolved-ref']);
  });
  it('fails on a file that exists on disk but is not in the tracked set', () => {
    const { root, files } = makeRepo({
      'contributing/KITS.md': null, // KITS refs would add their own errors once scale.ts is untracked
      'design/DD-0001-theme-engine.md': validDoc('`file:src/theme/scale.ts`'),
    });
    const tracked = files.filter((f) => f !== 'src/theme/scale.ts');
    expect(rules(checkDesignDocs({ root, files: tracked }))).toEqual(['unresolved-ref']);
  });

  it.each([
    ['exported function', 'resolveSize'],
    ['unexported const', 'helper'],
    ['unexported function', 'inner'],
    ['exported interface', 'Foo'],
    ['exported type', 'Bar'],
    ['exported class', 'Baz'],
    ['exported enum', 'Mode'],
    ['exported arrow const', 'arrow'],
  ])('file:path#symbol resolves a declared symbol (%s)', (_label, sym) => {
    expect(runBody(`\`file:src/theme/scale.ts#${sym}\``)).toEqual([]);
  });

  it('fails on a symbol the file does not declare', () => {
    expect(rules(runBody('`file:src/theme/scale.ts#nothing`'))).toEqual(['unresolved-ref']);
  });
  it('fails on a symbol that is only mentioned in a comment', () => {
    expect(rules(runBody('`file:src/theme/scale.ts#ghostSymbol`'))).toEqual(['unresolved-ref']);
  });
  it('fails on a symbol that is only a substring of a declared name', () => {
    expect(rules(runBody('`file:src/theme/scale.ts#resolve`'))).toEqual(['unresolved-ref']);
  });
  it('rejects a line-number form even when the file exists', () => {
    expect(rules(runBody('`file:src/theme/scale.ts:12`'))).toEqual(['unresolved-ref']);
  });
});

describe('token:', () => {
  it('resolves a name in themeSystem.cssVariables', () => {
    expect(runBody('`token:--ai-color-bg`')).toEqual([]);
  });
  it('fails on a name that is not listed', () => {
    expect(rules(runBody('`token:--ai-color-nope`'))).toEqual(['unresolved-ref']);
  });
});

describe('component:', () => {
  it('resolves a manifest component', () => {
    expect(runBody('`component:Card`')).toEqual([]);
  });
  it('fails on an unknown component', () => {
    expect(rules(runBody('`component:Nope`'))).toEqual(['unresolved-ref']);
  });
});

describe('event:', () => {
  it('resolves a manifest event channel (name contains a colon)', () => {
    expect(runBody('`event:theme:changed`')).toEqual([]);
  });
  it('fails on an unknown channel', () => {
    expect(rules(runBody('`event:theme:nope`'))).toEqual(['unresolved-ref']);
  });
});

describe('dd:', () => {
  const two = (extra = {}) => ({
    'design/DD-0002-other-slug.md': validDoc('Other doc.').replace('DD-0001', 'DD-0002'),
    ...extra,
  });
  const withBody = (body) => ({ ...two(), 'design/DD-0001-theme-engine.md': validDoc(body) });

  it('resolves by number regardless of slug', () => {
    expect(run(withBody('`dd:1` and `dd:2`'))).toEqual([]);
  });
  it('fails on a number with no document', () => {
    expect(rules(run(withBody('`dd:3`')))).toEqual(['unresolved-ref']);
  });
  it('resolves a lettered section the document has', () => {
    expect(run(withBody('`dd:2#K` and `dd:1#Q`'))).toEqual([]);
  });
  it('fails on a lettered section the document lacks', () => {
    const overrides = {
      ...withBody('`dd:2#K`'),
      'design/DD-0002-other-slug.md': validDoc('x', { omit: ['K'] }).replace('DD-0001', 'DD-0002'),
    };
    expect(rules(run(overrides))).toEqual(['unresolved-ref']);
  });
  it('resolves a numbered section the document has (dd:N#3) and fails one it lacks', () => {
    const numbered = (n) =>
      validDoc('x') + Array.from({ length: n }, (_v, i) => `\n## ${i + 1}. Extra ${i + 1}\n\ntext\n`).join('');
    const base = (body, n) => ({
      'design/DD-0001-theme-engine.md': validDoc(body),
      'design/DD-0002-numbered.md': numbered(n).replace('DD-0001', 'DD-0002'),
    });
    expect(run(base('`dd:2#3`', 3))).toEqual([]);
    expect(rules(run(base('`dd:2#3`', 2)))).toEqual(['unresolved-ref']);
  });
});

describe('kit:', () => {
  it('resolves a slug in the first column of KITS.md', () => {
    expect(runBody('`kit:frozen-oracle`')).toEqual([]);
  });
  it('resolves a retired kit, which keeps its row', () => {
    expect(runBody('`kit:old-kit`')).toEqual([]);
  });
  it('fails on an unknown slug', () => {
    expect(rules(runBody('`kit:nope`'))).toEqual(['unresolved-ref']);
  });
  it('does not resolve against text from another column', () => {
    expect(rules(runBody('`kit:snapshot`'))).toEqual(['unresolved-ref']);
  });
});

describe('agents:', () => {
  it('resolves a heading with that text', () => {
    expect(runBody('`agents:Testing`')).toEqual([]);
  });
  it('resolves a heading of any level', () => {
    expect(runBody('`agents:Sub heading`')).toEqual([]);
  });
  it('fails on text that is not a heading', () => {
    expect(rules(runBody('`agents:text`'))).toEqual(['unresolved-ref']);
  });
  it('fails on an absent heading', () => {
    expect(rules(runBody('`agents:Nope`'))).toEqual(['unresolved-ref']);
  });
});

describe('arbiter rulings (strict spans, duplicates, register rows, stubs)', () => {
  it('a span like `node:fs` is an unknown scheme (strict: writers rephrase)', () => {
    expect(rules(runBody('`node:fs`'))).toEqual(['unknown-scheme']);
  });

  it('a letter section appearing twice is a section-heading error on the second', () => {
    const doc = ['# D', '', '## S. Scope', '', 'text', '', '## S. Scope', '', 'again', ''].join('\n');
    const errs = run({ 'design/DD-0001-theme-engine.md': doc });
    expect(errs).toHaveLength(1);
    expect(errs[0]).toMatchObject({ file: 'design/DD-0001-theme-engine.md', line: 7, rule: 'section-heading' });
  });

  it('section order is not enforced', () => {
    const doc = ['# D', '', '## Q. Questions', '', '## S. Scope', '', 'text', '', '## 1. Extra', '', '## F. Flow', ''].join('\n');
    expect(run({ 'design/DD-0001-theme-engine.md': doc })).toEqual([]);
  });

  it('law: never resolves against a header cell of a LAWS.md table', () => {
    expect(rules(runBody('`law:ID`'))).toEqual(['unresolved-ref']);
  });

  it('dd:N#X against a retired stub resolves only if the stub has that heading', () => {
    const stub = '# DD-0002 (retired)\n\nMoved to `dd:1`.\n';
    const overrides = (body) => ({
      'design/DD-0001-theme-engine.md': validDoc(body),
      'design/DD-0002-retired.md': stub,
    });
    expect(run(overrides('`dd:2`'))).toEqual([]);
    expect(rules(run(overrides('`dd:2#K`')))).toEqual(['unresolved-ref']);
  });
});

// Owner ruling (supersedes G): `issue:N`, `pr:N` and `issue:N#M` (M = comment
// id) are shorthands for this repository's issue / pull / issue-comment URLs.
// Markdown links are NOT references.
const GH = 'https://github.com/escape-llc/toolcrib';

describe('issue: / pr: schemes (offline shape check)', () => {
  it.each(['`issue:1252`', '`pr:1255`', '`issue:1252#4242`', '`issue:7` and `pr:7`'])('accepts %s', (s) => {
    expect(runBody(s)).toEqual([]);
  });

  it.each([
    ['issue zero', '`issue:0`'],
    ['issue negative', '`issue:-3`'],
    ['issue non-numeric', '`issue:abc`'],
    ['issue fractional', '`issue:1.5`'],
    ['issue trailing text', '`issue:12abc`'],
    ['issue empty', '`issue:`'],
    ['pr zero', '`pr:0`'],
    ['pr non-numeric', '`pr:abc`'],
    ['pr empty', '`pr:`'],
    ['comment id zero', '`issue:5#0`'],
    ['comment id non-numeric', '`issue:5#abc`'],
    ['comment id empty', '`issue:5#`'],
    ['pr with comment id', '`pr:5#3`'],
  ])('rejects %s as unresolved-ref (known scheme, bad shape)', (_label, span) => {
    expect(rules(runBody(span))).toEqual(['unresolved-ref']);
  });

  it('reports the line of a bad reference', () => {
    const errs = runBody('ok\n`issue:abc`');
    expect(errs).toHaveLength(1);
    expect(errs[0]).toMatchObject({ file: 'design/DD-0001-theme-engine.md', line: 6, rule: 'unresolved-ref' });
  });

  it('Markdown links are not references and are ignored, valid or not', () => {
    expect(runBody(`[a](${GH}/issues/abc) [b](${GH}/issues/12) [c](https://example.com/x)`)).toEqual([]);
  });

  it('stays synchronous without a github function', () => {
    expect(Array.isArray(runBody('`issue:1252`'))).toBe(true);
  });
});

describe('issue: / pr: schemes (online mode, stub github function)', () => {
  // exists: issues 1252, 77; pulls 1255; comment id 4242
  const exist = { issue: new Set([1252, 77]), pr: new Set([1255]), comment: new Set([4242]) };
  const makeGithub = () => {
    const calls = [];
    const github = async (kind, number) => {
      calls.push([kind, number]);
      return exist[kind]?.has(number) ?? false;
    };
    return { github, calls };
  };
  const online = async (body, github) => {
    const { root, files } = makeRepo({ 'design/DD-0001-theme-engine.md': validDoc(body) });
    return checkDesignDocs({ root, files, github });
  };

  it('returns a Promise when github is given', () => {
    const { github } = makeGithub();
    const { root, files } = makeRepo({});
    const out = checkDesignDocs({ root, files, github });
    expect(out).toBeInstanceOf(Promise);
    return out;
  });

  it('passes when every referenced item exists, asking with kind issue / pr / comment', async () => {
    const { github, calls } = makeGithub();
    const errs = await online('`issue:1252` and `pr:1255` and `issue:77#4242`', github);
    expect(errs).toEqual([]);
    const kinds = new Set(calls.map((c) => c[0]));
    expect(kinds.has('issue')).toBe(true);
    expect(kinds.has('pr')).toBe(true);
    expect(kinds.has('comment')).toBe(true);
    // a plain issue / pr reference is looked up by its own number
    expect(calls).toContainEqual(['issue', 1252]);
    expect(calls).toContainEqual(['pr', 1255]);
  });

  it('a missing issue is unresolved-ref', async () => {
    const { github } = makeGithub();
    expect(rules(await online('`issue:999`', github))).toEqual(['unresolved-ref']);
  });

  it('a missing pull request is unresolved-ref', async () => {
    const { github } = makeGithub();
    expect(rules(await online('`pr:999`', github))).toEqual(['unresolved-ref']);
  });

  it('a missing comment is unresolved-ref', async () => {
    const { github } = makeGithub();
    expect(rules(await online('`issue:77#999`', github))).toEqual(['unresolved-ref']);
  });

  it('reports a missing item at its line', async () => {
    const { github } = makeGithub();
    const errs = await online('ok\n`issue:999`', github);
    expect(errs).toHaveLength(1);
    expect(errs[0]).toMatchObject({ file: 'design/DD-0001-theme-engine.md', line: 6, rule: 'unresolved-ref' });
  });

  it('a malformed reference is reported in online mode without a lookup', async () => {
    const { github, calls } = makeGithub();
    expect(rules(await online('`issue:abc`', github))).toEqual(['unresolved-ref']);
    expect(calls).toEqual([]);
  });

  it('Markdown links are never looked up', async () => {
    const { github, calls } = makeGithub();
    expect(await online(`[x](${GH}/issues/999)`, github)).toEqual([]);
    expect(calls).toEqual([]);
  });

  it('other rules still apply in online mode', async () => {
    const { github } = makeGithub();
    expect(rules(await online('`law:T99`', github))).toEqual(['unresolved-ref']);
  });
});

// ---------- C: section identifiers ----------

describe('section headings in a design doc', () => {
  const docWith = (headings) => ({
    'design/DD-0001-theme-engine.md': ['# DD-0001', '', ...headings.flatMap((h) => [h, '', 'text', ''])].join('\n'),
  });

  it('accepts every template letter with its fixed title', () => {
    expect(run({})).toEqual([]);
  });
  it('accepts a doc that omits template sections', () => {
    expect(run(docWith(['## S. Scope', '## Q. Questions']))).toEqual([]);
  });
  it('accepts an empty Q section', () => {
    expect(run({ 'design/DD-0001-theme-engine.md': '# D\n\n## S. Scope\n\ntext\n\n## Q. Questions\n' })).toEqual([]);
  });
  it('rejects a heading with no ID', () => {
    expect(rules(run(docWith(['## Overview'])))).toEqual(['section-heading']);
  });
  it('rejects a letter outside S P F L K D Q', () => {
    expect(rules(run(docWith(['## Z. Zed'])))).toEqual(['section-heading']);
  });
  it('rejects a template letter with the wrong title', () => {
    expect(rules(run(docWith(['## S. Purpose'])))).toEqual(['section-heading']);
    expect(rules(run(docWith(['## K. Decisions'])))).toEqual(['section-heading']);
  });
  it('accepts numbered sections 1..n with any title', () => {
    expect(run(docWith(['## S. Scope', '## 1. Overlay levels', '## 2. Forced colours']))).toEqual([]);
  });
  it('a retired stub keeps the sequence', () => {
    expect(run(docWith(['## 1. First', '## 2. (retired)', '## 3. Third']))).toEqual([]);
  });
  it('numbers starting above 1 are a gap', () => {
    expect(rules(run(docWith(['## 2. Second'])))).toEqual(['section-gap']);
  });
  it('a skipped number is a gap', () => {
    expect(rules(run(docWith(['## 1. First', '## 3. Third'])))).toEqual(['section-gap']);
  });
  it('sub-headings (###) are not sections', () => {
    expect(run({ 'design/DD-0001-theme-engine.md': '# D\n\n## S. Scope\n\n### anything goes\n\ntext\n' })).toEqual([]);
  });
  it('design/README.md is not held to the template', () => {
    // the default fixture's README has free headings, temporal words and a date
    expect(run({})).toEqual([]);
  });
  it('reports the heading error at the heading line', () => {
    const doc = ['# D', '', '## S. Scope', '', 'text', '', '## Overview', ''].join('\n');
    const errs = run({ 'design/DD-0001-theme-engine.md': doc });
    expect(errs).toHaveLength(1);
    expect(errs[0]).toMatchObject({ file: 'design/DD-0001-theme-engine.md', line: 7, rule: 'section-heading' });
  });
});

describe('document numbering', () => {
  it('rejects a missing number in the sequence', () => {
    const errs = run({ 'design/DD-0003-third.md': validDoc().replace('DD-0001', 'DD-0003') });
    expect(rules(errs)).toEqual(['doc-gap']);
  });
  it('rejects numbering that does not start at 1', () => {
    const errs = run({
      'contributing/KITS.md': null, // KITS refs to dd:1 would add their own errors
      'design/DD-0001-theme-engine.md': null,
      'design/DD-0002-second.md': validDoc().replace('DD-0001', 'DD-0002'),
    });
    expect(rules(errs)).toEqual(['doc-gap']);
  });
  it('accepts 1..n with different slugs', () => {
    expect(
      run({
        'design/DD-0002-anything-at-all.md': validDoc().replace('DD-0001', 'DD-0002'),
        'design/DD-0003-z.md': validDoc().replace('DD-0001', 'DD-0003'),
      }),
    ).toEqual([]);
  });
  it('a retired stub document keeps the sequence', () => {
    expect(
      run({
        'design/DD-0002-retired.md': '# DD-0002 (retired)\n\nMoved to `dd:1`.\n',
        'design/DD-0003-third.md': validDoc().replace('DD-0001', 'DD-0003'),
      }),
    ).toEqual([]);
  });
});

// ---------- C2: temporal words and dates ----------

describe('temporal denylist', () => {
  const words = [
    'previously',
    'was renamed',
    'no longer',
    'used to',
    'formerly',
    'legacy',
    'old name',
    'now',
    'as-built',
  ];

  it.each(words)('flags "%s" in prose', (w) => {
    expect(rules(runBody(`The engine ${w} here.`))).toEqual(['temporal']);
  });
  it.each(words)('matches "%s" case-insensitively', (w) => {
    expect(rules(runBody(`The engine ${w.toUpperCase()} here.`))).toEqual(['temporal']);
  });
  it.each(words)('allows "%s" inside an inline code span', (w) => {
    expect(runBody(`The text \`${w}\` is quoted.`)).toEqual([]);
  });
  it.each(words)('allows "%s" inside a fenced code block', (w) => {
    expect(runBody(`\`\`\`\n${w}\n\`\`\``)).toEqual([]);
  });
  it('matches whole words only', () => {
    expect(runBody('The value is known and nowhere else; snow and renowned are fine; knowledge too.')).toEqual([]);
  });
  it('flags a temporal word in a section heading as well as in prose', () => {
    const doc = validDoc() + '\n## 1. Legacy handling\n\ntext\n';
    expect(rules(run({ 'design/DD-0001-theme-engine.md': doc }))).toContain('temporal');
  });
  it('is only applied to design docs, not to design/README.md', () => {
    expect(run({})).toEqual([]); // default README contains "previously" and "now"
  });
  it('reports the line of the offending word', () => {
    const errs = runBody('first line\nthe engine formerly did this');
    expect(errs).toHaveLength(1);
    // validDoc: line 1 title, 2 blank, 3 "## S. Scope", 4 blank, 5 body line 1, 6 body line 2
    expect(errs[0]).toMatchObject({ file: 'design/DD-0001-theme-engine.md', line: 6, rule: 'temporal' });
  });
});

describe('dates', () => {
  it('flags a YYYY-MM-DD date in prose', () => {
    expect(rules(runBody('Settled on 2026-12-10 by the owner.'))).toEqual(['date']);
  });
  it('allows a date inside an inline code span', () => {
    expect(runBody('The format is `2026-12-10`.')).toEqual([]);
  });
  it('allows a date inside a fenced code block', () => {
    expect(runBody('```\n2026-12-10\n```')).toEqual([]);
  });
  it('does not flag version numbers or other digit runs', () => {
    expect(runBody('Version 1.2.3, 12 items, range 10-20, id 1234-56.')).toEqual([]);
  });
  it('reports the date at its line', () => {
    const errs = runBody('ok\non 2026-01-31 it happened');
    expect(errs).toHaveLength(1);
    expect(errs[0]).toMatchObject({ file: 'design/DD-0001-theme-engine.md', line: 6, rule: 'date' });
  });
});

// ---------- private plans folder ----------

describe('private plans folder', () => {
  // Built at runtime so this file never contains the folder name literally.
  const PRIVATE = '.' + 'plans/';
  it('flags a mention of the private folder in a design doc', () => {
    expect(rules(runBody(`Background is in ${PRIVATE}theme/notes.md somewhere.`))).toContain('private-ref');
  });
  it('flags it inside a code span too', () => {
    expect(rules(runBody(`See \`${PRIVATE}theme/notes.md\`.`))).toContain('private-ref');
  });
  it('flags it in KITS.md', () => {
    const kits = KITS + '| leaky | x | y | ' + PRIVATE + 'foo.md | `dd:1` |\n';
    const errs = run({ 'contributing/KITS.md': kits });
    expect(errs.filter((e) => e.rule === 'private-ref')).toHaveLength(1);
    expect(errs.find((e) => e.rule === 'private-ref').file).toBe('contributing/KITS.md');
  });
});

// ---------- E: KITS.md ----------

describe('contributing/KITS.md', () => {
  it('flags a duplicate slug', () => {
    const kits = KITS + '| frozen-oracle | again | x | `file:src/theme/scale.ts#helper` | `dd:1` |\n';
    const errs = run({ 'contributing/KITS.md': kits });
    expect(rules(errs)).toEqual(['kit-duplicate']);
    expect(errs[0].file).toBe('contributing/KITS.md');
  });
  it('reports the duplicate on its second occurrence line', () => {
    const lines = KITS.split('\n');
    const dupLine = lines.length; // appended after the trailing blank: becomes line lines.length
    const kits = KITS.replace(/\n$/, '\n') + '| old-kit | again | x | `dd:1` | `dd:1` |\n';
    const errs = run({ 'contributing/KITS.md': kits });
    expect(rules(errs)).toEqual(['kit-duplicate']);
    expect(errs[0].line).toBe(dupLine);
  });
  it('checks its own file: references', () => {
    const kits = KITS + '| ghost | x | y | `file:src/theme/missing.ts#thing` | `dd:1` |\n';
    const errs = run({ 'contributing/KITS.md': kits });
    expect(rules(errs)).toEqual(['unresolved-ref']);
    expect(errs[0].file).toBe('contributing/KITS.md');
  });
  it('checks its own file:path#symbol references', () => {
    const kits = KITS + '| ghost | x | y | `file:src/theme/scale.ts#absent` | `dd:1` |\n';
    expect(rules(run({ 'contributing/KITS.md': kits }))).toEqual(['unresolved-ref']);
  });
  it('checks its own dd: references', () => {
    const kits = KITS + '| ghost | x | y | `file:src/theme/scale.ts#helper` | `dd:9` |\n';
    const errs = run({ 'contributing/KITS.md': kits });
    expect(rules(errs)).toEqual(['unresolved-ref']);
    expect(errs[0].file).toBe('contributing/KITS.md');
  });
  it('reports a bad reference at its own line', () => {
    const kits = KITS + '| ghost | x | y | `file:src/theme/scale.ts#helper` | `dd:9` |\n';
    const errs = run({ 'contributing/KITS.md': kits });
    const expectedLine = kits.split('\n').findIndex((l) => l.startsWith('| ghost')) + 1;
    expect(errs[0].line).toBe(expectedLine);
  });
  it('an unknown scheme in KITS.md is reported', () => {
    const kits = KITS + '| ghost | x | y | `zzz:1` | `dd:1` |\n';
    expect(rules(run({ 'contributing/KITS.md': kits }))).toEqual(['unknown-scheme']);
  });
});

// ---------- F: wiring ----------

describe('wiring', () => {
  const rootDir = process.cwd();
  it('package.json defines lint-design-refs running the checker', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf-8'));
    expect(pkg.scripts['lint-design-refs']).toContain('scripts/check-design-refs.js');
  });
  it('ci.yml runs lint-design-refs', () => {
    const ci = fs.readFileSync(path.join(rootDir, '.github', 'workflows', 'ci.yml'), 'utf-8');
    expect(ci).toContain('npm run lint-design-refs');
  });
});
