/**
 * LAWS.md Z05 (the font ladder: `--ai-font-size-<step>` is master x ratio in px; the ratios are authored once;
 * `--ai-scale` does not scale fonts).
 * Issue #1238 (campaign #1202): the font-size step. Pure laws over the contract's rulings 1-4.
 *
 * Oracles outside the code, per law:
 *  - ratios: ruling 1's table (0.75, 0.8125, 0.875, 1, 1.125 of master over xs..xl).
 *  - px values: decimal arithmetic written out by hand (16 x 0.875 = 14; 20 x 0.875 = 17.5;
 *    16 x 0.8125 x 0.9 = 11.7), plus an integer-arithmetic reference (ratio x 10000 as an integer,
 *    so no binary float is involved) for a sweep of whole-px masters.
 *  - @property: the CSS Properties and Values API (`<length>` syntax, `initial-value`), as scale.law.test.ts.
 *
 * API choices made here, from the contract text: `FONT_RATIOS` is a `Record<Size5, number>`;
 * `fontSizeVariables(master: number): Record<string, string>`; `defaultParameters.masterFontSize: number`.
 * `fontDegrees(master)` row shape is not specified: see scaleFontSize.degrees below, which is shape-tolerant.
 */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { FONT_RATIOS, SIZE5_STEPS, fontSizeVariables, scaleVariables, scaleInitialValuesCSS } from '../theme/scale';
import { defaultParameters } from '../theme/defaultParameters';
import { defaultTypographyState, getTypographyVariables, TypographyThemeSlice } from '../theme/typography';
import { getTextVariables } from '../components/Text/TextSlice';
import { CONTROL_FONT_SIZE_VAR } from '../theme/controlSize';
import { evalCss } from './testUtils/cssCalc';

const RATIOS = { xs: 0.75, sm: 0.8125, md: 0.875, lg: 1, xl: 1.125 } as const;
/** The ratio times 10000, as integers (ruling 1's table), for float-free reference arithmetic. */
const RATIO_X10000 = { xs: 7500, sm: 8125, md: 8750, lg: 10000, xl: 11250 } as const;
const NAME = (s: string) => `--ai-font-size-${s}`;

// #1308 step 7, batch 9a: typography is grouped; the master font size is the number group `masterFontSize`, holding `{ value }`
const typo = (masterFontSize: number) => ({ ...defaultTypographyState, masterFontSize: { value: masterFontSize } });

describe('FONT_RATIOS (ruling 1: one ratio table)', () => {
  it('is exactly the ruled table over the Size5 steps', () => {
    expect({ ...FONT_RATIOS }).toEqual(RATIOS);
    expect(Object.keys(FONT_RATIOS)).toEqual([...SIZE5_STEPS]);
  });
});

describe('fontSizeVariables (ruling 1)', () => {
  it('emits exactly the five --ai-font-size-<step> names', () => {
    expect(Object.keys(fontSizeVariables(16)).sort()).toEqual(SIZE5_STEPS.map(NAME).sort());
  });

  it('master 16 gives the exact px strings (md is 14px)', () => {
    expect(fontSizeVariables(16)).toEqual({
      '--ai-font-size-xs': '12px',
      '--ai-font-size-sm': '13px',
      '--ai-font-size-md': '14px',
      '--ai-font-size-lg': '16px',
      '--ai-font-size-xl': '18px',
    });
  });

  it('master 20 gives the exact px strings (md is 17.5px): the master drives every step', () => {
    expect(fontSizeVariables(20)).toEqual({
      '--ai-font-size-xs': '15px',
      '--ai-font-size-sm': '16.25px',
      '--ai-font-size-md': '17.5px',
      '--ai-font-size-lg': '20px',
      '--ai-font-size-xl': '22.5px',
    });
  });

  it('master 13 keeps four decimals where needed (10.5625px) and trims trailing zeros', () => {
    expect(fontSizeVariables(13)).toEqual({
      '--ai-font-size-xs': '9.75px',
      '--ai-font-size-sm': '10.5625px',
      '--ai-font-size-md': '11.375px',
      '--ai-font-size-lg': '13px',
      '--ai-font-size-xl': '14.625px',
    });
  });

  it('master 14.6 has no float noise (decimal arithmetic: 14.6 x 0.875 is exactly 12.775)', () => {
    expect(fontSizeVariables(14.6)).toEqual({
      '--ai-font-size-xs': '10.95px',
      '--ai-font-size-sm': '11.8625px',
      '--ai-font-size-md': '12.775px',
      '--ai-font-size-lg': '14.6px',
      '--ai-font-size-xl': '16.425px',
    });
  });

  it('matches an integer-arithmetic reference for every whole master from 6 to 72, in a plain px format', () => {
    for (let m = 6; m <= 72; m++) {
      const vars = fontSizeVariables(m);
      for (const s of SIZE5_STEPS) {
        const expected = `${(m * RATIO_X10000[s]) / 10000}px`;
        expect(vars[NAME(s)], `${NAME(s)} at ${m}`).toBe(expected);
        const v = vars[NAME(s)];
        expect(v.endsWith('px')).toBe(true);
        const num = v.slice(0, -2);
        const frac = num.includes('.') ? num.split('.')[1] : '';
        expect(frac.length, `${v} decimals`).toBeLessThanOrEqual(4);
        expect(frac.endsWith('0'), `${v} trailing zero`).toBe(false);
        expect(/^[0-9]+(\.[0-9]+)?$/.test(num), `${v} plain number`).toBe(true);
      }
    }
  });

  it('is plain px, never a calc() or var() expression', () => {
    for (const m of [12, 16, 20, 14.6]) {
      for (const v of Object.values(fontSizeVariables(m))) {
        expect(v.includes('calc')).toBe(false);
        expect(v.includes('var(')).toBe(false);
        expect(v.includes('rem')).toBe(false);
      }
    }
  });

  it('--ai-scale does not scale fonts: no scale variable is a font variable, and the function takes only the master', () => {
    for (const scale of [0.5, 1, 2, 3]) {
      for (const k of Object.keys(scaleVariables(scale))) expect(k.startsWith('--ai-font-size-'), k).toBe(false);
    }
    expect(fontSizeVariables.length).toBe(1);
    expect(scaleVariables(2)['--ai-scale']).toBe('2');
    expect(fontSizeVariables(16)).toEqual(fontSizeVariables(16));
  });
});

