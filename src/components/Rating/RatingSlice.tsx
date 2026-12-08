import { type ThemeSlice } from '../../theme/slice';
import { fieldStep, sizeTokens, spaceTokens, SIZE3_STEPS, SIZE5_STEPS, type Size3, type Size5 } from '../../theme/scale';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    rating: Partial<RatingSliceState>;
  }
}

/** @barrelExport */
export type RatingIconSize = Size3;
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

export function getRatingVariables(state: RatingSliceState = defaultRatingState): RatingCSSVariables {
  return {
    '--ai-rating-icon-size': sizeTokens('control', fieldStep(state.iconSize, SIZE3_STEPS, 'md'), [0.6875]),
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
