import { type ThemeSlice } from '../../theme/slice';
import { fieldStep, spaceTokens, SIZE5_STEPS, type Size5 } from '../../theme/scale';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    radiogroup: Partial<RadioGroupSliceState>;
  }
}

/** @barrelExport */
export type RadioGroupGap = Size5;
export type RadioGroupDotSize = 'sm' | 'md' | 'lg';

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

const dotSizeMap: Record<RadioGroupDotSize, { outer: string; inner: string }> = {
  sm: { outer: '0.875rem', inner: '0.375rem' },
  md: { outer: '1.125rem', inner: '0.5rem' },
  lg: { outer: '1.375rem', inner: '0.625rem' },
};

export function getRadioGroupVariables(state: RadioGroupSliceState = defaultRadioGroupState): RadioGroupCSSVariables {
  const gap = fieldStep(state.gap, SIZE5_STEPS, 'md');
  const dot = dotSizeMap[state.dotSize] || dotSizeMap.md;
  return {
    '--ai-radiogroup-gap-horizontal': spaceTokens(gap, [2.5]),
    '--ai-radiogroup-gap-vertical': spaceTokens(gap, [1.25]),
    '--ai-radiogroup-dot-size': dot.outer,
    '--ai-radiogroup-dot-inner-size': dot.inner,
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
