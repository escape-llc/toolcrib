/**
 * Law Z10 (#1275, rulings B1-B4): the Drawer header margin and radius across `detached`.
 *
 * Oracles (nothing is read from the Drawer's own output):
 *  - Z03: a resolved size is unit x --ai-scale x step multiplier x factor. The space
 *    unit is 0.5rem (the unit-scale `md` space unit stated in the #1275 contract and
 *    asserted in scaleModes.law.test.ts), the multiplier is STEP_MULTIPLIERS[step];
 *  - the detached inset is four factors [1.5, 1.5, 1, 1.5] (top, right, bottom, left),
 *    `none` taken as `md`; the non-detached margin is [0, 0, 2, 0], `none` gives zeros
 *    (ruling B3; previous default: the pre-#1208 literal 0.75rem 0.75rem 0.5rem 0.75rem);
 *  - the radius is `var(--ai-radius-md)` iff detached, else `0`.
 * Scope (B2): `none` plus Size5, crossed with `detached`. Unknown values are out of scope.
 * Values are evaluated numerically with the independent evaluator, then compared.
 */
import { describe, it, expect } from 'vitest';
import { getDrawerVariables, defaultDrawerState, drawerGrouped, type DrawerHeaderMargin } from '../components/Overlay/DrawerSlice';
import { STEP_MULTIPLIERS, SIZE5_STEPS } from '../theme/scale';
import { evalTokens } from './testUtils/spacingFields';

const SPACE_UNIT_REM = 0.5;
const DETACHED_FACTORS = [1.5, 1.5, 1, 1.5];
const PLAIN_FACTORS = [0, 0, 2, 0];
const STEPS: DrawerHeaderMargin[] = ['none', ...SIZE5_STEPS];
const SCALES = [1, 2, 0.5];

// The header is one sum (#1307): a detached header with no margin is not a state, so `none` + detached is
// normalized into the group, which is where "none resolves to md" now lives.
const vars = (headerMargin: DrawerHeaderMargin, detached: boolean) =>
  getDrawerVariables({ ...defaultDrawerState, header: drawerGrouped.groups.header.normalize({ detached, margin: headerMargin }) });

/** The four margin tokens, evaluated to rem at a scale. Throws on an empty parse. */
function margin(headerMargin: DrawerHeaderMargin, detached: boolean, scale: number): number[] {
  const raw = vars(headerMargin, detached)['--ai-drawer-header-margin'];
  const tokens = evalTokens(raw, scale);
  if (tokens.length !== 4) throw new Error(`expected four margin tokens, got ${tokens.length} from: ${raw}`);
  return tokens;
}

function expected(headerMargin: DrawerHeaderMargin, detached: boolean, scale: number): number[] {
  const effective = detached && headerMargin === 'none' ? 'md' : headerMargin;
  const step = effective === 'none' ? 0 : STEP_MULTIPLIERS[effective];
  const factors = detached ? DETACHED_FACTORS : PLAIN_FACTORS;
  return factors.map((f) => SPACE_UNIT_REM * scale * step * f);
}

describe('Z10: detached header margin is the detached inset at the chosen step (none resolves to md)', () => {
  for (const scale of SCALES) {
    for (const step of STEPS) {
      for (const detached of [true, false]) {
        it(`Z10 headerMargin=${step} detached=${detached} scale=${scale}`, () => {
          const got = margin(step, detached, scale);
          const want = expected(step, detached, scale);
          got.forEach((n, i) => expect(n, `token ${i}`).toBeCloseTo(want[i], 9));
        });
      }
    }
  }

  it('Z10 the md detached row is the pre-#1208 literal 0.75rem 0.75rem 0.5rem 0.75rem', () => {
    expect(margin('md', true, 1).map((n) => n * 16)).toEqual([12, 12, 8, 12]);
    // `none` detached is the same row
    expect(margin('none', true, 1).map((n) => n * 16)).toEqual([12, 12, 8, 12]);
  });

  it('Z10 a detached header margin is never 0, for every step including none', () => {
    for (const step of STEPS) {
      for (const n of margin(step, true, 1)) expect(n, step).toBeGreaterThan(0);
    }
  });

  it('Z10 detached with none equals detached with md (none resolves to md)', () => {
    expect(vars('none', true)['--ai-drawer-header-margin']).toBe(vars('md', true)['--ai-drawer-header-margin']);
  });

  it('Z10 detached margins are strictly increasing in the step', () => {
    for (let i = 1; i < SIZE5_STEPS.length; i++) {
      const lo = margin(SIZE5_STEPS[i - 1], true, 1);
      const hi = margin(SIZE5_STEPS[i], true, 1);
      lo.forEach((n, k) => expect(hi[k]).toBeGreaterThan(n));
    }
  });

  it('Z10 without detached, none gives four zeros', () => {
    expect(margin('none', false, 1)).toEqual([0, 0, 0, 0]);
  });
});

describe('Z10: the header radius is var(--ai-radius-md) iff detached', () => {
  for (const step of STEPS) {
    it(`Z10 headerMargin=${step}`, () => {
      expect(vars(step, true)['--ai-drawer-header-border-radius']).toBe('var(--ai-radius-md)');
      expect(vars(step, false)['--ai-drawer-header-border-radius']).toBe('0');
    });
  }
});
