/**
 * Spike #1307, "new finding": does a Card's `overrides` leak into a nested Card through CSS inheritance?
 *
 * Observed, not yet ruled. This test asserts what is TRUE today, not what is wanted. If the owner rules the
 * leak a defect (a declared domain, or a reset at each instance), this test flips.
 *
 * Note: the issue text says `Card.Body`; the slot that reads `var(--ai-card-padding)` is `Card.Content`.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import { Card } from '../components/Card/Card';
import { ThemeProvider } from '../theme/themeContext';
import { setTo } from '../theme/patchAlgebra';
import { getCardVariables, defaultCardState } from '../components/Card/CardSlice';

afterEach(cleanup);

/** The nearest inline declaration of `name` on `el` or an ancestor: what CSS inheritance would resolve. */
function resolveInline(el: Element, name: string): { value: string; owner: Element } | null {
  for (let node: Element | null = el; node; node = node.parentElement) {
    const value = (node as HTMLElement).style?.getPropertyValue(name);
    if (value) return { value, owner: node };
  }
  return null;
}

describe('observed, not yet ruled: instance overrides fold along the DOM path into nested Cards', () => {
  it('an inner Card.Content resolves --ai-card-padding to the OUTER Card override (the override leaks)', () => {
    const { getByText } = render(
      <ThemeProvider>
        <Card overrides={{ spacing: setTo({ step: 'xl' }) }}>
          <Card>
            <Card.Content>x</Card.Content>
          </Card>
        </Card>
      </ThemeProvider>
    );
    const content = getByText('x');
    const resolved = resolveInline(content, '--ai-card-padding');
    const inner = content.parentElement as HTMLElement;
    const outer = inner.parentElement as HTMLElement;

    expect(resolved).not.toBeNull();
    // The inner Card sets nothing itself, so the value comes from the outer Card's root.
    expect(inner.style.getPropertyValue('--ai-card-padding')).toBe('');
    expect(resolved!.owner).toBe(outer);
    expect(resolved!.value).toBe(getCardVariables({ ...defaultCardState, spacing: { step: 'xl' } })['--ai-card-padding']);
    // ...and it differs from the theme default the inner Card would otherwise read.
    expect(resolved!.value).not.toBe(getCardVariables()['--ai-card-padding']);
  });
});
