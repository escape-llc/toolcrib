/**
 * Issue #1206 (campaign #1202, phase 1b): the padding / margin / corner-radius
 * / shadow modes are rebuilt on the scale. Example-based laws.
 *
 * Oracle: the issue's rulings and its formula, `value = unit x scale x step x
 * factor` (CSS Values 4 `calc()` evaluated by the independent evaluator in
 * testUtils/cssCalc.ts). Because the per-field factor is unknown to the test,
 * every law is stated in a factor-free form:
 *   - ratio law: value(step s) / value(step md) = STEP_MULTIPLIERS[s] / 1
 *   - linearity: value(scale k) = k x value(scale 1)
 *   - none = 0 (shadow: 'none'); md is the identity step; unknown -> md.
 * The rulings numbered below are the issue's "Rulings (arbiter)" list.
 *
 * Mutations that make each group fail are listed in the report, and noted per test.
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { getPaddingVariables, resolvePadding, type PaddingMode } from '../theme/padding';
import { getMarginVariables, resolveMargin, type MarginMode } from '../theme/margin';
import { getRadiusVariables, resolveRadius, type CornerRadiusMode } from '../theme/radius';
import { getShadowVariables, resolveShadow, type ShadowMode } from '../theme/shadow';
import { type ControlSize } from '../theme/controlSize';
import {
  SIZE5_STEPS,
  SIZE3_STEPS,
  STEP_MULTIPLIERS,
  scaleVariables,
  type Size5,
  type Size3,
} from '../theme/scale';
import { defaultParameters } from '../theme/defaultParameters';
import { evalValue, evalCss, stripComments } from './testUtils/cssCalc';

const SCALES = [0.5, 0.75, 1, 1.5, 2];
const LEGACY = [
  'compact', 'normal', 'spacious', 'sharp', 'subtle', 'rounded', 'pill', 'elevated', 'glass',
  '', 'MD', ' md', 'huge', 'auto', 'null', 'undefined',
];
const JUNK_NON_STRING = [undefined, null, 0, 3, true, {}, []];

type Table = Record<string, string>;

interface Family {
  name: string;
  steps: readonly string[];
  keys: string[];
  get: (mode: unknown) => Table;
  unit: string;
  /**
   * Emitted tokens that are a KIND, not an amount on the ladder (#1246): `--ai-radius-full` is
   * always fully round, so it is exempt from the 'none gives zero', 'calc over the unit' and
   * monotonic-ladder laws. Exempt by name, and pinned to `999rem` by its own test below.
   */
  kinds?: string[];
}

/** The ladder part of a family's output: the table minus its named kind tokens. */
function ladderEntries(f: Family, step: string): [string, string][] {
  return Object.entries(f.get(step)).filter(([k]) => !(f.kinds ?? []).includes(k));
}

const FAMILIES: Family[] = [
  {
    name: 'padding',
    steps: [...SIZE5_STEPS],
    keys: ['xs', 'sm', 'md', 'lg', 'xl'].map((k) => `--ai-padding-${k}`),
    get: (m) => getPaddingVariables(m as PaddingMode),
    unit: 'space',
  },
  {
    name: 'margin',
    steps: [...SIZE5_STEPS],
    keys: ['xs', 'sm', 'md', 'lg', 'xl', 'gap'].map((k) => `--ai-margin-${k}`),
    get: (m) => getMarginVariables(m as MarginMode),
    unit: 'space',
  },
  {
    name: 'radius',
    steps: [...SIZE5_STEPS],
    keys: ['sm', 'md', 'lg', 'xl'].map((k) => `--ai-radius-${k}`),
    get: (m) => getRadiusVariables(m as CornerRadiusMode),
    unit: 'radius',
    kinds: ['--ai-radius-full'],
  },
  {
    name: 'shadow',
    steps: [...SIZE3_STEPS],
    keys: ['sm', 'md', 'lg'].map((k) => `--ai-shadow-${k}`),
    get: (m) => getShadowVariables(m as ShadowMode),
    unit: 'blur',
  },
];

function varsAt(scale: number, extra: Record<string, string> = {}) {
  return { ...scaleVariables(scale), '--ai-space-x-ratio': '2', ...extra };
}