describe('defaultParameters.masterFontSize (ruling 4: one source for the default master)', () => {
  it('is 16', () => {
    expect(defaultParameters.masterFontSize).toBe(16);
  });

  it('defaultTypographyState reads it (no second 16)', () => {
    expect(defaultTypographyState.masterFontSize).toEqual({ value: defaultParameters.masterFontSize });
  });
});

describe('typography slice (ruling 2)', () => {
  it('--ai-font-size-control-sm/md/lg are the ladder xs/md/lg at several masters', () => {
    for (const m of [12, 13, 14.6, 16, 20, 24]) {
      const vars = getTypographyVariables(typo(m));
      const ladder = fontSizeVariables(m);
      expect(vars['--ai-font-size-control-sm'], `sm at ${m}`).toBe(ladder[NAME('xs')]);
      expect(vars['--ai-font-size-control-md'], `md at ${m}`).toBe(ladder[NAME('md')]);
      expect(vars['--ai-font-size-control-lg'], `lg at ${m}`).toBe(ladder[NAME('lg')]);
    }
  });

  it('control sizes at master 16 and 20 are the exact px (12/14/16 and 15/17.5/20)', () => {
    const a = getTypographyVariables(typo(16));
    expect([a['--ai-font-size-control-sm'], a['--ai-font-size-control-md'], a['--ai-font-size-control-lg']]).toEqual(['12px', '14px', '16px']);
    const b = getTypographyVariables(typo(20));
    expect([b['--ai-font-size-control-sm'], b['--ai-font-size-control-md'], b['--ai-font-size-control-lg']]).toEqual(['15px', '17.5px', '20px']);
  });

  it('emits the ladder variables itself, equal to fontSizeVariables(master)', () => {
    for (const m of [16, 20, 14.6]) expect(getTypographyVariables(typo(m))).toMatchObject(fontSizeVariables(m));
  });

  // #1308 step 7, batch 9c: `ownedVars` is the slice's derived map from each group (named as the old field) to the variables it owns
  it('masterFontSize ownedVars include every ladder variable and keep the existing four', () => {
    const fv = TypographyThemeSlice.ownedVars?.masterFontSize ?? [];
    for (const s of SIZE5_STEPS) expect(fv, NAME(s)).toContain(NAME(s));
    for (const n of ['--ai-font-size-base', '--ai-font-size-control-sm', '--ai-font-size-control-md', '--ai-font-size-control-lg']) {
      expect(fv, n).toContain(n);
    }
  });

  it('every variable an ownedVars entry names is one the slice emits', () => {
    const emitted = Object.keys(getTypographyVariables(typo(16)));
    for (const names of Object.values(TypographyThemeSlice.ownedVars ?? {})) {
      for (const n of names as string[]) expect(emitted, n).toContain(n);
    }
  });

  it('CONTROL_FONT_SIZE_VAR still points at the control variables', () => {
    expect(CONTROL_FONT_SIZE_VAR).toEqual({
      sm: 'var(--ai-font-size-control-sm)',
      md: 'var(--ai-font-size-control-md)',
      lg: 'var(--ai-font-size-control-lg)',
    });
  });
});

