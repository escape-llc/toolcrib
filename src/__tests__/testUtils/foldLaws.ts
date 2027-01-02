/**
 * The generic law harness for a fold domain (spike #1307): one call checks, for any `Domain<S, M>`,
 *  - identity:      concat(empty, a) = a = concat(a, empty), and act(s, empty) = s;
 *  - associativity: concat(concat(a, b), c) = concat(a, concat(b, c));
 *  - action:        act(act(s, a), b) = act(s, concat(a, b)).
 * Run it inside a `describe`; it registers its own `it`s.
 */
import { it, expect } from 'vitest';
import * as fc from 'fast-check';
import type { Domain } from '../../theme/fold';

/** `toEqual` as a predicate: ignores prototypes (fast-check records have none), recursive. */
function structurallyEqual<T>(a: T, b: T): boolean {
  try {
    expect(a).toEqual(b);
    return true;
  } catch {
    return false;
  }
}

export interface FoldLawOptions<S, M> {
  numRuns?: number;
  seed?: number;
  /** Equality on `M`. Default: `toEqual`. `null` skips the `M`-level laws (functions: the action laws still cover them extensionally). */
  eqM?: ((a: M, b: M) => boolean) | null;
  eqS?: (a: S, b: S) => boolean;
}

export function checkFoldLaws<S, M>(
  domain: Domain<S, M>,
  arbS: fc.Arbitrary<S>,
  arbM: fc.Arbitrary<M>,
  options: FoldLawOptions<S, M> = {},
): void {
  const { numRuns = 200, seed = 20261214, eqM = structurallyEqual, eqS = structurallyEqual } = options;
  const cfg = { numRuns, seed };
  const { monoid, act } = domain;
  const mEq = eqM ?? (() => true);

  it('identity: empty is a two-sided identity of concat', async () => {
    await fc.assert(
      fc.property(arbM, (a) => {
        expect(mEq(monoid.concat(monoid.empty, a), a)).toBe(true);
        expect(mEq(monoid.concat(a, monoid.empty), a)).toBe(true);
      }),
      cfg,
    );
  });

  it('associativity: concat(concat(a, b), c) = concat(a, concat(b, c))', async () => {
    await fc.assert(
      fc.property(arbM, arbM, arbM, (a, b, c) => {
        expect(mEq(monoid.concat(monoid.concat(a, b), c), monoid.concat(a, monoid.concat(b, c)))).toBe(true);
      }),
      cfg,
    );
  });

  it('action identity: act(s, empty) = s', async () => {
    await fc.assert(
      fc.property(arbS, (s) => {
        expect(eqS(act(s, monoid.empty), s)).toBe(true);
      }),
      cfg,
    );
  });

  it('action: act(act(s, a), b) = act(s, concat(a, b))', async () => {
    await fc.assert(
      fc.property(arbS, arbM, arbM, (s, a, b) => {
        expect(eqS(act(act(s, a), b), act(s, monoid.concat(a, b)))).toBe(true);
      }),
      cfg,
    );
  });
}
