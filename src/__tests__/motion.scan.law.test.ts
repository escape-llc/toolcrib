/**
 * Step 2 of #1308, motion domain, the source-scan laws:
 *  - A4 / M7 no `all` as a transition property, and `--ai-transition-{fast,normal,slow}` are gone (M2);
 *  - A6 / M6 closed timing terms: no literal duration except `0s`/`0ms`, no literal easing except `linear`,
 *    in `src/components/**` and `src/theme/**` (excluding `animation.tsx` and tests), literal fallbacks included;
 *  - A5 swap specificity: the swap rule outranks every toolkit `!important` transition rule.
 *
 * Oracles: the contract text (M2, M6, M7, A4, A5, A6); CSS Selectors 4 section 17 for specificity (the evaluator in
 * `testUtils/motionScan.ts` is proven on hand-computed selectors below, including `:is()` taking its most specific
 * argument and `:where()` counting zero). Note: by that rule `:root[data-ai-theme-swap][data-ai-theme-swap] :is(*, *::before, *::after)`
 * is (0,3,1), not the (0,3,0) the contract text says; the law only needs "exceeds every other".
 * Every scan is proven on seeded in-memory counter-examples and throws on an empty scan (no vacuous pass).
 */
import { describe, it, expect } from 'vitest';
import { computeServerThemeCSS } from '../theme/serverThemeCSS';
import { setTo } from '../theme/patchAlgebra';
import { parseRootDeclarations } from './testUtils/themeEmission';
import { PRESETS, motionState } from './testUtils/motionSlice';
import {
  toolkitFiles, rel, readCode, stringLiterals, isCssLike, timingViolations, transitionAllHits,
  specificity, cmpSpec, importantTransitionRules, cssRules,
} from './testUtils/motionScan';

const files = toolkitFiles();

// ---------------------------------------------------------------------------------------------------------------
describe('scanner self-tests (seeded counter-examples)', () => {
  it('timing: catches literal durations and easings, including fallbacks inside var()', () => {
    const bad = [
      "const a = 'var(--ai-duration-normal, 0.2s) var(--ai-easing, ease)';",
      "const b = { transition: 'opacity 250ms' };",
      'const c = `animation: spin 0.8s linear infinite;`;',
      "const d = { animation: 'x 1.5s ease-in-out infinite' };",
      "const e = 'var(--ai-toast-exit-duration, 240ms) ease forwards';",
      'const f = `transition: transform ${x} cubic-bezier(0.4, 0, 0.2, 1);`;',
    ];
    for (const code of bad) expect(timingViolations(code).length, code).toBeGreaterThan(0);
  });
  it('timing: allows the closed terms', () => {
    const good = [
      "const a = 'var(--ai-duration-normal) var(--ai-easing)';",
      "const b = { transitionDuration: 'calc(var(--ai-duration-fast) * 2)', transitionDelay: '0s, 0ms' };",
      'const c = `animation: spin var(--ai-duration-loop-spin) linear infinite;`;',
      "const d = { label: 'Slide & Fade Down (Smooth 0.25s)' };",
      "const e = 'var(--ai-easing-emphasized)';",
    ];
    for (const code of good) expect(timingViolations(code), code).toEqual([]);
  });
  it('timing: a bare literal under a transition key is caught even with no other CSS marker', () => {
    expect(timingViolations("const a = { transitionDuration: '0.2s' };").length).toBe(1);
    expect(stringLiterals("const a = { transitionDuration: '0.2s' };").every(isCssLike)).toBe(true);
  });
  it('all: caught in the shorthand, the longhand, a var() fallback and the camelCase key; not as a CSS `all` reset', () => {
    for (const code of [
      "const a = { transition: 'all 0.2s' };",
      'const b = `transition: all var(--ai-duration-normal);`;',
      "const c = { transitionProperty: 'all' };",
      "const d = 'transition-property: opacity, all;';",
      "const e = { transition: 'var(--ai-transition-normal, all 0.2s ease)' };",
    ]) expect(transitionAllHits(code).length, code).toBe(1);
    expect(transitionAllHits("const a = { all: 'unset', transition: 'opacity var(--ai-duration-fast)' };")).toEqual([]);
  });
  it('specificity: hand-computed from Selectors 4 section 17', () => {
    expect(specificity('*')).toEqual([0, 0, 0]);
    expect(specificity(':where(*)')).toEqual([0, 0, 0]);
    expect(specificity(':where(.a, #b) .c')).toEqual([0, 1, 0]);
    expect(specificity('#a .b:hover')).toEqual([1, 2, 0]);
    expect(specificity('a:not(.x, #y)')).toEqual([1, 0, 1]);
    expect(specificity('ul li::before')).toEqual([0, 0, 3]);
    expect(specificity(':root[data-ai-theme-swap][data-ai-theme-swap] :is(*, *::before, *::after)')).toEqual([0, 3, 1]);
    expect(specificity('.a.b')).toEqual([0, 2, 0]);
  });
  it('rules: finds an !important transition rule and its selector', () => {
    const r = importantTransitionRules("const css = `\n.ai-x:hover, .y { transition: none !important; }\n.z { color: red; }`;");
    expect(r.map((x) => x.selector)).toEqual(['.ai-x:hover, .y']);
    expect(cssRules('const css = `.${cls} { a: b; }`;').map((x) => x.selector)).toEqual(['._h']);
  });
});

