/**
 * #1246 contract point 1: the two theme-file reads (connectedPopoverStyles's default radius,
 * interactionStyles's injected stylesheet) carry no fallback. Oracle: the revised contract.
 */
import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { createElement } from 'react';
import { computeCornerSquaring } from '../theme/connectedPopoverStyles';
import { ThemeProvider } from '../theme/themeContext';
import { requireSheet } from './testUtils/documentStyles';

const FALLBACKED = /var\(\s*--ai-(?:radius|padding|margin|shadow)-[A-Za-z0-9-]+\s*,/;

describe('connectedPopoverStyles output', () => {
  it('computeCornerSquaring at its default radius contains no fallbacked token, in any side/align', () => {
    for (const side of ['top', 'right', 'bottom', 'left'] as const) {
      for (const align of ['start', 'center', 'end', 'stretch'] as const) {
        expect(JSON.stringify(computeCornerSquaring(side, align, true)), `${side}/${align}`).not.toMatch(FALLBACKED);
      }
    }
  });

  it('the default radius is the bare var(--ai-radius-lg)', () => {
    const out = JSON.stringify(computeCornerSquaring('bottom', 'start', true));
    expect(out).toContain('var(--ai-radius-lg)');
  });
});

describe('interactionStyles output', () => {
  it('the rendered stylesheet contains no fallbacked token and reads var(--ai-radius-sm) bare', () => {
    // The provider renders this sheet (#1303), so it is read where it lands.
    render(createElement(ThemeProvider, null, createElement('div')));
    const css = requireSheet(document, 'toolcrib-interaction-styles').textContent!;
    expect(css.length).toBeGreaterThan(0);
    expect(css).not.toMatch(FALLBACKED);
    expect(css).toMatch(/var\(--ai-radius-sm\)/);
  });
});