/** Lengths (non-alpha numbers) of one declared value at a scale. */
function lengths(value: string, scale: number, extra?: Record<string, string>): number[] {
  const out = evalValue(value, varsAt(scale, extra)).filter((e) => !e.alpha).map((e) => e.n);
  // non-vacuity: a value with no calc() would otherwise satisfy every ratio/linearity law trivially
  expect(out.length, `no calc() length found in: ${value}`).toBeGreaterThan(0);
  return out;
}

describe('ruling 1: the mode types are the ladders (type-level, checked by tsc)', () => {
  it('accepts the new names and rejects the old ones', () => {
    const p: PaddingMode[] = ['none', 'xs', 'sm', 'md', 'lg', 'xl'];
    const m: MarginMode[] = ['none', 'xs', 'sm', 'md', 'lg', 'xl'];
    const r: CornerRadiusMode[] = ['none', 'xs', 'sm', 'md', 'lg', 'xl'];
    const s: ShadowMode[] = ['none', 'sm', 'md', 'lg'];
    // @ts-expect-error 'compact' left the padding type
    const p2: PaddingMode = 'compact';
    // @ts-expect-error 'spacious' left the margin type
    const m2: MarginMode = 'spacious';
    // @ts-expect-error 'pill' left the radius type (ruling 5)
    const r2: CornerRadiusMode = 'pill';
    // @ts-expect-error 'glass' left the shadow type (ruling 5)
    const s2: ShadowMode = 'glass';
    // @ts-expect-error shadow is Size3: 'xl' is not a shadow step
    const s3: ShadowMode = 'xl';
    // ControlSize stays sm|md|lg, i.e. it is exactly Size3
    const c: ControlSize = 'md' as Size3;
    const c2: Size3 = 'sm' as ControlSize;
    const five: Size5 = 'xl';
    expect([p, m, r, s, p2, m2, r2, s2, s3, c, c2, five].length).toBe(12);
  });

  it('defaults are md (ruling 1)', () => {
    expect(defaultParameters.paddingMode).toBe('md');
    expect(defaultParameters.marginMode).toBe('md');
    expect(defaultParameters.cornerRadiusMode).toBe('md');
    expect(defaultParameters.shadowMode).toBe('md');
  });
});

describe('ruling 3: output shape (keys) is unchanged', () => {
  for (const f of FAMILIES) {
    it(`${f.name}: every mode returns exactly the same key set`, () => {
      for (const step of [...f.steps, 'none']) {
        expect(Object.keys(f.get(step)).sort(), `${f.name} ${step}`).toEqual([...f.keys, ...(f.kinds ?? [])].sort());
      }
    });
  }

  it('radius: --ai-radius-full is 999rem in every mode, including none (a kind, not a ladder amount, #1246)', () => {
    for (const step of [...SIZE5_STEPS, 'none']) {
      expect(getRadiusVariables(step as CornerRadiusMode)['--ai-radius-full'], step).toBe('999rem');
    }
  });

  it('getPaddingVariables / getMarginVariables / getShadowVariables default to md', () => {
    expect(getPaddingVariables()).toEqual(getPaddingVariables('md'));
    expect(getMarginVariables()).toEqual(getMarginVariables('md'));
    expect(getShadowVariables()).toEqual(getShadowVariables('md'));
  });
});

describe("ruling 3: 'none' is zero", () => {
  it('padding, margin and radius none -> every value is 0 (a two-value padding may be "0 0")', () => {
    for (const f of FAMILIES.filter((x) => x.name !== 'shadow')) {
      for (const [k, v] of ladderEntries(f, 'none')) {
        expect(v, `${f.name} ${k}`).toMatch(/^0( 0)?$/);
      }
    }
  });

  it("shadow none -> every value is exactly 'none'", () => {
    for (const [k, v] of Object.entries(getShadowVariables('none'))) expect(v, k).toBe('none');
  });
});

