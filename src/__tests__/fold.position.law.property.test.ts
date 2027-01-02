/**
 * LAWS.md T98 (the fold laws for position; `reset` is a right zero).
 * Spike #1307: a position domain (Splitter layout, UIGroup) is `Option<Option<P>>` on the fold core:
 * `keep` is the identity, `set` replaces, `reset` clears. The spec called `reset` a "left zero"; coded, it is a
 * RIGHT zero of `concat` (a later `set` still wins), pinned below.
 */
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { positionDomain, RESET_POSITION } from '../components/shared/positionDomain';
import { run, type LastOrReset } from '../theme/fold';
import { checkFoldLaws } from './testUtils/foldLaws';

type P = { id: number };
const domain = positionDomain<P>();
const arbP = fc.record({ id: fc.integer({ min: 0, max: 5 }) });
const arbS = fc.option(arbP, { nil: undefined }).map((p) => p ?? null);
const arbM: fc.Arbitrary<LastOrReset<P>> = fc.oneof(
  fc.constant<LastOrReset<P>>({ kind: 'keep' }),
  fc.constant<LastOrReset<P>>({ kind: 'reset' }),
  arbP.map((value): LastOrReset<P> => ({ kind: 'set', value })),
);
const cfg = { seed: 20261214, numRuns: 200 } as const;

describe('fold.position: Option<Option<P>> with reset', () => {
  checkFoldLaws(domain, arbS, arbM);

  it('reset is a right zero: concat(x, reset) = reset, and act(s, reset) = None for every s', async () => {
    await fc.assert(
      fc.property(arbM, arbS, (x, s) => {
        expect(domain.monoid.concat(x, RESET_POSITION)).toEqual(RESET_POSITION);
        expect(domain.act(s, RESET_POSITION)).toBeNull();
      }),
      cfg,
    );
  });

  it('reset is NOT a left zero: an inner set after a reset wins (the spec said left zero)', () => {
    expect(domain.monoid.concat(RESET_POSITION, { kind: 'set', value: { id: 1 } })).toEqual({ kind: 'set', value: { id: 1 } });
  });

  it('a position is the last set after the last reset, or the last set; a reset clears everything before it', async () => {
    await fc.assert(
      fc.property(fc.array(arbM), (path) => {
        const lastNonKeep = [...path].reverse().find((m) => m.kind !== 'keep');
        const expected = lastNonKeep?.kind === 'set' ? lastNonKeep.value : null;
        expect(run(domain, path)).toEqual(expected);
      }),
      cfg,
    );
  });
});
