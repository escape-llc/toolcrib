/**
 * Issue #1242 (campaign #1202, step 5): the step spread tables and `normalizeStepFactors`.
 *
 * Oracles: the issue's owner rulings and the step 0b rulings, nothing read from the
 * implementation. Sources per law:
 *  - bands, grid, decimals and kits: the ruled numbers (pinned ONCE, in the "ruled numbers"
 *    test; every other test states a structural law over the tables, not a number);
 *  - gaps >= 0.15 counting md = 1 as a point band: ruling text "disjoint bands on a 0.05 grid
 *    with gaps of at least 0.15";
 *  - normalization: step 0b ruling 2 (raw value band-checked inclusively FIRST, an out-of-band
 *    value falls back to that step's default, never clamped; only then half-up rounding on the
 *    0.05 grid via integer indices; fallback per factor; typeof number only; md never read).
 *
 * API choices made here (the contract names no shape; for the arbiter to confirm):
 *  - `STEP_BANDS` is `Record<'xs'|'sm'|'lg'|'xl', { min: number; max: number }>`;
 *  - `STEP_GRID` is the number 0.05 and `STEP_DECIMALS` the number 2;
 *  - `STEP_KITS` is `Record<'default'|'tight'|'wide'|'linear'|'min'|'max', {xs,sm,lg,xl}>`;
 *  - `normalizeStepFactors` returns `{ xs, sm, md: 1, lg, xl }` (ruling 1), keys in ladder order.
 */
import { describe, it, expect } from 'vitest';
import { STEP_BANDS, STEP_GRID, STEP_KITS, STEP_DECIMALS, STEP_MULTIPLIERS, normalizeStepFactors } from '../theme/scale';
import { defaultParameters } from '../theme/defaultParameters';

const FOUR = ['xs', 'sm', 'lg', 'xl'] as const;
const LADDER = ['xs', 'sm', 'md', 'lg', 'xl'] as const;
const EPS = 1e-9;
const DEFAULT = { xs: 0.5, sm: 0.75, lg: 1.5, xl: 2 }; // the ruled default kit, used only by the ruled-numbers pin below

const onGrid = (v: number) => Math.abs(Math.round(v / STEP_GRID) * STEP_GRID - v) < EPS && Number(v.toFixed(STEP_DECIMALS)) === v;
const four = (n: Record<string, number>) => ({ xs: n.xs, sm: n.sm, lg: n.lg, xl: n.xl });

describe('ruled numbers (the one place the numbers are pinned)', () => {
  it('bands xs 0.25-0.60, sm 0.75-0.85, lg 1.15-1.60, xl 1.75-3.00; grid 0.05; 2 decimals; the six kits', () => {
    expect(STEP_BANDS).toEqual({
      xs: { min: 0.25, max: 0.6 },
      sm: { min: 0.75, max: 0.85 },
      lg: { min: 1.15, max: 1.6 },
      xl: { min: 1.75, max: 3 },
    });
    expect(STEP_GRID).toBe(0.05);
    expect(STEP_DECIMALS).toBe(2);
    expect(STEP_KITS).toEqual({
      default: { xs: 0.5, sm: 0.75, lg: 1.5, xl: 2 },
      tight: { xs: 0.6, sm: 0.85, lg: 1.15, xl: 1.75 },
      wide: { xs: 0.3, sm: 0.75, lg: 1.6, xl: 3 },
      linear: { xs: 0.5, sm: 0.75, lg: 1.25, xl: 1.75 },
      min: { xs: 0.25, sm: 0.75, lg: 1.15, xl: 1.75 },
      max: { xs: 0.6, sm: 0.85, lg: 1.6, xl: 3 },
    });
  });
});