describe('ruling 3: values are calc() over the scale variables, never rem literals', () => {
  for (const f of FAMILIES) {
    it(`${f.name}: every non-none value references the ${f.unit} unit, --ai-scale and a step, with no rem literal`, () => {
      for (const step of f.steps) {
        for (const [k, v] of ladderEntries(f, step)) {
          expect(v, `${f.name} ${step} ${k}`).toContain(`var(--ai-unit-${f.unit})`);
          expect(v, `${f.name} ${step} ${k}`).toContain('var(--ai-scale)');
          expect(v, `${f.name} ${step} ${k}`).toContain(`var(--ai-scale-${step})`);
          expect(v, `${f.name} ${step} ${k}`).not.toMatch(/\d\s*rem\b/);
        }
      }
    });
  }

  it('a value never references a step other than the mode it was built for', () => {
    for (const f of FAMILIES) {
      for (const step of f.steps) {
        const others = SIZE5_STEPS.filter((s) => s !== step);
        for (const [k, v] of ladderEntries(f, step)) {
          for (const o of others) {
            expect(v, `${f.name} ${step} ${k}`).not.toContain(`var(--ai-scale-${o})`);
          }
        }
      }
    }
  });

  it('every length evaluates to a finite positive number once the scale variables are bound (nothing unresolved)', () => {
    for (const f of FAMILIES) {
      for (const step of f.steps) {
        for (const [k, v] of ladderEntries(f, step)) {
          const ls = lengths(v, 1);
          expect(ls.length, `${f.name} ${step} ${k} has a length`).toBeGreaterThan(0);
          for (const n of ls) {
            expect(Number.isFinite(n), `${f.name} ${step} ${k}`).toBe(true);
            expect(n, `${f.name} ${step} ${k}`).toBeGreaterThan(0);
          }
        }
      }
    }
  });
});

describe('law: value = unit x scale x step x factor (factor-free forms)', () => {
  it('ratio law: value(step) / value(md) = STEP_MULTIPLIERS[step] for every key and length', () => {
    for (const f of FAMILIES) {
      const md = f.get('md');
      for (const step of f.steps) {
        const t = f.get(step);
        for (const k of f.keys) {
          const a = lengths(t[k], 1);
          const b = lengths(md[k], 1);
          expect(a.length, `${f.name} ${step} ${k}`).toBe(b.length);
          a.forEach((n, i) => {
            expect(n / b[i], `${f.name} ${step} ${k}[${i}]`).toBeCloseTo(STEP_MULTIPLIERS[step as Size5], 9);
          });
        }
      }
    }
  });

  it('scale linearity: lengths at --ai-scale k equal k x lengths at 1', () => {
    for (const f of FAMILIES) {
      for (const step of f.steps) {
        const t = f.get(step);
        for (const k of f.keys) {
          const base = lengths(t[k], 1);
          for (const sc of SCALES) {
            lengths(t[k], sc).forEach((n, i) => {
              expect(n / base[i], `${f.name} ${step} ${k} @${sc}`).toBeCloseTo(sc, 9);
            });
          }
        }
      }
    }
  });

  it('the unit variable is the multiplicand: doubling --ai-unit-<domain> doubles every length', () => {
    for (const f of FAMILIES) {
      const t = f.get('lg');
      for (const k of f.keys) {
        const baseUnit = scaleVariables()[`--ai-unit-${f.unit}`];
        const doubled = `calc(${baseUnit} * 2)`;
        const a = lengths(t[k], 1);
        const b = lengths(t[k], 1, { [`--ai-unit-${f.unit}`]: doubled });
        b.forEach((n, i) => expect(n / a[i], `${f.name} ${k}`).toBeCloseTo(2, 9));
      }
    }
  });

  it('the other domains are not involved: changing an unrelated unit changes nothing', () => {
    const unrelated: Record<string, string> = { space: 'radius', radius: 'space', blur: 'space' };
    for (const f of FAMILIES) {
      const t = f.get('md');
      for (const k of f.keys) {
        const a = lengths(t[k], 1);
        const b = lengths(t[k], 1, { [`--ai-unit-${unrelated[f.unit]}`]: '99rem' });
        expect(b, `${f.name} ${k}`).toEqual(a);
      }
    }
  });

  it('the ladder is strictly increasing and md is the identity step (multiplier 1)', () => {
    for (const f of FAMILIES) {
      for (const k of f.keys) {
        const seq = f.steps.map((s) => lengths(f.get(s)[k], 1)[0]);
        for (let i = 1; i < seq.length; i++) {
          expect(seq[i], `${f.name} ${k} step ${f.steps[i]}`).toBeGreaterThan(seq[i - 1]);
        }
      }
    }
    expect(STEP_MULTIPLIERS.md).toBe(1);
  });

  it('within a table the keys do not shrink as the size name grows, and the extremes differ', () => {
    for (const f of FAMILIES) {
      const orderedKeys = f.keys.filter((k) => !k.endsWith('-gap'));
      const t = f.get('md');
      const first = orderedKeys.map((k) => lengths(t[k], 1).reduce((a, b) => a + b, 0));
      for (let i = 1; i < first.length; i++) {
        expect(first[i], `${f.name} ${orderedKeys[i]}`).toBeGreaterThanOrEqual(first[i - 1]);
      }
      expect(first[first.length - 1], f.name).toBeGreaterThan(first[0]);
    }
  });

  it('shadow alpha expressions (if any) are clamped to at most 1 and never shrink as the step grows', () => {
    const alphasAt = (step: string, scale: number) =>
      Object.values(getShadowVariables(step as ShadowMode)).flatMap((v) =>
        evalValue(v, varsAt(scale)).filter((e) => e.alpha).map((e) => e.n));
    for (const sc of SCALES) {
      const sm = alphasAt('sm', sc);
      const md = alphasAt('md', sc);
      const lg = alphasAt('lg', sc);
      expect(md.length).toBe(sm.length);
      expect(lg.length).toBe(sm.length);
      sm.forEach((n, i) => {
        expect(n).toBeLessThanOrEqual(1);
        expect(md[i]).toBeGreaterThanOrEqual(n);
        expect(lg[i]).toBeGreaterThanOrEqual(md[i]);
      });
    }
  });
});

