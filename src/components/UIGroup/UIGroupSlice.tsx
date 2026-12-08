import { type ThemeSlice } from '../../theme/slice';
import { fieldStep, sizeTokens, SIZE3_STEPS, type Size3, type SizeNone } from '../../theme/scale';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    uigroup: Partial<UIGroupSliceState>;
  }
}

/** @barrelExport */
export type UIGroupOverlap = Size3 | SizeNone;

export interface UIGroupSliceState {
  overlap: UIGroupOverlap;
}

export interface UIGroupCSSVariables extends Record<string, string> {
  '--ai-uigroup-overlap': string;
}

export const defaultUIGroupState: UIGroupSliceState = {
  // The old default (-0.0625rem) is the ladder's xs, which Size3 lacks: sm
  // (-0.09375rem) is the one documented drift in the default rendering.
  overlap: 'sm',
};

export function getUIGroupVariables(state: UIGroupSliceState = defaultUIGroupState): UIGroupCSSVariables {
  return {
    '--ai-uigroup-overlap': sizeTokens('thickness', fieldStep(state.overlap, SIZE3_STEPS, 'sm', { none: true }), [-1]),
  };
}

export const UIGroupThemeSlice: ThemeSlice<UIGroupSliceState, UIGroupCSSVariables> = {
  id: 'uigroup',
  name: '🔗 UIGroup Border Overlap',
  category: 'Layout Primitives',
  defaultState: defaultUIGroupState,
  getCSSVariables: getUIGroupVariables,
  fieldVars: {
    overlap: ['--ai-uigroup-overlap'],
  },
};
