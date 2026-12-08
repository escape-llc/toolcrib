import { type ThemeSlice } from '../../theme/slice';
import { fieldStep, shadowValue, spaceTokens, SIZE3_STEPS, type Size3, type SizeNone } from '../../theme/scale';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    dropdownmenu: Partial<DropdownMenuSliceState>;
  }
}

/** @barrelExport */
export type DropdownMenuShadowDepth = Size3 | SizeNone;
export type DropdownMenuItemDensity = Size3;

export interface DropdownMenuSliceState {
  shadowDepth: DropdownMenuShadowDepth;
  itemDensity: DropdownMenuItemDensity;
}

export interface DropdownMenuCSSVariables extends Record<string, string> {
  '--ai-dropdownmenu-shadow': string;
  '--ai-dropdownmenu-item-padding': string;
}

export const defaultDropdownMenuState: DropdownMenuSliceState = {
  shadowDepth: 'md',
  itemDensity: 'md',
};

export function getDropdownMenuVariables(state: DropdownMenuSliceState = defaultDropdownMenuState): DropdownMenuCSSVariables {
  return {
    '--ai-dropdownmenu-shadow': shadowValue(fieldStep(state.shadowDepth, SIZE3_STEPS, 'md', { none: true }), [[1.25, 3.125, -0.625, 0.3]]),
    '--ai-dropdownmenu-item-padding': spaceTokens(fieldStep(state.itemDensity, SIZE3_STEPS, 'md'), [0.875, 1.5]),
  };
}

export const DropdownMenuThemeSlice: ThemeSlice<DropdownMenuSliceState, DropdownMenuCSSVariables> = {
  id: 'dropdownmenu',
  name: '⚙️ Dropdown Menu Shadow & Density',
  category: 'Overlays',
  defaultState: defaultDropdownMenuState,
  getCSSVariables: getDropdownMenuVariables,
  fieldVars: {
    shadowDepth: ['--ai-dropdownmenu-shadow'],
    itemDensity: ['--ai-dropdownmenu-item-padding'],
  },
};