describe('ruling 4: two-value paddings use block and block x --ai-space-x-ratio', () => {
  it('scaleVariables declares --ai-space-x-ratio (default 2) beside the other variables', () => {
    expect(scaleVariables()['--ai-space-x-ratio']).toBe('2');
    expect(scaleVariables(1.5)['--ai-space-x-ratio']).toBe('2');
  });

  it('a two-value padding has second = first x ratio, for any ratio, and cites the variable', () => {
    let saw = 0;
    for (const step of SIZE5_STEPS) {
      const t = getPaddingVariables(step);
      for (const [k, v] of Object.entries(t)) {
        const ls = lengths(v, 1);
        expect(ls.length, `${step} ${k}`).toBeLessThanOrEqual(2);
        if (ls.length === 2) {
          saw++;
          expect(v, `${step} ${k}`).toContain('var(--ai-space-x-ratio)');
          for (const ratio of [1, 2, 3, 0.5]) {
            const r = lengths(v, 1, { '--ai-space-x-ratio': String(ratio) });
            expect(r[1] / r[0], `${step} ${k} ratio ${ratio}`).toBeCloseTo(ratio, 9);
          }
        }
      }
    }
    expect(saw, 'at least one padding key is two-valued').toBeGreaterThan(0);
  });
});

describe('ruling 2: unknown or stored-legacy values resolve to md and never throw', () => {
  const invalid = (f: Family): unknown[] => {
    const extra = f.name === 'shadow' ? ['xs', 'xl'] : [];
    return [...LEGACY, ...extra, ...JUNK_NON_STRING];
  };

  for (const f of FAMILIES) {
    it(`${f.name}: every legacy / junk value equals the md table`, () => {
      const md = f.get('md');
      for (const bad of invalid(f)) {
        if (bad === undefined && (f.name === 'padding' || f.name === 'margin' || f.name === 'shadow')) continue; // defaults to md anyway, covered above
        expect(() => f.get(bad), `${f.name} ${String(bad)}`).not.toThrow();
        expect(f.get(bad), `${f.name} ${JSON.stringify(bad)}`).toEqual(md);
      }
    });
  }

  it('the resolve* helpers fall back the same way', () => {
    // falsy values take each helper's separate "no mode given" branch, which is not under test here
    for (const bad of [...LEGACY.filter(Boolean), ...JUNK_NON_STRING.filter(Boolean)]) {
      expect(resolvePadding(bad as never, 'lg')).toBe(getPaddingVariables('md')['--ai-padding-lg']);
      expect(resolveMargin(bad as never, 'lg')).toBe(getMarginVariables('md')['--ai-margin-lg']);
      expect(resolveRadius(bad as never, 'lg')).toBe(getRadiusVariables('md')['--ai-radius-lg']);
      expect(resolveShadow(bad as never, 'lg')).toBe(getShadowVariables('md')['--ai-shadow-lg']);
    }
  });

  it('the resolve* helpers return the named mode\'s own table entry', () => {
    for (const step of SIZE5_STEPS) {
      expect(resolvePadding(step, 'xl')).toBe(getPaddingVariables(step)['--ai-padding-xl']);
      expect(resolveMargin(step, 'xl')).toBe(getMarginVariables(step)['--ai-margin-xl']);
      expect(resolveRadius(step, 'xl')).toBe(getRadiusVariables(step)['--ai-radius-xl']);
    }
    for (const step of SIZE3_STEPS) {
      expect(resolveShadow(step, 'lg')).toBe(getShadowVariables(step)['--ai-shadow-lg']);
    }
    expect(resolveShadow('none', 'sm')).toBe('none');
    expect(resolvePadding('none', 'md')).toMatch(/^0( 0)?$/);
  });

  it('a Size5-only step is not a shadow step: xs and xl fall back to md for shadow', () => {
    expect(getShadowVariables('xs' as never)).toEqual(getShadowVariables('md'));
    expect(getShadowVariables('xl' as never)).toEqual(getShadowVariables('md'));
  });

  it('every legacy name is genuinely gone from the types, so none of them equals a ladder step', () => {
    for (const legacy of ['compact', 'normal', 'spacious', 'sharp', 'subtle', 'rounded', 'pill', 'elevated', 'glass']) {
      expect(SIZE5_STEPS as readonly string[]).not.toContain(legacy);
      expect(getPaddingVariables(legacy as never)).toEqual(getPaddingVariables('md'));
      expect(getRadiusVariables(legacy as never)).toEqual(getRadiusVariables('md'));
    }
  });
});

