import { describe, it, expect } from 'vitest';
import { getAccordionVariables, AccordionThemeSlice } from '../components/Accordion/AccordionSlice';
import { getCardVariables, CardThemeSlice } from '../components/Card/CardSlice';
import { getTooltipVariables, TooltipThemeSlice } from '../components/Tooltip/TooltipSlice';
import { scaleVariables } from '../theme/scale';
import { evalCss } from './testUtils/cssCalc';

// Spacing fields emit calc() over the scale variables (#1208); evaluate them
// independently (rem numbers) and compare in px at the 16px root.
const VARS = scaleVariables();
const pxTokens = (value: string) => value.split(/ (?=calc\()/).map((t) => evalCss(t, VARS) * 16);

describe('Component Slices Engine (Accordion, Card, Tooltip)', () => {
  it('generates correct Accordion variables for header padding, item gap, and panel animation', () => {
    const vars = getAccordionVariables({
      headerPadding: 'sm',
      borderWidth: 'hairline',
      itemGap: 'lg',
      variant: 'cards',
      panelAnimation: 'slide-fade',
    });

    // Old md (normal) was 0.875rem 1.125rem and item gap 0.75rem (spacing
    // fields sit on the ladder now: sm = 0.75x md, lg = 1.5x md; #1208).
    expect(pxTokens(vars['--ai-accordion-header-padding'])).toEqual([14 * 0.75, 18 * 0.75]);
    expect(pxTokens(vars['--ai-accordion-item-gap'])).toEqual([12 * 1.5]);
    expect(vars['--ai-accordion-border-radius']).toBe('var(--ai-radius-lg)');
    expect(vars['--ai-accordion-animation']).toBe('ai-accordion-slide-down 0.25s cubic-bezier(0.16, 1, 0.3, 1)');
    expect(vars['--ai-accordion-close-animation']).toBe('ai-accordion-slide-up 0.25s cubic-bezier(0.16, 1, 0.3, 1)');
  });

  it.each([
    ['slide-fade', 'ai-accordion-slide-down 0.25s cubic-bezier(0.16, 1, 0.3, 1)', 'ai-accordion-slide-up 0.25s cubic-bezier(0.16, 1, 0.3, 1)'],
    ['expand', 'ai-accordion-slide-down 0.2s ease-out', 'ai-accordion-slide-up 0.2s ease-out'],
    ['scale-fade', 'ai-scale-in 0.2s ease-out', 'ai-scale-out 0.2s ease-out'],
    ['none', 'none', 'none'],
  ] as const)(
    'panelAnimation=%s: open and close use the same duration/easing (a mismatch is what let a real height-collapse discrete snap slip through undetected), and "none" genuinely closes instantly too',
    (panelAnimation, expectedOpen, expectedClose) => {
      const vars = getAccordionVariables({ headerPadding: 'md', borderWidth: 'hairline', itemGap: 'sm', variant: 'cards', panelAnimation });
      expect(vars['--ai-accordion-animation']).toBe(expectedOpen);
      expect(vars['--ai-accordion-close-animation']).toBe(expectedClose);
    }
  );

  it('generates correct Card variables for padding and header style', () => {
    const vars = getCardVariables({
      spacing: { step: 'lg' },
      headerPaint: { paint: 'tone' },
      headerEdge: { line: 'solid', width: 'hairline' },
    });

    // Old md (normal) was 1.25rem 1.5rem; lg is 1.5x md on the ladder (#1208).
    expect(pxTokens(vars['--ai-card-padding'])).toEqual([20 * 1.5, 24 * 1.5]);
    expect(vars['--ai-card-header-bg']).toBe('var(--ai-color-surface-container, #f9fafb)');
  });

  // Regression for issue #402: theme: 'accent' used to resolve to
  // --ai-color-primary despite its own name (and the editor's own
  // field-row label) -- now genuinely resolves to the harmony palette's
  // accent role.
  it('generates correct Tooltip variables for accent theme and sm size', () => {
    const vars = getTooltipVariables({
      theme: 'accent',
      size: 'sm',
    });

    expect(vars['--ai-tooltip-bg']).toBe('var(--ai-color-accent, #8b5cf6)');
    expect(vars['--ai-tooltip-color']).toBe('var(--ai-color-on-accent, #ffffff)');
    // Old md was 0.375rem 0.625rem; sm is 0.75x md on the ladder (#1210).
    expect(pxTokens(vars['--ai-tooltip-padding'])).toEqual([6 * 0.75, 10 * 0.75]);
  });

  it('exports correct slice IDs and metadata', () => {
    expect(AccordionThemeSlice.id).toBe('accordion');
    expect(CardThemeSlice.id).toBe('card');
    expect(TooltipThemeSlice.id).toBe('tooltip');
  });
});
