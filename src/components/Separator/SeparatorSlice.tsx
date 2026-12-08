import { type ThemeSlice } from '../../theme/slice';
import { fieldStep, sizeTokens, SIZE5_STEPS, type Size5, type SizeNone } from '../../theme/scale';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    separator: Partial<SeparatorSliceState>;
  }
}

/** @barrelExport */
export type SeparatorThickness = Size5 | SizeNone;

export interface SeparatorSliceState {
  thickness: SeparatorThickness;
}

export interface SeparatorCSSVariables extends Record<string, string> {
  '--ai-separator-thickness': string;
}

export const defaultSeparatorState: SeparatorSliceState = {
  thickness: 'xs',
};

export function getSeparatorVariables(state: SeparatorSliceState = defaultSeparatorState): SeparatorCSSVariables {
  return {
    '--ai-separator-thickness': sizeTokens('thickness', fieldStep(state.thickness, SIZE5_STEPS, 'xs', { none: true }), [1]),
  };
}

export const SeparatorThemeSlice: ThemeSlice<SeparatorSliceState, SeparatorCSSVariables> = {
  id: 'separator',
  name: '➖ Separator Thickness',
  category: 'Layout Primitives',
  defaultState: defaultSeparatorState,
  getCSSVariables: getSeparatorVariables,
  fieldVars: {
    thickness: ['--ai-separator-thickness'],
  },
};
