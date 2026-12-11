/**
 * Issue #1273, law X35 (D1): `src` holds no raw observer outside an exact-count allowlist.
 *
 * Oracle: the owner's ruling on #1273 (policy: observe through toolcrib's hooks; special
 * internal observers allowed with a stated reason) and rulings R7/R10: the A1 forms, an
 * exact-count allowlist (observerManager.ts 4: three `new` and the window `resize` listener;
 * safeAreaBoundary.ts 1: the `resize` listener in `useViewportInsets`), a plain reason comment
 * at the source site (not a lint-disable directive), test files skipped. Modelled on
 * extentLawE.law.test.ts: stale/unlisted detection, an empty-list guard, and a scanner proven
 * by seeded counter-examples built in memory.
 *
 * A1 forms the scanner finds (TypeScript AST; optional chaining is the same node kind):
 *   (a) `new X(...)` where X is an identifier, or a non-computed member, named
 *       ResizeObserver / MutationObserver / IntersectionObserver;
 *   (b) a call to `addEventListener` (bare, or non-computed member, `?.` included) whose first
 *       argument is the string 'resize' (literal, or template without expressions);
 *   (c) an assignment `=` whose left side is a non-computed member named `onresize`.
 * A2 non-hits: other *Observer names, computed members, other events, dynamic events, calls
 * without `new`, aliased constructors.
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { loadTs, srcFiles, rel, type TsApi } from './testUtils/ladderScan';

const ts = loadTs();

type Kind = 'new' | 'resize-listener' | 'onresize';
interface Hit { kind: Kind; line: number }

const OBSERVERS = new Set(['ResizeObserver', 'MutationObserver', 'IntersectionObserver']);

function scanRawObservers(api: TsApi, text: string, fileName = 'x.ts'): Hit[] {
  const kind = /\.tsx$/.test(fileName) ? api.ScriptKind.TSX : api.ScriptKind.TS;
  const sf = api.createSourceFile(fileName, text, api.ScriptTarget.Latest, true, kind);
  const K = api.SyntaxKind;
  const hits: Hit[] = [];
  const at = (n: any) => sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1;
  const visit = (n: any) => {
    if (n.kind === K.NewExpression) {
      const c = n.expression;
      const name = c.kind === K.Identifier ? c.text : c.kind === K.PropertyAccessExpression ? c.name.text : null;
      if (name && OBSERVERS.has(name)) hits.push({ kind: 'new', line: at(n) });
    } else if (n.kind === K.CallExpression) {
      const c = n.expression;
      const name = c.kind === K.Identifier ? c.text : c.kind === K.PropertyAccessExpression ? c.name.text : null;
      const first = n.arguments[0];
      if (
        name === 'addEventListener' &&
        first &&
        (first.kind === K.StringLiteral || first.kind === K.NoSubstitutionTemplateLiteral) &&
        first.text === 'resize'
      ) hits.push({ kind: 'resize-listener', line: at(n) });
    } else if (n.kind === K.BinaryExpression && n.operatorToken.kind === K.EqualsToken) {
      const l = n.left;
      if (l.kind === K.PropertyAccessExpression && l.name.text === 'onresize') hits.push({ kind: 'onresize', line: at(n) });
    }
    api.forEachChild(n, visit);
  };
  visit(sf);
  return hits;
}

type Counts = Record<string, number>;
interface Entry { file: string; count: number; reason: string }

function scanAll(files: string[]): Counts {
  if (files.length === 0) throw new Error('Law X35 scanned zero files: vacuous scan refused.');
  const out: Counts = {};
  for (const f of files) {
    const n = scanRawObservers(ts, fs.readFileSync(f, 'utf8'), f).length;
    if (n) out[rel(f)] = n;
  }
  return out;
}

function checkX35(actual: Counts, allow: readonly Entry[]): string[] {
  const problems: string[] = [];
  const seen = new Map<string, Entry>();
  for (const e of allow) {
    if (seen.has(e.file)) problems.push(`duplicate allowlist entry ${e.file}`);
    seen.set(e.file, e);
    if (typeof e.reason !== 'string' || e.reason.trim() === '') problems.push(`${e.file}: empty reason`);
    if (!Number.isInteger(e.count) || e.count < 1) problems.push(`${e.file}: count must be a positive integer`);
  }
  for (const [file, n] of Object.entries(actual)) {
    const e = seen.get(file);
    if (!e) problems.push(`${file}: unlisted raw observer (x${n})`);
    else if (e.count !== n) problems.push(`${file}: ${n} raw observers, allowlist says ${e.count}`);
  }
  for (const e of allow) if (!actual[e.file]) problems.push(`${e.file}: stale allowlist entry (not found)`);
  return problems;
}

const ALLOWLIST: Entry[] = [
  {
    file: 'observer/observerManager.ts',
    count: 4,
    reason: 'the shared manager itself: the ResizeObserver, MutationObserver and default-set IntersectionObserver it builds lazily, plus the window resize listener behind viewport:resized',
  },
  {
    file: 'theme/safeAreaBoundary.ts',
    count: 1,
    reason: 'useViewportInsets measures a target window that can be another document; the manager is bound to the main window',
  },
];

describe('X35 on the real source: raw observers are an exact-count allowlist', () => {
  const files = srcFiles();
  const actual = scanAll(files);

  it('the file set covers src: components, theme, observer, eventBus; no test or declaration files', () => {
    const rels = files.map(rel);
    expect(rels).toContain('observer/observerManager.ts');
    expect(rels).toContain('theme/safeAreaBoundary.ts');
    expect(rels).toContain('eventBus/eventBus.ts');
    expect(rels.filter((f) => f.startsWith('components/')).length).toBeGreaterThanOrEqual(100);
    expect(rels.some((f) => /\.test\.tsx?$|\.d\.ts$|__tests__|node_modules/.test(f))).toBe(false);
  });

  it('every allowlist entry has a non-empty reason and a positive integer count', () => {
    expect(checkX35({ x: 1 }, ALLOWLIST).filter((p) => /reason|count must|duplicate/.test(p))).toEqual([]);
  });

  it('holds: every raw observer is allowlisted at its exact count, nothing stale', () => {
    expect(checkX35(actual, ALLOWLIST)).toEqual([]);
  });

  it('the only files holding one are observerManager.ts and safeAreaBoundary.ts, 4 and 1', () => {
    expect(actual).toEqual({ 'observer/observerManager.ts': 4, 'theme/safeAreaBoundary.ts': 1 });
  });

  it('the allowed source site in safeAreaBoundary.ts carries a plain reason comment, not a lint-disable directive', () => {
    const f = files.find((p) => rel(p) === 'theme/safeAreaBoundary.ts')!;
    const text = fs.readFileSync(f, 'utf8');
    const lines = text.split(/\r?\n/);
    const [hit] = scanRawObservers(ts, text, f);
    expect(hit).toBeDefined();
    // The hit's own line and the six above it: any comment text there is the reason.
    const window = lines.slice(Math.max(0, hit.line - 7), hit.line).join('\n');
    const comments = [...window.matchAll(/\/\/(.*)|\/\*([\s\S]*?)\*\//g)].map((m) => (m[1] ?? m[2] ?? '').trim());
    expect(comments.filter((c) => c.length >= 15), 'a reason comment at the site').not.toEqual([]);
    expect(comments.join('\n')).not.toMatch(/(?:eslint|oxlint)-disable/);
  });

  it('a seeded drift against the real scan is caught: a removed entry, a count off by one, a stale entry', () => {
    expect(checkX35(actual, ALLOWLIST.slice(1)).join('\n')).toMatch(/observerManager\.ts: unlisted raw observer/);
    const up = ALLOWLIST.map((x, i) => (i === 0 ? { ...x, count: x.count + 1 } : x));
    expect(checkX35(actual, up).join('\n')).toMatch(/observerManager\.ts: 4 raw observers, allowlist says 5/);
    expect(checkX35(actual, [...ALLOWLIST, { file: 'theme/nope.ts', count: 1, reason: 'x' }]).join('\n')).toMatch(/theme\/nope\.ts: stale/);
  });
});

describe('X35 scanner self-tests (seeded counter-examples built in memory)', () => {
  const scan = (code: string, f = 'x.ts') => scanRawObservers(ts, code, f).map((h) => h.kind);

  it('finds A1(a): bare and member constructors of all three observers, any object', () => {
    expect(scan('new ResizeObserver(cb); new MutationObserver(cb); new IntersectionObserver(cb);')).toEqual(['new', 'new', 'new']);
    expect(scan('new window.ResizeObserver(cb); new globalThis.MutationObserver(cb); new win.IntersectionObserver(cb);')).toEqual(['new', 'new', 'new']);
    expect(scan('new this.win.ResizeObserver(cb);')).toEqual(['new']);
    expect(scan('new ResizeObserver;')).toEqual(['new']);
  });
  it('finds A1(b): member, optional-chain, bare and template-literal resize listeners', () => {
    expect(scan("window.addEventListener('resize', f);")).toEqual(['resize-listener']);
    expect(scan('el.addEventListener("resize", f, { passive: true });')).toEqual(['resize-listener']);
    expect(scan("win?.addEventListener('resize', f);")).toEqual(['resize-listener']);
    expect(scan("win.addEventListener?.('resize', f);")).toEqual(['resize-listener']);
    expect(scan("addEventListener('resize', f);")).toEqual(['resize-listener']);
    expect(scan('window.addEventListener(`resize`, f);')).toEqual(['resize-listener']);
  });
  it('finds A1(c): an onresize assignment on a member', () => {
    expect(scan('window.onresize = f;')).toEqual(['onresize']);
    expect(scan('this.win.onresize = () => {};')).toEqual(['onresize']);
  });
  it('finds each form inside .tsx source and inside nested functions', () => {
    expect(scan('export function A() { useEffect(() => { const ro = new ResizeObserver(() => {}); return () => ro.disconnect(); }, []); return <div />; }', 'x.tsx')).toEqual(['new']);
  });
  it('counts one hit per occurrence and reports its line', () => {
    const hits = scanRawObservers(ts, "new ResizeObserver(a);\n\nwindow.addEventListener('resize', f);\nwindow.onresize = g;\n");
    expect(hits).toEqual([
      { kind: 'new', line: 1 },
      { kind: 'resize-listener', line: 3 },
      { kind: 'onresize', line: 4 },
    ]);
  });
  it('does not count A2 forms: other *Observer, computed members, other events, dynamic events, non-new calls, aliases', () => {
    const code = [
      'new PerformanceObserver(cb);',
      'new FooObserver(cb);',
      "new win['ResizeObserver'](cb);",
      "el['addEventListener']('resize', f);",
      "window['onresize'] = f;",
      "window.addEventListener('scroll', f);",
      'window.addEventListener(name, f);',
      'window.addEventListener(`res${x}`, f);',
      'ResizeObserver(cb);',
      'window.MutationObserver(cb);',
      'const O = win.ResizeObserver; new O(cb);',
      "window.removeEventListener('resize', f);",
      'onresize = f;',
      'const R = window.ResizeObserver;',
    ].join('\n');
    expect(scan(code)).toEqual([]);
  });
  it('does not count a form that appears only in a comment or a string', () => {
    expect(scan("// new ResizeObserver(cb)\n/* window.onresize = f */\nconst s = \"new ResizeObserver()\";")).toEqual([]);
  });
  it('a seeded raw observer in a copy of the real source is caught as a count change, a new file as unlisted', () => {
    const f = srcFiles().find((p) => rel(p) === 'theme/safeAreaBoundary.ts')!;
    const src = fs.readFileSync(f, 'utf8');
    const base = scanRawObservers(ts, src, f).length;
    const seeded = scanRawObservers(ts, `${src}\nexport const __seed = new ResizeObserver(() => {});\n`, f).length;
    expect(seeded).toBe(base + 1);
    expect(checkX35({ 'theme/safeAreaBoundary.ts': seeded }, ALLOWLIST.slice(1)).join('\n')).toMatch(/safeAreaBoundary\.ts: 2 raw observers, allowlist says 1/);
    expect(checkX35({ 'components/New.tsx': 1 }, ALLOWLIST).join('\n')).toMatch(/components\/New\.tsx: unlisted raw observer/);
  });
  it('a malformed entry is reported: empty reason, bad count, duplicate', () => {
    const ok = { file: 'a.ts', count: 1, reason: 'r' };
    expect(checkX35({ 'a.ts': 1 }, [ok])).toEqual([]);
    expect(checkX35({ 'a.ts': 1 }, [{ ...ok, reason: ' ' }]).join('\n')).toMatch(/empty reason/);
    expect(checkX35({ 'a.ts': 1 }, [{ ...ok, count: 0 }]).join('\n')).toMatch(/count must be/);
    expect(checkX35({ 'a.ts': 1 }, [ok, ok]).join('\n')).toMatch(/duplicate/);
  });
  it('refuses a vacuous scan', () => {
    expect(() => scanAll([])).toThrow(/zero/);
  });
});