describe('bands are disjoint, with gaps of at least 0.15, counting md = 1 as a point band', () => {
  it('each band is non-empty and its edges are on the grid', () => {
    for (const s of FOUR) {
      expect(STEP_BANDS[s].min, s).toBeLessThanOrEqual(STEP_BANDS[s].max);
      expect(onGrid(STEP_BANDS[s].min), `${s} min`).toBe(true);
      expect(onGrid(STEP_BANDS[s].max), `${s} max`).toBe(true);
    }
  });

  it('walking xs, sm, md(1), lg, xl: every neighbouring gap is at least 0.15', () => {
    const edges = [STEP_BANDS.xs, STEP_BANDS.sm, { min: 1, max: 1 }, STEP_BANDS.lg, STEP_BANDS.xl];
    for (let i = 1; i < edges.length; i++) {
      expect(edges[i].min - edges[i - 1].max, `${LADDER[i - 1]} to ${LADDER[i]}`).toBeGreaterThanOrEqual(0.15 - EPS);
    }
  });
});

describe('every kit is inside the bands (inclusive) and on the grid; md is 1', () => {
  // the kit names are the ruling's, listed here so each kit gets its own test even if the table is absent
  const names = ['default', 'tight', 'wide', 'linear', 'min', 'max'];
  it('there are exactly the six ruled kits', () => {
    expect(Object.keys(STEP_KITS).sort()).toEqual([...names].sort());
  });

  for (const name of names) {
    it(`${name}: exactly the four keys xs, sm, lg, xl, each in band and on the grid`, () => {
      const kit = (STEP_KITS as Record<string, Record<string, number>>)[name];
      expect(Object.keys(kit).sort()).toEqual(['lg', 'sm', 'xl', 'xs']);
      for (const s of FOUR) {
        expect(kit[s], `${name}.${s}`).toBeGreaterThanOrEqual(STEP_BANDS[s].min - EPS);
        expect(kit[s], `${name}.${s}`).toBeLessThanOrEqual(STEP_BANDS[s].max + EPS);
        expect(onGrid(kit[s]), `${name}.${s} on grid`).toBe(true);
      }
    });

    it(`${name}: normalization leaves it unchanged, with md exactly 1`, () => {
      const kit = (STEP_KITS as Record<string, Record<string, number>>)[name];
      expect(normalizeStepFactors(kit)).toEqual({ ...four(kit), md: 1 });
      expect(normalizeStepFactors(kit).md).toBe(1);
    });
  }

  it('the kits are pairwise distinct', () => {
    const seen = new Set<string>();
    for (const name of names) {
      const kit = (STEP_KITS as Record<string, Record<string, number>>)[name];
      seen.add(JSON.stringify(FOUR.map((s) => kit[s])));
    }
    expect(seen.size).toBe(names.length);
  });
});

describe('the default kit is the single source', () => {
  it('defaultParameters.stepFactors is the default kit, with exactly four keys', () => {
    expect(defaultParameters.stepFactors).toEqual(STEP_KITS.default);
    expect(Object.keys(defaultParameters.stepFactors).sort()).toEqual(['lg', 'sm', 'xl', 'xs']);
  });

  it('STEP_MULTIPLIERS is the default kit plus md 1 (same values and export as before)', () => {
    expect(STEP_MULTIPLIERS).toEqual({ ...STEP_KITS.default, md: 1 });
    expect(STEP_MULTIPLIERS).toEqual({ xs: 0.5, sm: 0.75, md: 1, lg: 1.5, xl: 2 });
  });
});

describe('normalizeStepFactors: input shape', () => {
  const full = { ...DEFAULT, md: 1 };

  it.each([
    ['undefined', undefined],
    ['null', null],
    ['a number', 3],
    ['a string', '0.5'],
    ['a boolean', true],
    ['an array', [0.3, 0.8, 1.2, 2.5]],
    ['an empty array', []],
  ])('%s gives the full default kit', (_n, input) => {
    expect(normalizeStepFactors(input)).toEqual(full);
  });

  it('an empty object gives the full default kit', () => {
    expect(normalizeStepFactors({})).toEqual(full);
  });

  it('a valid object is returned as the same four numbers plus md 1', () => {
    expect(normalizeStepFactors({ xs: 0.3, sm: 0.8, lg: 1.2, xl: 2.5 })).toEqual({ xs: 0.3, sm: 0.8, md: 1, lg: 1.2, xl: 2.5 });
  });

  it('keys come out in ladder order xs, sm, md, lg, xl and no others', () => {
    expect(Object.keys(normalizeStepFactors({ xl: 2.5, lg: 1.2, sm: 0.8, xs: 0.3, extra: 7 }))).toEqual(['xs', 'sm', 'md', 'lg', 'xl']);
  });

  it('md is never read from the input', () => {
    for (const md of [5, 0, 0.5, 1, 1.5, 'x', null, NaN]) {
      expect(normalizeStepFactors({ xs: 0.3, md }).md, String(md)).toBe(1);
    }
  });

  it('never throws, whatever the input', () => {
    const weird: unknown[] = [
      Symbol('x'), () => 1, new Date(), /x/, new Map(), Object.create(null), { xs: {} }, { xs: [0.3] }, { xs: () => 0.3 },
      { xs: Symbol('x') }, { xs: 10n }, { xs: new Number(0.3) }, 10n,
    ];
    for (const w of weird) expect(() => normalizeStepFactors(w)).not.toThrow();
  });
});

