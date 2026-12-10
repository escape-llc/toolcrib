/**
 * Issue #1242: `scaleVariables(scale?, stepFactors?)` emission, and the ratio law generalized
 * to a non-default kit, domain by domain, token by token.
 *
 * Oracles: step 0b ruling 3 (a variable holds the factor alone as `String(number)`, never scale
 * times factor; order xs, sm, md, lg, xl; md is always 1; `scaleVariables` normalizes
 * internally; default-kit `@property` initial values) and the contract's ratio law
 * value(step) = value(md) x factor(step), evaluated with the independent CSS evaluator in
 * testUtils/cssCalc.ts. Exempt, as ruled: the hairline sentinel (not scaled), font size (its
 * own ratios) and extent's `min()` cap. Alpha is checked with a factor small enough that its
 * clamp to 1 never binds.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import {
  STEP_KITS, STEP_MULTIPLIERS, SIZE5_STEPS, SCALE_DOMAINS, scaleVariables, scaleInitialValuesCSS, resolveSize, sizeTokens, shadowValue,
  unitlessValue, resolveExtent, normalizeStepFactors, type Size5,
} from '../theme/scale';
import { getPaddingVariables } from '../theme/padding';
import { getMarginVariables } from '../theme/margin';
import { getRadiusVariables } from '../theme/radius';
import { getShadowVariables } from '../theme/shadow';
import { evalCss, evalValue } from './testUtils/cssCalc';
import { FIELDS, stepsOf, varsFor, evalVar } from './testUtils/controlFields';

type Kit = { xs: number; sm: number; lg: number; xl: number };
// the ruled kit names, so each kit gets its own tests even while the table is absent
const KIT_NAMES = ['default', 'tight', 'wide', 'linear', 'min', 'max'];
/** A kit by name, resolved lazily inside a test; `odd` is a kit no ruled kit equals. */
const kitOf = (name: string): Kit => (name === 'odd' ? ODD : (STEP_KITS as Record<string, Kit>)[name]);
const FOUR = ['xs', 'sm', 'lg', 'xl'] as const;
const STEP_VARS = SIZE5_STEPS.map((s) => `--ai-scale-${s}`);
const factorOf = (kit: Kit, s: Size5) => (s === 'md' ? 1 : kit[s]);
/** A kit no ruled kit equals: every factor distinct from the default, in band, on grid. */
const ODD: Kit = { xs: 0.35, sm: 0.8, lg: 1.35, xl: 2.45 };


