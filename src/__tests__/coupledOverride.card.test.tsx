/**
 * Spike #1307: a per-instance override must not pull a coupled sibling value from the slice
 * default instead of the theme. Theme: Card header 'flush' (no border). The original defect was
 * an instance override of only the header border width, which re-created a border from the default
 * `headerStyle`. With grouped slices a width cannot be overridden without its style (type error),
 * and an override of another group writes none of the header's variables.
 */
import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { ThemeProvider } from '../theme/themeContext';
import { Card } from '../components/Card/Card';

const borderOf = (el: HTMLElement) => el.style.getPropertyValue('--ai-card-header-border');
const themed = (overrides: Parameters<typeof Card>[0]['overrides']) => (
  <ThemeProvider initialSliceStates={{ card: { header: { style: 'flush' } } }}>
    <Card data-testid="c" overrides={overrides}>
      <Card.Header>h</Card.Header>
    </Card>
  </ThemeProvider>
);

describe('coupled override (Card header)', () => {
  it('a padding override leaves the theme flush header borderless (writes no header variable)', () => {
    const { getByTestId } = render(themed({ spacing: { padding: 'lg' } }));
    const border = borderOf(getByTestId('c'));
    expect(border === '' || border === 'none', `header border was "${border}"`).toBe(true);
  });

  it('a header override replaces the whole header group, width included', () => {
    const { getByTestId } = render(themed({ header: { style: 'bordered', width: 'md' } }));
    expect(borderOf(getByTestId('c'))).toContain('solid');
  });

  it('a width cannot be overridden without its style (compile-time)', () => {
    // @ts-expect-error a header group needs its style tag
    const bad: Parameters<typeof Card>[0]['overrides'] = { header: { width: 'md' } };
    // @ts-expect-error a flush header has no width
    const bad2: Parameters<typeof Card>[0]['overrides'] = { header: { style: 'flush', width: 'md' } };
    expect([bad, bad2]).toHaveLength(2);
  });
});
