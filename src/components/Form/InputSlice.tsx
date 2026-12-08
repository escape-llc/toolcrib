import { type ThemeSlice } from '../../theme/slice';
import { fieldStep, sizeTokens, spaceTokens, SIZE5_STEPS, type Size5, type SizeNone } from '../../theme/scale';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    input: Partial<InputSliceState>;
  }
}

/** Shared by `<Input>` and `<Textarea>` — both are plain bordered text fields with the same visual knobs. */
/** @barrelExport */
export type InputPadding = Size5;
export type InputBorderWidth = Size5 | SizeNone;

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
  borderWidth: 'xs',
};

export function getInputVariables(state: InputSliceState = defaultInputState): InputCSSVariables {
  return {
    '--ai-input-padding': spaceTokens(fieldStep(state.padding, SIZE5_STEPS, 'md'), [1, 1.5]),
    '--ai-input-border-width': sizeTokens('thickness', fieldStep(state.borderWidth, SIZE5_STEPS, 'xs', { none: true }), [1]),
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