describe('ruling 3: zero rem literals remain in the five files (Law 8 scope extends)', () => {
  const dir = path.resolve(__dirname, '..', 'theme');
  const FILES = ['padding.ts', 'margin.ts', 'radius.ts', 'shadow.ts', 'controlSize.ts'];
  const REM = /(?<![\w.-])\d*\.?\d+\s*rem\b/;
  /** The one exempt literal: the named full-round radius constant (#1246). */
  const FULL_CONSTANT = /^\s*const RADIUS_FULL = '999rem';\s*$/;

  for (const file of FILES) {
    it(`${file} has no literal rem outside comments${file === 'radius.ts' ? ' (but the one named RADIUS_FULL constant, #1246)' : ''}`, () => {
      const code = stripComments(fs.readFileSync(path.join(dir, file), 'utf8'));
      const lines = code.split('\n');
      const hit = lines.filter((l) => !(file === 'radius.ts' && FULL_CONSTANT.test(l))).find((l) => REM.test(l));
      expect(hit, `${file}: ${hit}`).toBeUndefined();
    });
  }

  it('radius.ts holds exactly one named full-round constant, and nothing else is exempted', () => {
    const code = stripComments(fs.readFileSync(path.join(dir, 'radius.ts'), 'utf8'));
    expect(code.split('\n').filter((l) => FULL_CONSTANT.test(l))).toHaveLength(1);
    expect(FULL_CONSTANT.test("const OTHER = '999rem';")).toBe(false);
    expect(FULL_CONSTANT.test("const RADIUS_FULL = '1rem';")).toBe(false);
  });

  it('the scan itself can fail (self-test of the pattern and comment stripper)', () => {
    expect(REM.test("'--ai-padding-md': '0.375rem 0.75rem'")).toBe(true);
    expect(REM.test('padding: 2rem')).toBe(true);
    expect(REM.test('calc(var(--ai-unit-space) * 1)')).toBe(false);
    expect(REM.test(stripComments('// 0.5rem in a comment\nconst a = 1;'))).toBe(false);
    expect(REM.test(stripComments('/* 0.5rem */ const a = 1;'))).toBe(false);
  });

  it('the evaluator agrees with a hand-computed value (self-test of the oracle)', () => {
    const v = scaleVariables(1.5);
    expect(evalCss('calc(var(--ai-unit-space) * var(--ai-scale) * var(--ai-scale-lg) * 2)', v)).toBeCloseTo(0.5 * 1.5 * 1.5 * 2, 12);
    expect(evalCss('min(1, calc(var(--ai-unit-alpha) * var(--ai-scale-xl) * 3))', v)).toBe(1);
    expect(evalCss('calc(2 + 3 * 4)', {})).toBe(14);
  });
});
