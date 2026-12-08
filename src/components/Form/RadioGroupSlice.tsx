import { type ThemeSlice } from '../../theme/slice';
import { fieldStep, sizeTokens, spaceTokens, SIZE3_STEPS, SIZE5_STEPS, type Size3, type Size5 } from '../../theme/scale';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    radiogroup: Partial<RadioGroupSliceState>;
  }
}

/** @barrelExport */
export type RadioGroupGap = Size5;
export type RadioGroupDotSize = Size3;

export interface RadioGroupSliceState {
  gap: RadioGroupGap;
  dotSize: RadioGroupDotSize;
}

export interface RadioGroupCSSVariables extends Record<string, string> {
  '--ai-radiogroup-gap-horizontal': string;
  '--ai-radiogroup-gap-vertical': string;
  '--ai-radiogroup-dot-size': string;
  '--ai-radiogroup-dot-inner-size': string;
}

export const defaultRadioGroupState: RadioGroupSliceState = {
  gap: 'md',
  dotSize: 'md',
};

export function getRadioGroupVariables(state: RadioGroupSliceState = defaultRadioGroupState): RadioGroupCSSVariables {
  const gap = fieldStep(state.gap, SIZE5_STEPS, 'md');
  const dot = fieldStep(state.dotSize, SIZE3_STEPS, 'md');
  return {
    '--ai-radiogroup-gap-horizontal': spaceTokens(gap, [2.5]),
    '--ai-radiogroup-gap-vertical': spaceTokens(gap, [1.25]),
    '--ai-radiogroup-dot-size': sizeTokens('control', dot, [0.5625]),
    '--ai-radiogroup-dot-inner-size': sizeTokens('control', dot, [0.25]),
  };
}

export const RadioGroupThemeSlice: ThemeSlice<RadioGroupSliceState, RadioGroupCSSVariables> = {
  id: 'radiogroup',
  name: '🔘 Radio Group Spacing & Dot Size',
  category: 'Form Controls',
  defaultState: defaultRadioGroupState,
  getCSSVariables: getRadioGroupVariables,
  fieldVars: {
    gap: ['--ai-radiogroup-gap-horizontal', '--ai-radiogroup-gap-vertical'],
    dotSize: ['--ai-radiogroup-dot-size', '--ai-radiogroup-dot-inner-size'],
  },
};