describe('scaleVariables: the step variables hold the factor alone', () => {
  it('with no kit, the default kit: 0.5, 0.75, 1, 1.5, 2 as String(number)', () => {
    const v = scaleVariables();
    expect(STEP_VARS.map((n) => v[n])).toEqual(['0.5', '0.75', '1', '1.5', '2']);
  });

  it('default kit emission equals STEP_MULTIPLIERS, step by step', () => {
    const v = scaleVariables(1, STEP_KITS.default);
    for (const s of SIZE5_STEPS) expect(v[`--ai-scale-${s}`], s).toBe(String(STEP_MULTIPLIERS[s]));
  });

  for (const name of KIT_NAMES) {
    it(`${name}: each step variable is String(factor) and md is 1`, () => {
      const kit = kitOf(name);
      const v = scaleVariables(1, kit);
      for (const s of FOUR) expect(v[`--ai-scale-${s}`], s).toBe(String(kit[s]));
      expect(v['--ai-scale-md']).toBe('1');
    });
  }

  it('a factor alone: the kit never multiplies into --ai-scale, and --ai-scale never into a step variable', () => {
    const a = scaleVariables(1.5, ODD);
    expect(a['--ai-scale']).toBe('1.5');
    expect(a['--ai-scale-xl']).toBe('2.45');
    expect(a['--ai-scale-xs']).toBe('0.35');
    expect(scaleVariables(3, ODD)['--ai-scale-xl']).toBe('2.45');
  });

  it('the step variables come in the order xs, sm, md, lg, xl', () => {
    const order = Object.keys(scaleVariables(1, ODD)).filter((k) => k.startsWith('--ai-scale-'));
    expect(order).toEqual(STEP_VARS);
  });

  it('a kit changes only the step variables: every other variable and the name set are the same as with no kit', () => {
    const base = scaleVariables(1.25);
    const kit = scaleVariables(1.25, ODD);
    expect(Object.keys(kit)).toEqual(Object.keys(base));
    for (const k of Object.keys(base)) if (!STEP_VARS.includes(k)) expect(kit[k], k).toBe(base[k]);
  });

  it('normalizes internally: a bad or partial kit is emitted exactly as its normalized form (client and SSR agree)', () => {
    const bad = { xs: 0.61, sm: '0.8', lg: 1.375, xl: 9, md: 5 };
    expect(scaleVariables(1, bad as never)).toEqual(scaleVariables(1, normalizeStepFactors(bad)));
    expect(scaleVariables(1, bad as never)['--ai-scale-xs']).toBe('0.5');
    expect(scaleVariables(1, bad as never)['--ai-scale-sm']).toBe('0.75');
    expect(scaleVariables(1, bad as never)['--ai-scale-lg']).toBe('1.4');
    expect(scaleVariables(1, bad as never)['--ai-scale-xl']).toBe('2');
    expect(scaleVariables(1, bad as never)['--ai-scale-md']).toBe('1');
    expect(scaleVariables(1, { xs: 0.3 } as never)['--ai-scale-sm']).toBe('0.75');
    expect(scaleVariables(1, null as never)).toEqual(scaleVariables(1));
  });

  it('the @property initial values come from the default kit', () => {
    const css = scaleInitialValuesCSS();
    for (const s of SIZE5_STEPS) {
      expect(css, s).toMatch(new RegExp(`@property --ai-scale-${s} \\{[^}]*initial-value: ${STEP_MULTIPLIERS[s]};`));
    }
  });
});

