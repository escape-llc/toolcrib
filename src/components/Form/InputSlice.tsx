import { type ThemeSlice } from '../../theme/slice';
import { fieldStep, spaceTokens, SIZE5_STEPS, type Size5 } from '../../theme/scale';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    input: Partial<InputSliceState>;
  }
}

/** Shared by `<Input>` and `<Textarea>` — both are plain bordered text fields with the same visual knobs. */
/** @barrelExport */
export type InputPadding = Size5;
export type InputBorderWidth = 'thin' | 'normal' | 'thick';

export interface InputSliceState {
  padding: InputPadding;
  borderWidth: InputBorderWidth;
}

export interface InputCSSVariables extends Record<string, string> {
  '--ai-input-padding': string;
  '--ai-input-border-width': string;
}

export const defaultInputState: InputSliceState = {
  padding: 'md',
  borderWidth: 'thin',
};

const borderWidthMap: Record<InputBorderWidth, string> = {
  thin: '0.0625rem',
  normal: '0.125rem',
  thick: '0.1875rem',
};

export function getInputVariables(state: InputSliceState = defaultInputState): InputCSSVariables {
  return {
    '--ai-input-padding': spaceTokens(fieldStep(state.padding, SIZE5_STEPS, 'md'), [1, 1.5]),
    '--ai-input-border-width': borderWidthMap[state.borderWidth] || borderWidthMap.thin,
  };
}

export const InputThemeSlice: ThemeSlice<InputSliceState, InputCSSVariables> = {
  id: 'input',
  name: '📝 Input & Textarea Padding & Border',
  category: 'Form Controls',
  defaultState: defaultInputState,
  getCSSVariables: getInputVariables,
  fieldVars: {
    padding: ['--ai-input-padding'],
    borderWidth: ['--ai-input-border-width'],
  },
};