// ---------------------------------------------------------------------------------------------------------------
describe('the scans cover the toolkit', () => {
  it('src/components and src/theme, no test file, and the known users are in', () => {
    const rels = files.map(rel);
    expect(rels.some((f) => /__tests__|\.test\./.test(f))).toBe(false);
    for (const f of ['components/AppShell/AppShell.tsx', 'components/Sidebar/Sidebar.tsx', 'components/Meter/Meter.tsx', 'components/Progress/Progress.tsx', 'components/Spinner/Spinner.tsx', 'theme/serverThemeCSS.ts', 'theme/animation.tsx']) {
      expect(rels, f).toContain(f);
    }
  });
});

// ---------------------------------------------------------------------------------------------------------------
describe('A4 / M7: no `all` as a transition property; M2: --ai-transition-* are removed', () => {
  it('no toolkit source writes `all` in a transition, transition-property or transitionProperty declaration', () => {
    const found = files.flatMap((f) => transitionAllHits(readCode(f)).map((h) => `${rel(f)}: ${h}`));
    expect(found).toEqual([]);
  });

  it('no toolkit source reads or writes --ai-transition-fast/-normal/-slow', () => {
    const found = files.filter((f) => /--ai-transition-(?:fast|normal|slow)(?![\w-])/.test(readCode(f))).map(rel);
    expect(found).toEqual([]);
  });

  it('no emitted variable is --ai-transition-{fast,normal,slow}, and --ai-theme-transition-properties has no `all`, in every preset', () => {
    for (const preset of PRESETS) {
      for (const reducedMotion of ['auto', 'always', 'never'] as const) {
        const css = computeServerThemeCSS({}, { animation: { motion: setTo(motionState({ preset, reducedMotion })) } } as never);
        const vars = parseRootDeclarations(css.rootVariablesCSS);
        expect(Object.keys(vars).filter((k) => /^--ai-transition-(fast|normal|slow)$/.test(k)), `${preset}/${reducedMotion}`).toEqual([]);
        const list = vars['--ai-theme-transition-properties'];
        expect(list, `${preset}/${reducedMotion}: --ai-theme-transition-properties is emitted`).toBeTruthy();
        expect(list.split(/[\s,]+/), `${preset}/${reducedMotion}`).not.toContain('all');
      }
    }
  });

  it('the ambient transitions sheet has no `all` either', () => {
    const css = computeServerThemeCSS({});
    expect(css.transitionsCSS.length).toBeGreaterThan(0);
    expect(transitionAllHits(css.transitionsCSS)).toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------------------------------
describe('A6 / M6: closed timing terms', () => {
  const scanned = files.filter((f) => rel(f) !== 'theme/animation.tsx');

  it('there are CSS-like literals to scan (the scan is not vacuous)', () => {
    const n = scanned.reduce((acc, f) => acc + stringLiterals(readCode(f)).filter(isCssLike).length, 0);
    expect(n).toBeGreaterThan(300);
  });

  it('no literal duration except 0s/0ms and no literal easing except linear, in CSS text or inline style values', () => {
    const found = scanned.flatMap((f) => timingViolations(readCode(f)).map((v) => `${rel(f)}: ${v}`));
    expect(found).toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------------------------------
describe('A5: the swap rule outranks every toolkit !important transition rule', () => {
  const rules = files.flatMap((f) => importantTransitionRules(readCode(f)).map((r) => ({ file: rel(f), ...r })));
  const swap = rules.filter((r) => r.selector.includes('data-ai-theme-swap'));
  const others = rules.filter((r) => !r.selector.includes('data-ai-theme-swap'));

  it('the scan finds the swap rule, and the other !important transition rules (interaction styles, Toast)', () => {
    expect(swap.length, 'a rule whose selector names data-ai-theme-swap').toBeGreaterThanOrEqual(1);
    expect(others.length).toBeGreaterThanOrEqual(2);
    for (const r of swap) expect(r.body).toMatch(/transition\s*:\s*none\s*!important/);
  });

  it('each swap selector has a specificity above every other !important transition selector', () => {
    const swapSpecs = swap.flatMap((r) => r.selector.split(/,(?![^(]*\))/).map((s) => ({ s: s.trim(), spec: specificity(s) })));
    expect(swapSpecs.length).toBeGreaterThan(0);
    const losers: string[] = [];
    for (const sw of swapSpecs) {
      for (const o of others) {
        for (const sel of o.selector.split(/,(?![^(]*\))/)) {
          if (cmpSpec(specificity(sel), sw.spec) >= 0) losers.push(`${o.file}: ${sel.trim()} [${specificity(sel)}] >= swap ${sw.s} [${sw.spec}]`);
        }
      }
    }
    expect(losers).toEqual([]);
  });
});