describe('normalizeStepFactors: a bad factor falls back to that step\'s default (typeof number only)', () => {
  const bad: Array<[string, unknown]> = [
    ['a numeric string', '0.3'],
    ['NaN', NaN],
    ['Infinity', Infinity],
    ['-Infinity', -Infinity],
    ['null', null],
    ['undefined', undefined],
    ['a boxed Number', new Number(0.3)],
    ['a boolean', true],
    ['an object', {}],
    ['an array', [0.3]],
    ['a bigint', 3n],
  ];
  for (const [label, v] of bad) {
    it(`xs ${label}: default 0.5, and the other factors are kept`, () => {
      expect(normalizeStepFactors({ xs: v, sm: 0.8, lg: 1.2, xl: 2.5 })).toEqual({ xs: 0.5, sm: 0.8, md: 1, lg: 1.2, xl: 2.5 });
    });
  }

  it('fallback is per factor, never the whole object', () => {
    expect(normalizeStepFactors({ xs: 0.3, sm: 99, lg: 1.2, xl: 'x' })).toEqual({ xs: 0.3, sm: 0.75, md: 1, lg: 1.2, xl: 2 });
    expect(normalizeStepFactors({ xs: 0.3 })).toEqual({ xs: 0.3, sm: 0.75, md: 1, lg: 1.5, xl: 2 });
    expect(normalizeStepFactors({ xl: 3 })).toEqual({ xs: 0.5, sm: 0.75, md: 1, lg: 1.5, xl: 3 });
  });
});

describe('normalizeStepFactors: the band check is on the RAW value, inclusive on both edges; out of band falls back, never clamps', () => {
  const cases: Array<[keyof typeof DEFAULT, number, number]> = [
    // [step, raw, expected]
    ['xs', 0.25, 0.25], ['xs', 0.6, 0.6], ['xs', 0.2499, DEFAULT.xs], ['xs', 0.6001, DEFAULT.xs], ['xs', 0.61, DEFAULT.xs],
    ['xs', 0, DEFAULT.xs], ['xs', -0.3, DEFAULT.xs], ['xs', 1, DEFAULT.xs],
    ['sm', 0.75, 0.75], ['sm', 0.85, 0.85], ['sm', 0.7499, DEFAULT.sm], ['sm', 0.8501, DEFAULT.sm], ['sm', 1, DEFAULT.sm],
    ['lg', 1.15, 1.15], ['lg', 1.6, 1.6], ['lg', 1.1499, DEFAULT.lg], ['lg', 1.6001, DEFAULT.lg], ['lg', 1, DEFAULT.lg],
    ['xl', 1.75, 1.75], ['xl', 3, 3], ['xl', 1.7499, DEFAULT.xl], ['xl', 3.0001, DEFAULT.xl], ['xl', 100, DEFAULT.xl],
  ];
  for (const [step, raw, expected] of cases) {
    it(`${step} ${raw} -> ${expected}`, () => {
      expect(normalizeStepFactors({ [step]: raw })[step]).toBe(expected);
    });
  }

  it('a value that would round INTO the band from outside is still out (0.61 xs; 0.625 xs), not rounded then accepted', () => {
    // 0.625 is the ruling's own tie example, but it lies outside every band: band check comes first.
    expect(normalizeStepFactors({ xs: 0.625 }).xs).toBe(DEFAULT.xs);
    expect(normalizeStepFactors({ xs: 0.61 }).xs).toBe(DEFAULT.xs);
  });

  it('a value that would round OUT of the band is impossible: every in-band raw lands in band (edges are on the grid)', () => {
    expect(normalizeStepFactors({ xs: 0.2501 }).xs).toBe(0.25);
    expect(normalizeStepFactors({ xs: 0.5999 }).xs).toBe(0.6);
    expect(normalizeStepFactors({ xl: 2.9999 }).xl).toBe(3);
    expect(normalizeStepFactors({ lg: 1.1501 }).lg).toBe(1.15);
  });
});

