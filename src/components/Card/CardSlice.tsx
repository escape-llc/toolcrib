import { z } from 'zod';
import { type ThemeSlice } from '../../theme/slice';
import { css, defineKindedGroup, defineGroupedSlice, assertNever, type SliceState, type SlicePatch } from '../../theme/groupedSlice';
import { fieldStep, sizeTokens, spaceTokens, SIZE5_STEPS, type Size5, type SizeHairline, type SizeNone } from '../../theme/scale';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    card: Partial<CardSliceState>;
  }
}

/** @barrelExport */
export type CardPadding = Size5 | SizeNone;
export type CardHeaderBorderWidth = Size5 | SizeNone | SizeHairline;
export type CardHeaderStyle = 'flush' | 'bordered' | 'subtle-bg';

/** The card's padding group: owns `--ai-card-padding` and `--ai-card-header-padding`. */
export interface CardSpacing {
  padding: CardPadding;
}

/** The header group, a sum: a flush header has no width to carry. Owns `--ai-card-header-bg` and `--ai-card-header-border`. */
export type CardHeader =
  | { style: 'flush' }
  | { style: 'bordered'; width: CardHeaderBorderWidth }
  | { style: 'subtle-bg'; width: CardHeaderBorderWidth };

/** Block, inline factors of `--ai-unit-space`. */
const PADDING_FACTORS = [2.5, 3];
const DEFAULT_SPACING: CardSpacing = { padding: 'md' };
const DEFAULT_HEADER: CardHeader = { style: 'bordered', width: 'hairline' };
const HEADER_STYLES: Record<CardHeaderStyle, true> = { flush: true, bordered: true, 'subtle-bg': true };
const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

const spacing = defineKindedGroup({
  vars: { '--ai-card-padding': 'length', '--ai-card-header-padding': 'length' },
  defaultValue: DEFAULT_SPACING,
  emit: ({ padding }) => {
    const pad = css.length(spaceTokens(fieldStep(padding, SIZE5_STEPS, 'md', { none: true }), PADDING_FACTORS));
    return { '--ai-card-padding': pad, '--ai-card-header-padding': pad };
  },
  normalize: (input): CardSpacing => ({
    padding: fieldStep(isRecord(input) ? input.padding : undefined, SIZE5_STEPS, DEFAULT_SPACING.padding as Size5, { none: true }),
  }),
  schema: () => z.strictObject({ padding: z.enum([...SIZE5_STEPS, 'none']) }),
});

const header = defineKindedGroup({
  vars: { '--ai-card-header-bg': 'color', '--ai-card-header-border': 'border' },
  defaultValue: DEFAULT_HEADER,
  emit: (h: CardHeader) => {
    const border = (width: CardHeaderBorderWidth) =>
      css.border(`${sizeTokens('thickness', fieldStep(width, SIZE5_STEPS, 'hairline', { none: true, hairline: true }), [1])} solid var(--ai-color-border, #e5e7eb)`);
    switch (h.style) {
      case 'flush':
        return { '--ai-card-header-bg': css.color('transparent'), '--ai-card-header-border': css.border('none') };
      case 'bordered':
        return { '--ai-card-header-bg': css.color('transparent'), '--ai-card-header-border': border(h.width) };
      case 'subtle-bg':
        return { '--ai-card-header-bg': css.color('var(--ai-color-surface-container, #f9fafb)'), '--ai-card-header-border': border(h.width) };
      default:
        return assertNever(h);
    }
  },
  normalize: (input): CardHeader => {
    if (!isRecord(input) || typeof input.style !== 'string' || !(input.style in HEADER_STYLES)) return DEFAULT_HEADER;
    if (input.style === 'flush') return { style: 'flush' };
    const width = fieldStep(input.width, SIZE5_STEPS, 'hairline', { none: true, hairline: true });
    return { style: input.style as 'bordered' | 'subtle-bg', width };
  },
  schema: () => {
    const width = z.enum([...SIZE5_STEPS, 'none', 'hairline']);
    return z.discriminatedUnion('style', [
      z.strictObject({ style: z.literal('flush') }),
      z.strictObject({ style: z.literal('bordered'), width }),
      z.strictObject({ style: z.literal('subtle-bg'), width }),
    ]);
  },
});

export const cardGrouped = defineGroupedSlice({
  id: 'card',
  name: '🃏 Card Padding & Header Layout',
  category: 'Containers',
  groups: { spacing, header },
});

export type CardSliceGroups = typeof cardGrouped.groups;
/** The card slice state: `{ spacing: CardSpacing; header: CardHeader }`. */
export type CardSliceState = SliceState<CardSliceGroups>;
/** A card override: any subset of the groups; a group replaces the theme's whole. */
export type CardSlicePatch = SlicePatch<CardSliceGroups>;

export const defaultCardState: CardSliceState = cardGrouped.defaultState;

export function getCardVariables(state: CardSliceState = defaultCardState): Record<string, string> {
  return cardGrouped.theme.getCSSVariables(state);
}

// An object literal (with literal id and name) because the docs generator reads slice id/name statically.
export const CardThemeSlice: ThemeSlice<CardSliceState, Record<string, string>> = {
  ...cardGrouped.theme,
  id: 'card',
  name: '🃏 Card Padding & Header Layout',
};
