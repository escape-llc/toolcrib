import { type ThemeSlice } from '../../theme/slice';
import { defineGroupedSlice, type SliceState, type SlicePatch } from '../../theme/groupedSlice';
import { type Size5, type SizeNone } from '../../theme/scale';
import { spacingGroup } from '../../theme/groups/spacingGroup';
import { roleFillGroup } from '../../theme/groups/surfaceRoleGroup';
import { edgeGroup, type EdgeWidth } from '../../theme/groups/edgeGroup';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    card: Partial<CardSliceState>;
  }
  interface ToolcribSlicePatchMap {
    card: CardSlicePatch;
  }
}

/** @barrelExport */
export type CardPadding = Size5 | SizeNone;
export type CardHeaderBorderWidth = EdgeWidth;
/** The header's fill: none (the card's own surface) or a subtle tone. Independent of its bottom line. */
export type CardHeaderPaint = 'none' | 'tone';

/** The header's fill group: owns `--ai-card-header-bg`. */
export interface CardHeaderFill {
  paint: CardHeaderPaint;
}

/** Block, inline factors of `--ai-unit-space`. */
const PADDING_BLOCK_FACTOR = 2.5;
const PADDING_INLINE_FACTOR = 3;
const PADDING_FACTORS = [PADDING_BLOCK_FACTOR, PADDING_INLINE_FACTOR];

const spacing = /* @__PURE__ */ spacingGroup({
  sites: {
    '--ai-card-padding': PADDING_FACTORS,
    '--ai-card-header-padding': PADDING_FACTORS,
    // The content's two sides apart (a part writes `padding-block` and `padding-inline` as longhands): the inline one is
    // the inset a container directly inside the content takes over, the block one the content's own top and bottom.
    '--ai-card-padding-block': [PADDING_BLOCK_FACTOR],
    '--ai-card-inset': [PADDING_INLINE_FACTOR],
  },
  none: true,
  defaultStep: 'md',
});

/** The header fill is a surface role (`none` is no fill, `tone` is the container surface), never a color. */
const headerPaint = /* @__PURE__ */ roleFillGroup({
  var: '--ai-card-header-bg',
  field: 'paint',
  options: { none: 'none', tone: 'container' },
  defaultOption: 'none',
});

const headerEdge = /* @__PURE__ */ edgeGroup({ var: '--ai-card-header-border', defaultValue: { line: 'solid', width: 'hairline' } });

export const cardGrouped = /* @__PURE__ */ defineGroupedSlice({
  id: 'card',
  name: '🃏 Card Padding & Header Layout',
  category: 'Containers',
  groups: { spacing, headerPaint, headerEdge },
});

export type CardSliceGroups = typeof cardGrouped.groups;
/** The card slice state: `{ spacing; headerPaint; headerEdge }`. */
export type CardSliceState = SliceState<CardSliceGroups>;
/** A card override: any subset of the groups; a group replaces the theme's whole. */
export type CardSlicePatch = SlicePatch<CardSliceGroups>;

export const defaultCardState: CardSliceState = /* @__PURE__ */ (() => cardGrouped.defaultState)();

export function getCardVariables(state: CardSliceState = defaultCardState): Record<string, string> {
  return cardGrouped.theme.getCSSVariables(state);
}

// An object literal (with literal id and name) because the docs generator reads slice id/name statically.
export const CardThemeSlice: ThemeSlice<CardSliceState, Record<string, string>, CardSlicePatch> = /* @__PURE__ */ (() => ({
  ...cardGrouped.theme,
  id: 'card',
  name: '🃏 Card Padding & Header Layout',
}))();