describe('normalizeStepFactors: in-band off-grid values round half up on the 0.05 grid, to at most 2 decimals', () => {
  // Ties chosen exactly representable in binary (k/8), so the tie is a real tie: v * 20 = n + 0.5.
  const ties: Array<[keyof typeof DEFAULT, number, number]> = [
    ['xs', 0.375, 0.4], ['lg', 1.375, 1.4], ['xl', 1.875, 1.9], ['xl', 2.125, 2.15], ['xl', 2.375, 2.4], ['xl', 2.625, 2.65], ['xl', 2.875, 2.9],
  ];
  for (const [step, raw, expected] of ties) {
    it(`tie ${step} ${raw} rounds half up to ${expected}`, () => {
      expect(normalizeStepFactors({ [step]: raw })[step]).toBe(expected);
    });
  }

  const nearest: Array<[keyof typeof DEFAULT, number, number]> = [
    ['xs', 0.52, 0.5], ['xs', 0.53, 0.55], ['xs', 0.26, 0.25], ['xs', 0.34, 0.35], ['sm', 0.77, 0.75], ['sm', 0.78, 0.8], ['sm', 0.83, 0.85],
    ['lg', 1.22, 1.2], ['lg', 1.23, 1.25], ['lg', 1.58, 1.6], ['xl', 2.51, 2.5], ['xl', 2.99, 3], ['xl', 1.76, 1.75],
  ];
  for (const [step, raw, expected] of nearest) {
    it(`${step} ${raw} rounds to ${expected}`, () => {
      expect(normalizeStepFactors({ [step]: raw })[step]).toBe(expected);
    });
  }

  it('the result is the 2-decimal number itself, not a float artefact (so a JSON round trip is deep-equal)', () => {
    const n = normalizeStepFactors({ xs: 0.35, sm: 0.8, lg: 1.35, xl: 2.45 });
    expect(JSON.parse(JSON.stringify(n))).toEqual(n);
    for (const s of FOUR) expect(String(n[s]).replace(/^\d+\.?/, '').length, s).toBeLessThanOrEqual(2);
    const off = normalizeStepFactors({ xs: 0.3499999, sm: 0.8000001, lg: 1.3500001, xl: 2.4500001 });
    expect(JSON.parse(JSON.stringify(off))).toEqual(off);
    expect(off).toEqual({ xs: 0.35, sm: 0.8, md: 1, lg: 1.35, xl: 2.45 });
  });
});

describe('normalizeStepFactors: idempotent and strictly increasing', () => {
  it('normalizing a normalized result (md key included) changes nothing', () => {
    for (const input of [undefined, {}, { xs: 0.53, sm: 99, lg: 1.23, xl: 'x' }, STEP_KITS.wide, STEP_KITS.max]) {
      const once = normalizeStepFactors(input);
      expect(normalizeStepFactors(once)).toEqual(once);
    }
  });

  it('is strictly increasing xs < sm < md < lg < xl, even for the extreme in-band choices', () => {
    for (const input of [STEP_KITS.max, STEP_KITS.min, { xs: 0.6, sm: 0.75, lg: 1.15, xl: 1.75 }, { xs: 0.25, sm: 0.85, lg: 1.6, xl: 3 }]) {
      const n = normalizeStepFactors(input);
      const seq = LADDER.map((s) => n[s]);
      for (let i = 1; i < seq.length; i++) expect(seq[i], `${LADDER[i]}`).toBeGreaterThan(seq[i - 1]);
    }
  });
});
