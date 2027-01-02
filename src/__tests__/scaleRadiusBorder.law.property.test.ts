/**
 * Issue #1214 (phase 2D), property laws over generated inputs, fixed seed 20261214.
 * Oracles: the issue's formulas (round: radius unit x scale x md x F with F fixed by
 * "scale 1 is 0.625rem"; flat: resolveSize('radius', step, 1); border: thickness unit
 * x scale x step x 0.5 solid var(--ai-color-border, ...)), its fallback ruling (unknown or
 * legacy -> field default, never throw), LAWS.md T33 (CSS Syntax 3 / HTML raw-text),
 * and the old default values stated in the issue.
 */
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { getSparseVariables } from '../theme/slice';
import { setTo } from '../theme/patchAlgebra';
import { STEP_MULTIPLIERS, resolveSize, type Size3, type Size5 } from '../theme/scale';
import { computeServerThemeCSS } from '../theme/serverThemeCSS';
import { rootSheetDeclarationLines } from './testUtils/rootSheet';
import { cornerRaw } from './testUtils/slicesBatch6';
import {
  PROGRESS, BORDERS, PROGRESS_VALUES, BORDER_STEPS, BORDER_VALUES, OLD_ROUND_REM, OLD_BORDER_REM, OTHER_FOR_RADIUS, OTHER_FOR_BORDER,
  REM_LITERAL, sliceOf, radiusOf, borderOf, borderWidth, evalLength, scaledUnits, stripFallbacks, patchWith,
} from './testUtils/radiusBorderFields';

const SEED = 20261214;
const cfg = { seed: SEED, numRuns: 200 } as const;

const scaleArb = fc.double({ min: 0.1, max: 4, noNaN: true, noDefaultInfinity: true });
const unitArb = fc.double({ min: 0.01, max: 1e6, noNaN: true, noDefaultInfinity: true });
const radiusValue = fc.constantFrom(...PROGRESS_VALUES);
const borderArb = fc.constantFrom(...BORDERS);
const borderValue = fc.constantFrom(...BORDER_VALUES);

describe('property: Progress radius', () => {
  it('round true: always the pill, 0.625rem x scale, whatever the ladder value', async () => {
    await fc.assert(
      fc.property(radiusValue, scaleArb, (step, scale) => {
        const v = radiusOf({ round: true, trackRadius: step });
        expect(v).not.toMatch(REM_LITERAL);
        expect(evalLength(v, scale)).toBeCloseTo(OLD_ROUND_REM * scale, 9);
      }),
      cfg,
    );
  });

  it('round true: the radius unit scales it, no other unit does', async () => {
    await fc.assert(
      fc.property(radiusValue, unitArb, (step, u) => {
        const v = radiusOf({ round: true, trackRadius: step });
        expect(evalLength(v, 1, scaledUnits(['radius'], u))).toBeCloseTo(OLD_ROUND_REM * u, 6);
        expect(evalLength(v, 1, scaledUnits(OTHER_FOR_RADIUS, u))).toBeCloseTo(OLD_ROUND_REM, 9);
      }),
      cfg,
    );
  });

  it('round false: value = radius unit x scale x step multiplier, and none is exactly 0', async () => {
    await fc.assert(
      fc.property(radiusValue, scaleArb, unitArb, (step, scale, u) => {
        const v = radiusOf({ round: false, trackRadius: step });
        if (step === 'none') {
          expect(v).toBe('0');
          return;
        }
        expect(v).toBe(resolveSize('radius', step as Size5, 1));
        expect(v).not.toMatch(REM_LITERAL);
        expect(evalLength(v, scale)).toBeCloseTo(0.375 * scale * STEP_MULTIPLIERS[step as Size5], 9);
        expect(evalLength(v, 1, scaledUnits(['radius'], u))).toBeCloseTo(0.375 * u * STEP_MULTIPLIERS[step as Size5], 6);
        expect(evalLength(v, 1, scaledUnits(OTHER_FOR_RADIUS, u))).toBeCloseTo(0.375 * STEP_MULTIPLIERS[step as Size5], 9);
      }),
      cfg,
    );
  });

  it('round false: strictly increasing along none < xs < ... < xl at any scale', async () => {
    await fc.assert(
      fc.property(scaleArb, (scale) => {
        const seq = PROGRESS_VALUES.map((s) => evalLength(radiusOf({ round: false, trackRadius: s }), scale));
        expect(seq).toHaveLength(6);
        for (let i = 1; i < seq.length; i++) expect(seq[i]).toBeGreaterThan(seq[i - 1]);
      }),
      cfg,
    );
  });

  it('round false vs true: the pill is never smaller than a ladder step up to md, at any scale', async () => {
    await fc.assert(
      fc.property(fc.constantFrom('none', 'xs', 'sm', 'md'), scaleArb, (step, scale) => {
        expect(evalLength(radiusOf({ round: true }), scale)).toBeGreaterThan(evalLength(radiusOf({ round: false, trackRadius: step }), scale));
      }),
      cfg,
    );
  });
});

