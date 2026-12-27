/**
 * LAWS.md Z05 (a Text size is its font step times the Text scale factor, applied once).
 * Issue #1238 arbiter amendment: Text sizes follow the live master.
 *
 * Contract: `--ai-text-size-<step>` = `calc(var(--ai-font-size-<step>) * <factor>)`, factor 0.9 / 1 / 1.125
 * for Text scale sm / md / lg, applied once (a factor of 1 may be omitted or written `* 1`: every check
 * here evaluates the string, none matches its text). TextSlice reads no master. The ladder and control
 * variables stay px literals; `fontDegrees` Text rows stay px at the passed master (default text scale).
 *
 * Oracle: arithmetic written out by hand (master x ratio x factor; master 20, scale lg, md step =
 * 20 x 0.875 x 1.125 = 19.6875px) and the independent CSS evaluator in testUtils/cssCalc.ts. Nothing here
 * reads an expected number back from the implementation.
 */
import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { render, renderHook, act } from '@testing-library/react';
import { ThemeProvider, useTheme } from '../theme/themeContext';
import { fontSizeVariables, fontDegrees } from '../theme/scale';
import { setTo } from '../theme/patchAlgebra';
import { getTextVariables, type TextScale } from '../components/Text/TextSlice';
import { evalCss } from './testUtils/cssCalc';
import { rootVar } from './testUtils/documentStyles';

const STEPS = ['xs', 'sm', 'md', 'lg', 'xl'] as const;
const TEXT = (s: string) => `--ai-text-size-${s}`;
const LADDER = (s: string) => `--ai-font-size-${s}`;
const FACTOR: Record<TextScale, number> = { sm: 0.9, md: 1, lg: 1.125 };
/** The font ladder's ratio per step (ruling 1's table), written out here. */
const RATIO: Record<(typeof STEPS)[number], number> = { xs: 0.75, sm: 0.8125, md: 0.875, lg: 1, xl: 1.125 };

/** Resolves a Text variable's string against a map of `--ai-font-size-*` values (numbers, px). */
function resolveText(scale: TextScale, ladder: Record<string, string>): Record<string, number> {
  // #1308 step 7 batch 3: Text is grouped; the scale is the choice group `scale`, holding `{ scale }`
  const vars = getTextVariables({ scale: { scale } });
  return Object.fromEntries(STEPS.map((s) => [s, evalCss(vars[TEXT(s) as keyof typeof vars], ladder)]));
}

afterEach(() => {
  document.documentElement.removeAttribute('style');
});

describe('Text vars evaluated against the live ladder (master x ratio x factor, once)', () => {
  for (const master of [16, 20]) {
    for (const scale of ['sm', 'md', 'lg'] as const) {
      it(`master ${master}, scale ${scale}: every step is master x ratio x factor`, () => {
        const got = resolveText(scale, fontSizeVariables(master));
        for (const s of STEPS) {
          expect(got[s], `${s}`).toBeCloseTo(master * RATIO[s] * FACTOR[scale], 9);
        }
      });
    }
  }

  it('the worked example: master 20, scale lg, md step is 19.6875px', () => {
    expect(resolveText('lg', fontSizeVariables(20)).md).toBeCloseTo(19.6875, 9);
  });

  it('master 20, scale md, md step is 17.5px (the master drives it, not a default 16)', () => {
    expect(resolveText('md', fontSizeVariables(20)).md).toBeCloseTo(17.5, 9);
  });

  it('the factor is applied exactly once: over a ladder of 100 every step is 90 / 100 / 112.5', () => {
    const ladder = Object.fromEntries(STEPS.map((s) => [LADDER(s), '100px']));
    for (const scale of ['sm', 'md', 'lg'] as const) {
      const got = resolveText(scale, ladder);
      for (const s of STEPS) expect(got[s], `${scale} ${s}`).toBeCloseTo(100 * FACTOR[scale], 9);
    }
    // twice would give 81 / 126.5625, dropped would give 100 for sm and lg
    expect(resolveText('sm', ladder).md).not.toBeCloseTo(81, 3);
    expect(resolveText('sm', ladder).md).not.toBeCloseTo(100, 3);
    expect(resolveText('lg', ladder).md).not.toBeCloseTo(100, 3);
    expect(resolveText('lg', ladder).md).not.toBeCloseTo(126.5625, 3);
  });

  it('each step reads its own ladder step, not another: distinct ladder values come through step for step', () => {
    const ladder = { [LADDER('xs')]: '10px', [LADDER('sm')]: '20px', [LADDER('md')]: '30px', [LADDER('lg')]: '40px', [LADDER('xl')]: '50px' };
    const got = resolveText('md', ladder);
    expect(STEPS.map((s) => got[s])).toEqual([10, 20, 30, 40, 50].map((n) => expect.closeTo(n, 9)));
  });

  it('it follows the master: the same strings resolve differently against two ladders', () => {
    const a = resolveText('md', fontSizeVariables(16));
    const b = resolveText('md', fontSizeVariables(20));
    for (const s of STEPS) expect(b[s]).toBeGreaterThan(a[s]);
  });

  it('every Text variable names the ladder variable of its own step and nothing master-literal', () => {
    for (const scale of ['sm', 'md', 'lg'] as const) {
      const vars = getTextVariables({ scale: { scale } });
      for (const s of STEPS) expect(vars[TEXT(s) as keyof typeof vars], `${scale} ${s}`).toContain(`var(${LADDER(s)})`);
    }
  });

  it('an unresolvable ladder fails loudly (the evaluator throws on a missing var, so nothing leans on a fallback)', () => {
    expect(() => resolveText('md', {})).toThrow();
  });
});

