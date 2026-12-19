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

/** A grouped accordion state with the cards frame (#1308 step 5). */
const accordionState = (header: string, gap: string, animation: string) =>
  ({
    headerPadding: { step: header },
    itemGap: { step: gap },
    frame: { variant: 'cards', edge: { line: 'solid', width: 'hairline' } },
    panel: { animation },
  }) as never;

describe('Component Slices Engine (Accordion, Card, Tooltip)', () => {
  it('generates correct Accordion variables for header padding, item gap, and panel animation', () => {
    const vars = getAccordionVariables(accordionState('sm', 'lg', 'slide-fade'));

    // Old md (normal) was 0.875rem 1.125rem and item gap 0.75rem (spacing
    // fields sit on the ladder now: sm = 0.75x md, lg = 1.5x md; #1208).
    expect(pxTokens(vars['--ai-accordion-header-padding'])).toEqual([14 * 0.75, 18 * 0.75]);
    expect(pxTokens(vars['--ai-accordion-item-gap'])).toEqual([12 * 1.5]);
    expect(vars['--ai-accordion-border-radius']).toBe('var(--ai-radius-lg)');
    // #1308 A6: the old 0.25s literal maps to the normal tier, its curve to the emphasized easing token.
    expect(vars['--ai-accordion-animation']).toBe('ai-accordion-slide-down var(--ai-duration-normal) var(--ai-easing-emphasized)');
    expect(vars['--ai-accordion-close-animation']).toBe('ai-accordion-slide-up var(--ai-duration-normal) var(--ai-easing-emphasized)');
  });

  it.each([
    ['slide-fade', 'ai-accordion-slide-down var(--ai-duration-normal) var(--ai-easing-emphasized)', 'ai-accordion-slide-up var(--ai-duration-normal) var(--ai-easing-emphasized)'],
    // 0.2s ease-out: the nearest tier at the defaults is normal; the easing term is the theme's own.
    ['expand', 'ai-accordion-slide-down var(--ai-duration-normal) var(--ai-easing)', 'ai-accordion-slide-up var(--ai-duration-normal) var(--ai-easing)'],
    ['scale-fade', 'ai-scale-in var(--ai-duration-normal) var(--ai-easing)', 'ai-scale-out var(--ai-duration-normal) var(--ai-easing)'],
    ['none', 'none', 'none'],
  ] as const)(
    'panelAnimation=%s: open and close use the same duration/easing (a mismatch is what let a real height-collapse discrete snap slip through undetected), and "none" genuinely closes instantly too',
    (panelAnimation, expectedOpen, expectedClose) => {
      const vars = getAccordionVariables(accordionState('md', 'sm', panelAnimation));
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
    // #1308 step 6: the added single-factor site is the inline factor of the same row (the part's inset).
    expect(pxTokens(vars['--ai-card-inset'])).toEqual([24 * 1.5]);
    expect(vars['--ai-card-header-bg']).toBe('var(--ai-color-surface-container)');
  });

  // Regression for issue #402: theme: 'accent' used to resolve to
  // --ai-color-primary despite its own name (and the editor's own
  // field-row label) -- now genuinely resolves to the harmony palette's
  // accent role.
  it('generates correct Tooltip variables for accent theme and sm size', () => {
    // #1308 step 7 batch 8: Tooltip is grouped (`theme` is the choice `{ theme }`, `size` a `{ step }`, `corner` the unit group);
    // the literal colour fallbacks go, so the colours are compared with their `var()` fallbacks stripped.
    const vars = getTooltipVariables({
      theme: { theme: 'accent' },
      size: { step: 'sm' },
      corner: {},
    });
    const noFb = (s: string) => s.replace(/var\((--[\w-]+),[^()]*\)/g, 'var($1)');

    expect(noFb(vars['--ai-tooltip-bg'])).toBe('var(--ai-color-accent)');
    expect(noFb(vars['--ai-tooltip-color'])).toBe('var(--ai-color-on-accent)');
    // Old md was 0.375rem 0.625rem; sm is 0.75x md on the ladder (#1210).
    expect(pxTokens(vars['--ai-tooltip-padding'])).toEqual([6 * 0.75, 10 * 0.75]);
  });

  it('exports correct slice IDs and metadata', () => {
    expect(AccordionThemeSlice.id).toBe('accordion');
    expect(CardThemeSlice.id).toBe('card');
    expect(TooltipThemeSlice.id).toBe('tooltip');
  });
});
