import { type ThemeSlice } from '../../theme/slice';
import { fieldStep, sizeTokens, spaceTokens, SIZE3_STEPS, SIZE5_STEPS, type Size3, type Size5, type SizeHairline, type SizeNone } from '../../theme/scale';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    accordion: Partial<AccordionSliceState>;
  }
}

/** @barrelExport */
export type AccordionHeaderPadding = Size5;
export type AccordionItemGap = Size3 | SizeNone;
export type AccordionBorderWidth = Size5 | SizeNone | SizeHairline;
export type AccordionVariant = 'bordered' | 'ghost' | 'cards';
export type AccordionPanelAnimation = 'slide-fade' | 'expand' | 'scale-fade' | 'none';

export interface AccordionSliceState {
  headerPadding: AccordionHeaderPadding;
  itemGap: AccordionItemGap;
  borderWidth: AccordionBorderWidth;
  variant: AccordionVariant;
  panelAnimation: AccordionPanelAnimation;
}

export interface AccordionCSSVariables extends Record<string, string> {
  '--ai-accordion-header-padding': string;
  '--ai-accordion-item-gap': string;
  '--ai-accordion-border-radius': string;
  '--ai-accordion-border': string;
  '--ai-accordion-animation': string;
  '--ai-accordion-close-animation': string;
}

export const defaultAccordionState: AccordionSliceState = {
  headerPadding: 'md',
  itemGap: 'sm',
  borderWidth: 'hairline',
  variant: 'cards',
  panelAnimation: 'slide-fade',
};

const animationMap: Record<AccordionPanelAnimation, string> = {
  'slide-fade': 'ai-accordion-slide-down var(--ai-duration-normal) var(--ai-easing-emphasized)',
  'expand': 'ai-accordion-slide-down var(--ai-duration-normal) var(--ai-easing)',
  'scale-fade': 'ai-scale-in var(--ai-duration-normal) var(--ai-easing)',
  'none': 'none',
};

// The close side of each preset — same duration/easing as the matching
// open entry above (a real, measured discrete height-snap only disappears
// once open/close genuinely mirror each other; a duration/easing mismatch
// between them means the shrinking and growing panel don't track each
// other frame-by-frame during a type="single" switch), and 'none' closes
// instantly too, matching what its own "Instant Toggle" label promises —
// previously every preset, including 'none', always used the same
// hardcoded 0.2s slide-up regardless of which open preset was selected.
const closeAnimationMap: Record<AccordionPanelAnimation, string> = {
  'slide-fade': 'ai-accordion-slide-up var(--ai-duration-normal) var(--ai-easing-emphasized)',
  'expand': 'ai-accordion-slide-up var(--ai-duration-normal) var(--ai-easing)',
  'scale-fade': 'ai-scale-out var(--ai-duration-normal) var(--ai-easing)',
  'none': 'none',
};

export function getAccordionVariables(state: AccordionSliceState = defaultAccordionState): AccordionCSSVariables {
  const { headerPadding, itemGap, variant, borderWidth, panelAnimation = 'slide-fade' } = state;

  let borderRadius = 'var(--ai-radius-md)';
  const width = sizeTokens('thickness', fieldStep(borderWidth, SIZE5_STEPS, 'hairline', { none: true, hairline: true }), [1]);
  let border = `${width} solid var(--ai-color-border, #e5e7eb)`;

  if (variant === 'ghost') {
    border = 'none';
    borderRadius = '0';
  } else if (variant === 'cards') {
    borderRadius = 'var(--ai-radius-lg)';
  }

  return {
    '--ai-accordion-header-padding': spaceTokens(fieldStep(headerPadding, SIZE5_STEPS, 'md'), [1.75, 2.25]),
    '--ai-accordion-item-gap': spaceTokens(fieldStep(itemGap, SIZE3_STEPS, 'sm', { none: true }), [1.5]),
    '--ai-accordion-border-radius': borderRadius,
    '--ai-accordion-border': border,
    '--ai-accordion-animation': animationMap[panelAnimation] || animationMap['slide-fade'],
    '--ai-accordion-close-animation': closeAnimationMap[panelAnimation] || closeAnimationMap['slide-fade'],
  };
}

export const AccordionThemeSlice: ThemeSlice<AccordionSliceState, AccordionCSSVariables> = {
  id: 'accordion',
  name: '🪗 Accordion Header & Gap Spacing',
  category: 'Data Display',
  defaultState: defaultAccordionState,
  getCSSVariables: getAccordionVariables,
  fieldVars: {
    headerPadding: ['--ai-accordion-header-padding'],
    itemGap: ['--ai-accordion-item-gap'],
    borderWidth: ['--ai-accordion-border'],
    variant: ['--ai-accordion-border-radius', '--ai-accordion-border'],
    panelAnimation: ['--ai-accordion-animation', '--ai-accordion-close-animation'],
  },
};
