import { type ThemeSlice } from '../../theme/slice';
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

export interface CardSliceState {
  padding: CardPadding;
  headerStyle: CardHeaderStyle;
  headerBorderWidth: CardHeaderBorderWidth;
}

export interface CardCSSVariables extends Record<string, string> {
  '--ai-card-padding': string;
  '--ai-card-header-padding': string;
  '--ai-card-header-bg': string;
  '--ai-card-header-border': string;
}

export const defaultCardState: CardSliceState = {
  padding: 'md',
  headerStyle: 'bordered',
  headerBorderWidth: 'hairline',
};

/** Block, inline factors of `--ai-unit-space`. */
const PADDING_FACTORS = [2.5, 3];

export function getCardVariables(state: CardSliceState = defaultCardState): CardCSSVariables {
  const { padding, headerStyle, headerBorderWidth } = state;
  const pad = spaceTokens(fieldStep(padding, SIZE5_STEPS, 'md', { none: true }), PADDING_FACTORS);

  let headerBg = 'transparent';
  const width = sizeTokens('thickness', fieldStep(headerBorderWidth, SIZE5_STEPS, 'hairline', { none: true, hairline: true }), [1]);
  let headerBorder = `${width} solid var(--ai-color-border, #e5e7eb)`;

  if (headerStyle === 'flush') {
    headerBorder = 'none';
  } else if (headerStyle === 'subtle-bg') {
    headerBg = 'var(--ai-color-surface-container, #f9fafb)';
  }

  return {
    '--ai-card-padding': pad,
    '--ai-card-header-padding': pad,
    '--ai-card-header-bg': headerBg,
    '--ai-card-header-border': headerBorder,
  };
}

export const CardThemeSlice: ThemeSlice<CardSliceState, CardCSSVariables> = {
  id: 'card',
  name: '🃏 Card Padding & Header Layout',
  category: 'Containers',
  defaultState: defaultCardState,
  getCSSVariables: getCardVariables,
  fieldVars: {
    padding: ['--ai-card-padding', '--ai-card-header-padding'],
    headerStyle: ['--ai-card-header-bg', '--ai-card-header-border'],
    headerBorderWidth: ['--ai-card-header-border'],
  },
};