describe('property: border width', () => {
  it('value = thickness unit x scale x step x 0.5, a hairline at md scale 1, tail unchanged', async () => {
    await fc.assert(
      fc.property(borderArb, fc.constantFrom(...BORDER_STEPS), scaleArb, unitArb, (b, step, scale, u) => {
        const v = borderOf(b, step);
        expect(v).not.toMatch(REM_LITERAL);
        expect(borderWidth(v, scale)).toBeCloseTo(0.125 * 0.5 * scale * STEP_MULTIPLIERS[step as Size3], 9);
        expect(borderWidth(v, 1, scaledUnits(['thickness'], u))).toBeCloseTo(0.125 * 0.5 * u * STEP_MULTIPLIERS[step as Size3], 6);
        expect(borderWidth(v, 1, scaledUnits(OTHER_FOR_BORDER, u))).toBeCloseTo(0.125 * 0.5 * STEP_MULTIPLIERS[step as Size3], 9);
      }),
      cfg,
    );
  });

  it('md at scale 1 is the old 0.0625rem', async () => {
    await fc.assert(
      fc.property(borderArb, (b) => {
        expect(borderWidth(borderOf(b, 'md'))).toBeCloseTo(OLD_BORDER_REM, 12);
      }),
      cfg,
    );
  });

  it('none is the bare word, anything else is three tokens', async () => {
    await fc.assert(
      fc.property(borderArb, borderValue, (b, step) => {
        const v = borderOf(b, step);
        if (step === 'none') expect(v).toBe('none');
        else expect(() => borderWidth(v)).not.toThrow();
      }),
      cfg,
    );
  });

  it('sm < md < lg at any scale', async () => {
    await fc.assert(
      fc.property(borderArb, scaleArb, (b, scale) => {
        const seq = BORDER_STEPS.map((s) => borderWidth(borderOf(b, s), scale));
        for (let i = 1; i < seq.length; i++) expect(seq[i]).toBeGreaterThan(seq[i - 1]);
      }),
      cfg,
    );
  });
});

describe('property: arbitrary stored values resolve to the field default and never throw', () => {
  const junk = fc.oneof(
    fc.string(),
    fc.string({ unit: 'binary' }),
    fc.constantFrom('sharp', 'rounded', 'pill', 'bordered', 'borderless', 'none', 'xs', 'xl', 'MD', ' md', 'constructor', '__proto__', 'toString', 'hasOwnProperty'),
    fc.integer(), fc.double(), fc.boolean(), fc.constant(null), fc.constant(undefined),
    fc.array(fc.string(), { maxLength: 2 }), fc.dictionary(fc.string(), fc.string(), { maxKeys: 2 }),
  );

  it('any trackRadius that is not on the ladder equals the md output (round false) and the pill (round true)', async () => {
    await fc.assert(
      fc.property(junk, (bad) => {
        fc.pre(!(typeof bad === 'string' && PROGRESS_VALUES.includes(bad)));
        expect(radiusOf({ round: false, trackRadius: bad })).toBe(resolveSize('radius', 'md', 1));
        expect(radiusOf({ round: true, trackRadius: bad })).toBe(radiusOf({ round: true, trackRadius: 'md' }));
      }),
      cfg,
    );
  });

  it("any borderStyle that is not none/sm/md/lg equals the md output", async () => {
    await fc.assert(
      fc.property(borderArb, junk, (b, bad) => {
        fc.pre(!(typeof bad === 'string' && BORDER_VALUES.includes(bad)));
        expect(borderOf(b, bad)).toBe(borderOf(b, 'md'));
      }),
      cfg,
    );
  });
});

describe('property: a sparse override emits only the touched variable, with the merged value', () => {
  it('Progress: any round and ladder value', async () => {
    await fc.assert(
      fc.property(fc.boolean(), radiusValue, (round, step) => {
        const sparse = getSparseVariables(sliceOf(PROGRESS.slice), { corner: setTo(cornerRaw(round, step)) } as never);
        expect(Object.keys(sparse)).toEqual([PROGRESS.variable]);
        expect(sparse[PROGRESS.variable]).toBe(radiusOf({ round, trackRadius: step }));
      }),
      cfg,
    );
  });

  it('borders: any valid value', async () => {
    await fc.assert(
      fc.property(borderArb, borderValue, (b, step) => {
        const sparse = getSparseVariables(sliceOf(b.slice), patchWith(b, step) as never);
        expect(Object.keys(sparse)).toEqual([b.variable]);
        expect(stripFallbacks(sparse[b.variable] as string)).toBe(borderOf(b, step));
      }),
      cfg,
    );
  });
});

describe('property: SSR output stays inert (LAWS.md T33)', () => {
  it('a value that is not a step never smuggles a declaration or a tag out of the root block', async () => {
    await fc.assert(
      fc.property(fc.string(), fc.string(), (a, b) => {
        const css = computeServerThemeCSS({}, { progress: { corner: setTo(cornerRaw(false, a)) }, hoverCard: { border: setTo({ step: b }) }, popup: { border: setTo({ step: `</style>${b}` }) } } as never).rootVariablesCSS;
        expect(css.toLowerCase()).not.toContain('</style');
        for (const line of rootSheetDeclarationLines(css)) expect(line).toMatch(/^ {2}--[\w-]+: [^;{}<>]*;$/);
      }),
      cfg,
    );
  });
});
