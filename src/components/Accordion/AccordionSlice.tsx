import { type ThemeSlice } from '../../theme/slice';
import { defineGroupedSlice, type SliceState, type SlicePatch } from '../../theme/groupedSlice';
import { css } from '../../theme/cssKinds';
import { type Size3, type Size5, type SizeNone } from '../../theme/scale';
import { spacingGroup } from '../../theme/groups/spacingGroup';
import { choiceGroup } from '../../theme/groups/choiceGroup';
import { constGroup } from '../../theme/groups/constGroup';
import { edgeGroup, type EdgeWidth } from '../../theme/groups/edgeGroup';
import { sumGroup } from '../../theme/groups/sumGroup';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    accordion: Partial<AccordionSliceState>;
  }
  interface ToolcribSlicePatchMap {
    accordion: AccordionSlicePatch;
  }
}

/** @barrelExport */
export type AccordionHeaderPadding = Size5;
export type AccordionItemGap = Size3 | SizeNone;
export type AccordionBorderWidth = EdgeWidth;
export type AccordionVariant = 'bordered' | 'ghost' | 'cards';
export type AccordionPanelAnimation = 'slide-fade' | 'expand' | 'scale-fade' | 'none';

const headerPadding = /* @__PURE__ */ spacingGroup({
  sites: { '--ai-accordion-header-padding': [1.75, 2.25] },
  none: false,
  defaultStep: 'md',
});

const itemGap = /* @__PURE__ */ spacingGroup({
  sites: { '--ai-accordion-item-gap': [1.5] },
  ladder: 'size3',
  none: true,
  defaultStep: 'sm',
});

const itemEdge = /* @__PURE__ */ edgeGroup({ var: '--ai-accordion-border', defaultValue: { line: 'solid', width: 'hairline' } });

/** The item's frame: the variant decides the corner, and every variant but `ghost` (no line at all) carries an edge. */
const frame = /* @__PURE__ */ sumGroup({
  tag: 'variant',
  defaultTag: 'cards',
  cases: [
    {
      tag: 'ghost',
      fields: {
        look: /* @__PURE__ */ constGroup({
          '--ai-accordion-border-radius': /* @__PURE__ */ css.length('0'),
          '--ai-accordion-border': /* @__PURE__ */ css.border('none'),
        }, { '--ai-accordion-border-radius': 'length', '--ai-accordion-border': 'border' }),
      },
    },
    {
      tag: 'bordered',
      fields: {
        corner: /* @__PURE__ */ constGroup({ '--ai-accordion-border-radius': /* @__PURE__ */ css.length('var(--ai-radius-md)') }, 'length'),
        edge: itemEdge,
      },
    },
    {
      tag: 'cards',
      fields: {
        corner: /* @__PURE__ */ constGroup({ '--ai-accordion-border-radius': /* @__PURE__ */ css.length('var(--ai-radius-lg)') }, 'length'),
        edge: itemEdge,
      },
    },
  ],
});

// Each preset's close side mirrors its open side (same duration and easing): a mismatch makes the shrinking and
// growing panels drift apart during a type="single" switch, and `none` ("Instant Toggle") closes instantly too.
const PANEL_ANIMATIONS: Record<AccordionPanelAnimation, readonly [open: string, close: string]> = {
  'slide-fade': [
    'ai-accordion-slide-down var(--ai-duration-normal) var(--ai-easing-emphasized)',
    'ai-accordion-slide-up var(--ai-duration-normal) var(--ai-easing-emphasized)',
  ],
  expand: ['ai-accordion-slide-down var(--ai-duration-normal) var(--ai-easing)', 'ai-accordion-slide-up var(--ai-duration-normal) var(--ai-easing)'],
  'scale-fade': ['ai-scale-in var(--ai-duration-normal) var(--ai-easing)', 'ai-scale-out var(--ai-duration-normal) var(--ai-easing)'],
  none: ['none', 'none'],
};

const panel = /* @__PURE__ */ choiceGroup({
  field: 'animation',
  vars: { '--ai-accordion-animation': 'other', '--ai-accordion-close-animation': 'other' },
  options: ['slide-fade', 'expand', 'scale-fade', 'none'],
  defaultOption: 'slide-fade',
  emit: (animation) => ({
    '--ai-accordion-animation': css.other(PANEL_ANIMATIONS[animation][0]),
    '--ai-accordion-close-animation': css.other(PANEL_ANIMATIONS[animation][1]),
  }),
});

export const accordionGrouped = /* @__PURE__ */ defineGroupedSlice({
  id: 'accordion',
  name: '🪗 Accordion Header & Gap Spacing',
  category: 'Data Display',
  groups: { headerPadding, itemGap, frame, panel },
});

export type AccordionSliceGroups = typeof accordionGrouped.groups;
/** The accordion slice state: `{ headerPadding; itemGap; frame; panel }`. */
export type AccordionSliceState = SliceState<AccordionSliceGroups>;
/** An accordion override: any subset of the groups; a group replaces the theme's whole. */
export type AccordionSlicePatch = SlicePatch<AccordionSliceGroups>;

export const defaultAccordionState: AccordionSliceState = /* @__PURE__ */ (() => accordionGrouped.defaultState)();

export function getAccordionVariables(state: AccordionSliceState = defaultAccordionState): Record<string, string> {
  return accordionGrouped.theme.getCSSVariables(state);
}

// An object literal (with literal id and name) because the docs generator reads slice id/name statically.
export const AccordionThemeSlice: ThemeSlice<AccordionSliceState, Record<string, string>, AccordionSlicePatch> = /* @__PURE__ */ (() => ({
  ...accordionGrouped.theme,
  id: 'accordion',
  name: '🪗 Accordion Header & Gap Spacing',
}))();