describe('ratio law with a kit: value(step) = value(md) x factor(step), per domain, per factor', () => {
  for (const name of [...KIT_NAMES, 'odd']) {
    // resolved before each test, so a missing table fails the tests, not the file's collection
    let kit!: Kit;
    let vars!: Record<string, string>;
    beforeEach(() => {
      kit = kitOf(name);
      vars = scaleVariables(1, kit);
    });

    for (const domain of SCALE_DOMAINS) {
      it(`${name}: resolveSize(${domain}) at every step is the md value times the step's factor`, () => {
        const factors = domain === 'alpha' ? [0.1, 0.05] : [0.5, 1, 1.5];
        for (const f of factors) {
          const md = evalCss(resolveSize(domain, 'md', f), vars);
          expect(md).toBeGreaterThan(0);
          for (const s of SIZE5_STEPS) {
            expect(evalCss(resolveSize(domain, s, f), vars) / md, `${domain} ${s} x${f}`).toBeCloseTo(factorOf(kit, s), 9);
          }
        }
      });
    }

    it(`${name}: sizeTokens, token by token, per length domain`, () => {
      for (const domain of SCALE_DOMAINS.filter((d) => d !== 'alpha')) {
        const mdTokens = evalValue(sizeTokens(domain, 'md', [0.5, 1, 2]), vars).map((t) => t.n);
        expect(mdTokens).toHaveLength(3);
        for (const s of SIZE5_STEPS) {
          evalValue(sizeTokens(domain, s, [0.5, 1, 2]), vars).forEach((t, i) => {
            expect(t.n / mdTokens[i], `${domain} ${s}[${i}]`).toBeCloseTo(factorOf(kit, s), 9);
          });
        }
      }
    });

    it(`${name}: shadowValue length tokens (alpha tokens exempt: they clamp to 1)`, () => {
      const layers = [[1, 2, 0, 0.05], [2, 4, 1, 0.1]] as const;
      const lengths = (s: Size5) => evalValue(shadowValue(s as never, layers), vars).filter((t) => !t.alpha).map((t) => t.n);
      const md = lengths('md');
      expect(md.length).toBeGreaterThan(0);
      for (const s of SIZE5_STEPS) lengths(s).forEach((n, i) => (md[i] === 0 ? expect(n).toBe(0) : expect(n / md[i], `${s}[${i}]`).toBeCloseTo(factorOf(kit, s), 9)));
    });

    it(`${name}: unitlessValue's step-scaled part (offset removed)`, () => {
      const part = (s: Size5) => evalCss(unitlessValue(s as never, 0.4, 1), vars) - 1;
      for (const s of SIZE5_STEPS) expect(part(s) / part('md'), s).toBeCloseTo(factorOf(kit, s), 9);
    });

    it(`${name}: extent follows the kit when the viewport cap does not bind (the min() cap itself is exempt)`, () => {
      const uncapped = { ...vars, '--ai-unit-extent': '1', '--ai-unit-extent-block': '1' };
      // units of 1 (vw/vh dropped by the evaluator) keep every product far below the 100 cap
      const e = (s: Size5, axis: 'inline' | 'block') => evalCss(resolveExtent(s, axis), uncapped);
      for (const axis of ['inline', 'block'] as const) {
        for (const s of SIZE5_STEPS) expect(e(s, axis) / e('md', axis), `${axis} ${s}`).toBeCloseTo(factorOf(kit, s), 9);
      }
    });

    it(`${name}: the global padding, margin and radius variables, token by token`, () => {
      const getters: Array<[string, (m: Size5) => Record<string, string>]> = [
        ['padding', (m) => getPaddingVariables(m)],
        ['margin', (m) => getMarginVariables(m)],
        ['radius', (m) => getRadiusVariables(m) as unknown as Record<string, string>],
      ];
      for (const [label, get] of getters) {
        const md = get('md');
        for (const s of SIZE5_STEPS) {
          const at = get(s);
          for (const key of Object.keys(md)) {
            const a = evalValue(at[key], vars).map((t) => t.n);
            const b = evalValue(md[key], vars).map((t) => t.n);
            expect(a.length, `${label} ${s} ${key}`).toBe(b.length);
            a.forEach((n, i) => (b[i] === 0 ? expect(n).toBe(0) : expect(n / b[i], `${label} ${s} ${key}[${i}]`).toBeCloseTo(factorOf(kit, s), 9)));
          }
        }
      }
    });

    it(`${name}: the global shadow variables' length tokens`, () => {
      const lengths = (m: 'sm' | 'md' | 'lg') => evalValue(Object.values(getShadowVariables(m)).join(' '), vars).filter((t) => !t.alpha).map((t) => t.n);
      const md = lengths('md');
      for (const s of ['sm', 'lg'] as const) lengths(s).forEach((n, i) => expect(n / md[i], `${s}[${i}]`).toBeCloseTo(kit[s], 9));
    });

    it(`${name}: every control-size and thickness slice field (controlFields table)`, () => {
      const kitVars = Object.fromEntries(STEP_VARS.map((n) => [n, vars[n]]));
      for (const f of FIELDS.filter((x) => x.domain !== null)) {
        const md = varsFor(f, 'md');
        for (const s of stepsOf(f)) {
          const at = varsFor(f, s);
          for (const v of Object.keys(f.old)) {
            const a = evalVar(f, at, v, 1, kitVars);
            const b = evalVar(f, md, v, 1, kitVars);
            a.forEach((n, i) => expect(n / b[i], `${f.name} ${s} ${v}[${i}]`).toBeCloseTo(factorOf(kit, s as Size5), 9));
          }
        }
      }
    });
  }

  it('the hairline sentinel is not scaled: it is the keyword thin under any kit', () => {
    expect(resolveSize('thickness', 'hairline', 3)).toBe('thin');
    expect(sizeTokens('thickness', 'hairline', [1, 2])).toBe('thin thin');
  });
});