describe('Text size ramp (amendment: the ladder variable x scale factor, applied once, evaluated)', () => {
  const SIZES = ['xs', 'sm', 'md', 'lg', 'xl'] as const;
  const tv = (scale: 'sm' | 'md' | 'lg') => getTextVariables({ scale: { scale } });
  /** Evaluates each Text variable against the ladder emitted for `master` (px numbers). */
  const px = (scale: 'sm' | 'md' | 'lg', master = 16) =>
    SIZES.map((s) => evalCss(tv(scale)[`--ai-text-size-${s}`], fontSizeVariables(master)));
  const close = (xs: number[]) => xs.map((n) => expect.closeTo(n, 9));

  it('scale md at the default master 16 is the ladder in px', () => {
    expect(px('md')).toEqual(close([12, 13, 14, 16, 18]));
  });

  it('scale sm is x0.9 once: sm is 11.7px, not 10.53px and not 13px', () => {
    expect(px('sm')).toEqual(close([10.8, 11.7, 12.6, 14.4, 16.2]));
  });

  it('scale lg is x1.125 once', () => {
    expect(px('lg')).toEqual(close([13.5, 14.625, 15.75, 18, 20.25]));
  });

  it('follows the master: at master 20 scale md is 15 / 16.25 / 17.5 / 20 / 22.5 and scale lg md is 19.6875', () => {
    expect(px('md', 20)).toEqual(close([15, 16.25, 17.5, 20, 22.5]));
    expect(px('lg', 20)[2]).toBeCloseTo(19.6875, 9);
  });

  it('is never rem, and --ai-scale cannot reach it (the function takes no scale)', () => {
    for (const sc of ['sm', 'md', 'lg'] as const) {
      for (const s of SIZES) {
        const v = tv(sc)[`--ai-text-size-${s}`];
        expect(v.includes('rem'), v).toBe(false);
        expect(v.includes('--ai-scale'), v).toBe(false);
      }
    }
  });
});

describe('@property rules for the font variables (ruling 4)', () => {
  interface Rule { name: string; syntax: string; inherits: string; initial: string }
  function parseRules(css: string): Rule[] {
    const rules: Rule[] = [];
    for (const chunk of css.split('@property ').slice(1)) {
      const name = chunk.slice(0, chunk.indexOf('{')).trim();
      const body = chunk.slice(chunk.indexOf('{') + 1, chunk.indexOf('}'));
      const get = (k: string) => {
        const at = body.indexOf(`${k}:`);
        if (at < 0) return '';
        const rest = body.slice(at + k.length + 1);
        return rest.slice(0, rest.indexOf(';') < 0 ? undefined : rest.indexOf(';')).trim();
      };
      rules.push({ name, syntax: get('syntax').replace(/['"]/g, ''), inherits: get('inherits'), initial: get('initial-value') });
    }
    return rules;
  }

  afterEach(() => {
    vi.doUnmock('../theme/defaultParameters');
    vi.resetModules();
  });

  it('every font variable has one rule: <length>, inherits, initial equal to the default-master emission', () => {
    const rules = parseRules(scaleInitialValuesCSS());
    const expected = fontSizeVariables(defaultParameters.masterFontSize);
    for (const name of Object.keys(expected)) {
      const mine = rules.filter((r) => r.name === name);
      expect(mine, name).toHaveLength(1);
      expect(mine[0].syntax, name).toBe('<length>');
      expect(mine[0].inherits, name).toBe('true');
      expect(mine[0].initial, name).toBe(expected[name]);
    }
    expect(rules.filter((r) => r.name.startsWith('--ai-font-size-'))).toHaveLength(5);
  });

  it('the default-master initial values are the 16px ladder', () => {
    const initial = Object.fromEntries(parseRules(scaleInitialValuesCSS()).map((r) => [r.name, r.initial]));
    expect(initial[NAME('md')]).toBe('14px');
    expect(initial[NAME('xs')]).toBe('12px');
  });

  it('--ai-font-size-base itself gets no @property rule', () => {
    expect(parseRules(scaleInitialValuesCSS()).some((r) => r.name === '--ai-font-size-base')).toBe(false);
  });

  it('the scale rules are still present and still one per scale variable', () => {
    const names = parseRules(scaleInitialValuesCSS()).map((r) => r.name);
    for (const k of Object.keys(scaleVariables())) expect(names, k).toContain(k);
  });

  it('the initial values are derived from the default master, not hard-coded: a default master of 18 gives md 15.75px', async () => {
    vi.resetModules();
    vi.doMock('../theme/defaultParameters', async () => {
      const actual = await vi.importActual<typeof import('../theme/defaultParameters')>('../theme/defaultParameters');
      return { ...actual, defaultParameters: { ...actual.defaultParameters, masterFontSize: 18 } };
    });
    const scale = await import('../theme/scale');
    const typography = await import('../theme/typography');
    const initial = Object.fromEntries(parseRules(scale.scaleInitialValuesCSS()).map((r) => [r.name, r.initial]));
    expect(initial[NAME('xs')]).toBe('13.5px');
    expect(initial[NAME('md')]).toBe('15.75px');
    expect(initial[NAME('lg')]).toBe('18px');
    expect(typography.defaultTypographyState.masterFontSize).toEqual({ value: 18 });
  });
});
