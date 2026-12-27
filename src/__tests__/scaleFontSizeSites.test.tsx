/**
 * Issue #1238: the font-size step at its sites. Oracle: the contract's rulings 2, 3, 4 and 6 and the
 * frozen misreadings (no rem fallback, slices converted with the stated step mapping, ThemeProvider
 * driven by the master, `fontDegrees` derived from the data).
 *
 * API gap reported to the arbiter: ruling 6 names `fontDegrees(master)` but not its row shape. The
 * degrees tests below read each row only through JSON.stringify (any px token in it), so they hold
 * for any object-per-row shape and a different shape needs a different test.
 */
import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { REPO_ROOT } from './testUtils/ladderScan';
import { render, renderHook, screen, act } from '@testing-library/react';
import { ThemeProvider, useTheme } from '../theme/themeContext';
import { rootVar } from './testUtils/documentStyles';
import { setTo } from '../theme/patchAlgebra';
import { FONT_RATIOS, SIZE5_STEPS, fontSizeVariables, fontDegrees } from '../theme/scale';
import { Text } from '../components/Text/Text';
import { Kbd } from '../components/Kbd/Kbd';
import { getStepperVariables, defaultStepperState } from '../components/Stepper/StepperSlice';
import { getTabVariables, defaultTabState } from '../components/TabStrip/TabSlice';
import { getTooltipVariables, defaultTooltipState } from '../components/Tooltip/TooltipSlice';

const SRC = path.join(REPO_ROOT, 'src');
const read = (rel: string) => fs.readFileSync(path.join(SRC, rel), 'utf8');
const NAME = (s: string) => `--ai-font-size-${s}`;

afterEach(() => {
  document.documentElement.removeAttribute('style');
});

describe('slices that held font-size literals now reference the ladder (ruling 3)', () => {
  it('Stepper: sm -> xs, md -> md, lg -> lg', () => {
    const f = (size: 'sm' | 'md' | 'lg') => getStepperVariables({ ...defaultStepperState, size: { step: size } } as never)['--ai-stepper-font-size'];
    expect(f('sm')).toBe('var(--ai-font-size-xs)');
    expect(f('md')).toBe('var(--ai-font-size-md)');
    expect(f('lg')).toBe('var(--ai-font-size-lg)');
  });

  it('Tab: sm -> xs, md -> md, lg -> lg', () => {
    const f = (size: 'sm' | 'md' | 'lg') => getTabVariables({ ...defaultTabState, size: { step: size } } as never)['--ai-tab-font-size'];
    expect(f('sm')).toBe('var(--ai-font-size-xs)');
    expect(f('md')).toBe('var(--ai-font-size-md)');
    expect(f('lg')).toBe('var(--ai-font-size-lg)');
  });

  it('Tooltip: sm -> xs (0.75rem), md and lg -> sm (0.8125rem)', () => {
    const f = (size: 'sm' | 'md' | 'lg') => getTooltipVariables({ ...defaultTooltipState, size: { step: size } } as never)['--ai-tooltip-font-size']; // #1308 step 7 batch 8: grouped
    expect(f('sm')).toBe('var(--ai-font-size-xs)');
    expect(f('md')).toBe('var(--ai-font-size-sm)');
    expect(f('lg')).toBe('var(--ai-font-size-sm)');
  });

  it('the default renders the same px as before at a 16px master (12/14/16 and 13)', () => {
    const v = fontSizeVariables(16);
    expect(v[NAME('xs')]).toBe('12px'); // 0.75rem
    expect(v[NAME('md')]).toBe('14px'); // 0.875rem
    expect(v[NAME('lg')]).toBe('16px'); // 1rem
    expect(v[NAME('sm')]).toBe('13px'); // 0.8125rem
  });
});

describe('no rem fallback on the text-size variable readers (ruling 4)', () => {
  /** Every `var(--ai-text-size-...)` reference in a source text: the text between `var(` and its `)`. */
  function textSizeRefs(src: string): string[] {
    const out: string[] = [];
    const open = 'var(--ai-text-size-';
    let at = src.indexOf(open);
    while (at >= 0) {
      const close = src.indexOf(')', at);
      out.push(src.slice(at, close + 1));
      at = src.indexOf(open, close);
    }
    return out;
  }

  for (const file of ['components/Text/Text.tsx', 'components/Kbd/Kbd.tsx', 'components/Form/CheckboxGroup.tsx']) {
    it(`${file} references the variable bare: no second argument, no rem`, () => {
      const refs = textSizeRefs(read(file));
      expect(refs.length, file).toBeGreaterThan(0);
      for (const r of refs) {
        expect(r.includes(','), r).toBe(false);
        expect(r.includes('rem'), r).toBe(false);
      }
    });
  }

  it('Text renders fontSize as the bare variable', () => {
    render(<Text data-testid="t" size="sm">x</Text>);
    expect(screen.getByTestId('t').style.fontSize).toBe('var(--ai-text-size-sm)');
  });

  it('Kbd renders md as text-size-sm and sm as text-size-xs, bare', () => {
    const { rerender } = render(<Kbd>K</Kbd>);
    expect(screen.getByText('K').style.fontSize).toBe('var(--ai-text-size-sm)');
    rerender(<Kbd size="sm">K</Kbd>);
    expect(screen.getByText('K').style.fontSize).toBe('var(--ai-text-size-xs)');
  });
});

