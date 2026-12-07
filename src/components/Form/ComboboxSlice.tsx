import { type ThemeSlice } from '../../theme/slice';
import { fieldStep, spaceTokens, SIZE3_STEPS, SIZE5_STEPS, type Size3, type Size5 } from '../../theme/scale';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    combobox: Partial<ComboboxSliceState>;
  }
}

/** @barrelExport */
export type ComboboxPadding = Size5;
export type ComboboxItemDensity = Size3;

export interface ComboboxSliceState {
  padding: ComboboxPadding;
  itemDensity: ComboboxItemDensity;
}

export interface ComboboxCSSVariables extends Record<string, string> {
  '--ai-combobox-input-padding': string;
  '--ai-combobox-item-padding': string;
}

export const defaultComboboxState: ComboboxSliceState = {
  padding: 'md',
  itemDensity: 'md',
};

export function getComboboxVariables(state: ComboboxSliceState = defaultComboboxState): ComboboxCSSVariables {
  return {
    '--ai-combobox-input-padding': spaceTokens(fieldStep(state.padding, SIZE5_STEPS, 'md'), [1, 1.5]),
    '--ai-combobox-item-padding': spaceTokens(fieldStep(state.itemDensity, SIZE3_STEPS, 'md'), [0.875, 1.5]),
  };
}

export const ComboboxThemeSlice: ThemeSlice<ComboboxSliceState, ComboboxCSSVariables> = {
  id: 'combobox',
  name: '🔍 Combobox Padding & Item Density',
  category: 'Form Controls',
  defaultState: defaultComboboxState,
  getCSSVariables: getComboboxVariables,
  fieldVars: {
    padding: ['--ai-combobox-input-padding'],
    itemDensity: ['--ai-combobox-item-padding'],
  },
};
