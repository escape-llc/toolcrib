/**
 * Spike #1307, "new finding", now ruled by the spike (the owner may reverse it): instance overrides are
 * INSTANCE-SCOPED. A Card's `overrides` reach that Card and not a Card nested inside it: each grouped-slice
 * instance publishes the groups it overrides, and a descendant of the same slice that does not override one of
 * them re-emits the theme's value for it (see `theme/instanceScope.tsx`). The instance override is a right zero
 * for the descendant domain.
 *
 * This file was the documenting test of the leak (it asserted the inner Card.Content resolved the OUTER override).
 * It is now the law: an inner Card with no overrides renders the same variables with and without an overridden
 * outer Card. The generic law over every grouped slice, and the portals, are in `instanceScope.law.property.test.tsx`.
 *
 * Note: the issue text says `Card.Body`; the slot that reads `var(--ai-card-padding)` is `Card.Content`.
 */
import { describe, it, expect, afterEach } from 'vitest';
import * as fc from 'fast-check';
import { render, cleanup } from '@testing-library/react';
import { Card } from '../components/Card/Card';
import { ThemeProvider } from '../theme/themeContext';
import { setTo } from '../theme/patchAlgebra';
import { cardGrouped } from '../components/Card/CardSlice';
import { GROUP_ARBS } from './testUtils/groupedSliceArbs';
import { effectiveVars, themeVarsOf, constPatch } from './testUtils/effectiveVars';

afterEach(cleanup);

const THEME = { card: { spacing: { step: 'sm' } } } as const;
const themed = (ui: React.ReactNode) => (
  <ThemeProvider initialParameters={{ separation: 'border' }} initialSliceStates={{ card: constPatch(THEME.card) } as never}>
    {ui}
  </ThemeProvider>
);
const names = Object.values(cardGrouped.groups).flatMap((g) => [...g.vars]);
const themeVars = themeVarsOf(cardGrouped, THEME.card);

const patchArb = fc.record(GROUP_ARBS.card, { requiredKeys: [] }).map(constPatch);

describe('instance-scoped overrides: an inner Card does not inherit an outer Card override', () => {
  it('the case that was the leak: the inner Card.Content resolves --ai-card-padding to the THEME, not the outer override', () => {
    const { getByText } = render(
      themed(
        <Card overrides={{ spacing: setTo({ step: 'xl' }) }}>
          <Card>
            <Card.Content>x</Card.Content>
          </Card>
        </Card>,
      ),
    );
    const content = getByText('x');
    const inner = content.parentElement as HTMLElement;
    const outer = inner.parentElement as HTMLElement;
    const xl = cardGrouped.theme.getCSSVariables({ ...cardGrouped.defaultState, spacing: { step: 'xl' } })['--ai-card-padding'];

    expect(outer.style.getPropertyValue('--ai-card-padding')).toBe(xl);
    // the inner Card re-emits the theme's value on its own root
    expect(inner.style.getPropertyValue('--ai-card-padding')).toBe(themeVars['--ai-card-padding']);
    expect(effectiveVars(content, names, themeVars)['--ai-card-padding']).toBe(themeVars['--ai-card-padding']);
    expect(themeVars['--ai-card-padding']).not.toBe(xl);
    // #1308 step 6: the added inset site follows the same rule (it is on the same group and in `names`).
    expect(names).toContain('--ai-card-inset');
    expect(inner.style.getPropertyValue('--ai-card-inset')).toBe(themeVars['--ai-card-inset']);
    expect(effectiveVars(content, names, themeVars)['--ai-card-inset']).toBe(themeVars['--ai-card-inset']);
    expect(themeVars['--ai-card-inset']).not.toBe(outer.style.getPropertyValue('--ai-card-inset'));
  });

  it('LAW: an inner Card with no overrides renders the same variables with and without an overridden outer Card', async () => {
    await fc.assert(
      fc.property(patchArb, (outerPatch) => {
        const withOuter = render(
          themed(
            <Card overrides={outerPatch as never}>
              <Card>
                <Card.Content>x</Card.Content>
              </Card>
            </Card>,
          ),
        );
        const a = effectiveVars(withOuter.getByText('x'), names, themeVars);
        cleanup();
        const withoutOuter = render(
          themed(
            <Card>
              <Card>
                <Card.Content>x</Card.Content>
              </Card>
            </Card>,
          ),
        );
        const b = effectiveVars(withoutOuter.getByText('x'), names, themeVars);
        cleanup();
        expect(a).toEqual(b);
        expect(b).toEqual(themeVars);
      }),
      { seed: 20261214, numRuns: 25 },
    );
  });

  it('LAW: the outer Card itself still gets its override (the override reaches the instance, not past it)', async () => {
    await fc.assert(
      fc.property(patchArb, (outerPatch) => {
        const { getByText } = render(
          themed(
            <Card overrides={outerPatch as never}>
              <Card.Content>x</Card.Content>
            </Card>,
          ),
        );
        const got = effectiveVars(getByText('x'), names, themeVars);
        cleanup();
        const want = cardGrouped.theme.getCSSVariables(cardGrouped.apply(cardGrouped.normalizeState(THEME.card), outerPatch as never));
        expect(got).toEqual(Object.fromEntries(names.map((n) => [n, want[n]])));
      }),
      { seed: 20261214, numRuns: 25 },
    );
  });
});
