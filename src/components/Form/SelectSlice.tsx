import { type ThemeSlice } from '../../theme/slice';
import { fieldStep, spaceTokens, SIZE3_STEPS, SIZE5_STEPS, type Size3, type Size5 } from '../../theme/scale';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    select: Partial<SelectSliceState>;
  }
}

/** @barrelExport */
export type SelectPadding = Size5;
export type SelectItemDensity = Size3;

export interface SelectSliceState {
  padding: SelectPadding;
  itemDensity: SelectItemDensity;
}

export interface SelectCSSVariables extends Record<string, string> {
  '--ai-select-trigger-padding': string;
  '--ai-select-item-padding': string;
}

export const defaultSelectState: SelectSliceState = {
  padding: 'md',
  itemDensity: 'md',
};

export function getSelectVariables(state: SelectSliceState = defaultSelectState): SelectCSSVariables {
  return {
    '--ai-select-trigger-padding': spaceTokens(fieldStep(state.padding, SIZE5_STEPS, 'md'), [1, 1.5]),
    '--ai-select-item-padding': spaceTokens(fieldStep(state.itemDensity, SIZE3_STEPS, 'md'), [0.875, 1.5]),
  };
}

export const SelectThemeSlice: ThemeSlice<SelectSliceState, SelectCSSVariables> = {
  id: 'select',
  name: '🔽 Select Padding & Item Density',
  category: 'Form Controls',
  defaultState: defaultSelectState,
  getCSSVariables: getSelectVariables,
  fieldVars: {
    padding: ['--ai-select-trigger-padding'],
    itemDensity: ['--ai-select-item-padding'],
  },
};
