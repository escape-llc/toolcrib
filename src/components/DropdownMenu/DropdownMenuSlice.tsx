import { type ThemeSlice } from '../../theme/slice';
import { fieldStep, spaceTokens, SIZE3_STEPS, type Size3 } from '../../theme/scale';

declare module '../../theme/sliceStateMap' {
  interface ToolcribSliceStateMap {
    dropdownmenu: Partial<DropdownMenuSliceState>;
  }
}

/** @barrelExport */
export type DropdownMenuShadowDepth = 'subtle' | 'elevated';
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
  shadowDepth: 'subtle',
  itemDensity: 'md',
};

const shadowMap: Record<DropdownMenuShadowDepth, string> = {
  subtle: '0 0.625rem 1.5625rem -0.3125rem rgba(0,0,0,0.15)',
  elevated: '0 1.25rem 2.5rem -0.5rem rgba(0,0,0,0.28)',
};

export function getDropdownMenuVariables(state: DropdownMenuSliceState = defaultDropdownMenuState): DropdownMenuCSSVariables {
  return {
    '--ai-dropdownmenu-shadow': shadowMap[state.shadowDepth] || shadowMap.subtle,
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