describe('ThemeProvider drives the font variables from the master (ruling 1, 2)', () => {
  it('writes the ladder at the default master 16 (md 14px)', () => {
    render(<ThemeProvider><div>x</div></ThemeProvider>);
    for (const [name, value] of Object.entries(fontSizeVariables(16))) expect(rootVar(name), name).toBe(value);
    expect(rootVar(NAME('md'))).toBe('14px');
  });

  it('initialSliceStates masterFontSize 20 gives md 17.5px and control md 17.5px', () => {
    // #1308 step 7, batch 9a: typography is grouped; the master is the number group `masterFontSize`, set by a constant patch
    render(<ThemeProvider initialSliceStates={{ typography: { masterFontSize: setTo({ value: 20 }) } }}><div>x</div></ThemeProvider>);
    expect(rootVar(NAME('md'))).toBe('17.5px');
    expect(rootVar('--ai-font-size-control-md')).toBe('17.5px');
    expect(rootVar('--ai-font-size-control-sm')).toBe('15px');
  });

  it('changing the master at runtime updates the ladder; changing --ai-scale does not touch any font variable', () => {
    const { result } = renderHook(() => useTheme(), { wrapper: ThemeProvider });
    act(() => { result.current.setSliceState('typography', { masterFontSize: setTo({ value: 20 }) }); });
    for (const [name, value] of Object.entries(fontSizeVariables(20))) expect(rootVar(name), name).toBe(value);
    const before = Object.fromEntries(SIZE5_STEPS.map((s) => [NAME(s), rootVar(NAME(s))]));
    const ctl = rootVar('--ai-font-size-control-md');
    act(() => { result.current.setScale(2); });
    expect(rootVar('--ai-scale')).toBe('2');
    for (const s of SIZE5_STEPS) expect(rootVar(NAME(s)), NAME(s)).toBe(before[NAME(s)]);
    expect(rootVar('--ai-font-size-control-md')).toBe(ctl);
  });
});

describe('fontDegrees (ruling 6): rows derived from the data', () => {
  const PX = /-?[0-9]+(\.[0-9]+)?px/g;
  const rowsOf = (master: number): unknown[] => {
    const rows = fontDegrees(master) as unknown;
    expect(Array.isArray(rows), 'fontDegrees returns an array of rows').toBe(true);
    return rows as unknown[];
  };
  const firstPx = (row: unknown): string | undefined => JSON.stringify(row).match(PX)?.[0];

  // 5 ladder steps, 5 Text sizes (scale md), 3 control sizes: the master 16 px of each.
  const LADDER16 = ['12px', '13px', '14px', '16px', '18px'];
  const TEXT16 = ['12px', '13px', '14px', '16px', '18px'];
  const CONTROL16 = ['12px', '14px', '16px'];

  it('master 16 lists every ladder step, every Text size and every control size, each with its px', () => {
    const rows = rowsOf(16);
    expect(rows.length).toBe(LADDER16.length + TEXT16.length + CONTROL16.length);
    const pxs = rows.map(firstPx);
    expect(pxs.every((p) => typeof p === 'string')).toBe(true);
    expect([...pxs].sort()).toEqual([...LADDER16, ...TEXT16, ...CONTROL16].sort());
  });

  it('master 20 gives the 20px ladder (md 17.5px) in the rows', () => {
    const pxs = rowsOf(20).map(firstPx);
    expect(pxs).toContain('17.5px');
    expect(pxs).toContain('22.5px');
    expect(pxs).not.toContain('14px');
  });

  it('every row carries a sample: a non-empty string value beyond its px', () => {
    for (const row of rowsOf(16)) {
      const strings = Object.values(row as Record<string, unknown>).filter((v): v is string => typeof v === 'string');
      expect(strings.some((s) => s.trim().length > 0 && !/^-?[0-9.]+px$/.test(s)), JSON.stringify(row)).toBe(true);
    }
  });

  it('is derived from the ladder data: a step added to FONT_RATIOS appears with its px', () => {
    const table = FONT_RATIOS as unknown as Record<string, number>;
    const had = 'xxl' in table;
    try {
      table.xxl = 1.25; // 16 x 1.25 = 20px, a value no existing row has
      expect(rowsOf(16).map(firstPx)).toContain('20px');
    } finally {
      if (!had) delete table.xxl;
    }
    expect(rowsOf(16).map(firstPx)).not.toContain('20px');
  });

  it('the demo reads the rows from fontDegrees instead of listing them', () => {
    const app = fs.readFileSync(path.resolve(SRC, '..', 'demo', 'App.tsx'), 'utf8');
    expect(app.includes('fontDegrees')).toBe(true);
  });
});