describe('TextSlice reads no master (amendment)', () => {
  const src = fs.readFileSync(path.resolve(__dirname, '..', 'components', 'Text', 'TextSlice.tsx'), 'utf8');

  it('has no import of defaultParameters', () => {
    const imports = src.split('\n').filter((l) => /^\s*import\b/.test(l) || /\bfrom\s+['"]/.test(l));
    expect(imports.filter((l) => l.includes('defaultParameters'))).toEqual([]);
  });

  it('does not read masterFontSize at all', () => {
    expect(src.includes('masterFontSize')).toBe(false);
  });
});

describe('ThemeProvider: the Text ramp, emitted with the ladder, resolves to master-driven values', () => {
  const resolvedFromRoot = () => {
    const ladder = Object.fromEntries(STEPS.map((s) => [LADDER(s), rootVar(LADDER(s))]));
    return Object.fromEntries(STEPS.map((s) => [s, evalCss(`var(${TEXT(s)})`, { ...ladder, [TEXT(s)]: rootVar(TEXT(s)) })]));
  };

  it('master 20, default text scale: ramp is 15 / 16.25 / 17.5 / 20 / 22.5', () => {
    // #1308 step 7, batch 9a: typography is grouped; the master is the number group `masterFontSize`, set by a constant patch
    render(<ThemeProvider initialSliceStates={{ typography: { masterFontSize: setTo({ value: 20 }) } }}><div>x</div></ThemeProvider>);
    const got = resolvedFromRoot();
    expect(STEPS.map((s) => got[s])).toEqual([15, 16.25, 17.5, 20, 22.5].map((n) => expect.closeTo(n, 9)));
  });

  it('master 20, text scale lg: md is 19.6875px', () => {
    render(
      <ThemeProvider initialSliceStates={{ typography: { masterFontSize: setTo({ value: 20 }) }, text: { scale: setTo({ scale: 'lg' }) } }}><div>x</div></ThemeProvider>,
    );
    expect(resolvedFromRoot().md).toBeCloseTo(19.6875, 9);
  });

  it('master 16, text scale sm: md is 12.6px', () => {
    render(<ThemeProvider initialSliceStates={{ text: { scale: setTo({ scale: 'sm' }) } }}><div>x</div></ThemeProvider>);
    expect(resolvedFromRoot().md).toBeCloseTo(12.6, 9);
  });

  it('changing the master at runtime moves the resolved Text ramp', () => {
    const { result } = renderHook(() => useTheme(), { wrapper: ThemeProvider });
    const before = resolvedFromRoot();
    expect(before.md).toBeCloseTo(14, 9);
    act(() => { result.current.setSliceState('typography', { masterFontSize: setTo({ value: 24 }) }); });
    const after = resolvedFromRoot();
    expect(after.md).toBeCloseTo(21, 9);
    expect(after.xl).toBeCloseTo(27, 9);
    act(() => { result.current.setSliceState('text', { scale: setTo({ scale: 'lg' }) } as never); });
    expect(resolvedFromRoot().md).toBeCloseTo(21 * 1.125, 9);
  });
});

describe('fontDegrees Text rows equal the evaluated Text vars at the same master', () => {
  for (const master of [16, 20]) {
    it(`master ${master}: each Text row's px is the evaluated default-scale (md, factor 1) Text variable`, () => {
      const evaluated = resolveText('md', fontSizeVariables(master));
      const rows = fontDegrees(master).filter((r) => r.name.startsWith('--ai-text-size-'));
      expect(rows).toHaveLength(STEPS.length);
      for (const s of STEPS) {
        const row = rows.find((r) => r.name === TEXT(s));
        expect(row, s).toBeDefined();
        expect(row!.px.endsWith('px'), `${row!.px} stays px`).toBe(true);
        expect(row!.px.includes('calc') || row!.px.includes('var('), `${row!.px} is not an expression`).toBe(false);
        expect(parseFloat(row!.px), `${s} at ${master}`).toBeCloseTo(evaluated[s], 4);
      }
    });
  }
});
