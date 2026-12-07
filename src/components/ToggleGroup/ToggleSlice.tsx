import { type ThemeSlice } from '../../theme/slice';
import { fieldStep, spaceTokens, SIZE5_STEPS, type Size5 } from '../../theme/scale';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    toggle: Partial<ToggleSliceState>;
  }
}

/** Shared by `<Toggle>` and `<ToggleGroup>` — both render the same button shape. */
/** @barrelExport */
export type TogglePadding = Size5;

export interface ToggleSliceState {
  padding: TogglePadding;
}

export interface ToggleCSSVariables extends Record<string, string> {
  '--ai-toggle-padding': string;
  '--ai-toggle-gap': string;
}

export const defaultToggleState: ToggleSliceState = {
  padding: 'md',
};

export function getToggleVariables(state: ToggleSliceState = defaultToggleState): ToggleCSSVariables {
  const step = fieldStep(state.padding, SIZE5_STEPS, 'md');
  return {
    '--ai-toggle-padding': spaceTokens(step, [0.875, 1.5]),
    '--ai-toggle-gap': spaceTokens(step, [0.75]),
  };
}

export const ToggleThemeSlice: ThemeSlice<ToggleSliceState, ToggleCSSVariables> = {
  id: 'toggle',
  name: '🔀 Toggle & Toggle Group Padding',
  category: 'Form Controls',
  defaultState: defaultToggleState,
  getCSSVariables: getToggleVariables,
  fieldVars: {
    padding: ['--ai-toggle-padding', '--ai-toggle-gap'],
  },
};
