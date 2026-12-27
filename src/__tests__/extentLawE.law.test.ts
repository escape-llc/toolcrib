/**
 * LAWS.md Z06 (viewport-unit literals are an exact-count allowlist).
 * Issue #1240, Law E: "vw/vh literals are an exact-count allowlist".
 *
 * Oracle: the arbiter's ruling 6 on #1240: viewport-unit literals in `*Slice.tsx` and
 * `src/theme/**` are an exact-count allowlist, and the only entries are the two extent tables
 * and the `100vw`/`100vh` caps in `scale.ts`, and `DrawerSlice`'s fill. Like Law B (rem) it is
 * a ratchet keyed on file, literal and count, over comments-stripped code (strings, template
 * literals and JSX text), with the scanner proven by seeded counter-examples built in memory.
 *
 * Scope here: every non-test source file under src/theme (scale.ts INCLUDED, unlike Law B,
 * because the caps live there) and every components/**\/*Slice.tsx.
 *
 * Ambiguity reported to the arbiter: the ruling names the entries but not their counts. The
 * counts below are the minimal reading (one `min(100vw, ...)` and one `min(100vh, ...)` in
 * scale.ts's resolveExtent, one fill literal per axis in DrawerSlice), with the tables held as
 * numbers (not `'85vw'` strings), so their units are appended in a template and never appear as
 * a literal. If the implementation spells them differently the counts are the thing to rule on.
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { loadTs, lawBFiles, rel, REPO_ROOT, type TsApi } from './testUtils/ladderScan';

const ts = loadTs();

const VIEWPORT_RE = /(?<![\w.])-?(?:\d+\.?\d*|\.\d+)(?:vw|vh|dvw|dvh|svw|svh|lvw|lvh|vmin|vmax)\b/g;

function scanViewportLiterals(api: TsApi, text: string, fileName = 'x.tsx'): Record<string, number> {
  const kind = /\.tsx$/.test(fileName) ? api.ScriptKind.TSX : api.ScriptKind.TS;
  const sf = api.createSourceFile(fileName, text, api.ScriptTarget.Latest, true, kind);
  const K = api.SyntaxKind;
  const textKinds = new Set([K.StringLiteral, K.NoSubstitutionTemplateLiteral, K.TemplateHead, K.TemplateMiddle, K.TemplateTail, K.JsxText]);
  const out: Record<string, number> = {};
  const visit = (n: any) => {
    if (textKinds.has(n.kind)) for (const m of n.getText(sf).matchAll(VIEWPORT_RE)) out[m[0]] = (out[m[0]] ?? 0) + 1;
    api.forEachChild(n, visit);
  };
  visit(sf);
  return out;
}

type Counts = Record<string, Record<string, number>>;
interface Entry { file: string; literal: string; count: number; category: string; reason: string }
const CATEGORIES = ['cap', 'fill'] as const;

function scanAll(files: string[]): Counts {
  if (files.length === 0) throw new Error('Law E scanned zero files: vacuous scan refused.');
  const out: Counts = {};
  for (const f of files) {
    const c = scanViewportLiterals(ts, fs.readFileSync(f, 'utf8'), f);
    if (Object.keys(c).length) out[rel(f)] = c;
  }
  return out;
}

function checkLawE(actual: Counts, allow: readonly Entry[]): string[] {
  const problems: string[] = [];
  const seen = new Map<string, Entry>();
  for (const e of allow) {
    const k = `${e.file}\u0000${e.literal}`;
    if (seen.has(k)) problems.push(`duplicate allowlist entry ${e.file} ${e.literal}`);
    seen.set(k, e);
    if (!(CATEGORIES as readonly string[]).includes(e.category)) problems.push(`${e.file} ${e.literal}: unknown category '${e.category}'`);
    if (typeof e.reason !== 'string' || e.reason.trim() === '') problems.push(`${e.file} ${e.literal}: empty reason`);
    if (!Number.isInteger(e.count) || e.count < 1) problems.push(`${e.file} ${e.literal}: count must be a positive integer`);
  }
  for (const [file, lits] of Object.entries(actual)) {
    for (const [lit, n] of Object.entries(lits)) {
      const e = seen.get(`${file}\u0000${lit}`);
      if (!e) problems.push(`${file}: unlisted literal ${lit} (x${n})`);
      else if (e.count !== n) problems.push(`${file}: ${lit} appears ${n} times, allowlist says ${e.count}`);
    }
  }
  for (const e of allow) if (!actual[e.file]?.[e.literal]) problems.push(`${e.file}: stale allowlist entry ${e.literal} (not found)`);
  return problems;
}

const e = (file: string, literal: string, count: number, category: (typeof CATEGORIES)[number], reason: string): Entry => ({ file, literal, count, category, reason });

const ALLOWLIST: Entry[] = [
  e('theme/scale.ts', '100vw', 1, 'cap', 'resolveExtent inline axis: min(100vw, calc(...))'),
  e('theme/scale.ts', '100vh', 1, 'cap', 'resolveExtent block axis: min(100vh, calc(...))'),
  e('components/Overlay/DrawerSlice.tsx', '100vw', 1, 'fill', 'fill: the drawer width is the whole viewport width'),
  e('components/Overlay/DrawerSlice.tsx', '100vh', 1, 'fill', 'fill: the drawer height is the whole viewport height'),
];

function lawEFiles(): string[] {
  return [...lawBFiles(), path.join(REPO_ROOT, 'src', 'theme', 'scale.ts')];
}

describe('Law E on the real source: vw/vh literals are an exact-count allowlist', () => {
  const files = lawEFiles();
  const actual = scanAll(files);

  it('the file set covers the slice files, src/theme and scale.ts itself', () => {
    const rels = files.map(rel);
    expect(rels.filter((f) => /^components\/.*Slice\.tsx$/.test(f)).length).toBeGreaterThanOrEqual(45);
    expect(rels).toContain('theme/scale.ts');
    expect(rels).toContain('theme/viewport.ts');
    expect(rels).toContain('components/Overlay/DrawerSlice.tsx');
    expect(rels.some((f) => /\.test\.tsx?$|\.d\.ts$|__tests__/.test(f))).toBe(false);
  });

  it('every allowlist entry has a listed category, a non-empty reason and a positive integer count', () => {
    expect(checkLawE({ 'x': { '100vw': 1 } }, ALLOWLIST).filter((p) => /category|reason|count must/.test(p))).toEqual([]);
  });

  it('holds: every viewport literal is allowlisted at its exact count, nothing stale', () => {
    expect(checkLawE(actual, ALLOWLIST)).toEqual([]);
  });

  it('the only files holding a vw/vh literal are scale.ts and DrawerSlice.tsx', () => {
    expect(Object.keys(actual).sort()).toEqual(['components/Overlay/DrawerSlice.tsx', 'theme/scale.ts']);
  });

  it('the old Drawer width presets are gone from the slice (no 25vw / 33.333vw / 50vw / 75vw literal)', () => {
    const lits = Object.keys(actual['components/Overlay/DrawerSlice.tsx'] ?? {});
    expect(lits.sort()).toEqual(['100vh', '100vw']);
  });

  it('a seeded drift against the real scan is caught: a removed entry, a count off by one, a stale entry', () => {
    expect(checkLawE(actual, ALLOWLIST.slice(1)).join('\n')).toMatch(/scale\.ts: unlisted literal 100vw/);
    const up = ALLOWLIST.map((x, i) => (i === 0 ? { ...x, count: x.count + 1 } : x));
    expect(checkLawE(actual, up).join('\n')).toMatch(/scale\.ts: 100vw appears 1 times, allowlist says 2/);
    expect(checkLawE(actual, [...ALLOWLIST, e('theme/nope.ts', '50vw', 1, 'cap', 'x')]).join('\n')).toMatch(/theme\/nope\.ts: stale/);
  });
});

describe('Law E scanner self-tests (seeded counter-examples built in memory)', () => {
  const scan = (code: string, f = 'x.tsx') => scanViewportLiterals(ts, code, f);

  it('counts vw and vh in a string, in a template across a ${} hole, and as a var() fallback', () => {
    expect(scan('const a = "50vw"; const b = `${w} 100vh`; const c = "var(--x, 25vw)";')).toEqual({ '50vw': 1, '100vh': 1, '25vw': 1 });
  });
  it('counts a fractional and a negative literal as its own token', () => {
    expect(scan(`const a = '33.333vw'; const b = '-10vh'; const c = '10vh';`)).toEqual({ '33.333vw': 1, '-10vh': 1, '10vh': 1 });
  });
  it('counts the dynamic and small viewport units and vmin/vmax', () => {
    expect(scan(`const a = '100dvh 90svh 50vmin 50vmax';`)).toEqual({ '100dvh': 1, '90svh': 1, '50vmin': 1, '50vmax': 1 });
  });
  it('does not count a comment (line, block, JSDoc) but counts the same text in code', () => {
    expect(scan(`// 100vw\n/* 100vh */\n/** 50vw */\nconst a = 1;\nconst b = '100vw'; // 7vh`)).toEqual({ '100vw': 1 });
  });
  it('is exact about the number and the unit: 100vw is not 10vw, a variable named like a unit is not a literal, 5v is not vw', () => {
    expect(scan(`const a = '100vw 10vw'; const vw = 3; const x = 'ai-vw'; const y = '5v';`)).toEqual({ '100vw': 1, '10vw': 1 });
  });
  it('JSX text and attribute strings are scanned; .ts and .tsx both parse', () => {
    expect(scan(`const el = <div title="50vw">20vh</div>;`)).toEqual({ '50vw': 1, '20vh': 1 });
    expect(scan(`const a = '1vh' as const;`, 'x.ts')).toEqual({ '1vh': 1 });
  });
  it('a seeded 50vw literal in a copy of the real DrawerSlice text is caught as unlisted; one more 100vw as a count change', () => {
    const f = path.join(REPO_ROOT, 'src', 'components', 'Overlay', 'DrawerSlice.tsx');
    const src = fs.readFileSync(f, 'utf8');
    const base = scanViewportLiterals(ts, src, f);
    const seeded = scanViewportLiterals(ts, `${src}\nexport const __seed = '50vw';\nexport const __seed2 = '100vw';\n`, f);
    const real = { 'components/Overlay/DrawerSlice.tsx': base };
    expect(checkLawE({ ...real, 'components/Overlay/DrawerSlice.tsx': seeded }, ALLOWLIST).join('\n')).toMatch(/unlisted literal 50vw/);
    expect(checkLawE({ ...real, 'components/Overlay/DrawerSlice.tsx': seeded }, ALLOWLIST).join('\n')).toMatch(/100vw appears 2 times/);
  });
  it('a malformed entry is reported: unknown category, empty reason, bad count, duplicate', () => {
    const actual = { 'x.tsx': { '100vw': 1 } };
    const ok = e('x.tsx', '100vw', 1, 'cap', 'r');
    expect(checkLawE(actual, [ok])).toEqual([]);
    expect(checkLawE(actual, [{ ...ok, category: 'other' }]).join('\n')).toMatch(/unknown category/);
    expect(checkLawE(actual, [{ ...ok, reason: ' ' }]).join('\n')).toMatch(/empty reason/);
    expect(checkLawE(actual, [{ ...ok, count: 0 }]).join('\n')).toMatch(/count must be/);
    expect(checkLawE(actual, [ok, ok]).join('\n')).toMatch(/duplicate/);
  });
  it('refuses a vacuous scan', () => {
    expect(() => scanAll([])).toThrow(/zero/);
  });
});
