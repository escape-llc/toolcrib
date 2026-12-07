import { type ThemeSlice } from '../../theme/slice';
import { fieldStep, spaceTokens, SIZE5_STEPS, type Size5, type SizeNone } from '../../theme/scale';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    button: Partial<ButtonSliceState>;
  }
}

/** @barrelExport */
export type ButtonFontWeight = 'normal' | 'semibold' | 'bold';
export type ButtonIconGap = Size5 | SizeNone;

export interface ButtonSliceState {
  fontWeight: ButtonFontWeight;
  iconGap: ButtonIconGap;
}

export interface ButtonCSSVariables extends Record<string, string> {
  '--ai-button-font-weight': string;
  '--ai-button-icon-gap': string;
}

export const defaultButtonState: ButtonSliceState = {
  fontWeight: 'semibold',
  iconGap: 'md',
};

const fontWeightMap: Record<ButtonFontWeight, string> = {
  normal: '500',
  semibold: '600',
  bold: '700',
};

export function getButtonVariables(state: ButtonSliceState = defaultButtonState): ButtonCSSVariables {
  return {
    '--ai-button-font-weight': fontWeightMap[state.fontWeight] || fontWeightMap.semibold,
    '--ai-button-icon-gap': spaceTokens(fieldStep(state.iconGap, SIZE5_STEPS, 'md', { none: true }), [1]),
  };
}

export const ButtonThemeSlice: ThemeSlice<ButtonSliceState, ButtonCSSVariables> = {
  id: 'button',
  name: '🔘 Button Weight & Icon Spacing',
  category: 'Form Controls',
  defaultState: defaultButtonState,
  getCSSVariables: getButtonVariables,
  fieldVars: {
    fontWeight: ['--ai-button-font-weight'],
    iconGap: ['--ai-button-icon-gap'],
  },
};
