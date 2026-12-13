import { z } from 'zod';
import { type ThemeSlice } from '../../theme/slice';
import { defineKindedGroup, defineGroupedSlice, type SliceState, type SlicePatch } from '../../theme/groupedSlice';
import { css } from '../../theme/cssKinds';
import { type Size5, type SizeNone } from '../../theme/scale';
import { spacingGroup } from '../../theme/groups/spacingGroup';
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

const DEFAULT_PAINT: CardHeaderFill = { paint: 'none' };
const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

/** Block, inline factors of `--ai-unit-space`. */
const PADDING_FACTORS = [2.5, 3];

const spacing = spacingGroup({
  sites: { '--ai-card-padding': PADDING_FACTORS, '--ai-card-header-padding': PADDING_FACTORS },
  none: true,
  defaultStep: 'md',
});

const headerPaint = defineKindedGroup({
  vars: { '--ai-card-header-bg': 'color' },
  defaultValue: DEFAULT_PAINT,
  emit: (f: CardHeaderFill) => ({
    '--ai-card-header-bg': f.paint === 'tone' ? css.color('var(--ai-color-surface-container, #f9fafb)') : css.color('transparent'),
  }),
  normalize: (input): CardHeaderFill => ({ paint: isRecord(input) && input.paint === 'tone' ? 'tone' : DEFAULT_PAINT.paint }),
  schema: () => z.strictObject({ paint: z.enum(['none', 'tone']) }),
});

const headerEdge = edgeGroup({ var: '--ai-card-header-border', defaultValue: { line: 'solid', width: 'hairline' } });

export const cardGrouped = defineGroupedSlice({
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

export const defaultCardState: CardSliceState = cardGrouped.defaultState;

export function getCardVariables(state: CardSliceState = defaultCardState): Record<string, string> {
  return cardGrouped.theme.getCSSVariables(state);
}

// An object literal (with literal id and name) because the docs generator reads slice id/name statically.
export const CardThemeSlice: ThemeSlice<CardSliceState, Record<string, string>, CardSlicePatch> = {
  ...cardGrouped.theme,
  id: 'card',
  name: '🃏 Card Padding & Header Layout',
};
