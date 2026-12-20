/**
 * Spike #1307: a per-instance override must not pull a coupled sibling value from the slice
 * default instead of the theme. Theme: Card header with no line. The original defect was an
 * instance override of only the header border width, which re-created a border from the default
 * `headerStyle`. With grouped slices the line and its width are one `Edge` group (a width cannot
 * be overridden without its line), the fill is its own independent group, and an override of
 * another group writes none of the header's variables.
 */
import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { ThemeProvider } from '../theme/themeContext';
import { setTo } from '../theme/patchAlgebra';
import { Card } from '../components/Card/Card';

const borderOf = (el: HTMLElement) => el.style.getPropertyValue('--ai-card-header-border');
const bgOf = (el: HTMLElement) => el.style.getPropertyValue('--ai-card-header-bg');
const themed = (overrides: Parameters<typeof Card>[0]['overrides']) => (
  <ThemeProvider initialSliceStates={{ card: { headerEdge: setTo({ line: 'none' }) } }}>
    <Card data-testid="c" overrides={overrides}>
      <Card.Header>h</Card.Header>
    </Card>
  </ThemeProvider>
);

describe('coupled override (Card header)', () => {
  it('a padding override leaves the theme borderless header borderless (writes no header variable)', () => {
    const { getByTestId } = render(themed({ spacing: setTo({ step: 'lg' }) }));
    const border = borderOf(getByTestId('c'));
    expect(border === '' || border === 'none', `header border was "${border}"`).toBe(true);
  });

  it('an edge override replaces the whole edge group, width included', () => {
    const { getByTestId } = render(themed({ headerEdge: setTo({ line: 'solid', width: 'md' }) }));
    expect(borderOf(getByTestId('c'))).toContain('solid');
  });

  it('the header fill is independent of the line: a tint override writes only the fill', () => {
    const { getByTestId } = render(themed({ headerPaint: setTo({ paint: 'tone' }) }));
    expect(bgOf(getByTestId('c'))).toContain('surface-container');
    const border = borderOf(getByTestId('c'));
    expect(border === '' || border === 'none', `header border was "${border}"`).toBe(true);
  });

  it('a width cannot be overridden without its line (compile-time)', () => {
    // @ts-expect-error an edge needs its line tag
    const bad: Parameters<typeof Card>[0]['overrides'] = { headerEdge: { width: 'md' } };
    // @ts-expect-error a no-line edge has no width
    const bad2: Parameters<typeof Card>[0]['overrides'] = { headerEdge: { line: 'none', width: 'md' } };
    expect([bad, bad2]).toHaveLength(2);
  });
});
