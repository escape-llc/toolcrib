/**
 * LAWS.md T98 (identity, associativity and action hold for the subtheme domain's fold).
 * Spike #1307: the style domain's subtheme is `Last<Option<SubthemeName>>`, restated on the fold core.
 * T80 ("there is no way to clear an outer subtheme") is a theorem: no contribution maps `Some x` to `None`.
 */
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { subthemeDomain } from '../theme/subthemeDomain';
import { fold, run } from '../theme/fold';
import type { SubthemeName } from '../theme/subtheme';
import { checkFoldLaws } from './testUtils/foldLaws';

const NAMES: SubthemeName[] = ['error', 'success', 'warning', 'info'];
const arbName = fc.constantFrom<SubthemeName>(...NAMES);
const arbOption = fc.option(arbName, { nil: undefined });

describe('fold.subtheme: Last<Option<SubthemeName>>', () => {
  checkFoldLaws(subthemeDomain, arbOption, arbOption);

  it('T80: no contribution m has act(Some x, m) = None (exhaustive: M is finite)', () => {
    const everyM: (SubthemeName | undefined)[] = [undefined, ...NAMES];
    for (const x of NAMES) for (const m of everyM) expect(subthemeDomain.act(x, m)).not.toBeUndefined();
  });

  it('T80 on a path: once Some, every extension of the path is Some', async () => {
    await fc.assert(
      fc.property(fc.array(arbOption), arbName, fc.array(arbOption), (before, x, after) => {
        expect(run(subthemeDomain, [...before, x, ...after])).not.toBeUndefined();
      }),
      { seed: 20261214, numRuns: 200 },
    );
  });

  it('the innermost defined subtheme wins, and fold(concat) agrees with run(act)', async () => {
    await fc.assert(
      fc.property(fc.array(arbOption), (path) => {
        const defined = path.filter((p): p is SubthemeName => p !== undefined);
        expect(run(subthemeDomain, path)).toBe(defined[defined.length - 1]);
        expect(fold(subthemeDomain.monoid, path)).toBe(defined[defined.length - 1]);
      }),
      { seed: 20261214, numRuns: 200 },
    );
  });
});
