/**
 * Spike #1307: a per-instance override of one field must not pull its
 * coupled sibling field from the slice default instead of the theme.
 * Theme: Card header 'flush' (no border). Instance override: only a border
 * width. The header border must stay `none`.
 */
import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { ThemeProvider } from '../theme/themeContext';
import { Card } from '../components/Card/Card';

describe('coupled override (Card header)', () => {
  it('overriding headerBorderWidth keeps the theme flush header borderless', () => {
    const { getByTestId } = render(
      <ThemeProvider initialSliceStates={{ card: { headerStyle: 'flush' } } as never}>
        <Card data-testid="c" overrides={{ headerBorderWidth: 'md' } as never}>
          <Card.Header>h</Card.Header>
        </Card>
      </ThemeProvider>,
    );
    const root = getByTestId('c');
    const border = root.style.getPropertyValue('--ai-card-header-border');
    // Sparse output must either omit the variable (inherit :root's `none`) or say none.
    expect(border === '' || border === 'none', `header border was "${border}"`).toBe(true);
  });
});
