/**
 * LAWS.md Z08 (`round: true` gives `50%` for every radius; otherwise the radius ladder).
 * Issue #1244, property laws over generated inputs, fixed seed 20261244.
 * Oracles: the contract (round true => exactly `50%`; otherwise the radius ladder
 * via resolveSize, none = `0`; unknown radius => default step md; non-boolean
 * round => default true; never throw) and the ratio law against STEP_MULTIPLIERS.
 */
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { getSparseVariables } from '../theme/slice';
import { setTo } from '../theme/patchAlgebra';
import { cornerRaw } from './testUtils/slicesBatch6';
import { STEP_MULTIPLIERS, resolveSize, type Size5, type SizeNone } from '../theme/scale';
import { computeServerThemeCSS } from '../theme/serverThemeCSS';
import { evalLength } from './testUtils/radiusBorderFields';
import { AVATAR, AVATAR_VALUES, AVATAR_STEPS, REM_LITERAL, sliceOf, avatarRadius, avatarRadiusRaw } from './testUtils/avatarFields';

const cfg = { seed: 20261244, numRuns: 300 } as const;

const validRadius = fc.constantFrom(...AVATAR_VALUES);
const scaleArb = fc.double({ min: 0.1, max: 4, noNaN: true, noDefaultInfinity: true });
/** Anything at all: valid values, near misses, junk of every JSON shape. */
const anything = fc.oneof(
  validRadius,
  fc.string(),
  fc.constantFrom(undefined, null, 0, 1, -1, NaN, true, false, 'true', 'false', 'MD', ' md', 'constructor', '__proto__'),
  fc.integer(),
  fc.array(fc.anything(), { maxLength: 2 }),
  fc.object({ maxDepth: 1 }),
);

const isOk = (v: unknown): v is string => typeof v === 'string' && v !== '';

describe('property: Avatar radius over arbitrary (radius, round)', () => {
  it('never throws, and always emits a non-empty string', async () => {
    await fc.assert(
      fc.property(anything, anything, (radius, round) => {
        const v = avatarRadius({ radius, round });
        expect(isOk(v)).toBe(true);
      }),
      cfg,
    );
  });

  it('the output is 50% iff round === true (a boolean), otherwise a calc/0 ladder value', async () => {
    await fc.assert(
      fc.property(anything, anything, (radius, round) => {
        const v = avatarRadius({ radius, round });
        // a non-boolean round is the default, true
        const effectiveRound = typeof round === 'boolean' ? round : true;
        if (effectiveRound) expect(v).toBe('50%');
        else {
          expect(v).not.toBe('50%');
          expect(v === '0' || /^calc\(/.test(v), v).toBe(true);
        }
      }),
      cfg,
    );
  });

  it('never contains a rem literal, including 0rem, and never smuggles a declaration or tag', async () => {
    await fc.assert(
      fc.property(anything, anything, (radius, round) => {
        const v = avatarRadius({ radius, round });
        expect(v).not.toMatch(REM_LITERAL);
        expect(v).not.toMatch(/0rem/);
        expect(v).not.toMatch(/[;{}<>]/);
      }),
      cfg,
    );
  });

  it('round === false: valid radius gives resolveSize, anything else gives the default step', async () => {
    await fc.assert(
      fc.property(anything, (radius) => {
        const v = avatarRadius({ round: false, radius });
        const valid = typeof radius === 'string' && AVATAR_VALUES.includes(radius);
        expect(v).toBe(resolveSize('radius', (valid ? radius : 'md') as Size5 | SizeNone, 1));
      }),
      cfg,
    );
  });

  it('round === true: the value is independent of the radius', async () => {
    await fc.assert(
      fc.property(anything, (radius) => {
        expect(avatarRadius({ round: true, radius })).toBe('50%');
      }),
      cfg,
    );
  });

  it('round false: linear in --ai-scale and the ratio law holds', async () => {
    await fc.assert(
      fc.property(fc.constantFrom(...AVATAR_STEPS), scaleArb, (step, k) => {
        const v = avatarRadius({ round: false, radius: step });
        const md = evalLength(avatarRadius({ round: false, radius: 'md' }), k);
        expect(evalLength(v, k) / md).toBeCloseTo(STEP_MULTIPLIERS[step as Size5], 9);
        expect(evalLength(v, k)).toBeCloseTo(evalLength(v, 1) * k, 9);
      }),
      cfg,
    );
  });

  it('a persisted state without the merged default gives the same answer as with it', async () => {
    await fc.assert(
      fc.property(anything, anything, (radius, round) => {
        expect(avatarRadiusRaw({ radius, round })).toBe(avatarRadius({ radius, round }));
      }),
      cfg,
    );
  });

  it('getSparseVariables agrees with the full output for any provided pair', async () => {
    await fc.assert(
      fc.property(anything, anything, (radius, round) => {
        // a constant patch of the corner the pair describes (#1308 step 7 batch 6: the pair is the old flat description)
        const sparse = getSparseVariables(sliceOf(AVATAR.slice), { corner: setTo(cornerRaw(round, radius)) } as never);
        expect(sparse[AVATAR.variable]).toBe(avatarRadius({ radius, round }));
        expect(Object.keys(sparse)).toEqual([AVATAR.variable]);
      }),
      cfg,
    );
  });

  it('SSR emits the same string as the slice for every valid pair, with no smuggling for junk', async () => {
    await fc.assert(
      fc.property(anything, anything, (radius, round) => {
        const css = computeServerThemeCSS({}, { [AVATAR.slice]: { corner: setTo(cornerRaw(round, radius)) } } as never).rootVariablesCSS;
        const m = new RegExp(`${AVATAR.variable}\\s*:\\s*([^;}]+)`).exec(css);
        expect(m).not.toBeNull();
        expect(m![1].trim()).toBe(avatarRadius({ radius, round }));
        expect(css.toLowerCase()).not.toContain('</style');
      }),
      { ...cfg, numRuns: 100 },
    );
  });
});
