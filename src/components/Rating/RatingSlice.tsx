import { type ThemeSlice } from '../../theme/slice';
import { fieldStep, spaceTokens, SIZE5_STEPS, type Size5 } from '../../theme/scale';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    rating: Partial<RatingSliceState>;
  }
}

/** @barrelExport */
export type RatingIconSize = 'sm' | 'md' | 'lg';
export type RatingGap = Size5;

export interface RatingSliceState {
  iconSize: RatingIconSize;
  gap: RatingGap;
}

export interface RatingCSSVariables extends Record<string, string> {
  '--ai-rating-icon-size': string;
  '--ai-rating-gap': string;
}

export const defaultRatingState: RatingSliceState = {
  iconSize: 'md',
  gap: 'sm',
};

const iconSizeMap: Record<RatingIconSize, string> = {
  sm: '1rem',
  md: '1.375rem',
  lg: '1.75rem',
};

export function getRatingVariables(state: RatingSliceState = defaultRatingState): RatingCSSVariables {
  return {
    '--ai-rating-icon-size': iconSizeMap[state.iconSize] || iconSizeMap.md,
    '--ai-rating-gap': spaceTokens(fieldStep(state.gap, SIZE5_STEPS, 'sm'), [0.5]),
  };
}

export const RatingThemeSlice: ThemeSlice<RatingSliceState, RatingCSSVariables> = {
  id: 'rating',
  name: '⭐ Rating Icon Size & Gap',
  category: 'Form Controls',
  defaultState: defaultRatingState,
  getCSSVariables: getRatingVariables,
  fieldVars: {
    iconSize: ['--ai-rating-icon-size'],
    gap: ['--ai-rating-gap'],
  },
};
